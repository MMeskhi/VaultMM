"use client";

import Image from "next/image";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import cover from "@/assets/platform-1999.webp";
import prints from "@/assets/ritual-prints.webp";
import { shelfEntry } from "./archive-header";
import { ArchiveLink } from "./archive-motion";
import { warmGraphics } from "./player/graphics";
import type { ScenePose } from "./ritual/stage";
import { Dialog } from "./ui/dialog";
import styles from "./volume.module.css";

const sleeveSizes = "(max-width: 767px) 78vw, (max-width: 1600px) 38vw, 600px";

type Stage = NonNullable<
  Awaited<ReturnType<typeof import("./ritual/stage").mount>>
>;
let parked: Stage | undefined;
let lastPose: ScenePose | undefined;

export function Volume({ count }: { count: number }) {
  const [fallback, setFallback] = useState<boolean | undefined>(() =>
    lastPose ? false : undefined,
  );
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
  const viewer = useRef<HTMLDialogElement>(null);
  const host = useRef<HTMLSpanElement>(null);
  const photo = useRef<HTMLImageElement>(null);
  const [stage, setStage] = useState<Stage | null>(null);

  useLayoutEffect(() => {
    const surface = host.current;
    const coverImage = photo.current;
    const dialog = viewer.current;
    if (!surface || !coverImage || !dialog) return;
    const controller = new AbortController();
    const { signal } = controller;
    let current: Stage | undefined;
    function fallback() {
      if (signal.aborted) return;
      current = undefined;
      setStage(null);
      setFallback(true);
      setOpen(false);
      setPlaying(false);
    }
    function attach(scene: Stage) {
      if (!surface || !dialog || !scene.attach(surface, dialog, fallback)) {
        scene.stop();
        return false;
      }
      current = scene;
      const pose = scene.snapshot();
      setOpen(pose.open);
      setPlaying(pose.loaded);
      setHeld(pose.held);
      setLidClosed(Boolean(pose.lidTarget));
      setFallback(false);
      setStage(scene);
      return true;
    }
    function leave() {
      controller.abort();
      if (!current) return;
      lastPose = current.snapshot();
      current.park();
      parked = current;
    }
    // Reattach synchronously before the router captures the incoming frame.
    const cached = parked;
    parked = undefined;
    if (cached && attach(cached)) return leave;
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
        const mounted = await scene.mount(coverImage, sheet, signal, lastPose);
        if (signal.aborted) {
          mounted?.stop();
          return;
        }
        if (!mounted || !attach(mounted)) fallback();
      })
      .catch(fallback);
    return leave;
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
    if (!stage) return;
    setHeld(false);
    setLidClosed(false);
    stage.load(!playing);
    setPlaying(!playing);
  }
  function toggleLid() {
    if (!stage) return;
    stage.closeLid(!lidClosed);
    setLidClosed(!lidClosed);
  }
  function togglePause() {
    stage?.hold(!held);
    setHeld(!held);
  }
  function toggleCase() {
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
    if (!open || !stage) return;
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
  }, [stage, open, playing]);

  return (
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
          <ArchiveLink
            className="mechanism"
            href={shelfEntry}
            prefetch={true}
            loadDisc
          >
            <span>
              Browse <em>collection</em>
            </span>
            <span className={styles.slot} aria-hidden="true" data-browse-disc>
              <i className={styles.token} />
            </span>
            <span className={styles.tab}>
              <svg
                data-browse-arrow
                aria-hidden="true"
                width="42"
                height="32"
                viewBox="0 0 42 32"
                fill="currentColor"
              >
                <path d="M0 12.5h3v7H0zm5 0h4v7H5z" />
                <path d="M11 12.5h17L18 2h9l15 14-15 14h-9l10-10.5H11z" />
              </svg>
            </span>
          </ArchiveLink>
        </div>
      </div>
      <div
        className={styles.scene}
        data-ready={Boolean(stage)}
        data-fallback={fallback}
      >
        <button
          type="button"
          data-player={playing || undefined}
          title={
            playing
              ? "Press the knob to play or pause. Drag to seek."
              : undefined
          }
          onKeyDown={(event) => {
            if (!playing) return;
            if (event.key === "ArrowRight" || event.key === "ArrowLeft") {
              event.preventDefault();
              stage?.seek(event.key === "ArrowRight" ? 5 : -5);
            }
          }}
          onPointerDown={(event) => {
            drag.current = null;
            if (!playing || !event.isPrimary || event.button !== 0) return;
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
            if (!playing || !stage) return;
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
        {inspecting && (
          <div className={styles.transport}>
            {playing && (
              <>
                <span className="label" role="status">
                  {held ? "Paused" : "Silent demo"}
                </span>
                <button type="button" className="mechanism" onClick={toggleLid}>
                  {lidClosed ? "Open lid" : "Close lid"}
                </button>
              </>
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
  );
}
