"use client";

import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import cover from "@/assets/platform-1999.webp";
import prints from "@/assets/ritual-prints.webp";
import { ArchiveHeader, shelfEntry } from "./archive-header";
import { warmGraphics } from "./player/graphics";
import { returningVolume } from "./ritual/return";
import { Dialog } from "./ui/dialog";
import styles from "./volume.module.css";

const sleeveSizes = "(max-width: 767px) 78vw, (max-width: 1600px) 38vw, 600px";

export function Volume({ count }: { count: number }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [reduced, setReduced] = useState(false);
  const [lidClosed, setLidClosed] = useState(false);
  const drag = useRef<{
    id: number;
    origin: number;
    last: number;
    moved: boolean;
  } | null>(null);
  const [held, setHeld] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const viewer = useRef<HTMLDialogElement>(null);
  const host = useRef<HTMLSpanElement>(null);
  const photo = useRef<HTMLImageElement>(null);
  const [stage, setStage] =
    useState<Awaited<ReturnType<typeof import("./ritual/stage").mount>>>(null);

  useEffect(() => {
    const surface = host.current;
    const coverImage = photo.current;
    const dialog = viewer.current;
    if (!surface || !coverImage || !dialog) return;
    const controller = new AbortController();
    const { signal } = controller;
    let stop: (() => void) | undefined;
    const sheet = new window.Image();
    sheet.src = prints.src;
    // Start the graphics process while the model code and prints download.
    void warmGraphics();
    Promise.all([
      import("./ritual/stage"),
      coverImage.decode(),
      sheet.decode(),
      document.fonts.ready,
    ])
      .then(async ([scene]) => {
        if (signal.aborted) return;
        const mounted = await scene.mount(
          surface,
          coverImage,
          sheet,
          dialog,
          signal,
          () => {
            if (signal.aborted) return;
            setStage(null);
            setLeaving(false);
            setOpen(false);
            setPlaying(false);
          },
        );
        if (signal.aborted) {
          mounted?.stop();
          return;
        }
        if (!mounted) returningVolume()?.end();
        stop = mounted?.stop;
        setStage(mounted);
      })
      .catch(() => {
        if (!signal.aborted) {
          returningVolume()?.end();
          setStage(null);
        }
      });
    return () => {
      controller.abort();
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
    setLidClosed(false);
    stage.load(!playing);
    setPlaying(!playing);
  }
  function toggleLid() {
    if (!stage || leaving) return;
    stage.closeLid(!lidClosed);
    setLidClosed(!lidClosed);
  }
  function togglePause() {
    if (leaving) return;
    stage?.hold(!held);
    setHeld(!held);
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

  function browse(event: { preventDefault(): void }) {
    if (leaving) {
      event.preventDefault();
      return;
    }
    if (!stage?.browse(() => router.push(shelfEntry))) return;
    event.preventDefault();
    setLeaving(true);
    router.prefetch(shelfEntry);
  }

  return (
    <>
      <ArchiveHeader onBrowse={browse} />
      <main className="opening">
        <span aria-hidden="true" className={styles.edition}>
          01
        </span>
        <div className={styles.intro}>
          <h1 aria-label="Analog Archive">
            Analog
            <br />
            <em>Archive</em>
          </h1>
          <p className={styles.index}>
            Volume 01
            <br />
            Compact discs
            <br />
            VMM-CD-001
          </p>
        </div>
        <div className={styles.actions}>
          <p>
            A personal collection of{" "}
            <strong>
              {count} {count === 1 ? "CD" : "CDs"}
            </strong>
          </p>
          <div>
            <Link
              className="mechanism"
              href={shelfEntry}
              aria-busy={leaving}
              onNavigate={browse}
            >
              <span>
                Browse <em>collection</em>
              </span>
              <i aria-hidden="true" className={styles.token} />
              <svg
                aria-hidden="true"
                width="42"
                height="32"
                viewBox="0 0 42 32"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.5"
              >
                <path d="M1 16h38M25 2l14 14-14 14" />
              </svg>
            </Link>
          </div>
        </div>
        <div className={styles.scene} data-ready={Boolean(stage)}>
          <button
            type="button"
            data-player={playing || undefined}
            title={
              playing
                ? "Press the knob to play or pause. Drag to seek."
                : undefined
            }
            onKeyDown={(event) => {
              if (!playing || leaving) return;
              if (event.key === "ArrowRight" || event.key === "ArrowLeft") {
                event.preventDefault();
                stage?.seek(event.key === "ArrowRight" ? 5 : -5);
              }
            }}
            onPointerDown={(event) => {
              drag.current = null;
              if (!playing || leaving || !event.isPrimary || event.button !== 0)
                return;
              if (stage?.controlAt(event.clientX, event.clientY) !== "knob")
                return;
              const origin = event.clientX - event.clientY;
              drag.current = {
                id: event.pointerId,
                origin,
                last: origin,
                moved: false,
              };
              event.currentTarget.setPointerCapture(event.pointerId);
            }}
            onPointerMove={(event) => {
              if (!playing || leaving || !stage) return;
              const d = drag.current;
              if (d && event.pointerId === d.id && event.buttons) {
                const pos = event.clientX - event.clientY;
                if (!d.moved && Math.abs(pos - d.origin) < 4) return;
                d.moved = true;
                stage.seek((pos - d.last) * 0.5);
                d.last = pos;
                event.currentTarget.style.cursor = "grabbing";
              } else if (event.pointerType === "mouse") {
                const control = stage.controlAt(event.clientX, event.clientY);
                event.currentTarget.style.cursor =
                  control === "knob" ? "grab" : control ? "pointer" : "default";
              }
            }}
            onPointerCancel={() => {
              drag.current = null;
            }}
            onPointerUp={(e) => {
              e.currentTarget.style.removeProperty("cursor");
            }}
            onClick={(event) => {
              if (!playing) toggleCase();
              else if (!event.detail) reduced ? toggleLid() : togglePause();
              else if (!drag.current?.moved) {
                const control = stage?.controlAt(event.clientX, event.clientY);
                if (control === "eject") togglePlayer();
                if (control === "lid") toggleLid();
                if (control === "knob" && !reduced) togglePause();
              }
              drag.current = null;
            }}
            aria-disabled={leaving}
            aria-haspopup={stage ? undefined : "dialog"}
            aria-expanded={stage && !playing ? open : undefined}
            aria-label={
              playing && reduced
                ? lidClosed
                  ? "Open player lid"
                  : "Close player lid"
                : playing
                  ? held
                    ? "Resume the CD player"
                    : "Pause the CD player"
                  : inspecting
                    ? "Close the Volume 01 jewel case"
                    : "Open the Volume 01 jewel case"
            }
            aria-description={
              playing
                ? "Drag the knob or use the left and right arrows to seek."
                : undefined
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
                <>
                  <span className="label" role="status">
                    {held ? "Paused" : "Silent demo"}
                  </span>
                  <button
                    type="button"
                    className="mechanism"
                    onClick={toggleLid}
                  >
                    {lidClosed ? "Open lid" : "Close lid"}
                  </button>
                </>
              )}
              <button
                type="button"
                className="mechanism"
                onClick={togglePlayer}
              >
                <svg
                  aria-hidden="true"
                  width="16"
                  height="16"
                  viewBox="0 0 16 16"
                  fill="currentColor"
                >
                  <path
                    d={
                      playing ? "M1 10l7-8 7 8zM1 12h14v2H1z" : "M3 2v12l10-6z"
                    }
                  />
                </svg>
                {playing ? "Eject disc" : "Load player"}
              </button>
            </div>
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
      </main>
    </>
  );
}
