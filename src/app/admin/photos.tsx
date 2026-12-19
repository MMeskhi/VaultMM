import Image from "next/image";
import { useEffect, useMemo, useRef, useState } from "react";
import type { AlbumInput } from "@/catalog/album";
import { photoFrame } from "@/catalog/photo-frame";
import type { Entry } from "@/db/catalog";
import { PhotoGuide } from "./photo-guide";
import { type FramedPhoto, PhotoStudio } from "./photo-studio";

export type Source = { release: string; image: string };
// A single-surface removal protects the whole slot. Booklet pages are
// independent, so removing one scan should not block the rest of the book.
export function artworkKey(role: string, source?: Source) {
  return role === "Booklet" && source ? `Booklet/${source.image}` : role;
}
export type Staged = FramedPhoto & {
  key: string;
  archive?: Source;
  automatic?: boolean;
  review?: string;
};
type Picture = Staged & { url: string };
type Session = {
  key: string;
  files: File[];
  index: number;
  previous?: Picture;
  archive?: Source;
};
const noPhotos: Entry["artwork"] = [];

export function usePhotos(
  existing: Entry["artwork"] = noPhotos,
  ignored: string[] = [],
) {
  const [selected, select] = useState("Front");
  const [pictures, setPictures] = useState<Picture[]>([]);
  const [dismissed, setDismissed] = useState<string[]>(ignored);
  const [removed, setRemoved] = useState<string[]>([]);
  const [session, setSession] = useState<Session>();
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
  // Index each slot once when the staged or saved photos change. Booklet
  // pages append to existing pages, while other slots replace the saved image.
  const byRole = useMemo(() => {
    type View = Picture | { id: string; url: string };
    const groups = new Map<string, View[]>();
    function append(key: string, photo: View) {
      const group = groups.get(key);
      if (group) group.push(photo);
      else groups.set(key, [photo]);
    }
    for (const { id, role } of existing) {
      if (!removed.includes(id))
        append(role, { id, url: `/artwork/${id}?preview` });
    }
    for (const photo of pictures) {
      if (photo.key === "Booklet") append(photo.key, photo);
      else groups.set(photo.key, [photo]);
    }
    return groups;
  }, [existing, removed, pictures]);
  function views(key: string) {
    return byRole.get(key) ?? [];
  }
  function start(
    key: string,
    files?: File[],
    previous?: Picture,
    archive?: Source,
  ) {
    if (session || files?.length === 0) return;
    setError("");
    if (key !== "Booklet" && files && files.length > 1)
      return setError("Choose one photo for this view.");
    if (files?.some((file) => file.type && !file.type.startsWith("image/")))
      return setError("Choose image files.");
    if (
      !previous &&
      (files?.length ?? 1) +
        pictures.filter((p) => key === "Booklet" || p.key !== key).length >
        40
    )
      return setError("Save up to 40 photos at a time.");
    setSession({
      key,
      files: files ?? [],
      index: 0,
      previous,
      archive: previous?.archive ?? archive,
    });
  }
  function restore(
    staged: Staged[],
    deleted: string[],
    ignored: string[] = [],
  ) {
    setDismissed(ignored);
    setRemoved(deleted);
    setPictures(
      staged.map((p) => {
        const url = URL.createObjectURL(p.file);
        urls.current.add(url);
        return { ...p, url };
      }),
    );
  }
  function stage(photo: Staged) {
    const url = URL.createObjectURL(photo.file);
    urls.current.add(url);
    setPictures((old) =>
      old.length >= 40 ||
      old.some((p) => photo.key !== "Booklet" && p.key === photo.key)
        ? old
        : [...old, { ...photo, url }],
    );
  }
  function movePage(page: Picture, step: number) {
    setPictures((old) => {
      const pages = old.filter((p) => p.key === "Booklet");
      const other = pages[pages.indexOf(page) + step];
      if (!other) return old;
      return old.map((p) => (p === page ? other : p === other ? page : p));
    });
  }
  function accept(photo: FramedPhoto) {
    if (!session) return;
    const { key, files, index, previous } = session;
    const url = URL.createObjectURL(photo.file);
    urls.current.add(url);
    const picture = {
      ...photo,
      key,
      url,
      archive: photo.source === files[index] ? session.archive : undefined,
    };
    setPictures((old) =>
      previous
        ? old.map((p) => (p === previous ? picture : p))
        : [...old.filter((p) => key === "Booklet" || p.key !== key), picture],
    );
    setSession(
      index + 1 < files.length ? { ...session, index: index + 1 } : undefined,
    );
  }
  return {
    selected,
    select,
    pictures,
    removed,
    processing: !!session,
    session,
    cancel: () => setSession(undefined),
    views,
    start,
    accept,
    restore,
    stage,
    dismissed,
    setDismissed,
    movePage,
    error,
    setError,
    setRemoved,
    setPictures,
    existing,
  };
}

export function Photos({
  roles,
  packaging,
  count,
  photos,
}: {
  roles: string[];
  packaging: AlbumInput["packaging"];
  count: number;
  photos: ReturnType<typeof usePhotos>;
}) {
  const { selected, select } = photos;
  const [over, setOver] = useState(false);
  const { session } = photos;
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
  const frame = photoFrame(packaging, role, count);
  const current = views(role);
  const total = choices.reduce((n, k) => n + views(k).length, 0);
  const canAdd = roles.includes(role) || role === "Booklet";
  const undo = existing.filter(
    (p) => p.role === role && removed.includes(p.id),
  );
  const action =
    "min-h-11 rounded-full border border-rule px-4 text-sm hover:border-ink";
  return (
    <>
      {session && (
        <PhotoStudio
          key={session.index}
          role={session.key}
          packaging={packaging}
          frame={photoFrame(packaging, session.key, count)}
          file={session.files[session.index]}
          previous={session.previous}
          archive={Boolean(session.archive)}
          more={session.index + 1 < session.files.length}
          page={
            session.files.length > 1
              ? `Page ${session.index + 1} of ${session.files.length}`
              : undefined
          }
          onUse={photos.accept}
          onCancel={photos.cancel}
        />
      )}
      <fieldset disabled={processing} className="min-w-0">
        <div className="mb-4 flex items-center justify-between">
          <h2 className="font-display text-3xl">{role}</h2>
          <span className="label" aria-live="polite">
            {processing
              ? "Framing…"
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
            if (canAdd) photos.start(role, Array.from(e.dataTransfer.files));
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
                  {!("id" in p) && canAdd && (
                    <button
                      type="button"
                      className="mr-4 min-h-11 text-sm underline"
                      onClick={() => photos.start(role, [p.source], p)}
                    >
                      Adjust crop
                    </button>
                  )}
                  {role === "Booklet" && (
                    <p className="text-xs">Page {i + 1}</p>
                  )}
                  {role === "Booklet" && !("id" in p) && (
                    <div className="flex justify-center gap-3 text-sm">
                      {i > 0 && !("id" in current[i - 1]) && (
                        <button
                          type="button"
                          className="min-h-11 underline"
                          aria-label={`Move page ${i + 1} earlier`}
                          onClick={() => photos.movePage(p, -1)}
                        >
                          Earlier
                        </button>
                      )}
                      {i + 1 < current.length && (
                        <button
                          type="button"
                          className="min-h-11 underline"
                          aria-label={`Move page ${i + 1} later`}
                          onClick={() => photos.movePage(p, 1)}
                        >
                          Later
                        </button>
                      )}
                    </div>
                  )}
                  <button
                    type="button"
                    className="min-h-11 text-sm underline"
                    onClick={() => {
                      if ("id" in p) photos.setRemoved([...removed, p.id]);
                      else {
                        photos.setDismissed((old) => [
                          ...old,
                          artworkKey(p.key, p.archive),
                        ]);
                        photos.setPictures((old) =>
                          old.filter((item) => item.url !== p.url),
                        );
                      }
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
                  <PhotoGuide frame={frame} />
                  <span className="hidden sm:inline">
                    Drop {role === "Booklet" ? "pages" : "a photo"} here or{" "}
                  </span>
                  Choose {role.toLowerCase()} artwork
                </button>
              )}
              <p className="mx-auto mb-4 max-w-md text-sm">{frame.guide}</p>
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
                  className={`${action} inline-flex items-center gap-2`}
                  onClick={() => photos.start(role)}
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
              <input
                type="file"
                hidden
                ref={library}
                accept="image/*"
                multiple={role === "Booklet"}
                onChange={(e) => {
                  photos.start(role, Array.from(e.target.files ?? []));
                  e.target.value = "";
                }}
              />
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
                  <PhotoGuide small frame={photoFrame(packaging, k, count)} />
                )}
                {k}
              </button>
            );
          })}
        </div>
        <p className="mt-4 text-sm text-muted">
          Photos upload when you save. Reorder new booklet pages before saving.
        </p>
      </fieldset>
    </>
  );
}
