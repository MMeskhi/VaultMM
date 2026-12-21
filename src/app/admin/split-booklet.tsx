import Image from "next/image";
import { type PointerEvent, useEffect, useRef, useState } from "react";
import { splitBounds } from "@/catalog/booklet";
import { Button } from "@/components/ui/button";
import { cropPhoto } from "./crop";
import type { FramedPhoto } from "./photo-studio";

async function splitScan(image: HTMLImageElement, percent: number) {
  const height = image.naturalHeight;
  const bounds = splitBounds(image.naturalWidth, percent);
  const canvas = document.createElement("canvas");
  const crop = { x: 0, y: 0, zoom: 1, rotation: 0, allowFit: true };
  async function half({
    x,
    width,
  }: (typeof bounds)[number]): Promise<FramedPhoto> {
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext("2d");
    if (!context) throw Error("Couldn’t prepare the pages.");
    context.drawImage(image, x, 0, width, height, 0, 0, width, height);
    const file = await cropPhoto(
      canvas,
      { width, height, shape: "rectangle", guide: "" },
      crop,
    );
    return { file, source: file, crop, keepRatio: true };
  }
  return [await half(bounds[0]), await half(bounds[1])] as const;
}

export function SplitBooklet({
  src,
  page,
  cancel,
  apply,
}: {
  src: string;
  page: number;
  cancel: () => void;
  apply: (halves: readonly [FramedPhoto, FramedPhoto]) => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const image = useRef<HTMLImageElement>(null);
  const [ratio, setRatio] = useState(0);
  const [percent, setPercent] = useState(50);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => {
    const element = dialog.current;
    element?.showModal();
    return () => element?.close();
  }, []);
  function drag(e: PointerEvent<HTMLDivElement>) {
    if (busy || !e.currentTarget.hasPointerCapture(e.pointerId)) return;
    const { left, width } = e.currentTarget.getBoundingClientRect();
    setPercent(
      Math.max(
        10,
        Math.min(90, Math.round(((e.clientX - left) * 1000) / width) / 10),
      ),
    );
  }
  async function confirm() {
    if (!image.current || !ratio || busy) return;
    setBusy(true);
    setError("");
    try {
      apply(await splitScan(image.current, percent));
    } catch (e) {
      setError(
        e instanceof Error ? e.message : "Couldn’t split this scan. Try again.",
      );
      setBusy(false);
    }
  }
  return (
    <dialog
      ref={dialog}
      aria-labelledby="split-title"
      className="m-auto max-h-[94dvh] w-[min(94vw,44rem)] overflow-auto bg-paper p-5 text-ink shadow-2xl backdrop:bg-black/65 sm:p-7"
      onCancel={(e) => {
        e.preventDefault();
        if (!busy) cancel();
      }}
    >
      <p className="label">Booklet · Page {page}</p>
      <h2 id="split-title" className="mt-2 font-display text-3xl">
        Split into two pages
      </h2>
      <p className="mt-2 mb-4 text-sm text-muted">
        Drag the line to the fold. The left page comes first. You can reorder
        both pages afterward.
      </p>
      <div
        className="relative mx-auto touch-none select-none cursor-col-resize bg-ink/5"
        style={
          ratio
            ? { width: `min(100%, ${ratio * 48}dvh)`, aspectRatio: ratio }
            : { height: "20dvh" }
        }
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId);
          drag(e);
        }}
        onPointerMove={drag}
      >
        <Image
          ref={image}
          src={src}
          unoptimized
          fill
          draggable={false}
          className="pointer-events-none object-contain"
          alt={`Booklet scan for page ${page}`}
          onLoad={(e) =>
            setRatio(
              e.currentTarget.naturalWidth / e.currentTarget.naturalHeight,
            )
          }
          onError={() =>
            setError("Couldn’t load this scan. Close and try again.")
          }
        />
        {ratio > 0 && (
          <div
            aria-hidden="true"
            className="absolute inset-y-0 w-0.5 -translate-x-1/2 bg-white shadow-[0_0_0_1px_#0009]"
            style={{ left: `${percent}%` }}
          >
            <span className="absolute top-1/2 left-1/2 grid size-8 -translate-1/2 place-items-center rounded-full bg-ink text-lg text-paper shadow">
              ↔
            </span>
          </div>
        )}
      </div>
      <div className="mt-3 flex items-center justify-between text-sm">
        <label htmlFor="booklet-fold">Fold position · {percent}%</label>
        <Button variant="text" disabled={busy} onClick={() => setPercent(50)}>
          Center
        </Button>
      </div>
      <input
        id="booklet-fold"
        className="block h-9 w-full accent-ink"
        type="range"
        min="10"
        max="90"
        step="0.1"
        value={percent}
        disabled={busy || !ratio}
        onChange={(e) => setPercent(e.target.valueAsNumber)}
      />
      {error && (
        <p role="alert" className="text-sm text-focus">
          {error}
        </p>
      )}
      <div className="mt-4 flex items-center justify-between gap-2 border-t border-rule pt-4">
        <Button variant="text" disabled={busy} onClick={cancel}>
          Cancel
        </Button>
        <Button disabled={busy || !ratio} onClick={confirm}>
          {busy ? "Splitting…" : "Split into two"}
        </Button>
      </div>
    </dialog>
  );
}
