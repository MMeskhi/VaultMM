"use client";

import Image from "next/image";
import {
  type Ref,
  useImperativeHandle,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { bookletPages, pageRange } from "@/catalog/booklet";
import { type Photo, textureUrl } from "./artwork";
import { BookletPages } from "./booklet";
import styles from "./reader.module.css";

export type ReaderHandle = {
  open: (roleOrId?: string, origin?: DOMRect) => void;
};
type Album = {
  jewelInsert?: boolean;
  artwork: Photo[];
  title: string;
  artist: string;
};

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
  returnBook,
  jewelInsert,
}: Album & { ref: Ref<ReaderHandle>; returnBook?: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const origin = useRef<DOMRect | undefined>(undefined);
  const opening = useRef(false);
  const closing = useRef(false);
  const [index, setIndex] = useState<number | null>(null);
  const [zoom, setZoom] = useState(false);
  const [book, setBook] = useState(false);
  const [spread, setSpread] = useState(false);
  const [from, setFrom] = useState<number | null>(null);
  const queued = useRef(0);
  const fast = useRef(false);
  function clearTurn() {
    queued.current = 0;
    fast.current = false;
    setFrom(null);
  }
  // Keep a quick second tap from replacing the scans halfway through a turn.
  function speedUp() {
    const binding = dialog.current?.querySelector(`.${styles.binding}`);
    for (const animation of binding?.getAnimations({ subtree: true }) ?? [])
      animation.updatePlaybackRate(2.4);
  }
  useLayoutEffect(() => {
    if (fast.current && from !== null) speedUp();
  });
  const gallery = useMemo(() => ordered(artwork), [artwork]);
  const pages = useMemo(
    () => bookletPages(gallery, jewelInsert),
    [gallery, jewelInsert],
  );
  const photos = book ? pages : gallery;
  const { start, end } = pageRange(
    index ?? 0,
    photos.length,
    book && spread && !zoom,
  );
  function changeView() {
    setZoom(false);
    clearTurn();
    setSpread(!spread);
  }
  const photo = index === null ? undefined : photos[index];
  // Switching between a spread and a detail unmounts the focused page.
  // Keep keyboard navigation inside the modal after that transition.
  useLayoutEffect(() => {
    const el = dialog.current;
    if (el?.open && !el.contains(document.activeElement))
      el.focus({ preventScroll: true });
  });
  function transition(leaving: boolean) {
    const el = dialog.current;
    if (
      !el?.open ||
      !book ||
      matchMedia("(prefers-reduced-motion: reduce)").matches
    )
      return;
    const rect = origin.current;
    const target =
      el.querySelector<HTMLElement>(
        start === end ? `.${styles.binding} > button` : `.${styles.binding}`,
      ) ?? el;
    const box = target.getBoundingClientRect();
    const dx = rect ? rect.left + rect.width / 2 - box.left - box.width / 2 : 0;
    const dy = rect ? rect.top + rect.height / 2 - box.top - box.height / 2 : 8;
    const scale = rect
      ? Math.min(1.1, Math.max(0.72, rect.width / box.width))
      : 0.97;
    const edge = {
      opacity: 0,
      transform: `translate3d(${dx}px,${dy}px,0) scale(${scale})`,
    };
    const settled = { opacity: 1, transform: "none" };
    return el.animate(leaving ? [settled, edge] : [edge, settled], {
      fill: leaving ? "forwards" : "none",
      duration: leaving ? 145 : 190,
      easing: leaving ? "ease-in" : "cubic-bezier(.2,.7,.25,1)",
    });
  }
  useLayoutEffect(() => {
    if (opening.current && book) {
      opening.current = false;
      transition(false);
    }
  });
  function close() {
    if (closing.current) return;
    const el = dialog.current;
    const motion = transition(true);
    if (!motion) {
      el?.close();
      return;
    }
    closing.current = true;
    if (el) el.dataset.leaving = "true";
    const done = () => {
      el?.close();
      motion.cancel();
    };
    motion.finished.then(done, done);
  }
  useImperativeHandle(ref, () => ({
    open(target, rect) {
      if (!gallery.length) return;
      const reading = pages.some(
        (p) => target === "Booklet" || (p.role !== "Front" && p.id === target),
      );
      origin.current = rect;
      opening.current = reading;
      closing.current = false;
      setBook(reading);
      clearTurn();
      setSpread(
        reading && pages.length > 2 && matchMedia("(min-width: 700px)").matches,
      );
      setIndex(
        Math.max(
          0,
          target === "Booklet"
            ? 0
            : (reading ? pages : gallery).findIndex(
                (item) => item.id === target || item.role === target,
              ),
        ),
      );
      setZoom(false);
      if (dialog.current) {
        dialog.current.dataset.book = String(reading);
        dialog.current.showModal();
      }
    },
  }));
  function advance(step: number) {
    const next = step > 0 ? end + 1 : start - 1;
    if (index === null || !photos[next]) return clearTurn();
    setFrom(
      book && !zoom && !matchMedia("(prefers-reduced-motion: reduce)").matches
        ? start
        : null,
    );
    if (!book) setZoom(false);
    setIndex(next);
  }
  function move(step: number) {
    if (from !== null && book && !zoom) {
      queued.current += step;
      fast.current = true;
      speedUp();
      return;
    }
    advance(step);
  }
  function landed() {
    const step = Math.sign(queued.current);
    if (!step) return clearTurn();
    queued.current -= step;
    advance(step);
  }
  const toggle = () => {
    clearTurn();
    setZoom((z) => !z);
  };
  return (
    <dialog
      ref={dialog}
      aria-label={`${title} ${book ? "booklet" : "artwork"}`}
      className={styles.reader}
      onCancel={(e) => {
        if (book) {
          e.preventDefault();
          close();
        }
      }}
      onClose={() => {
        if (dialog.current) delete dialog.current.dataset.leaving;
        if (book) returnBook?.();
        setIndex(null);
        setBook(false);
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) close();
      }}
      onKeyDown={(e) => {
        if (e.target instanceof HTMLInputElement) return;
        if (e.key !== "ArrowRight" && e.key !== "ArrowLeft") return;
        e.preventDefault();
        move(e.key === "ArrowRight" ? 1 : -1);
      }}
    >
      <div className={styles.sheet} data-book={book}>
        <header className="flex items-center gap-3 sm:gap-5">
          <div className="min-w-0 flex-1">
            <p className="label truncate text-muted">
              {book ? "Booklet · " : ""}
              {artist}
            </p>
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
            aria-label={book && returnBook ? "Return booklet" : "Close"}
            title={book && returnBook ? "Return booklet" : "Close"}
            className={styles.close}
            onClick={close}
          >
            <ReaderIcon name="close" />
          </button>
        </header>
        {photo && index !== null && (
          <>
            {book && !zoom ? (
              <BookletPages
                pages={pages}
                start={start}
                end={end}
                spread={spread}
                from={from}
                finish={landed}
                move={move}
                zoom={(i) => {
                  setIndex(i);
                  toggle();
                }}
              />
            ) : (
              <Print
                key={photo.id}
                photo={photo}
                title={`${title} · ${photo.label}`}
                zoom={zoom}
                toggle={toggle}
                move={move}
              />
            )}
            <footer className="flex items-center gap-2 sm:gap-3">
              <div
                className="flex min-w-0 flex-1 items-center gap-3 sm:gap-5"
                aria-live="polite"
                aria-atomic="true"
              >
                <span className="label shrink-0 text-focus">
                  {String(book && !zoom ? start + 1 : index + 1).padStart(
                    2,
                    "0",
                  )}
                  {book && !zoom && end !== start
                    ? `–${String(end + 1).padStart(2, "0")}`
                    : ""}{" "}
                  / {String(photos.length).padStart(2, "0")}
                </span>
                {book ? (
                  photos.length > 1 && (
                    <button
                      type="button"
                      className={styles.switch}
                      onClick={changeView}
                      aria-label={
                        spread ? "Show single pages" : "Show two-page spreads"
                      }
                    >
                      <svg
                        width="20"
                        height="16"
                        viewBox="0 0 20 16"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="1.4"
                        aria-hidden="true"
                      >
                        <rect
                          x={spread ? 4 : 1}
                          y="1"
                          width={spread ? 12 : 18}
                          height="14"
                          rx="1"
                        />
                        {!spread && <path d="M10 1v14" />}
                      </svg>
                      {spread ? "Single" : "Spread"}
                    </button>
                  )
                ) : (
                  <span className="truncate font-display text-xl italic sm:text-2xl">
                    {photo.label}
                  </span>
                )}
              </div>
              {photos.length > 1 && (
                <>
                  <button
                    type="button"
                    aria-label="Previous"
                    className={styles.arrow}
                    disabled={start === 0}
                    onClick={() => move(-1)}
                  >
                    <ReaderIcon name="previous" />
                  </button>
                  <button
                    type="button"
                    aria-label="Next"
                    className={styles.arrow}
                    disabled={end === photos.length - 1}
                    onClick={() => move(1)}
                  >
                    <ReaderIcon name="next" />
                  </button>
                </>
              )}
            </footer>
          </>
        )}
        {book && photo && (
          <div className={styles.bookbar}>
            {pages.length > 1 && (
              <input
                type="range"
                min={1}
                max={pages.length}
                value={(index ?? 0) + 1}
                aria-label="Go to page"
                onChange={(e) => {
                  setZoom(false);
                  clearTurn();
                  setIndex(Number(e.target.value) - 1);
                }}
              />
            )}
            <button
              type="button"
              className="ml-auto min-h-11 text-sm font-medium hover:text-focus"
              onClick={close}
            >
              {returnBook ? "Return booklet" : "Close booklet"} ↩
            </button>
          </div>
        )}
      </div>
    </dialog>
  );
}
