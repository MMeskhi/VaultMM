// Clockwise corners in the original, orientation-corrected image, from top left.
// Normalized coordinates survive preview resizing, reloads and a full-size export.
export type Point = { x: number; y: number };
export type Quad = [Point, Point, Point, Point];
export type Correction = { corners: Quad; ratio: number };
export type Pixels = { data: Uint8ClampedArray; width: number; height: number };

export function validQuad(q: Quad) {
  return q.every((p, i) => {
    const b = q[(i + 1) % 4],
      c = q[(i + 2) % 4];
    return (
      p.x >= 0 &&
      p.x <= 1 &&
      p.y >= 0 &&
      p.y <= 1 &&
      (b.x - p.x) * (c.y - p.y) - (b.y - p.y) * (c.x - p.x) > 0.0001
    );
  });
}

// Project the unit square onto the selected quadrilateral. The denominator
// compensates for perspective, so parallel lines in the print become parallel again.
export function projection([a, b, c, d]: Quad) {
  const x1 = b.x - c.x,
    x2 = d.x - c.x,
    x3 = a.x - b.x + c.x - d.x;
  const y1 = b.y - c.y,
    y2 = d.y - c.y,
    y3 = a.y - b.y + c.y - d.y;
  const det = x1 * y2 - x2 * y1;
  const g = (x3 * y2 - x2 * y3) / det;
  const h = (x1 * y3 - x3 * y1) / det;
  return {
    ax: b.x - a.x + g * b.x,
    bx: d.x - a.x + h * d.x,
    cx: a.x,
    ay: b.y - a.y + g * b.y,
    by: d.y - a.y + h * d.y,
    cy: a.y,
    g,
    h,
  };
}

export function resample(source: Pixels, output: Pixels, corners: Quad) {
  if (!validQuad(corners)) throw new Error("Keep the four corners in order.");
  const m = projection(corners);
  const { width: w, height: h, data } = source;
  let i = 0;
  for (let row = 0; row < output.height; row++) {
    const v = (row + 0.5) / output.height;
    const xBase = m.bx * v + m.cx,
      yBase = m.by * v + m.cy,
      zBase = m.h * v + 1;
    for (let col = 0; col < output.width; col++) {
      const u = (col + 0.5) / output.width;
      const z = 1 / (m.g * u + zBase);
      const x = Math.max(0, Math.min(w - 1, (m.ax * u + xBase) * z * w - 0.5));
      const y = Math.max(0, Math.min(h - 1, (m.ay * u + yBase) * z * h - 0.5));
      const left = Math.floor(x),
        top = Math.floor(y);
      const fx = x - left,
        fy = y - top;
      const tl = (top * w + left) * 4;
      const tr = left < w - 1 ? tl + 4 : tl;
      const step = top < h - 1 ? 4 * w : 0;
      for (let ch = 0; ch < 4; ch++) {
        const l = tl + ch,
          r = tr + ch;
        output.data[i++] =
          (data[l] * (1 - fx) + data[r] * fx) * (1 - fy) +
          (data[l + step] * (1 - fx) + data[r + step] * fx) * fy;
      }
    }
  }
}

export type Original = HTMLImageElement | HTMLCanvasElement;
export function readPixels(source: Original, maxSide: number) {
  const w = "naturalWidth" in source ? source.naturalWidth : source.width;
  const h = "naturalHeight" in source ? source.naturalHeight : source.height;
  const scale = Math.min(1, maxSide / Math.max(w, h));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(w * scale));
  canvas.height = Math.max(1, Math.round(h * scale));
  try {
    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    if (!ctx) throw new Error("Unable to read the photo.");
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(source, 0, 0, canvas.width, canvas.height);
    return ctx.getImageData(0, 0, canvas.width, canvas.height);
  } finally {
    canvas.width = canvas.height = 0;
  }
}

export function rectify(
  source: Original,
  dest: HTMLCanvasElement,
  { corners, ratio }: Correction,
  limit: number,
) {
  const pixels = readPixels(source, Math.ceil(limit * 1.4));
  const span = (a: Point, b: Point) =>
    Math.hypot((a.x - b.x) * pixels.width, (a.y - b.y) * pixels.height);
  const [a, b, c, d] = corners;
  const width = Math.min(
    limit,
    limit * ratio,
    Math.max(span(a, b), span(c, d), span(b, c) * ratio, span(d, a) * ratio),
  );
  dest.width = Math.max(1, Math.round(width));
  dest.height = Math.max(1, Math.round(width / ratio));
  const ctx = dest.getContext("2d");
  if (!ctx) throw new Error("Couldn’t correct this photo.");
  const output = ctx.createImageData(dest.width, dest.height);
  resample(pixels, output, corners);
  ctx.putImageData(output, 0, 0);
}

export function detect(source: Original, ratio: number, review = false) {
  return detectEdges(readPixels(source, 420), ratio, review);
}

type Line = { slope: number; offset: number; votes: number };
type Edge = { x: number; y: number; dx: number; dy: number };

// A small, gradient-directed Hough transform. Each edge votes for lines near
// its own direction. Keep separated peaks so print and glare can compete with
// the actual contour without crowding out all four sides.
function lines(
  edges: Edge[],
  vertical: boolean,
  width: number,
  height: number,
) {
  const length = vertical ? width : height;
  const center = (vertical ? height : width) / 2;
  const bins = Array.from({ length: 73 }, (_, i) => ({
    slope: Math.tan(((i - 36) * Math.PI) / 180),
    votes: new Float32Array(length),
  }));
  for (const edge of edges) {
    const { x, y, dx, dy } = edge;
    const angle = Math.round(
      (Math.atan(vertical ? -dy / dx : -dx / dy) * 180) / Math.PI,
    );
    if (!Number.isFinite(angle)) continue;
    const p = vertical ? x : y;
    const t = (vertical ? y : x) - center;
    for (let i = Math.max(0, angle + 20); i <= Math.min(72, angle + 52); i++) {
      const bin = bins[i];
      const j = Math.round(p - bin.slope * t);
      if (j > 0 && j < length - 1) bin.votes[j]++;
    }
  }
  const peaks: Line[] = [];
  for (const { slope, votes } of bins) {
    for (let j = 3; j < length - 3; j++) {
      const score = votes[j] + 0.5 * (votes[j - 1] + votes[j + 1]);
      if (
        score < center * 0.18 ||
        votes[j] < votes[j - 1] ||
        votes[j] < votes[j + 1]
      )
        continue;
      peaks.push({ slope, offset: j, votes: score });
    }
  }
  peaks.sort((a, b) => b.votes - a.votes);
  const sides: [Line[], Line[]] = [[], []];
  for (const peak of peaks) {
    const side = sides[peak.offset < length / 2 ? 0 : 1];
    if (
      side.length >= 8 ||
      side.some(
        (l) =>
          Math.abs(l.offset - peak.offset) < 7 &&
          Math.abs(l.slope - peak.slope) < 0.13,
      )
    )
      continue;
    side.push(peak);
  }
  return sides;
}

export function detectEdges(
  { data, width: w, height: h }: Pixels,
  ratio: number,
  review = false,
): Quad | undefined {
  if (Math.min(w, h) < 48) return;
  // Find edges can suggest weaker outlines because the user checks the
  // four handles before applying. Automatic correction needs stronger evidence.
  const threshold = review ? 16 : 28;
  const edges: Edge[] = [];
  const strength = new Float32Array(w * h);
  for (let y = 1; y < h - 1; y++) {
    for (let x = 1; x < w - 1; x++) {
      const index = y * w + x;
      let dx = 0,
        dy = 0;
      // Use the strongest color channel so a blue edge on gray still counts.
      for (let i = index * 4; i < index * 4 + 3; i++) {
        const top = i - 4 * w,
          bottom = i + 4 * w;
        const u =
          (data[top + 4] -
            data[top - 4] +
            2 * (data[i + 4] - data[i - 4]) +
            data[bottom + 4] -
            data[bottom - 4]) /
          4;
        const v =
          (data[bottom - 4] -
            data[top - 4] +
            2 * (data[bottom] - data[top]) +
            data[bottom + 4] -
            data[top + 4]) /
          4;
        if (u * u + v * v > dx * dx + dy * dy) {
          dx = u;
          dy = v;
        }
      }
      const mag = Math.hypot(dx, dy);
      if (mag < threshold) continue;
      edges.push({ x, y, dx, dy });
      strength[index] = Math.min(1, mag / (review ? 44 : 72));
    }
  }
  const [left, right] = lines(edges, true, w, h);
  const [top, bottom] = lines(edges, false, w, h);
  function cross(v: Line, u: Line) {
    const x =
      (v.offset + v.slope * (u.offset - h / 2 - (u.slope * w) / 2)) /
      (1 - u.slope * v.slope);
    return { x, y: u.offset + u.slope * (x - w / 2) };
  }
  function support(a: Point, b: Point) {
    let score = 0;
    for (let i = 0; i < 40; i++) {
      const t = (i + 0.5) / 40;
      const x = Math.round(a.x + t * (b.x - a.x)),
        y = Math.round(a.y + t * (b.y - a.y));
      const j = y * w + x;
      const step = Math.abs(a.x - b.x) > Math.abs(a.y - b.y) ? w : 1;
      score += Math.max(
        strength[j],
        strength[j - step],
        strength[j + step],
        0.8 * strength[j - 2 * step],
        0.8 * strength[j + 2 * step],
      );
    }
    return score / 40;
  }
  let best: Quad | undefined;
  let bestScore = review ? 0.58 : 0.68;
  for (const l of left)
    for (const r of right) {
      if (r.offset - l.offset < w * 0.32 || Math.abs(l.slope - r.slope) > 0.58)
        continue;
      for (const t of top)
        for (const b of bottom) {
          if (
            b.offset - t.offset < h * 0.28 ||
            Math.abs(t.slope - b.slope) > 0.58
          )
            continue;
          const points = [cross(l, t), cross(r, t), cross(r, b), cross(l, b)];
          if (
            points.some((p) => p.x < 2 || p.y < 2 || p.x > w - 3 || p.y > h - 3)
          )
            continue;
          const lengths = points.map((p, i) =>
            Math.hypot(
              p.x - points[(i + 1) % 4].x,
              p.y - points[(i + 1) % 4].y,
            ),
          );
          const aspect = (lengths[0] + lengths[2]) / (lengths[1] + lengths[3]);
          const mismatch = Math.abs(Math.log(aspect / ratio));
          if (
            mismatch > 0.38 ||
            Math.min(...lengths) < Math.max(...lengths) * 0.48
          )
            continue;
          const area =
            ((r.offset - l.offset) * (b.offset - t.offset)) / (w * h);
          if (area < 0.11 || area > 0.96) continue;
          const scores = points.map((p, i) => support(p, points[(i + 1) % 4]));
          const weakest = Math.min(...scores);
          if (weakest < 0.42) continue;
          const skew = Math.abs(l.slope + r.slope + t.slope + b.slope) / 4;
          const score =
            (scores.reduce((s, n) => s + n, 0) / 4) * 0.75 +
            weakest * 0.25 +
            0.16 * area -
            0.4 * mismatch -
            0.32 * skew;
          if (score > bestScore) {
            const q = points.map((p) => ({
              x: (p.x + 0.5) / w,
              y: (p.y + 0.5) / h,
            })) as Quad;
            if (validQuad(q)) {
              bestScore = score;
              best = q;
            }
          }
        }
    }
  return best;
}
