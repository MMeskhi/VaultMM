"use client";

import Image from "next/image";
import {
  type Ref,
  useImperativeHandle,
  useMemo,
  useRef,
  useState,
} from "react";
import { Button } from "@/components/ui/button";
import { type Photo, textureUrl } from "./artwork";

export type ReaderHandle = { open: (role?: string) => void };

type ReaderProps = {
  artwork: Photo[];
  title: string;
  ref: Ref<ReaderHandle>;
};

export function Reader({ artwork, title, ref }: ReaderProps) {
  const dialog = useRef<HTMLDialogElement>(null);
  const swipe = useRef<{ x: number; y: number } | null>(null);
  const [index, setIndex] = useState<number | null>(null);
  const { booklet, photos } = useMemo(() => {
    const booklet = artwork.filter((photo) => photo.role === "Booklet");
    const photos = [
      ...artwork.filter((photo) => photo.role === "Front"),
      ...artwork.filter(
        (photo) => photo.role !== "Front" && photo.role !== "Booklet",
      ),
      ...booklet,
    ];
    return { booklet, photos };
  }, [artwork]);
  const photo = index === null ? undefined : photos[index];
  const label =
    photo?.role === "Booklet"
      ? `Booklet · Page ${booklet.indexOf(photo) + 1} of ${booklet.length}`
      : photo?.role;

  useImperativeHandle(ref, () => ({
    open(role) {
      if (!photos.length) return;
      setIndex(
        Math.max(
          0,
          photos.findIndex((item) => item.role === role),
        ),
      );
      dialog.current?.showModal();
    },
  }));

  function move(step: number) {
    setIndex((i) =>
      i === null ? i : Math.min(photos.length - 1, Math.max(0, i + step)),
    );
  }

  return (
    <dialog
      ref={dialog}
      aria-label={`${title} artwork`}
      className="w-[min(96vw,64rem)] max-w-none max-h-[96svh] bg-paper p-4 sm:px-7"
      onClose={() => setIndex(null)}
      onKeyDown={(event) => {
        if (event.key !== "ArrowRight" && event.key !== "ArrowLeft") return;
        event.preventDefault();
        move(event.key === "ArrowRight" ? 1 : -1);
      }}
    >
      <div className="mb-3 flex items-center justify-between gap-3">
        <span className="label" aria-live="polite" aria-atomic="true">
          {label}
        </span>
        <Button variant="text" onClick={() => dialog.current?.close()}>
          Close{" "}
          <span className="text-xl" aria-hidden="true">
            ×
          </span>
        </Button>
      </div>
      {photo && index !== null && (
        <>
          <a
            href={photo.preview ?? `/artwork/${photo.id}`}
            className="relative block h-[min(72svh,92svh-9rem)] touch-pan-y touch-pinch-zoom cursor-zoom-in bg-ink/5"
            target="_blank"
            rel="noreferrer"
            aria-label={`Open ${label} at full size in a new tab`}
            onTouchStart={({ touches }) => {
              swipe.current =
                touches.length === 1
                  ? { x: touches[0].clientX, y: touches[0].clientY }
                  : null;
            }}
            onTouchEnd={({ changedTouches }) => {
              if (!swipe.current) return;
              const dx = changedTouches[0].clientX - swipe.current.x;
              const dy = changedTouches[0].clientY - swipe.current.y;
              swipe.current = null;
              if (Math.abs(dx) > 40 && Math.abs(dx) > Math.abs(dy))
                move(dx < 0 ? 1 : -1);
            }}
          >
            <Image
              key={photo.id}
              fill
              unoptimized
              draggable={false}
              className="object-contain"
              src={textureUrl(photo)}
              alt={`${title} · ${label}`}
            />
          </a>
          {photos.length > 1 && (
            <div className="mt-3 flex items-center justify-between">
              <Button
                variant="text"
                disabled={index === 0}
                onClick={() => move(-1)}
              >
                <span aria-hidden="true">←</span> Previous
              </Button>
              <span className="label text-muted">
                {index + 1} / {photos.length}
              </span>
              <Button
                variant="text"
                disabled={index === photos.length - 1}
                onClick={() => move(1)}
              >
                Next <span aria-hidden="true">→</span>
              </Button>
            </div>
          )}
        </>
      )}
    </dialog>
  );
}
