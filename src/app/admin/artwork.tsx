import Image from "next/image";
import { useEffect, useRef, useState } from "react";
import type { Art } from "@/catalog/artwork-match";
import { canonicalBarcode } from "@/catalog/barcode.mjs";
import { sameAlbum } from "@/catalog/edition";
import type { Release } from "@/catalog/editor";
import { Button } from "@/components/ui/button";
import type { useAutoArtwork } from "./auto-artwork";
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
  release: primary,
  album,
  alternatives,
  auto,
  saved,
  roles,
  photos,
}: {
  release: string;
  album: Pick<Release, "artist" | "title">;
  alternatives: Release[];
  auto: ReturnType<typeof useAutoArtwork>;
  saved?: Record<string, Source>;
  roles: string[];
  photos: Photos;
}) {
  const initialItems = auto.items;
  const [release, setRelease] = useState(primary);
  const [others, setOthers] = useState(alternatives);
  const [searching, setSearching] = useState(false);
  const [searchNote, setSearchNote] = useState("");
  const search = useRef<AbortController | null>(null);
  useEffect(() => () => search.current?.abort(), []);
  async function findOthers() {
    const active = new AbortController();
    search.current = active;
    setSearching(true);
    setSearchNote("");
    try {
      const response = await fetch("/admin/lookup", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          input: { artist: album.artist, title: album.title },
        }),
        signal: active.signal,
      });
      if (!response.ok) throw Error();
      const data: { releases: Release[] } = await response.json();
      const options = data.releases.filter(
        (r) => r.id && r.id !== primary && sameAlbum(album, r),
      );
      if (active.signal.aborted) return;
      const combined = new Map([...others, ...options].map((r) => [r.id, r]));
      setOthers([...combined.values()]);
      setSearchNote(
        combined.size === others.length ? "No additional editions found." : "",
      );
    } catch {
      if (!active.signal.aborted)
        setSearchNote("Couldn’t check other editions. Try again.");
    } finally {
      if (!active.signal.aborted) setSearching(false);
    }
  }
  const [loaded, setItems] = useState<Art[]>();
  const items = loaded ?? (release === primary ? initialItems : undefined);
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [chosen, setChosen] = useState<Art>();
  const [role, setRole] = useState("");
  const controller = useRef<AbortController | null>(null);
  useEffect(() => () => controller.current?.abort(), []);
  const base = `/admin/archive?release=${release}`;
  async function load(image?: Art, from = release) {
    controller.current?.abort();
    const active = new AbortController();
    controller.current = active;
    setError("");
    setLoading(true);
    setOpen(true);
    try {
      const response = await fetch(
        `/admin/archive?release=${from}${image ? `&image=${image.id}` : ""}`,
        {
          signal: active.signal,
        },
      );
      if (!response.ok) throw new Error();
      if (!image) {
        const list = await response.json();
        if (!active.signal.aborted) setItems(list);
      } else {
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
  const from = open ? release : primary;
  const scans = from === release ? items : initialItems;
  const remaining =
    photos.selected === "Booklet" && scans
      ? auto.remainingScans(from, scans)
      : undefined;
  const importButton = photos.selected === "Booklet" && (
    <div className="pb-3 text-sm">
      {remaining === 0 ? (
        <p className="text-muted">
          {scans?.some((item) => item.types.includes("Booklet"))
            ? "No more booklet scans to add from this edition."
            : "No scans tagged Booklet for this edition."}
        </p>
      ) : (
        <>
          <Button
            className="w-full disabled:opacity-50"
            disabled={loading || auto.loading}
            onClick={() => {
              setChosen(undefined);
              auto.importBooklet(from, scans);
            }}
          >
            Import all booklet scans
            {remaining !== undefined ? ` (${remaining})` : ""}
          </Button>
          <p className="mt-2 text-xs text-muted">
            {open && from !== primary
              ? "From the selected edition."
              : "From your edition."}{" "}
            Keeps existing pages. Split and reorder after import.
          </p>
        </>
      )}
    </div>
  );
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
      {!open && importButton}
      {open && (
        <div className="pb-5">
          {others.length > 0 && (
            <label className="block text-sm">
              Artwork from
              <select
                className={styles.input}
                value={release}
                disabled={auto.loading}
                onChange={(e) => {
                  const next = e.target.value;
                  controller.current?.abort();
                  setRelease(next);
                  setChosen(undefined);
                  setItems(undefined);
                  setError("");
                  setLoading(false);
                  if (next !== primary || !initialItems)
                    void load(undefined, next);
                }}
              >
                <option value={primary}>My edition</option>
                {others.map((r) => (
                  <option key={r.id} value={r.id}>
                    {[
                      r.date,
                      r.markets.join(", "),
                      r.packaging,
                      r.labels.join(" / "),
                      r.note,
                    ]
                      .filter(Boolean)
                      .join(" · ") || r.id}
                  </option>
                ))}
              </select>
            </label>
          )}
          <Button
            variant="text"
            disabled={searching || !album.artist || !album.title}
            onClick={findOthers}
          >
            {searching ? "Looking for editions…" : "Find other editions"}
          </Button>
          {searchNote && (
            <p role="status" className="mb-2 text-xs text-muted">
              {searchNote}
            </p>
          )}
          {release !== primary && (
            <p
              className="mb-3 border-l-2 border-signal bg-signal/10 p-3 text-sm"
              role="status"
            >
              Different edition. Check the artwork, barcode and tracklist
              against your copy. Only artwork will be added.
            </p>
          )}
          {importButton}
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
                disabled={loading || auto.loading || !choices.includes(role)}
                onClick={() => load(chosen)}
              >
                {release === primary
                  ? "Frame image →"
                  : "Frame from other edition →"}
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
