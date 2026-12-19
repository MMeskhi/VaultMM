import Image from "next/image";
import { type RefObject, useEffect, useRef, useState } from "react";
import type { PhotoFrame } from "@/catalog/photo-frame";
import { Button } from "@/components/ui/button";
import { framingHint, qualityHints } from "./capture";
import { CornerEditor } from "./corners";
import { type Crop, cropPhoto, fitZoom, MAX_ZOOM, scaleFor } from "./crop";
import {
  type Correction,
  detect,
  type Original,
  type Quad,
  readPixels,
  rectify,
} from "./perspective";
import { PhotoGuide } from "./photo-guide";
import styles from "./photo-studio.module.css";
import { usePhotoCrop } from "./use-photo-crop";

export type FramedPhoto = {
  file: File;
  source: File;
  crop: Crop;
  keepRatio: boolean;
  correction?: Correction;
};
type Props = {
  frame: PhotoFrame;
  role: string;
  packaging: string;
  file?: File;
  previous?: FramedPhoto;
  archive?: boolean;
  sharedCamera?: RefObject<MediaStream | null>;
  onSkip?: () => void;
  page?: string;
  more: boolean;
  onUse: (photo: FramedPhoto) => void;
  onCancel: () => void;
};
type Size = { width: number; height: number };
const initial: Crop = { x: 0, y: 0, zoom: 1, rotation: 0, allowFit: true };
const cameraCrop = { ...initial, allowFit: false };

function snapshot(video: HTMLVideoElement, canvas: HTMLCanvasElement) {
  canvas.width = video.videoWidth;
  canvas.height = video.videoHeight;
  const ctx = canvas.getContext("2d");
  if (!ctx || !canvas.width) throw new Error("The camera isn’t ready yet.");
  ctx.drawImage(video, 0, 0);
  // Review and crop the original pixels while the source file for future
  // edits encodes in the background.
  return new Promise<File | null>((resolve) =>
    canvas.toBlob(
      (blob) =>
        blob
          ? resolve(new File([blob], "capture.jpg", { type: blob.type }))
          : resolve(null),
      "image/jpeg",
      0.97,
    ),
  );
}

export function PhotoStudio({
  frame: target,
  role,
  packaging,
  file,
  previous,
  archive,
  page,
  sharedCamera,
  onSkip,
  more,
  onUse,
  onCancel,
}: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  const native = useRef<HTMLInputElement>(null);
  const files = useRef<HTMLInputElement>(null);
  const [source, setSource] = useState(file);
  const [capture, setCapture] = useState<Promise<File | null>>();
  const [deviceCapture, setDeviceCapture] = useState(false);
  const [url, setUrl] = useState("");
  const [size, setSize] = useState<Size>();
  const [bounds, setBounds] = useState({ width: 0, height: 0 });
  const [grid, setGrid] = useState(false);
  const [keepRatio, setKeepRatio] = useState(previous?.keepRatio ?? false);
  const [editing, setEditing] = useState<Quad>();
  const [correction, setCorrection] = useState<Correction>();
  const [hints, setHints] = useState<string[]>([]);
  const [notice, setNotice] = useState("");
  const start = previous
    ? { ...previous.crop, allowFit: true }
    : file
      ? initial
      : cameraCrop;
  const [quarter, setQuarter] = useState(Math.round(start.rotation / 90) * 90);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const camera = !source && !capture;
  const swap = Math.abs(quarter % 180) === 90;
  const frame =
    role === "Booklet" && keepRatio && size
      ? {
          ...target,
          width: 120,
          height:
            120 * (swap ? size.width / size.height : size.height / size.width),
        }
      : target;
  const ratio = frame.width / frame.height;
  const viewWidth = Math.min(bounds.width * 0.89, bounds.height * 0.86 * ratio);
  const w =
    camera && size
      ? Math.min(
          viewWidth,
          Math.min(bounds.width / size.width, bounds.height / size.height) /
            scaleFor(size.width, size.height, ratio, quarter),
        )
      : viewWidth;
  const ready = !!size && w > 0;
  const controls = usePhotoCrop(
    start,
    size,
    w,
    ratio,
    quarter,
    !!correction,
    !!editing,
  );
  const { crop, adjust, video, photo, still, flat } = controls;
  // Zoom, straighten and pan only transform this fixed box.
  const mediaStyle = {
    width: w,
    height: size ? (w * size.height) / size.width : 0,
  };

  useEffect(() => {
    const modal = dialog.current;
    const area = stage.current;
    if (!modal || !area) return;
    modal.showModal();
    const observer = new ResizeObserver(([entry]) =>
      setBounds({
        width: entry.contentRect.width,
        height: entry.contentRect.height,
      }),
    );
    observer.observe(area);
    return () => {
      observer.disconnect();
      modal.close();
    };
  }, []);

  useEffect(() => {
    if (source) {
      const src = URL.createObjectURL(source);
      setUrl(src);
      return () => URL.revokeObjectURL(src);
    }
    if (!camera) return;
    const element = video.current;
    if (!element) return;
    let disposed = false;
    let stream: MediaStream | undefined;
    function stop(keep = false) {
      if (!stream) return;
      for (const track of stream.getTracks()) {
        track.removeEventListener("ended", unavailable);
        if (!keep) track.stop();
      }
      if (element?.srcObject === stream) {
        element.pause();
        element.srcObject = null;
      }
      if (!keep && sharedCamera?.current === stream)
        sharedCamera.current = null;
      stream = undefined;
    }
    function unavailable() {
      if (disposed) return;
      stop();
      setSize(undefined);
      setError(
        "Live camera unavailable. Allow camera access or use your device camera and frame the photo here.",
      );
    }
    async function start() {
      if (!navigator.mediaDevices?.getUserMedia || !element)
        return unavailable();
      try {
        stream = sharedCamera?.current?.active
          ? sharedCamera.current
          : await navigator.mediaDevices.getUserMedia({
              audio: false,
              video: {
                facingMode: { ideal: "environment" },
                width: { ideal: 3840 },
                height: { ideal: 2160 },
              },
            });
        if (disposed) return stop();
        if (sharedCamera) sharedCamera.current = stream;
        element.srcObject = stream;
        stream
          .getVideoTracks()[0]
          ?.addEventListener("ended", unavailable, { once: true });
        await element.play();
      } catch {
        unavailable();
      }
    }
    queueMicrotask(() => {
      if (!disposed) void start();
    });
    return () => {
      disposed = true;
      stop(!!sharedCamera && sharedCamera.current === stream);
    };
  }, [camera, source, video, sharedCamera]);

  function reset(next: Crop) {
    setQuarter(next.rotation);
    adjust(next);
  }
  const raw = useRef<Original | null>(null);
  function rawSize(pixels: Original) {
    return "naturalWidth" in pixels
      ? { width: pixels.naturalWidth, height: pixels.naturalHeight }
      : { width: pixels.width, height: pixels.height };
  }
  function applyCorners(next: Correction, selection: Crop) {
    if (!flat.current || !raw.current) return;
    rectify(raw.current, flat.current, next, 1000);
    setSize(rawSize(flat.current));
    setCorrection(next);
    setEditing(undefined);
    setKeepRatio(false);
    setError("");
    setNotice("");
    crop.current = selection;
  }
  function prepare(pixels: Original, restoring?: FramedPhoto) {
    raw.current = pixels;
    const selection = restoring
      ? { ...restoring.crop, allowFit: true }
      : camera
        ? { ...crop.current, allowFit: true }
        : initial;
    const turn = Math.round(selection.rotation / 90) * 90;
    setQuarter(turn);
    crop.current = selection;
    setSize(rawSize(pixels));
    if (onSkip) {
      try {
        setHints(qualityHints(readPixels(pixels, 320)));
      } catch {
        setHints([]);
      }
    }
    try {
      if (restoring) {
        if (restoring.correction) applyCorners(restoring.correction, selection);
        return;
      }
      if (target.shape !== "rectangle" || (archive && source === file)) return;
      const aspect =
        Math.abs(turn % 180) === 90
          ? target.height / target.width
          : target.width / target.height;
      const corners = detect(pixels, aspect);
      if (corners)
        applyCorners(
          { corners, ratio: aspect },
          { ...initial, rotation: turn },
        );
    } catch {
      setError(
        "Couldn’t straighten this photo. Adjust the corners or use the original.",
      );
    }
  }
  function undoCorrection() {
    if (!raw.current) return;
    setSize(rawSize(raw.current));
    setCorrection(undefined);
    setEditing(undefined);
    setKeepRatio(false);
    setNotice("");
    crop.current = { ...initial, rotation: quarter };
  }
  function editCorners(find = false) {
    const pixels = raw.current;
    if (!pixels) return;
    setNotice("");
    setError("");
    if (find) {
      try {
        const detected = detect(
          pixels,
          swap ? target.height / target.width : target.width / target.height,
          true,
        );
        if (detected) {
          setEditing(detected);
          return;
        }
      } catch {}
      setNotice("No clear outline. Drag each dot onto a corner.");
      return;
    }
    setEditing(
      correction?.corners ?? [
        { x: 0.08, y: 0.08 },
        { x: 0.92, y: 0.08 },
        { x: 0.92, y: 0.92 },
        { x: 0.08, y: 0.92 },
      ],
    );
  }
  function confirmCorners() {
    if (!editing) return;
    try {
      applyCorners(
        {
          corners: editing,
          ratio: swap
            ? target.height / target.width
            : target.width / target.height,
        },
        { ...initial, rotation: quarter },
      );
    } catch {
      setNotice("Couldn’t correct this selection. Try moving the corners.");
    }
  }
  function load(next?: File) {
    raw.current = null;
    setHints([]);
    setEditing(undefined);
    setCorrection(undefined);
    setNotice("");
    // Release the previous camera frame before opening another stream.
    if (still.current) still.current.width = 0;
    setDeviceCapture(false);
    setCapture(undefined);
    setError("");
    setUrl("");
    setSize(undefined);
    reset(next ? initial : cameraCrop);
    setKeepRatio(false);
    setSource(next);
  }
  function videoReady(element: HTMLVideoElement) {
    const { videoWidth: width, videoHeight: height } = element;
    if (width && height)
      setSize((current) =>
        current?.width === width && current.height === height
          ? current
          : { width, height },
      );
  }
  const framing =
    onSkip && !editing && !camera && ready && frame.shape === "rectangle"
      ? framingHint(correction?.corners)
      : "";
  async function confirm() {
    if (!ready || busy) return;
    setBusy(true);
    setError("");
    try {
      if (camera && video.current && still.current) {
        const canvas = still.current;
        setCapture(snapshot(video.current, canvas));
        prepare(canvas);
        return;
      }
      const pixels = raw.current;
      const selection = crop.current;
      const original = source ?? (await capture);
      if (!pixels || !original)
        throw new Error("Couldn’t capture the photo. Try again.");
      let output = pixels;
      if (correction) {
        const canvas = document.createElement("canvas");
        rectify(pixels, canvas, correction, 2400);
        output = canvas;
      }
      try {
        const result = await cropPhoto(output, frame, selection);
        onUse({
          source: original,
          file: result,
          crop: selection,
          keepRatio,
          correction,
        });
      } finally {
        if (output !== pixels && output instanceof HTMLCanvasElement)
          output.width = 0;
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "Couldn’t prepare this image.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <dialog
      ref={dialog}
      className={styles.dialog}
      aria-label={`Frame ${role} photo`}
      onKeyDown={(e) => {
        if (!ready || busy || editing) return;
        if (e.target instanceof HTMLInputElement) {
          if (e.key === "Enter") e.preventDefault();
          return;
        }
        const step = e.shiftKey ? 10 : 1;
        const dx =
          e.key === "ArrowLeft" ? -step : e.key === "ArrowRight" ? step : 0;
        const dy =
          e.key === "ArrowUp" ? -step : e.key === "ArrowDown" ? step : 0;
        if (dx || dy) {
          e.preventDefault();
          controls.pan(dx, dy);
        }
      }}
      onCancel={(e) => {
        e.preventDefault();
        if (editing) setEditing(undefined);
        else if (!busy) onCancel();
      }}
    >
      <header className="flex justify-between items-center gap-3 px-5 pt-4 pb-2">
        <div>
          <p className="label mb-1 text-muted">
            {packaging}
            {page && ` · ${page}`}
          </p>
          <h2 className="font-display leading-none text-3xl">{role}</h2>
        </div>
        <Button
          variant="text"
          onClick={editing ? () => setEditing(undefined) : onCancel}
          disabled={busy}
        >
          {editing || !onSkip
            ? "Cancel"
            : camera
              ? "Finish"
              : "Discard & finish"}
        </Button>
      </header>
      <p className="px-5 pb-3 text-sm">
        {editing
          ? "Drag each dot to a corner of the print. Check the magnifier for fine adjustments."
          : correction
            ? "Perspective corrected. Check the edges and adjust the corners if needed."
            : camera && frame.shape === "rectangle"
              ? "Keep all four corners visible, with a little space around the edges."
              : frame.guide}
      </p>
      {onSkip &&
        !editing &&
        !camera &&
        ready &&
        (hints.length > 0 || framing) && (
          <p role="status" className="px-5 pb-2 text-xs text-focus">
            {hints.join(" ")} {framing}
          </p>
        )}
      <div
        className={styles.stage}
        ref={stage}
        onPointerDown={ready && !busy && !editing ? controls.begin : undefined}
        onPointerMove={ready && !busy && !editing ? controls.drag : undefined}
        onPointerUp={controls.end}
        onPointerCancel={controls.end}
        onLostPointerCapture={controls.end}
      >
        {!source && (
          <canvas
            ref={still}
            hidden={camera || !!correction}
            aria-label={role}
            style={mediaStyle}
          />
        )}
        {camera ? (
          <video
            ref={video}
            autoPlay
            muted
            playsInline
            style={mediaStyle}
            onResize={(e) => videoReady(e.currentTarget)}
            onLoadedData={(e) => videoReady(e.currentTarget)}
          />
        ) : (
          url && (
            <Image
              ref={photo}
              hidden={!!correction}
              unoptimized
              alt={role}
              src={url}
              width={1}
              height={1}
              loading="eager"
              draggable={false}
              style={mediaStyle}
              onLoad={(e) => {
                const img = e.currentTarget;
                prepare(img, source === file ? previous : undefined);
              }}
              onError={() =>
                setError(
                  "This image can’t be opened. Try a JPEG, PNG or WebP photo.",
                )
              }
            />
          )
        )}
        <canvas
          ref={flat}
          hidden={!correction}
          aria-label="Straightened photo"
          style={mediaStyle}
        />
        {editing && raw.current && (
          <CornerEditor
            source={raw.current}
            corners={editing}
            change={setEditing}
          />
        )}
        {ready && !camera && (
          <div
            className={styles.paper}
            style={{
              width: w,
              height: w / ratio,
              borderRadius: frame.shape === "disc" ? "50%" : 0,
            }}
          />
        )}
        {!editing && w > 0 && (
          <PhotoGuide frame={frame} width={w} grid={grid} />
        )}
        {ready && !editing && (
          <span className="pointer-events-none absolute bottom-1 text-xs text-paper sm:hidden">
            {camera
              ? "Keep the whole print in view"
              : "Drag to position · Pinch to zoom"}
          </span>
        )}
        {!size && !error && (
          <p
            role="status"
            className="relative rounded-full bg-ink px-4 py-2 text-sm text-paper"
          >
            {camera ? "Starting camera…" : "Opening photo…"}
          </p>
        )}
      </div>
      {error && (
        <p role="alert" className="px-5 pt-3 text-sm text-focus">
          {error}
        </p>
      )}
      {editing ? (
        <div className="px-5 pb-4">
          <p role="status" className="mt-3 text-sm text-focus">
            {notice}
          </p>
          <div className="flex items-center justify-between gap-2">
            {target.shape === "rectangle" ? (
              <Button variant="text" onClick={() => editCorners(true)}>
                Find edges
              </Button>
            ) : (
              <Button variant="text" onClick={() => editCorners()}>
                Reset corners
              </Button>
            )}
            <Button onClick={confirmCorners}>Apply corners</Button>
          </div>
        </div>
      ) : (
        <div className="px-5 pb-4">
          {ready && (
            <fieldset disabled={busy} className="min-w-0">
              {!camera && frame.shape !== "disc" && (
                <div className={styles.toolbar}>
                  <button
                    type="button"
                    className="text-focus font-medium"
                    onClick={() => editCorners()}
                  >
                    {correction ? "Adjust corners" : "Fix perspective"}
                  </button>
                  {correction ? (
                    <button type="button" onClick={undoCorrection}>
                      Undo correction
                    </button>
                  ) : (
                    <span className="text-xs text-muted">
                      Align four corners
                    </span>
                  )}
                </div>
              )}
              <div className={styles.toolbar}>
                {!camera && size && (
                  <button
                    type="button"
                    onClick={() =>
                      adjust({
                        ...crop.current,
                        x: 0,
                        y: 0,
                        zoom: fitZoom(
                          size.width,
                          size.height,
                          ratio,
                          crop.current.rotation,
                        ),
                        allowFit: true,
                      })
                    }
                  >
                    Fit
                  </button>
                )}
                {!camera && (
                  <button
                    type="button"
                    onClick={() =>
                      adjust({ ...crop.current, x: 0, y: 0, zoom: 1 })
                    }
                  >
                    Fill
                  </button>
                )}
                <button
                  type="button"
                  className="min-h-11"
                  onClick={() =>
                    reset({
                      ...(camera ? cameraCrop : initial),
                      rotation: (quarter + 90) % 360,
                    })
                  }
                >
                  ↻ Rotate
                </button>
                <button
                  type="button"
                  className="min-h-11 aria-pressed:underline"
                  aria-pressed={grid}
                  onClick={() => setGrid(!grid)}
                >
                  Grid
                </button>
                {role === "Booklet" && !camera && !correction && (
                  <button
                    type="button"
                    className="min-h-11 aria-pressed:underline"
                    aria-pressed={keepRatio}
                    onClick={() => {
                      setKeepRatio(!keepRatio);
                      reset({ ...initial, rotation: quarter });
                    }}
                  >
                    Page ratio
                  </button>
                )}
                <button
                  type="button"
                  className="min-h-11"
                  onClick={() => reset(camera ? cameraCrop : initial)}
                >
                  Reset
                </button>
              </div>
              <label className={styles.slider}>
                Zoom
                <input
                  type="range"
                  min={1}
                  max={MAX_ZOOM}
                  step="any"
                  ref={controls.zoom}
                  onChange={(e) =>
                    adjust({ ...crop.current, zoom: e.target.valueAsNumber })
                  }
                />
                <span ref={controls.zoomLabel} />
              </label>
              <label className={styles.slider}>
                Straighten
                <input
                  type="range"
                  min={-15}
                  max={15}
                  step=".1"
                  ref={controls.angle}
                  onChange={(e) =>
                    adjust({
                      ...crop.current,
                      rotation: quarter + e.target.valueAsNumber,
                    })
                  }
                />
                <span ref={controls.angleLabel} />
              </label>
            </fieldset>
          )}
          <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
            <input
              hidden
              type="file"
              accept="image/*"
              ref={files}
              onChange={(e) => {
                const next = e.target.files?.[0];
                if (next) load(next);
                e.target.value = "";
              }}
            />
            <input
              hidden
              type="file"
              ref={native}
              accept="image/*"
              capture="environment"
              onChange={(e) => {
                const next = e.target.files?.[0];
                if (next) {
                  load(next);
                  setDeviceCapture(true);
                }
                e.target.value = "";
              }}
            />
            {onSkip && (
              <Button variant="text" disabled={busy} onClick={onSkip}>
                {camera ? "Skip" : "Skip view"}
              </Button>
            )}
            {!file && !camera ? (
              <Button
                variant="text"
                onClick={() =>
                  deviceCapture ? native.current?.click() : load()
                }
                disabled={busy}
              >
                Retake
              </Button>
            ) : (
              <Button
                variant="text"
                onClick={() => files.current?.click()}
                disabled={busy}
              >
                Choose file
              </Button>
            )}
            {ready ? (
              <Button disabled={busy} onClick={confirm}>
                {busy
                  ? "Preparing…"
                  : camera
                    ? "Capture"
                    : more
                      ? "Use & next"
                      : onSkip
                        ? "Use & review"
                        : "Use photo"}
              </Button>
            ) : (
              camera && (
                <Button onClick={() => native.current?.click()}>
                  Use device camera
                </Button>
              )
            )}
          </div>
        </div>
      )}
    </dialog>
  );
}
