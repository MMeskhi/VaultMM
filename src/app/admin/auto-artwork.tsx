import { useEffect, useEffectEvent, useRef, useState } from "react";
import type { AlbumInput } from "@/catalog/album";
import {
  type Art,
  leftPanel,
  type Match,
  matchArtwork,
  rimZoom,
  type Sample,
} from "@/catalog/artwork-match";
import { layoutPlan, slots } from "@/catalog/packaging";
import { photoFrame } from "@/catalog/photo-frame";
import { cropPhoto, fitZoom } from "./crop";
import { artworkKey, type Source, type Staged, type usePhotos } from "./photos";

type Photos = ReturnType<typeof usePhotos>;
type Task = {
  release: string;
  packaging: AlbumInput["packaging"];
  layout: AlbumInput["layout"];
  count: number;
  booklet: boolean;
  scans?: Art[];
};
type Results = { release: string; items: Art[] };
async function decode(file: Blob, signal: AbortSignal) {
  const image = new Image();
  const url = URL.createObjectURL(file);
  try {
    image.src = url;
    await image.decode();
    signal.throwIfAborted();
    return image;
  } finally {
    URL.revokeObjectURL(url);
  }
}
function sample(image: HTMLImageElement): Sample {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 96;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw Error("Canvas unavailable");
  ctx.drawImage(image, 0, 0, 96, 96);
  return ctx.getImageData(0, 0, 96, 96);
}

async function prepare(
  task: Task,
  match: Match,
  signal: AbortSignal,
  thumb?: HTMLImageElement,
): Promise<Staged | undefined> {
  const { release, packaging, count } = task;
  const { role, art } = match;
  const url = `/admin/archive?release=${release}&image=${art.id}`;
  const frame = photoFrame(
    packaging,
    role,
    count,
    layoutPlan(packaging, count, task.layout),
  );
  let review = match.review;
  let zoom = 1;
  if (!task.booklet) {
    const preview =
      thumb ?? (await decode(await download(`${url}&thumb`, signal), signal));
    const aspect = preview.naturalWidth / preview.naturalHeight;
    const relative = aspect / (frame.width / frame.height);
    // Never silently slice a spread or an entire rectangular photo into a CD.
    if (relative < 0.78 || relative > 1.32) return;
    if (frame.shape === "disc") {
      if (Math.abs(aspect - 1) > 0.09) return;
      zoom = rimZoom(sample(preview));
    }
    if (Math.abs(relative - 1) > 0.06) review = "Check crop";
  }
  const blob = await download(url, signal);
  const source = new File([blob], `${art.id}.webp`, { type: blob.type });
  const image = await decode(source, signal);
  try {
    const ratio = image.naturalWidth / image.naturalHeight;
    if (task.booklet) frame.height = frame.width / ratio;
    else if (
      Math.abs(ratio / (frame.width / frame.height) - 1) > 0.06 &&
      frame.shape !== "disc" &&
      !art.types.includes("Spine")
    ) {
      zoom = fitZoom(
        image.naturalWidth,
        image.naturalHeight,
        frame.width / frame.height,
        0,
      );
      review = "Check crop";
    }
    const crop = { x: 0, y: 0, zoom, rotation: 0, allowFit: true };
    const file = await cropPhoto(image, frame, crop);
    return {
      key: role,
      archive: { release, image: art.id },
      source,
      file,
      crop,
      keepRatio: task.booklet,
      automatic: true,
      review,
    };
  } finally {
    image.removeAttribute("src");
  }
}
async function download(url: string, signal: AbortSignal) {
  const response = await fetch(url, { signal });
  if (!response.ok) throw Error("Artwork unavailable");
  return response.blob();
}

export function useAutoArtwork(
  album: AlbumInput,
  photos: Photos,
  saved: Record<string, Source> | undefined,
  swapSaved: () => void,
) {
  const [task, setTask] = useState<Task>();
  const [results, setResults] = useState<Results>();
  const [message, setMessage] = useState("");
  const [failed, setFailed] = useState<Task>();
  const controller = useRef<AbortController | null>(null);
  const release = album.releaseId;
  const items = results?.release === release ? results?.items : undefined;
  const roles = slots(album.packaging, album.discs.length, album.layout);
  const savedPair =
    roles.includes("Inside right") &&
    ["Inside left", "Inside right"].every((role) => {
      const pic = photos.views(role)[0];
      return pic && "id" in pic && saved?.[pic.id]?.release === release;
    });
  function usedImage(id: string, from: string | undefined) {
    return [...roles, "Booklet"].some((role) =>
      photos.views(role).some((p) => {
        const source = "id" in p ? saved?.[p.id] : p.archive;
        return source && source.release === from && source.image === id;
      }),
    );
  }
  function available(m: Match, from = release) {
    if (photos.session?.key === m.role || usedImage(m.art.id, from))
      return false;
    if (m.role === "Booklet")
      return (
        !photos.dismissed.includes(`Booklet/${m.art.id}`) &&
        !photos.removed.some(
          (id) =>
            saved?.[id]?.release === from && saved?.[id]?.image === m.art.id,
        )
      );
    return (
      !photos.surface(m.role) &&
      !photos.dismissed.includes(m.role) &&
      !photos.existing.some((p) => p.role === m.role)
    );
  }
  const canUse = useEffectEvent((m: Match) => available(m, task?.release));
  const add = useEffectEvent((match: Match, p: Staged) => {
    if (!available(match, task?.release)) return;
    if (
      photos.pictures.length >= 40 ||
      photos.pictures.reduce((n, x) => n + x.file.size, p.file.size) >
        39 * 1024 * 1024
    )
      throw new RangeError();
    photos.stage(p);
  });
  function stop() {
    controller.current?.abort();
    setTask(undefined);
    setMessage("");
    setFailed(undefined);
  }
  function start(
    next: AlbumInput,
    booklet = false,
    from = next.releaseId,
    scans?: Art[],
  ) {
    stop();
    if (from)
      setTask({
        release: from,
        scans,
        packaging: next.packaging,
        layout: next.layout,
        count: next.discs.length,
        booklet,
      });
  }
  useEffect(() => {
    if (!task) return;
    const active = new AbortController();
    controller.current = active;
    const { signal } = active;
    const base = `/admin/archive?release=${task.release}`;
    const run = async () => {
      setMessage("Finding release artwork…");
      let list = task.scans ?? (task.release === release ? items : undefined);
      if (!list) {
        const response = await fetch(base, { signal });
        if (!response.ok) throw Error("Archive unavailable");
        list = (await response.json()) as Art[];
      }
      signal.throwIfAborted();
      const plan = matchArtwork(
        list,
        slots(task.packaging, task.count, task.layout),
      );
      const queue: Match[] = task.booklet
        ? plan.pages.map((art) => ({ role: "Booklet", art }))
        : plan.matches;
      let missed = 0,
        uncertain = 0,
        limit = false;
      // Process one full-size file at a time. The cover and disc should be
      // usable even when the less important panel thumbnails are slow.
      const fill = async (
        matches: Match[],
        thumbs?: Map<string, HTMLImageElement>,
      ) => {
        const pending = matches.filter((m) => canUse(m));
        for (const [index, match] of pending.entries()) {
          signal.throwIfAborted();
          if (!canUse(match)) continue;
          setMessage(
            `Preparing ${match.role.toLowerCase()} · ${index + 1} of ${pending.length}`,
          );
          try {
            const picture = await prepare(
              task,
              match,
              signal,
              thumbs?.get(match.art.id),
            );
            signal.throwIfAborted();
            if (picture) add(match, picture);
            else uncertain++;
          } catch (error) {
            signal.throwIfAborted();
            if (error instanceof RangeError) {
              limit = true;
              break;
            }
            missed++;
          }
        }
      };
      await fill(queue);
      const sides = ["Inside left", "Inside right"];
      if (
        !limit &&
        !task.booklet &&
        plan.pair.length === 2 &&
        sides.some((role) => plan.pair.some((art) => canUse({ role, art })))
      ) {
        signal.throwIfAborted();
        setMessage("Checking inside panels…");
        try {
          const thumbs = new Map<string, HTMLImageElement>();
          const previews = await Promise.all(
            plan.pair.map(async (art) => {
              const image = await decode(
                await download(`${base}&image=${art.id}&thumb`, signal),
                signal,
              );
              thumbs.set(art.id, image);
              return sample(image);
            }),
          );
          signal.throwIfAborted();
          const left = leftPanel(previews[0], previews[1]);
          // Two interior scans are a plausible pair. When there is no
          // continuous seam, offer archive order and ask for a side check.
          const pair = left === 1 ? [plan.pair[1], plan.pair[0]] : plan.pair;
          const candidates = pair.map((art, i) => ({
            art,
            role: sides[i],
            review: left === undefined ? "Check sides" : "Check placement",
          }));
          queue.push(...candidates);
          await fill(candidates, thumbs);
        } catch {
          missed++;
        }
      }
      signal.throwIfAborted();
      if (task.release === release)
        setResults({ release: task.release, items: list });
      if (missed) setFailed(task);
      setMessage(
        limit
          ? "Photo limit reached. Save this batch first."
          : missed
            ? "Some artwork couldn’t load. You can still save."
            : !list.length
              ? "No artwork available for this edition."
              : uncertain || (!queue.length && !task.booklet)
                ? "Some scans need manual placement. Browse release artwork to choose."
                : "",
      );
    };
    void run()
      .catch(() => {
        if (!signal.aborted) {
          setMessage("Artwork unavailable. You can still save.");
          setFailed(task);
        }
      })
      .finally(() => {
        if (!signal.aborted) setTask(undefined);
      });
    return () => active.abort();
  }, [task, items, release]);
  const plan = items && matchArtwork(items, roles);
  const pages =
    plan?.pages.filter((art) => available({ art, role: "Booklet" })) ?? [];
  const canFill =
    !items ||
    plan?.matches.some((m) => available(m)) ||
    plan?.pair.some((art) =>
      ["Inside left", "Inside right"].some((role) => available({ role, art })),
    );
  return {
    start,
    stop,
    items,
    message,
    loading: Boolean(task),
    failed,
    retry: () => {
      stop();
      setTask(failed);
    },
    importBooklet: (from: string, scans?: Art[]) => {
      photos.select("Booklet");
      start(album, true, from, scans);
    },
    remainingScans: (from: string, scans: Art[]) =>
      matchArtwork(scans, roles).pages.filter((art) =>
        available({ role: "Booklet", art }, from),
      ).length,
    pages,
    canFill,
    swapSaved: savedPair ? swapSaved : undefined,
  };
}

export function AutoArtwork({
  album,
  photos,
  auto,
  bookletOpen = false,
}: {
  album: AlbumInput;
  photos: Photos;
  auto: ReturnType<typeof useAutoArtwork>;
  bookletOpen?: boolean;
}) {
  const { pictures, setPictures } = photos;
  const assigned = pictures.filter((p) => p.automatic);
  const both = ["Inside left", "Inside right"].every((key) =>
    assigned.some((p) => p.key === key),
  );
  const review = assigned.filter((p) => p.review);
  const button =
    "min-h-11 text-sm underline underline-offset-4 hover:text-focus";
  if (
    !album.releaseId ||
    (!auto.loading &&
      !auto.message &&
      !assigned.length &&
      !auto.canFill &&
      (bookletOpen || !auto.pages.length) &&
      !auto.swapSaved)
  )
    return null;
  return (
    <div className="mb-3 border-l-2 border-rule pl-3 text-sm">
      <p role="status" className="text-muted">
        {auto.message ||
          (auto.loading
            ? "Finding artwork…"
            : assigned.length
              ? `${assigned.length} release ${assigned.length === 1 ? "image" : "images"} added.`
              : "")}
      </p>
      {review.length > 0 && (
        <p className="mt-1 text-focus">
          {both &&
          review.length === 2 &&
          review.every((p) => p.key.startsWith("Inside "))
            ? "Do the inside panels match your copy?"
            : `Check ${new Intl.ListFormat("en").format(review.map((p) => p.key.toLowerCase()))} against your copy.`}
        </p>
      )}
      {assigned.some((p) => p.key === "Booklet") && (
        <p className="text-xs text-muted">
          Check page order in Booklet before saving.
        </p>
      )}
      <div className="flex flex-wrap items-center gap-x-4">
        {auto.loading ? (
          <button type="button" className={button} onClick={auto.stop}>
            Stop loading
          </button>
        ) : (
          <>
            {auto.failed ? (
              <button type="button" className={button} onClick={auto.retry}>
                Retry artwork
              </button>
            ) : (
              auto.canFill && (
                <button
                  type="button"
                  className={button}
                  onClick={() => auto.start(album)}
                >
                  Fill empty views
                </button>
              )
            )}
            {!bookletOpen && auto.pages.length > 0 && !auto.failed?.booklet && (
              <button
                type="button"
                className={button}
                onClick={() => auto.start(album, true)}
              >
                Add booklet ({auto.pages.length})
              </button>
            )}
            {(both || auto.swapSaved) && (
              <button
                type="button"
                className={button}
                onClick={
                  auto.swapSaved ??
                  (() =>
                    setPictures((old) =>
                      old.map((p) =>
                        p.key === "Inside left" || p.key === "Inside right"
                          ? {
                              ...p,
                              key:
                                p.key === "Inside left"
                                  ? "Inside right"
                                  : "Inside left",
                              review: undefined,
                            }
                          : p,
                      ),
                    ))
                }
              >
                Swap sides
              </button>
            )}
            {review.length > 0 && (
              <button
                type="button"
                className={button}
                onClick={() =>
                  setPictures((old) =>
                    old.map((p) =>
                      p.review ? { ...p, review: undefined } : p,
                    ),
                  )
                }
              >
                Looks right
              </button>
            )}
            {assigned.length > 0 && (
              <button
                type="button"
                className={button}
                onClick={() => {
                  photos.setDismissed((old) => [
                    ...old,
                    ...assigned.map((p) => artworkKey(p.key, p.archive)),
                  ]);
                  setPictures((old) => old.filter((p) => !p.automatic));
                }}
              >
                Remove automatic images
              </button>
            )}
          </>
        )}
      </div>
    </div>
  );
}
