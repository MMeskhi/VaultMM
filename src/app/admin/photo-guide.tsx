import type { PhotoFrame } from "@/catalog/photo-frame";
import { framePath } from "./crop";

// The saved mask and the visible boundary use the same path in millimetres.
export function PhotoGuide({
  frame,
  width,
  grid = false,
  small = false,
}: {
  frame: PhotoFrame;
  width?: number;
  grid?: boolean;
  small?: boolean;
}) {
  const { width: w, height: h, shape } = frame;
  const path = framePath(frame);
  const live = width !== undefined;
  const radius = Math.min(w * 0.07, h * 0.32);
  const corners = [
    `M0 ${radius}V0H${radius}`,
    `M${w - radius} 0H${w}V${radius}`,
    `M0 ${h - radius}V${h}H${radius}`,
    `M${w - radius} ${h}H${w}V${h - radius}`,
  ];
  return (
    <svg
      aria-hidden="true"
      viewBox={`0 0 ${w} ${h}`}
      width={width ?? (small ? 36 : 60)}
      height={live ? (width * h) / w : small ? 40 : 48}
      className={
        live
          ? "pointer-events-none absolute top-1/2 left-1/2 -translate-1/2 overflow-visible"
          : small
            ? "mx-auto mb-1 overflow-visible"
            : "mx-auto mb-3 overflow-visible text-focus"
      }
      fill="none"
    >
      {live && (
        <path
          d={`M-4000 -4000H4000V4000H-4000Z ${path}`}
          fill="#0c0c0b"
          fillOpacity=".72"
          fillRule="evenodd"
        />
      )}
      {!live && (
        <path
          d={path}
          fill="currentColor"
          fillRule="evenodd"
          fillOpacity=".08"
        />
      )}
      {frame.hubX !== undefined && (
        <g
          stroke={live ? "white" : "currentColor"}
          strokeOpacity=".8"
          fill="none"
        >
          <circle
            cx={frame.hubX}
            cy={h / 2}
            r={60}
            strokeDasharray="4 2"
            vectorEffect="non-scaling-stroke"
          />
          <circle
            cx={frame.hubX}
            cy={h / 2}
            r={7.5}
            vectorEffect="non-scaling-stroke"
          />
        </g>
      )}
      {grid && live && shape === "spine" && (
        <path
          d={`M0 ${h / 2}H${w}`}
          stroke="#ff6840"
          vectorEffect="non-scaling-stroke"
          strokeDasharray="6 3"
        />
      )}
      {grid &&
        live &&
        shape !== "spine" &&
        [1 / 3, 2 / 3].map((t) => {
          const edge = shape === "disc" ? 0.032 : 0;
          return (
            <path
              key={t}
              d={`M${w * t} ${h * edge}V${h * (1 - edge)} M${w * edge} ${h * t}H${w * (1 - edge)}`}
              vectorEffect="non-scaling-stroke"
              stroke="#ffffff88"
              strokeWidth=".85"
            />
          );
        })}
      {live && (
        <path
          d={path}
          stroke="#14141188"
          strokeWidth="3"
          vectorEffect="non-scaling-stroke"
        />
      )}
      <path
        d={path}
        stroke={live ? "#fff" : "currentColor"}
        strokeWidth="1.35"
        vectorEffect="non-scaling-stroke"
      />
      {live && (
        <path
          d={
            shape === "disc"
              ? "M60 -3v7 M60 116v7 M-3 60h7 M116 60h7"
              : corners.join(" ")
          }
          vectorEffect="non-scaling-stroke"
          stroke="#ff6840"
          strokeWidth="3"
        />
      )}
    </svg>
  );
}
