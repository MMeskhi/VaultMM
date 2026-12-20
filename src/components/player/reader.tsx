"use client";

import Image from "next/image";
import {
  type Ref,
  useImperativeHandle,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { type Photo, textureUrl } from "./artwork";
import styles from "./reader.module.css";

export type ReaderHandle = { open: (roleOrId?: string) => void };
type Album = { artwork: Photo[]; title: string; artist: string };

const icons = {
  close: "M6 6l12 12M18 6 6 18",
  previous: "M20 12H4m7-7-7 7 7 7",
  next: "M4 12h16m-7-7 7 7-7 7",
};

function ReaderIcon({ name }: { name: keyof typeof icons }) {
  return (
    <svg
      aria-hidden="true"
      width="22"
      height="22"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d={icons[name]} />
    </svg>
  );
}

function ordered(artwork: Photo[]) {
  const rank = (photo: Photo) =>
    photo.role === "Front" ? 0 : photo.role === "Booklet" ? 2 : 1;
  let page = 0;
  return [...artwork]
    .sort((a, b) => rank(a) - rank(b))
    .map((photo) => ({
      ...photo,
      label: photo.role === "Booklet" ? `Booklet · ${++page}` : photo.role,
    }));
}

export function ArtworkGrid(album: Album) {
  const reader = useRef<ReaderHandle>(null);
  if (!album.artwork.length) return null;
  return (
    <>
      <div className="mt-5 grid grid-cols-3 gap-4 sm:grid-cols-4">
        {ordered(album.artwork).map((photo) => (
          <button
            type="button"
            key={photo.id}
            aria-haspopup="dialog"
            className="group flex flex-col items-start text-left text-muted hover:text-focus"
            onClick={() => reader.current?.open(photo.id)}
          >
            <Image
              unoptimized
              src={textureUrl(photo)}
              width={180}
              height={180}
              alt=""
              className="mb-1 aspect-square w-full cursor-zoom-in bg-ink/5 object-contain motion-safe:transition-transform group-hover:-translate-y-1"
            />
            <span className="label">{photo.label}</span>
          </button>
        ))}
      </div>
      <Reader {...album} ref={reader} />
    </>
  );
}

function Print({
  photo,
  title,
  zoom,
  toggle,
  move,
}: {
  photo: Photo;
  title: string;
  zoom: boolean;
  toggle: () => void;
  move: (step: number) => void;
}) {
  const frame = useRef<HTMLDivElement>(null);
  const drag = useRef<{
    x: number;
    y: number;
    left: number;
    top: number;
  } | null>(null);
  const dragged = useRef(false);
  const focus = useRef({ x: 0.5, y: 0.5 });
  const swipe = useRef<{ x: number; y: number } | null>(null);
  const [failed, setFailed] = useState(false);
  useLayoutEffect(() => {
    const el = frame.current;
    if (!el || !zoom) return;
    el.scrollLeft = focus.current.x * el.scrollWidth - el.clientWidth / 2;
    el.scrollTop = focus.current.y * el.scrollHeight - el.clientHeight / 2;
    focus.current = { x: 0.5, y: 0.5 };
  }, [zoom]);

  return (
    <div className={styles.mount}>
      <Image
        unoptimized
        fill
        alt=""
        className={styles.wash}
        src={textureUrl(photo)}
      />
      <div ref={frame} className={styles.frame} data-zoom={zoom}>
        <button
          type="button"
          className={styles.print}
          onPointerDown={(e) => {
            dragged.current = false;
            const el = frame.current;
            if (!zoom || !el || e.pointerType !== "mouse" || e.button !== 0)
              return;
            e.currentTarget.setPointerCapture(e.pointerId);
            drag.current = {
              x: e.clientX,
              y: e.clientY,
              left: el.scrollLeft,
              top: el.scrollTop,
            };
          }}
          onLostPointerCapture={() => {
            drag.current = null;
          }}
          onPointerMove={(e) => {
            const start = drag.current;
            const el = frame.current;
            if (!start || !el) return;
            const dx = e.clientX - start.x;
            const dy = e.clientY - start.y;
            if (!dragged.current && Math.hypot(dx, dy) < 4) return;
            dragged.current = true;
            el.scrollTo(start.left - dx, start.top - dy);
          }}
          aria-label={zoom ? "Fit image" : "Zoom into image"}
          onClick={(e) => {
            if (dragged.current && e.detail) return;
            if (!zoom && e.detail) {
              const rect = e.currentTarget.getBoundingClientRect();
              focus.current = {
                x: (e.clientX - rect.left) / rect.width,
                y: (e.clientY - rect.top) / rect.height,
              };
            }
            toggle();
          }}
          onTouchStart={({ touches }) => {
            swipe.current =
              !zoom && touches.length === 1
                ? { x: touches[0].clientX, y: touches[0].clientY }
                : null;
          }}
          onTouchCancel={() => {
            swipe.current = null;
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
            fill
            unoptimized
            loading="eager"
            draggable={false}
            className={styles.image}
            src={
              failed
                ? textureUrl(photo)
                : (photo.preview ?? `/artwork/${photo.id}`)
            }
            alt={title}
            onError={() => setFailed(true)}
          />
        </button>
      </div>
    </div>
  );
}

export function Reader({
  artwork,
  title,
  artist,
  ref,
}: Album & { ref: Ref<ReaderHandle> }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [index, setIndex] = useState<number | null>(null);
  const [zoom, setZoom] = useState(false);
  const photos = ordered(artwork);
  const photo = index === null ? undefined : photos[index];
  useImperativeHandle(ref, () => ({
    open(target) {
      if (!photos.length) return;
      setIndex(
        Math.max(
          0,
          photos.findIndex(
            (item) => item.id === target || item.role === target,
          ),
        ),
      );
      setZoom(false);
      dialog.current?.showModal();
    },
  }));
  function move(step: number) {
    if (index === null || !photos[index + step]) return;
    setZoom(false);
    setIndex(index + step);
  }
  const toggle = () => setZoom((z) => !z);
  return (
    <dialog
      ref={dialog}
      aria-label={`${title} artwork`}
      className={styles.reader}
      onClose={() => setIndex(null)}
      onClick={(e) => {
        if (e.target === e.currentTarget) dialog.current?.close();
      }}
      onKeyDown={(e) => {
        if (e.key !== "ArrowRight" && e.key !== "ArrowLeft") return;
        e.preventDefault();
        move(e.key === "ArrowRight" ? 1 : -1);
      }}
    >
      <div className={styles.sheet}>
        <header className="flex items-center gap-3 sm:gap-5">
          <div className="min-w-0 flex-1">
            <p className="label truncate text-muted">{artist}</p>
            <h2 className="truncate font-display text-2xl tracking-tight sm:text-3xl">
              {title}
            </h2>
          </div>
          <button
            type="button"
            className="label min-h-11 hover:text-focus"
            onClick={toggle}
            aria-pressed={zoom}
          >
            {zoom ? "− Fit" : "+ Zoom"}
          </button>
          <button
            type="button"
            aria-label="Close"
            className={styles.close}
            onClick={() => dialog.current?.close()}
          >
            <ReaderIcon name="close" />
          </button>
        </header>
        {photo && index !== null && (
          <>
            <Print
              key={photo.id}
              photo={photo}
              title={`${title} · ${photo.label}`}
              zoom={zoom}
              toggle={toggle}
              move={move}
            />
            <footer className="flex items-center gap-2 sm:gap-3">
              <div
                className="flex min-w-0 flex-1 items-center gap-3 sm:gap-5"
                aria-live="polite"
                aria-atomic="true"
              >
                <span className="label shrink-0 text-focus">
                  {String(index + 1).padStart(2, "0")} /{" "}
                  {String(photos.length).padStart(2, "0")}
                </span>
                <span className="truncate font-display text-xl italic sm:text-2xl">
                  {photo.label}
                </span>
              </div>
              {photos.length > 1 && (
                <>
                  <button
                    type="button"
                    aria-label="Previous"
                    className={styles.arrow}
                    disabled={index === 0}
                    onClick={() => move(-1)}
                  >
                    <ReaderIcon name="previous" />
                  </button>
                  <button
                    type="button"
                    aria-label="Next"
                    className={styles.arrow}
                    disabled={index === photos.length - 1}
                    onClick={() => move(1)}
                  >
                    <ReaderIcon name="next" />
                  </button>
                </>
              )}
            </footer>
          </>
        )}
      </div>
    </dialog>
  );
}
