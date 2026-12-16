import Image from "next/image";
import { useEffect, useRef, useState } from "react";
import type { Entry } from "@/db/catalog";
import { compact } from "./upload-photo";

export type Picture = { key: string; file: File; url: string };
export function usePhotos(existing: Entry["artwork"]) {
  const [selected, select] = useState("Front");
  const [pictures, setPictures] = useState<Picture[]>([]);
  const [removed, setRemoved] = useState<string[]>([]);
  const [processing, setProcessing] = useState(false);
  const [error, setError] = useState("");
  const urls = useRef(new Set<string>());
  useEffect(() => {
    const active = urls.current;
    return () => {
      for (const url of active) URL.revokeObjectURL(url);
    };
  }, []);
  useEffect(() => {
    for (const url of urls.current)
      if (!pictures.some((p) => p.url === url)) {
        URL.revokeObjectURL(url);
        urls.current.delete(url);
      }
  }, [pictures]);
  function views(key: string) {
    const added = pictures.filter((p) => p.key === key);
    const saved = existing
      .filter((p) => p.role === key && !removed.includes(p.id))
      .map((p) => ({ url: `/artwork/${p.id}?preview`, id: p.id }));
    return key === "Booklet" || !added.length ? [...saved, ...added] : added;
  }
  async function add(key: string, files: File[]) {
    if (!files.length || processing) return;
    setError("");
    if (key !== "Booklet" && files.length > 1)
      return setError("Choose one photo for this view.");
    if (
      files.length +
        pictures.filter((p) => key === "Booklet" || p.key !== key).length >
      40
    )
      return setError("Save up to 40 photos at a time.");
    setProcessing(true);
    try {
      const batch: File[] = [];
      for (const file of files) {
        if (!file.type.startsWith("image/"))
          throw new Error("Choose an image file.");
        const blob = await compact(file);
        const ready =
          blob instanceof File
            ? blob
            : new File([blob], "photo.jpg", { type: blob.type });
        const test = new window.Image();
        const url = URL.createObjectURL(ready);
        try {
          test.src = url;
          await test.decode();
        } finally {
          URL.revokeObjectURL(url);
        }
        batch.push(ready);
      }
      const added = batch.map((file) => {
        const url = URL.createObjectURL(file);
        urls.current.add(url);
        return { key, file, url };
      });
      setPictures((old) => [
        ...old.filter((p) => key === "Booklet" || p.key !== key),
        ...added,
      ]);
    } catch (e) {
      setError(
        e instanceof Error && !(e instanceof DOMException)
          ? e.message
          : "Can’t open this photo. Try JPEG, PNG or WebP.",
      );
    } finally {
      setProcessing(false);
    }
  }
  return {
    selected,
    select,
    pictures,
    removed,
    processing,
    views,
    add,
    error,
    setError,
    setRemoved,
    setPictures,
    existing,
  };
}

export function Photos({
  roles,
  photos,
}: {
  roles: string[];
  photos: ReturnType<typeof usePhotos>;
}) {
  const { selected, select } = photos;
  const [over, setOver] = useState(false);
  const camera = useRef<HTMLInputElement>(null);
  const library = useRef<HTMLInputElement>(null);
  const { existing, removed, views, processing } = photos;
  const choices = [
    ...new Set([
      ...roles,
      "Booklet",
      ...existing.map((p) => p.role),
      ...photos.pictures.map((p) => p.key),
    ]),
  ];
  const role = choices.includes(selected) ? selected : "Front";
  const current = views(role);
  const total = choices.reduce((n, k) => n + views(k).length, 0);
  const canAdd = roles.includes(role) || role === "Booklet";
  const undo = existing.filter(
    (p) => p.role === role && removed.includes(p.id),
  );
  const action =
    "min-h-11 rounded-full border border-rule px-4 text-sm hover:border-ink";
  return (
    <fieldset disabled={processing} className="min-w-0">
      <div className="mb-4 flex items-center justify-between">
        <h2 className="font-display text-3xl">{role}</h2>
        <span className="label" aria-live="polite">
          {processing
            ? "Preparing…"
            : `${total} ${total === 1 ? "photo" : "photos"}`}
        </span>
      </div>
      {/* biome-ignore lint/a11y/noStaticElementInteractions: Drag and drop supplements the keyboard-accessible file picker. */}
      <div
        className={`border border-dashed p-4 text-center ${over ? "border-focus bg-signal/10" : "border-rule bg-white/40"}`}
        onDragOver={(e) => {
          e.preventDefault();
          setOver(canAdd);
        }}
        onDragLeave={() => setOver(false)}
        onDrop={(e) => {
          e.preventDefault();
          setOver(false);
          if (canAdd) void photos.add(role, Array.from(e.dataTransfer.files));
        }}
      >
        {current.length > 0 && (
          <div
            className={`mb-3 grid max-h-80 gap-3 overflow-auto ${current.length > 1 ? "grid-cols-2" : ""}`}
          >
            {current.map((p, i) => (
              <div key={p.url}>
                <a href={p.url} target="_blank" rel="noreferrer">
                  <Image
                    unoptimized
                    src={p.url}
                    alt={`${role} ${i + 1}`}
                    width={460}
                    height={460}
                    className="mx-auto max-h-52 object-contain"
                  />
                </a>
                <button
                  type="button"
                  className="min-h-11 text-sm underline"
                  onClick={() => {
                    if ("id" in p) photos.setRemoved([...removed, p.id]);
                    else
                      photos.setPictures((old) =>
                        old.filter((item) => item.url !== p.url),
                      );
                  }}
                >
                  {"id" in p ? "Remove" : "Discard new photo"}
                </button>
              </div>
            ))}
          </div>
        )}
        {undo.length > 0 && (
          <button
            type="button"
            className="block mx-auto min-h-11 text-sm underline"
            onClick={() =>
              photos.setRemoved(
                removed.filter((id) => !undo.some((p) => p.id === id)),
              )
            }
          >
            Undo removal ({undo.length})
          </button>
        )}
        {canAdd && (
          <>
            {!current.length && (
              <button
                type="button"
                className="w-full py-4 text-sm text-muted"
                onClick={() => library.current?.click()}
              >
                <svg
                  aria-hidden="true"
                  width="56"
                  height="48"
                  viewBox="0 0 56 48"
                  className="mx-auto mb-3 text-focus"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.6"
                >
                  <rect x="6" y="8" width="44" height="34" rx="3" />
                  <circle cx="19" cy="19" r="4" />
                  <path d="M6 37l12-10 8 6 11-13 13 13" />
                </svg>
                <span className="hidden sm:inline">
                  Drop {role === "Booklet" ? "pages" : "a photo"} here or{" "}
                </span>
                Choose {role.toLowerCase()} artwork
              </button>
            )}
            <div className="flex flex-wrap justify-center gap-2">
              <button
                type="button"
                className={`${action} bg-ink text-paper`}
                onClick={() => library.current?.click()}
              >
                {role === "Booklet"
                  ? "Add pages"
                  : current.length
                    ? "Replace"
                    : "Choose file"}
              </button>
              <button
                type="button"
                className={
                  action +
                  " inline-flex items-center gap-2 [@media(hover:hover)_and_(pointer:fine)]:hidden"
                }
                onClick={() => camera.current?.click()}
              >
                <svg
                  aria-hidden="true"
                  width="18"
                  height="18"
                  viewBox="0 0 20 20"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.5"
                >
                  <path d="M2 6h4l2-3h4l2 3h4v11H2z" />
                  <circle cx="10" cy="11" r="3.5" />
                </svg>
                Take photo
              </button>
            </div>
            {[library, camera].map((ref) => (
              <input
                key={ref === camera ? "camera" : "library"}
                hidden
                ref={ref}
                type="file"
                accept="image/*"
                capture={ref === camera ? "environment" : undefined}
                multiple={ref === library && role === "Booklet"}
                onChange={(e) => {
                  void photos.add(role, Array.from(e.target.files ?? []));
                  e.target.value = "";
                }}
              />
            ))}
          </>
        )}
      </div>
      {photos.error && (
        <p role="alert" className="mt-2 text-focus">
          {photos.error}
        </p>
      )}
      <div className="mt-5 grid grid-cols-3 gap-2 sm:grid-cols-4">
        {choices.map((k) => {
          const photo = views(k)[0];
          return (
            <button
              key={k}
              type="button"
              aria-pressed={k === role}
              className="border border-rule p-2 text-xs hover:border-ink aria-pressed:border-focus aria-pressed:bg-signal/10 aria-pressed:text-focus"
              onClick={() => {
                select(k);
                photos.setError("");
              }}
            >
              {photo ? (
                <Image
                  unoptimized
                  src={photo.url}
                  alt=""
                  width={40}
                  height={40}
                  className="mx-auto mb-1 size-10 object-contain"
                />
              ) : (
                <span
                  aria-hidden="true"
                  className="mb-1 block text-2xl leading-10"
                >
                  +
                </span>
              )}
              {k}
            </button>
          );
        })}
      </div>
      <p className="mt-4 text-sm text-muted">
        Photos upload when you save. Booklet pages follow the order you add
        them.
      </p>
    </fieldset>
  );
}
