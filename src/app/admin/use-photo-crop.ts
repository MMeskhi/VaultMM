import { type PointerEvent, useCallback, useLayoutEffect, useRef } from "react";
import { type Crop, constrain, MAX_ZOOM, scaleFor } from "./crop";

type Point = { x: number; y: number };
type Size = { width: number; height: number };
type StageEvent = PointerEvent<HTMLDivElement>;

function syncSlider(
  input: HTMLInputElement | null,
  label: HTMLSpanElement | null,
  value: string,
  unit: string,
) {
  // A pinch can have much higher precision than the range input's step.
  if (input && input.valueAsNumber !== Number(value)) input.value = value;
  if (label && label.textContent !== value + unit)
    label.textContent = value + unit;
}

// Keep the latest crop available to export synchronously. Only paint the
// preview once per frame, even when several pointer samples arrive together.
export function usePhotoCrop(
  start: Crop,
  size: Size | undefined,
  width: number,
  ratio: number,
  quarter: number,
) {
  const photo = useRef<HTMLImageElement>(null);
  const video = useRef<HTMLVideoElement>(null);
  const still = useRef<HTMLCanvasElement>(null);
  const zoom = useRef<HTMLInputElement>(null);
  const angle = useRef<HTMLInputElement>(null);
  const zoomLabel = useRef<HTMLSpanElement>(null);
  const angleLabel = useRef<HTMLSpanElement>(null);
  const crop = useRef(start);
  const frame = useRef<number | null>(null);
  const pointers = useRef(new Map<number, Point>());
  const center = useRef({ x: 0, y: 0 });
  const height = width / ratio;

  const paint = useCallback(() => {
    frame.current = null;
    const media = photo.current ?? video.current ?? still.current;
    if (!media || !size || !width) return;
    const { x, y, zoom: factor, rotation } = crop.current;
    const scale =
      size.width * scaleFor(size.width, size.height, ratio, rotation) * factor;
    media.style.transform = `translate3d(${x * width}px, ${y * height}px, 0) translate(-50%, -50%) rotate(${rotation}deg) scale(${scale})`;
    syncSlider(zoom.current, zoomLabel.current, factor.toFixed(2), "×");
    syncSlider(
      angle.current,
      angleLabel.current,
      (rotation - quarter).toFixed(1),
      "°",
    );
  }, [size, width, height, ratio, quarter]);

  useLayoutEffect(() => {
    // Source, orientation or frame changes can invalidate both crop and touch coordinates.
    pointers.current.clear();
    if (size)
      crop.current = constrain(size.width, size.height, ratio, crop.current);
    paint();
    return () => {
      if (frame.current !== null) cancelAnimationFrame(frame.current);
    };
  }, [size, ratio, paint]);

  function adjust(next: Crop) {
    const previous = crop.current;
    const result = size
      ? constrain(size.width, size.height, ratio, next)
      : next;
    if (
      previous.x === result.x &&
      previous.y === result.y &&
      previous.zoom === result.zoom &&
      previous.rotation === result.rotation
    )
      return;
    crop.current = result;
    if (frame.current === null) frame.current = requestAnimationFrame(paint);
  }

  function pan(dx: number, dy: number) {
    const c = crop.current;
    adjust({ ...c, x: c.x + dx / width, y: c.y + dy / height });
  }

  function begin(e: StageEvent) {
    const active = pointers.current;
    if (e.button !== 0 || active.size >= 2) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    if (active.size === 1) {
      const rect = e.currentTarget.getBoundingClientRect();
      center.current = {
        x: rect.left + rect.width / 2,
        y: rect.top + rect.height / 2,
      };
    }
    active.set(e.pointerId, { x: e.clientX, y: e.clientY });
  }

  function drag(e: StageEvent) {
    const active = pointers.current;
    const point = active.get(e.pointerId);
    if (!point) return;
    const { x: oldX, y: oldY } = point;
    point.x = e.clientX;
    point.y = e.clientY;
    if (active.size === 1) return pan(point.x - oldX, point.y - oldY);

    // Anchor the zoom to the stationary finger.
    const [first, second] = active.values();
    const other = first === point ? second : first;
    const c = crop.current;
    const distance = Math.hypot(point.x - other.x, point.y - other.y);
    const before = Math.max(1, Math.hypot(oldX - other.x, oldY - other.y));
    const zoom = Math.max(1, Math.min(MAX_ZOOM, (c.zoom * distance) / before));
    const k = zoom / c.zoom;
    const x = (other.x - center.current.x) / width;
    const y = (other.y - center.current.y) / height;
    adjust({ ...c, zoom, x: x + (c.x - x) * k, y: y + (c.y - y) * k });
  }

  function end(e: StageEvent) {
    pointers.current.delete(e.pointerId);
  }

  return {
    crop,
    adjust,
    pan,
    begin,
    drag,
    end,
    video,
    photo,
    still,
    zoom,
    angle,
    zoomLabel,
    angleLabel,
  };
}
