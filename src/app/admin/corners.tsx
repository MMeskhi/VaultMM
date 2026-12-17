import { type PointerEvent, useLayoutEffect, useRef, useState } from "react";
import { type Original, type Point, type Quad, validQuad } from "./perspective";
import styles from "./photo-studio.module.css";

const names = ["Top left", "Top right", "Bottom right", "Bottom left"];

export function CornerEditor({
  source,
  corners,
  change,
}: {
  source: Original;
  corners: Quad;
  change: (corners: Quad) => void;
}) {
  const image = useRef<HTMLCanvasElement>(null);
  const lens = useRef<HTMLCanvasElement>(null);
  const active = useRef<{ id: number; dx: number; dy: number } | null>(null);
  const [dragging, setDragging] = useState<number>();
  const w = "naturalWidth" in source ? source.naturalWidth : source.width;
  const h = "naturalHeight" in source ? source.naturalHeight : source.height;
  useLayoutEffect(() => {
    const canvas = image.current;
    if (!canvas) return;
    const scale = Math.min(1, 1200 / Math.max(w, h));
    canvas.width = Math.max(1, Math.round(w * scale));
    canvas.height = Math.max(1, Math.round(h * scale));
    canvas
      .getContext("2d")
      ?.drawImage(source, 0, 0, canvas.width, canvas.height);
  }, [source, w, h]);

  useLayoutEffect(() => {
    const glass = lens.current;
    if (!glass || dragging === undefined) return;
    const ctx = glass.getContext("2d");
    if (!ctx) return;
    const p = corners[dragging];
    const side = Math.max(w, h) * 0.085;
    ctx.fillStyle = "#292925";
    ctx.fillRect(0, 0, 180, 180);
    ctx.drawImage(
      source,
      p.x * w - side / 2,
      p.y * h - side / 2,
      side,
      side,
      0,
      0,
      180,
      180,
    );
    ctx.fillStyle = "#ff633a";
    ctx.fillRect(89, 0, 2, 180);
    ctx.fillRect(0, 89, 180, 2);
  }, [source, corners, dragging, w, h]);

  function move(index: number, p: Point) {
    const clamp = (value: number) => Math.min(1, Math.max(0, value));
    const next: Quad = [...corners];
    next[index] = { x: clamp(p.x), y: clamp(p.y) };
    if (validQuad(next)) change(next);
  }
  function position(e: PointerEvent) {
    const box = image.current?.getBoundingClientRect();
    if (box)
      return {
        x: (e.clientX - box.left) / box.width,
        y: (e.clientY - box.top) / box.height,
      };
  }
  function end(e: PointerEvent) {
    if (active.current?.id !== e.pointerId) return;
    active.current = null;
    setDragging(undefined);
  }
  return (
    <div className={styles.corners}>
      <div
        className={styles.original}
        style={{
          aspectRatio: w / h,
          width: `min(100cqw, ${(100 * w) / h}cqh)`,
        }}
      >
        <canvas ref={image} aria-label="Original photo" />
        <svg aria-hidden="true" viewBox="0 0 1 1" preserveAspectRatio="none">
          <path
            d={`M0 0H1V1H0Z M${corners.map((p) => `${p.x} ${p.y}`).join("L")}Z`}
            fillRule="evenodd"
            fill="#0009"
          />
          <polygon
            points={corners.map((p) => `${p.x},${p.y}`).join(" ")}
            fill="none"
            stroke="#ff6539"
            strokeWidth={2}
            vectorEffect="non-scaling-stroke"
          />
        </svg>
        {corners.map((p, i) => (
          <button
            key={names[i]}
            type="button"
            className={styles.handle}
            style={{ left: `${p.x * 100}%`, top: `${p.y * 100}%` }}
            aria-label={`${names[i]} corner`}
            onPointerDown={(e) => {
              const pos = position(e);
              if (!pos || active.current || e.button !== 0) return;
              e.currentTarget.setPointerCapture(e.pointerId);
              active.current = {
                id: e.pointerId,
                dx: p.x - pos.x,
                dy: p.y - pos.y,
              };
              setDragging(i);
            }}
            onPointerMove={(e) => {
              const start = active.current;
              if (!start || start.id !== e.pointerId) return;
              const pos = position(e);
              if (pos) move(i, { x: pos.x + start.dx, y: pos.y + start.dy });
            }}
            onPointerCancel={end}
            onPointerUp={end}
            onLostPointerCapture={end}
            onKeyDown={(e) => {
              if (!e.key.startsWith("Arrow")) return;
              e.preventDefault();
              e.stopPropagation();
              const step = e.shiftKey ? 0.015 : 0.002;
              move(i, {
                x:
                  p.x +
                  step *
                    (e.key === "ArrowRight"
                      ? 1
                      : e.key === "ArrowLeft"
                        ? -1
                        : 0),
                y:
                  p.y +
                  step *
                    (e.key === "ArrowDown" ? 1 : e.key === "ArrowUp" ? -1 : 0),
              });
            }}
          />
        ))}
      </div>
      {dragging !== undefined && (
        <canvas
          ref={lens}
          aria-label="Magnified corner"
          width={180}
          height={180}
          className={styles.lens}
          style={corners[dragging].x > 0.5 ? { left: 8 } : { right: 8 }}
        />
      )}
    </div>
  );
}
