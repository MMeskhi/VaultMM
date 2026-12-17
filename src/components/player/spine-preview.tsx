"use client";

import { useEffect, useRef, useState } from "react";
import { type Photo, textureUrl } from "./artwork";
import { coverPalette, drawSpine, type SpineDetails } from "./spine";

type Props = {
  details: SpineDetails;
  count: number;
  artwork: Photo[];
  editor?: boolean;
};

export function SpinePreview({ details, count, artwork, editor }: Props) {
  const [colors, setColors] = useState(() => coverPalette());
  const print = useRef<HTMLCanvasElement>(null);
  const enlarged = useRef<HTMLCanvasElement>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const urls = ["Front", "Back"].map((role) => {
    const image = artwork.find((photo) => photo.role === role);
    return image && textureUrl(image);
  });
  const [front, back] = urls;
  useEffect(() => {
    let closed = false;
    const image = new Image();
    async function paint() {
      let cover: HTMLImageElement | undefined;
      for (const url of [front, back]) {
        if (!url) continue;
        image.src = url;
        try {
          await image.decode();
          cover = image;
          break;
        } catch {
          if (closed) return;
        }
      }
      if (!closed) setColors(coverPalette(cover));
    }
    void paint();
    return () => {
      closed = true;
      image.removeAttribute("src");
    };
  }, [front, back]);
  useEffect(() => {
    if (print.current) drawSpine(print.current, details, count, colors);
    if (dialog.current?.open && enlarged.current)
      drawSpine(enlarged.current, details, count, colors);
  }, [colors, details, count]);
  const description = [
    details.artist,
    details.title,
    details.label,
    details.catalogNumber,
    details.releaseYear,
  ]
    .filter(Boolean)
    .join(" · ");
  function enlarge() {
    const from = print.current,
      to = enlarged.current;
    if (!from || !to) return;
    to.width = from.width;
    to.height = from.height;
    to.getContext("2d")?.drawImage(from, 0, 0);
    dialog.current?.showModal();
  }
  return (
    <>
      <button
        type="button"
        aria-haspopup="dialog"
        aria-label={`Enlarge generated spine · ${description}`}
        className="group my-4 block w-full min-w-0 text-left"
        onClick={enlarge}
      >
        <span className="label mb-2 flex items-center justify-between text-muted group-hover:text-focus">
          <span>{editor ? "Automatic spine" : "Spine"}</span>
          <span aria-hidden="true">↗</span>
        </span>
        <canvas
          ref={print}
          width={2048}
          height={144}
          className="block h-auto w-full shadow-sm outline-1 -outline-offset-1 outline-ink/10"
        >
          {description}
        </canvas>
      </button>
      <dialog ref={dialog} aria-label="Album spine" className="max-w-none">
        <div className="relative flex h-[min(55svh,24rem)] w-[min(94vw,80rem)] items-center justify-center bg-paper portrait:h-[94svh] portrait:w-[min(88vw,25rem)]">
          <button
            type="button"
            className="absolute top-1 right-2 z-10 min-h-11 px-3 text-sm hover:text-focus"
            onClick={() => dialog.current?.close()}
          >
            Close ×
          </button>
          <canvas
            ref={enlarged}
            className="h-auto w-[94%] max-w-none shrink-0 shadow-md portrait:w-[78svh] portrait:rotate-90"
          >
            {description}
          </canvas>
        </div>
      </dialog>
    </>
  );
}
