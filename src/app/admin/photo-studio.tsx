import Image from "next/image";
import { type PointerEvent, useEffect, useRef, useState } from "react";
import type { PhotoFrame } from "@/catalog/photo-frame";
import { Button } from "@/components/ui/button";
import { type Crop, constrain, cropPhoto, MAX_ZOOM, scaleFor } from "./crop";
import { PhotoGuide } from "./photo-guide";
import styles from "./photo-studio.module.css";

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
type Point = { x: number; y: number };
const initial: Crop = { x: 0, y: 0, zoom: 1, rotation: 0 };
const cameraCrop = { ...initial, zoom: 1.15 };

function snapshot(video: HTMLVideoElement) {
  const canvas = document.createElement("canvas");
  canvas.width = video.videoWidth;
  canvas.height = video.videoHeight;
  const ctx = canvas.getContext("2d");
  if (!ctx || !canvas.width) throw new Error("The camera isn’t ready yet.");
  ctx.drawImage(video, 0, 0);
  return new Promise<File>((resolve, reject) =>
    canvas.toBlob(
      (blob) =>
        blob
          ? resolve(new File([blob], "capture.jpg", { type: blob.type }))
          : reject(new Error("Couldn’t capture the photo. Try again.")),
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
  const video = useRef<HTMLVideoElement>(null);
  const photo = useRef<HTMLImageElement>(null);
  const native = useRef<HTMLInputElement>(null);
  const files = useRef<HTMLInputElement>(null);
  const pointers = useRef(new Map<number, Point>());
  const [source, setSource] = useState(file);
  const [deviceCapture, setDeviceCapture] = useState(false);
  const [url, setUrl] = useState("");
  const [size, setSize] = useState<Size>();
  const [bounds, setBounds] = useState({ width: 0, height: 0 });
  const [grid, setGrid] = useState(false);
  const [keepRatio, setKeepRatio] = useState(previous?.keepRatio ?? false);
  const [transform, setCrop] = useState(
    previous?.crop ?? (file ? initial : cameraCrop),
  );
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const camera = !source;
  const quarter = Math.round(transform.rotation / 90) * 90;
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
  // Orientation changes can alter the camera dimensions during a drag.
  const crop = size
    ? constrain(size.width, size.height, ratio, transform)
    : transform;
  const w = Math.min(bounds.width * 0.89, bounds.height * 0.86 * ratio);
  const h = w / ratio;
  const ready = !!size && w > 0;
  const scale = size
    ? w * scaleFor(size.width, size.height, ratio, crop.rotation) * crop.zoom
    : 0;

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
    const element = video.current;
    if (!element) return;
    let disposed = false;
    let stream: MediaStream | undefined;
    function stop() {
      for (const track of stream?.getTracks() ?? []) track.stop();
      element?.pause();
      if (element) element.srcObject = null;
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
    void start();
    return () => {
      disposed = true;
      stop();
    };
  }, [source]);

  function load(next?: File, captured = false) {
    setDeviceCapture(false);
    pointers.current.clear();
    setError("");
    setUrl("");
    setSize(undefined);
    if (!captured) {
      setCrop(next ? initial : cameraCrop);
      setKeepRatio(false);
    }
    setSource(next);
  }
  function adjust(next: Crop) {
    if (size) setCrop(constrain(size.width, size.height, ratio, next));
  }
  function videoReady(element: HTMLVideoElement) {
    if (element.videoWidth && element.videoHeight)
      setSize({ width: element.videoWidth, height: element.videoHeight });
  }
  function drag(e: PointerEvent<HTMLDivElement>) {
    const active = pointers.current;
    const prev = active.get(e.pointerId);
    if (!prev || !ready || busy) return;
    const p = { x: e.clientX, y: e.clientY };
    const other = Array.from(active.entries()).find(
      ([id]) => id !== e.pointerId,
    )?.[1];
    active.set(e.pointerId, p);
    if (!other) {
      adjust({
        ...crop,
        x: crop.x + (p.x - prev.x) / w,
        y: crop.y + (p.y - prev.y) / h,
      });
      return;
    }
    const bounds = e.currentTarget.getBoundingClientRect();
    const zoom = Math.max(
      1,
      Math.min(
        MAX_ZOOM,
        (crop.zoom * Math.hypot(p.x - other.x, p.y - other.y)) /
          Math.max(1, Math.hypot(prev.x - other.x, prev.y - other.y)),
      ),
    );
    const k = zoom / crop.zoom;
    const x = (other.x - bounds.left - bounds.width / 2) / w;
    const y = (other.y - bounds.top - bounds.height / 2) / h;
    adjust({ ...crop, zoom, x: x + (crop.x - x) * k, y: y + (crop.y - y) * k });
  }
  async function confirm() {
    if (!ready || busy) return;
    setBusy(true);
    setError("");
    try {
      if (camera && video.current) load(await snapshot(video.current), true);
      else if (photo.current && source) {
        const result = await cropPhoto(photo.current, frame, crop);
        onUse({ source, file: result, crop, keepRatio });
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "Couldn’t prepare this image.");
    } finally {
      setBusy(false);
    }
  }
  const mediaStyle = {
    width: size ? size.width * scale : 0,
    height: size ? size.height * scale : 0,
    marginLeft: w * crop.x,
    marginTop: h * crop.y,
    transform: `translate(-50%, -50%) rotate(${crop.rotation}deg)`,
  };
  const choose = (next?: File) => {
    if (next) load(next);
  };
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
          adjust({ ...crop, x: crop.x + dx / w, y: crop.y + dy / h });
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
        onPointerDown={(e) => {
          if (!ready || busy || e.button !== 0) return;
          e.currentTarget.setPointerCapture(e.pointerId);
          pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
        }}
        onPointerMove={drag}
        onPointerUp={(e) => pointers.current.delete(e.pointerId)}
        onPointerCancel={(e) => pointers.current.delete(e.pointerId)}
        onLostPointerCapture={(e) => pointers.current.delete(e.pointerId)}
      >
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
                  setCrop({ ...initial, rotation: (quarter + 90) % 360 })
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
                    setCrop({ ...initial, rotation: quarter });
                  }}
                >
                  Original ratio
                </button>
              )}
              <button
                type="button"
                className="min-h-11"
                onClick={() => setCrop(camera ? cameraCrop : initial)}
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
                value={crop.zoom}
                onChange={(e) =>
                  adjust({ ...crop, zoom: e.target.valueAsNumber })
                }
              />
              <span>{crop.zoom.toFixed(2)}×</span>
            </label>
            <label className={styles.slider}>
              Straighten
              <input
                type="range"
                min={-15}
                max={15}
                step=".1"
                value={crop.rotation - quarter}
                onChange={(e) =>
                  adjust({
                    ...crop,
                    rotation: quarter + e.target.valueAsNumber,
                  })
                }
              />
              <span>{(crop.rotation - quarter).toFixed(1)}°</span>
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
              choose(e.target.files?.[0]);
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
