import type { PhotoFrame } from "../../catalog/photo-frame";

export const MAX_ZOOM = 12;
export type Crop = {
  // Source centre relative to the frame centre, measured in frame widths and heights.
  x: number;
  y: number;
  zoom: number;
  rotation: number;
  // The studio can show the entire image with margins. Older crops and
  // the standalone scanner retain the edge-to-edge constraint by default.
  allowFit?: boolean;
};

// Work in frame widths. Project the full frame onto the image's rotated axes.
function projection(ratio: number, degrees: number) {
  const angle = (degrees * Math.PI) / 180;
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  return {
    c,
    s,
    across: Math.abs(c) + Math.abs(s) / ratio,
    down: Math.abs(s) + Math.abs(c) / ratio,
  };
}

export function scaleFor(
  width: number,
  height: number,
  ratio: number,
  rotation: number,
) {
  const { across, down } = projection(ratio, rotation);
  return Math.max(across / width, down / height);
}

export function fitZoom(
  width: number,
  height: number,
  ratio: number,
  rotation: number,
) {
  const { c, s } = projection(ratio, rotation);
  const across = Math.abs(c) * width + Math.abs(s) * height;
  const down = Math.abs(s) * width + Math.abs(c) * height;
  return Math.min(
    1,
    1 /
      (Math.max(across, down * ratio) *
        scaleFor(width, height, ratio, rotation)),
  );
}

export function constrain(
  width: number,
  height: number,
  ratio: number,
  crop: Crop,
): Crop {
  const { rotation, x, y } = crop;
  const minimum = crop.allowFit ? fitZoom(width, height, ratio, rotation) : 1;
  const zoom = Math.max(minimum, Math.min(crop.zoom, MAX_ZOOM));
  const { across, down, c, s } = projection(ratio, rotation);
  const scale = Math.max(across / width, down / height) * zoom;
  function bound(value: number, spare: number) {
    const limit = Math.max(0, spare / 2);
    return Math.max(-limit, Math.min(value, limit));
  }
  // Clamp in image space, then return to screen axes. This keeps all four
  // corners inside the photo even when straightening a very narrow spine.
  const u = bound(c * x + (s * y) / ratio, width * scale - across);
  const v = bound(-s * x + (c * y) / ratio, height * scale - down);
  return {
    ...crop,
    x: c * u - s * v,
    y: (s * u + c * v) * ratio,
    zoom,
    rotation,
  };
}

// Both the SVG guide and the exported canvas use these millimetre coordinates.
export function framePath(frame: PhotoFrame): string {
  const { width: w, height: h, shape, notch } = frame;
  if (shape === "disc") {
    function ring(r: number, sweep: number) {
      const arc = `a ${r} ${r} 0 0 ${sweep}`;
      return `M ${w / 2 - r} ${h / 2} ${arc} ${r * 2} 0 ${arc} ${-r * 2} 0 Z`;
    }
    return `${ring(w / 2, 1)} ${ring(7.5, 0)}`;
  }
  const arc = "a 13 13 0 0 0";
  const top = shape === "pocket" ? `H ${w / 2 - 13} ${arc} 26 0` : "";
  const right = notch === "right" ? `V ${h / 2 - 13} ${arc} 0 26` : "";
  const left = notch === "left" ? `V ${h / 2 + 13} ${arc} 0 -26` : "";
  return `M 0 0 ${top} H ${w} ${right} V ${h} H 0 ${left} Z`;
}

function encode(canvas: HTMLCanvasElement, type: string, quality: number) {
  return new Promise<Blob>((resolve, reject) =>
    canvas.toBlob(
      (blob) => {
        if (blob) resolve(blob);
        else
          reject(
            new Error("Couldn’t prepare this photo. Try a smaller image."),
          );
      },
      type,
      quality,
    ),
  );
}

export async function cropPhoto(
  source: HTMLImageElement | HTMLVideoElement | HTMLCanvasElement,
  frame: PhotoFrame,
  crop: Crop,
): Promise<File> {
  const width =
    "videoWidth" in source
      ? source.videoWidth
      : "naturalWidth" in source
        ? source.naturalWidth
        : source.width;
  const height =
    "videoHeight" in source
      ? source.videoHeight
      : "naturalHeight" in source
        ? source.naturalHeight
        : source.height;
  if (!width || !height)
    throw new Error("Wait for the photo to load and try again.");
  const ratio = frame.width / frame.height;
  const { x, y, zoom, rotation } = constrain(width, height, ratio, crop);
  const scale = scaleFor(width, height, ratio, rotation) * zoom;
  const extent = Math.min(1 / scale, 2400, 2400 * ratio);
  const output = document.createElement("canvas");
  output.width = Math.max(1, Math.round(extent));
  output.height = Math.max(1, Math.round(extent / ratio));
  const ctx = output.getContext("2d");
  if (!ctx) throw new Error("Couldn’t prepare the photo.");
  ctx.imageSmoothingQuality = "high";
  ctx.scale(output.width / frame.width, output.height / frame.height);
  const alpha =
    frame.shape === "disc" || frame.shape === "pocket" || Boolean(frame.notch);
  if (alpha) ctx.clip(new Path2D(framePath(frame)), "evenodd");
  if (!alpha || zoom < 1) {
    ctx.fillStyle = "white";
    ctx.fillRect(0, 0, frame.width, frame.height);
  }
  ctx.translate((x + 0.5) * frame.width, (y + 0.5) * frame.height);
  ctx.rotate((rotation * Math.PI) / 180);
  ctx.scale(scale * frame.width, scale * frame.width);
  ctx.drawImage(source, -width / 2, -height / 2, width, height);

  const type = alpha ? "image/webp" : "image/jpeg";
  let photo = await encode(output, type, 0.94);
  if (photo.size > 4_000_000 && photo.type !== "image/png")
    photo = await encode(output, type, 0.84);
  // Some browsers fall back to lossless PNG for WebP. Resize the captured
  // frame, not a fresh camera frame, without losing its transparent cutouts.
  if (photo.size > 4_000_000) {
    const small = document.createElement("canvas");
    const factor = Math.min(1, 960 / Math.max(output.width, output.height));
    small.width = Math.max(1, Math.round(output.width * factor));
    small.height = Math.max(1, Math.round(output.height * factor));
    const smaller = small.getContext("2d");
    if (!smaller) throw new Error("Couldn’t resize the photo.");
    smaller.imageSmoothingQuality = "high";
    smaller.drawImage(output, 0, 0, small.width, small.height);
    photo = await encode(small, type, 0.94);
  }
  const ext = photo.type === "image/jpeg" ? "jpg" : photo.type.slice(6);
  return new File([photo], `photo.${ext}`, { type: photo.type });
}
