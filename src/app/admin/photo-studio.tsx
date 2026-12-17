import Image from "next/image";
import { useEffect, useRef, useState } from "react";
import type { PhotoFrame } from "@/catalog/photo-frame";
import { Button } from "@/components/ui/button";
import { type Crop, cropPhoto, MAX_ZOOM } from "./crop";
import { PhotoGuide } from "./photo-guide";
import styles from "./photo-studio.module.css";
import { usePhotoCrop } from "./use-photo-crop";

export type FramedPhoto = {
  file: File;
  source: File;
  crop: Crop;
  keepRatio: boolean;
};
type Props = {
  frame: PhotoFrame;
  role: string;
  packaging: string;
  file?: File;
  previous?: FramedPhoto;
  page?: string;
  more: boolean;
  onUse: (photo: FramedPhoto) => void;
  onCancel: () => void;
};
type Size = { width: number; height: number };
const initial: Crop = { x: 0, y: 0, zoom: 1, rotation: 0 };
const cameraCrop = { ...initial, zoom: 1.15 };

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
  page,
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
  const start = previous?.crop ?? (file ? initial : cameraCrop);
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
  const w = Math.min(bounds.width * 0.89, bounds.height * 0.86 * ratio);
  const ready = !!size && w > 0;
  const controls = usePhotoCrop(start, size, w, ratio, quarter);
  const { crop, adjust, video, photo, still } = controls;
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
    function stop() {
      if (!stream) return;
      for (const track of stream.getTracks()) {
        track.removeEventListener("ended", unavailable);
        track.stop();
      }
      if (element?.srcObject === stream) {
        element.pause();
        element.srcObject = null;
      }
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
        stream = await navigator.mediaDevices.getUserMedia({
          audio: false,
          video: {
            facingMode: { ideal: "environment" },
            width: { ideal: 3840 },
            height: { ideal: 2160 },
          },
        });
        if (disposed) return stop();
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
      stop();
    };
  }, [camera, source, video]);

  function reset(next: Crop) {
    setQuarter(next.rotation);
    adjust(next);
  }
  function load(next?: File) {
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
  async function confirm() {
    if (!ready || busy) return;
    setBusy(true);
    setError("");
    try {
      if (camera && video.current && still.current) {
        const canvas = still.current;
        setCapture(snapshot(video.current, canvas));
        setSize({ width: canvas.width, height: canvas.height });
        return;
      }
      const pixels = photo.current ?? still.current;
      const selection = crop.current;
      const original = source ?? (await capture);
      if (!pixels || !original)
        throw new Error("Couldn’t capture the photo. Try again.");
      const result = await cropPhoto(pixels, frame, selection);
      onUse({ source: original, file: result, crop: selection, keepRatio });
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
        if (!ready || busy) return;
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
        if (!busy) onCancel();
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
        <Button variant="text" onClick={onCancel} disabled={busy}>
          Cancel
        </Button>
      </header>
      <p className="px-5 pb-4 text-sm">{frame.guide}</p>
      <div
        className={styles.stage}
        ref={stage}
        onPointerDown={ready && !busy ? controls.begin : undefined}
        onPointerMove={ready && !busy ? controls.drag : undefined}
        onPointerUp={controls.end}
        onPointerCancel={controls.end}
        onLostPointerCapture={controls.end}
      >
        {!source && (
          <canvas
            ref={still}
            hidden={camera}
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
                setSize({ width: img.naturalWidth, height: img.naturalHeight });
              }}
              onError={() =>
                setError(
                  "This image can’t be opened. Try a JPEG, PNG or WebP photo.",
                )
              }
            />
          )
        )}
        {w > 0 && <PhotoGuide frame={frame} width={w} grid={grid} />}
        {ready && (
          <span className="pointer-events-none absolute bottom-1 text-xs text-paper sm:hidden">
            {camera
              ? "Keep the camera parallel to the artwork"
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
      <div className="px-5 pb-4">
        {ready && (
          <fieldset disabled={busy} className="min-w-0">
            <div className="flex flex-wrap gap-x-4 items-center justify-between border-b border-rule text-sm">
              <span className="text-muted text-xs max-sm:hidden">
                Drag to position
              </span>
              <button
                type="button"
                className="min-h-11"
                onClick={() =>
                  reset({ ...initial, rotation: (quarter + 90) % 360 })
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
              {role === "Booklet" && !camera && (
                <button
                  type="button"
                  className="min-h-11 aria-pressed:underline"
                  aria-pressed={keepRatio}
                  onClick={() => {
                    setKeepRatio(!keepRatio);
                    reset({ ...initial, rotation: quarter });
                  }}
                >
                  Original ratio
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
                step=".01"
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
          {!file && !camera ? (
            <Button
              variant="text"
              onClick={() => (deviceCapture ? native.current?.click() : load())}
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
    </dialog>
  );
}
