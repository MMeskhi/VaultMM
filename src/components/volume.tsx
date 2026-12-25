"use client";

import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import cover from "@/assets/platform-1999.webp";
import prints from "@/assets/ritual-prints.webp";
import { returningVolume } from "./ritual/return";
import { Dialog } from "./ui/dialog";
import styles from "./volume.module.css";

const shelfEntry = "/collection?view=shelf";
const sleeveSizes = "(max-width: 767px) 78vw, (max-width: 1600px) 38vw, 600px";

export function Volume({ count }: { count: number }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [reduced, setReduced] = useState(false);
  const [held, setHeld] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const viewer = useRef<HTMLDialogElement>(null);
  const host = useRef<HTMLSpanElement>(null);
  const photo = useRef<HTMLImageElement>(null);
  const [stage, setStage] = useState<ReturnType<
    typeof import("./ritual/stage").mount
  > | null>(null);
  const [paused, setPaused] = useState(false);

  useEffect(() => {
    const surface = host.current;
    const coverImage = photo.current;
    const dialog = viewer.current;
    if (!surface || !coverImage || !dialog) return;
    let cancelled = false;
    let stop: (() => void) | undefined;
    const sheet = new window.Image();
    sheet.src = prints.src;
    // Keep the printed cover and both actions usable throughout loading.
    Promise.all([
      import("./ritual/stage"),
      coverImage.decode(),
      sheet.decode(),
      document.fonts.ready,
    ])
      .then(([scene]) => {
        if (cancelled) return;
        const mounted = scene.mount(surface, coverImage, sheet, dialog, () => {
          if (cancelled) return;
          setStage(null);
          setLeaving(false);
          setOpen(false);
          setPlaying(false);
        });
        if (!mounted) returningVolume()?.end();
        stop = mounted?.stop;
        setStage(mounted);
      })
      .catch(() => {
        if (!cancelled) {
          returningVolume()?.end();
          setStage(null);
        }
      });
    return () => {
      cancelled = true;
      stop?.();
    };
  }, []);
  useEffect(() => {
    const preference = window.matchMedia("(prefers-reduced-motion: reduce)");
    const update = () => setReduced(preference.matches);
    update();
    preference.addEventListener("change", update);
    return () => preference.removeEventListener("change", update);
  }, []);
  const inspecting = Boolean(stage && open);
  function togglePlayer() {
    if (leaving || !stage) return;
    setHeld(false);
    stage.load(!playing);
    setPlaying(!playing);
  }
  function togglePause() {
    if (playing && !paused) {
      stage?.hold(!held);
      setHeld(!held);
      return;
    }
    stage?.pause(!paused);
    setPaused(!paused);
  }
  function toggleCase() {
    if (leaving) return;
    if (!stage) {
      viewer.current?.showModal();
      return;
    }
    setPlaying(false);
    setHeld(false);
    stage.inspect(!open);
    setOpen(!open);
  }
  useEffect(() => {
    if (!open || leaving || !stage) return;
    function close(event: KeyboardEvent) {
      if (event.key !== "Escape") return;
      if (playing) {
        stage?.load(false);
        setHeld(false);
        setPlaying(false);
        return;
      }
      stage?.inspect(false);
      setOpen(false);
    }
    window.addEventListener("keydown", close);
    return () => window.removeEventListener("keydown", close);
  }, [stage, open, leaving, playing]);

  return (
    <>
      <div className={styles.intro}>
        <p className="folio">
          <b>Vol. 01</b> Compact discs
        </p>
        <h1 aria-label="Analog Archive">
          Analog
          <br />
          <em>Archive</em>
          <span className="text-signal">.</span>
        </h1>
      </div>
      <div className={styles.actions}>
        <p>
          A personal collection of{" "}
          <strong>
            {count} {count === 1 ? "CD" : "CDs"}
          </strong>
          .
        </p>
        <div>
          <Link
            className="mechanism"
            href={shelfEntry}
            aria-busy={leaving}
            onNavigate={(event) => {
              if (leaving) {
                event.preventDefault();
                return;
              }
              if (!stage?.browse(() => router.push(shelfEntry))) return;
              event.preventDefault();
              setLeaving(true);
              router.prefetch(shelfEntry);
            }}
          >
            Browse collection
            <svg
              aria-hidden="true"
              width="24"
              height="16"
              viewBox="0 0 24 16"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.5"
            >
              <path d="M0 8h22m-7-7 7 7-7 7" />
            </svg>
          </Link>
          <button
            type="button"
            onClick={toggleCase}
            aria-disabled={leaving}
            aria-haspopup={stage ? undefined : "dialog"}
            aria-expanded={stage ? open : undefined}
          >
            <svg
              aria-hidden="true"
              width="20"
              height="20"
              viewBox="0 0 20 20"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.4"
            >
              <circle cx="10" cy="10" r="8.6" />
              <circle cx="10" cy="10" r="2.1" />
              <path d="m5 10a5 5 0 0 1 5-5" />
            </svg>
            {inspecting ? "Close case" : "Open case"}
          </button>
        </div>
      </div>
      <div className={styles.scene} data-ready={Boolean(stage)}>
        <button
          type="button"
          onClick={(event) => {
            if (!playing) toggleCase();
            else if (reduced || stage?.ejectAt(event.clientX, event.clientY))
              togglePlayer();
            else togglePause();
          }}
          aria-disabled={leaving}
          aria-haspopup={stage ? undefined : "dialog"}
          aria-expanded={stage && !playing ? open : undefined}
          aria-label={
            playing && reduced
              ? "Return disc to case"
              : playing
                ? paused || held
                  ? "Resume the CD player"
                  : "Pause the CD player"
                : inspecting
                  ? "Close the Volume 01 jewel case"
                  : "Open the Volume 01 jewel case"
          }
          className={styles.object}
        >
          <span className={styles.cover}>
            <Image
              ref={photo}
              src={cover}
              alt="A lone figure facing a passing train at dusk"
              sizes={sleeveSizes}
              preload
            />
            <span className={styles.imprint} aria-hidden="true">
              Analog <em>Archive</em>
              <small>1999</small>
            </span>
            <span className={styles.obi} aria-hidden="true">
              <span className="mark" />
              <b>VaultMM</b>
              <span className={styles.vertical}>Compact Disc Archive</span>
              <strong>01</strong>
              <small>VMM-CD-001</small>
              <i className="barcode" />
            </span>
          </span>
          <span ref={host} aria-hidden="true" />
        </button>
        {inspecting && !leaving && (
          <div className={styles.transport}>
            {playing && (
              <span className="label" role="status">
                Silent demo
              </span>
            )}
            <button type="button" className="mechanism" onClick={togglePlayer}>
              <svg
                aria-hidden="true"
                width="16"
                height="16"
                viewBox="0 0 16 16"
                fill="currentColor"
              >
                <path
                  d={playing ? "M1 10l7-8 7 8zM1 12h14v2H1z" : "M3 2v12l10-6z"}
                />
              </svg>
              {playing ? "Eject disc" : "Load player"}
            </button>
          </div>
        )}
        {stage && !leaving && (
          <button
            className={styles.motion}
            type="button"
            aria-label={
              playing
                ? paused || held
                  ? "Resume disc"
                  : "Pause disc"
                : paused
                  ? "Resume motion"
                  : "Pause motion"
            }
            onClick={togglePause}
          >
            <svg
              width="16"
              height="16"
              viewBox="0 0 16 16"
              aria-hidden="true"
              fill="currentColor"
            >
              <path
                d={
                  paused || (playing && held)
                    ? "M4 2L14 8 4 14Z"
                    : "M4 2h3v12H4zM9 2h3v12H9z"
                }
              />
            </svg>
          </button>
        )}
      </div>
      <Dialog
        ref={viewer}
        label="Volume 01 • Open jewel case"
        closeLabel="Close case"
      >
        <div className={styles.spread}>
          <div className={styles.booklet}>
            <Image
              src={cover}
              alt=""
              sizes={sleeveSizes}
              loading="eager"
              className={styles.inlay}
            />
            <span className="label">VMM-CD-001 / 1999</span>
            <span className={`font-display italic ${styles.inlayTitle}`}>
              Analog Archive
            </span>
            <span className="label">
              {count} {count === 1 ? "CD" : "CDs"}
            </span>
          </div>
          <div className={styles.tray}>
            <div className={styles.disc}>
              <span>VaultMM</span>
              <span>01</span>
            </div>
          </div>
        </div>
      </Dialog>
    </>
  );
}
