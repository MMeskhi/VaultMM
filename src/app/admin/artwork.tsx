import Image from "next/image";
import { useEffect, useRef, useState } from "react";
import type { Art } from "@/catalog/artwork-match";
import { canonicalBarcode } from "@/catalog/barcode.mjs";
import { Button } from "@/components/ui/button";
import styles from "./editor.module.css";
import type { Source, usePhotos } from "./photos";
import { scan } from "./scan";

type Photos = ReturnType<typeof usePhotos>;

export function BackLookup({
  photos,
  identify,
}: {
  photos: Photos;
  identify: (code: string, file: File) => void;
}) {
  const back = photos.pictures.find((p) => p.key === "Back" && !p.archive);
  const [codes, setCodes] = useState<string[]>();
  useEffect(() => {
    if (!back) return;
    const controller = new AbortController();
    setCodes(undefined);
    async function read(file: File) {
      try {
        return await scan(file, controller.signal);
      } catch {
        return [];
      }
    }
    async function detect(photo: NonNullable<typeof back>) {
      let found = await read(photo.source);
      if (!found.length && !controller.signal.aborted)
        found = await read(photo.file);
      if (!controller.signal.aborted)
        setCodes(found.filter((c) => canonicalBarcode(c)));
    }
    void detect(back);
    return () => controller.abort();
  }, [back]);
  if (!back) return null;
  return (
    <aside className="my-3 border-l-2 border-signal pl-3 text-sm" role="status">
      {!codes
        ? "Checking the back for a barcode…"
        : codes.length
          ? codes.map((code) => (
              <Button
                key={code}
                variant="text"
                onClick={() => identify(code, back.source)}
              >
                Look up {code} →
              </Button>
            ))
          : "No barcode found. You can still search by name or type the digits."}
    </aside>
  );
}

export function Archive({
  release,
  initialItems,
  saved,
  roles,
  photos,
}: {
  release: string;
  initialItems?: Art[];
  saved?: Record<string, Source>;
  roles: string[];
  photos: Photos;
}) {
  const [loaded, setItems] = useState<Art[]>();
  const items = loaded ?? initialItems;
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [chosen, setChosen] = useState<Art>();
  const [role, setRole] = useState("");
  const controller = useRef<AbortController | null>(null);
  useEffect(() => () => controller.current?.abort(), []);
  const base = `/admin/archive?release=${release}`;
  async function load(image?: Art) {
    controller.current?.abort();
    const active = new AbortController();
    controller.current = active;
    setError("");
    setLoading(true);
    setOpen(true);
    try {
      const response = await fetch(base + (image ? `&image=${image.id}` : ""), {
        signal: active.signal,
      });
      if (!response.ok) throw new Error();
      if (!image) setItems(await response.json());
      else {
        const blob = await response.blob();
        if (active.signal.aborted) return;
        photos.select(role);
        photos.start(
          role,
          [new File([blob], `${image.id}.webp`, { type: blob.type })],
          undefined,
          { release, image: image.id },
        );
        setChosen(undefined);
      }
    } catch {
      if (!active.signal.aborted)
        setError("Artwork unavailable. Retry or choose your own photo.");
    } finally {
      if (!active.signal.aborted) setLoading(false);
    }
  }
  const choices = [...roles, "Booklet"];
  const used = new Map<string, string[]>();
  for (const key of choices) {
    for (const photo of photos.views(key)) {
      const provenance = "id" in photo ? saved?.[photo.id] : photo.archive;
      if (provenance?.release === release)
        used.set(provenance.image, [
          ...(used.get(provenance.image) ?? []),
          key,
        ]);
    }
  }
  return (
    <div className="mb-4 border-y border-rule">
      <Button
        variant="text"
        className="w-full justify-between py-2 text-focus"
        aria-expanded={open}
        onClick={() => {
          if (open) {
            controller.current?.abort();
            setLoading(false);
            setOpen(false);
          } else if (items) setOpen(true);
          else void load();
        }}
      >
        {open ? "Close artwork browser" : "Browse release artwork"}{" "}
        <span>{open ? "−" : "+"}</span>
      </Button>
      {open && (
        <div className="pb-5">
          <p className="mb-3 text-xs text-muted">
            Cover Art Archive · Check each image against your copy. Only publish
            artwork you have permission to share.
          </p>
          {items?.length === 0 && (
            <p>This release has no approved images yet.</p>
          )}
          {items && items.length > 0 && (
            <div className="grid max-h-64 grid-cols-3 gap-2 overflow-y-auto p-1 sm:grid-cols-4">
              {items.map((item) => (
                <button
                  type="button"
                  disabled={loading}
                  className="relative border border-transparent p-1 text-xs hover:border-ink aria-pressed:border-focus"
                  aria-pressed={item === chosen}
                  key={item.id}
                  onClick={() => {
                    setChosen(item);
                    setError("");
                    setRole(
                      item.types
                        .map((t) => (t === "Medium" ? "Disc 1" : t))
                        .find((t) => choices.includes(t)) ?? photos.selected,
                    );
                  }}
                >
                  <Image
                    unoptimized
                    src={`${base}&image=${item.id}&thumb`}
                    width={140}
                    height={140}
                    alt=""
                    className="mb-1 aspect-square w-full object-contain"
                  />
                  {item.types.join(", ") || "Other"}
                  {used.has(item.id) && (
                    <span
                      className="absolute top-1 right-1 grid size-6 place-items-center rounded-full bg-ink text-paper"
                      title={used.get(item.id)?.join(", ")}
                    >
                      ✓
                      <span className="sr-only">
                        Used for {used.get(item.id)?.join(", ")}
                      </span>
                    </span>
                  )}
                </button>
              ))}
            </div>
          )}
          {chosen && (
            <div className="mt-3">
              <p className="text-sm">{chosen.comment}</p>
              <label className="block text-sm">
                Use as
                <select
                  className={styles.input}
                  disabled={loading}
                  value={role}
                  onChange={(e) => setRole(e.target.value)}
                >
                  {choices.map((k) => (
                    <option key={k} value={k}>
                      {k}
                      {photos.views(k).length && k !== "Booklet"
                        ? " (replace)"
                        : ""}
                    </option>
                  ))}
                </select>
              </label>
              <Button
                className="mt-3"
                disabled={loading || !choices.includes(role)}
                onClick={() => load(chosen)}
              >
                Frame image →
              </Button>
            </div>
          )}
          {loading && (
            <p role="status" className="mt-3 text-sm">
              Loading artwork…
            </p>
          )}
          {error && (
            <p role="alert" className="text-focus">
              {error}{" "}
              <Button variant="text" onClick={() => load(chosen)}>
                Retry
              </Button>
            </p>
          )}
        </div>
      )}
    </div>
  );
}
