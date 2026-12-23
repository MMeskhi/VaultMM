import { type RefObject, useEffect } from "react";
import {
  cachedSpine,
  coverPalette,
  drawSpine,
  loadSpineFonts,
  type SpinePrint,
  spineArtwork,
  spineThumbnail,
} from "@/components/player/spine";
import type { PublicAlbum } from "@/db/catalog";

const neutral = { colors: coverPalette() };

function paint(
  binding: HTMLElement,
  canvas: HTMLCanvasElement,
  album: PublicAlbum,
  { colors, artwork }: SpinePrint,
) {
  const { base, ink, fit } = drawSpine(
    canvas,
    { ...album, layout: album.layout ?? undefined },
    album.count,
    colors,
    true,
  );
  binding.style.setProperty("--print-base", base);
  binding.style.setProperty("--print-ink", ink);
  binding.toggleAttribute("data-dense", fit < 0.72);
  binding.style.setProperty("--spread", String(1 / fit));
  binding.style.setProperty(
    "--read-time",
    `${Math.max(3, (1 / fit - 1) * 8)}s`,
  );
  if (artwork) binding.style.setProperty("--art", `url("${artwork}")`);
  else binding.style.removeProperty("--art");
  binding.setAttribute("data-painted", "");
  binding.removeAttribute("data-loading");
}

// An early click still needs a printed edge for the lift animation.
export function liftPrint(binding: HTMLElement, album: PublicAlbum) {
  const canvas = binding.querySelector("canvas");
  if (canvas && !canvas.width) paint(binding, canvas, album, neutral);
  return canvas;
}

async function render(
  binding: HTMLElement,
  canvas: HTMLCanvasElement,
  album: PublicAlbum,
  signal: AbortSignal,
) {
  const front = spineThumbnail(album.cover);
  const back = spineThumbnail(album.back);
  const cached = cachedSpine(front || back);
  const fonts = loadSpineFonts();
  if (cached || (!front && !back)) {
    paint(binding, canvas, album, cached ?? neutral);
    if (!fonts) return;
    await fonts;
    if (!signal.aborted) paint(binding, canvas, album, cached ?? neutral);
    return;
  }

  binding.setAttribute("data-loading", "");
  // Keep slow connections usable. A late scan can still replace the neutral print.
  const fallback = window.setTimeout(() => {
    if (!signal.aborted && !canvas.width)
      paint(binding, canvas, album, neutral);
  }, 1400);
  try {
    const [, print] = await Promise.all([
      fonts,
      spineArtwork(front, back, signal),
    ]);
    if (!signal.aborted) paint(binding, canvas, album, print ?? neutral);
  } finally {
    clearTimeout(fallback);
  }
}

export function useShelfPrints(
  row: RefObject<HTMLDivElement | null>,
  albums: PublicAlbum[],
) {
  useEffect(() => {
    const root = row.current;
    if (!root) return;
    const copies = new Map(albums.map((album) => [album.id, album]));
    const requests = new Map<Element, AbortController>();
    let disposed = false;
    const observer = new IntersectionObserver(
      (entries) => {
        if (disposed) return;
        for (const { target, isIntersecting } of entries) {
          if (!(target instanceof HTMLElement)) continue;
          const canvas = target.querySelector("canvas");
          const album = copies.get(target.dataset.binding ?? "");
          if (!canvas || !album) continue;
          requests.get(target)?.abort();
          if (!isIntersecting) {
            requests.delete(target);
            target.removeAttribute("data-loading");
            target.removeAttribute("data-painted");
            // Free the backing store without retaining decoded images.
            if (canvas.width) canvas.width = 0;
            continue;
          }
          const request = new AbortController();
          requests.set(target, request);
          void render(target, canvas, album, request.signal);
        }
      },
      { root, rootMargin: "120px" },
    );
    for (const binding of root.querySelectorAll("[data-binding]"))
      observer.observe(binding);
    return () => {
      disposed = true;
      observer.disconnect();
      for (const request of requests.values()) request.abort();
    };
  }, [albums, row]);
}
