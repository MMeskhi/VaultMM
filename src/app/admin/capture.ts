import type { Pixels, Quad } from "./perspective";

export function captureQueue(
  roles: string[],
  filled: (role: string) => boolean,
  staged: number,
) {
  return roles
    .filter((role) => role !== "Booklet" && !filled(role))
    .slice(0, Math.max(0, 40 - staged));
}

// A small preview keeps the check cheap on phones. Only flag possible
// problems. Intentional soft focus and white artwork can resemble them.
export function qualityHints({ data, width: w, height: h }: Pixels) {
  const gray = new Uint8Array(w * h);
  for (let i = 0; i < gray.length; i++) {
    gray[i] = (data[4 * i] + 2 * data[4 * i + 1] + data[4 * i + 2]) / 4;
  }
  let detail = 0,
    n = 0,
    white = 0,
    patch = 0;
  const margin = Math.max(2, Math.round(Math.min(w, h) * 0.1));
  for (let y = margin; y < h - margin; y++) {
    for (let x = margin; x < w - margin; x++) {
      const i = y * w + x,
        v = gray[i];
      const lap = 4 * v - gray[i - 1] - gray[i + 1] - gray[i - w] - gray[i + w];
      detail += lap * lap;
      n++;
      if (v < 249) continue;
      white++;
      // Look for a solid clipped highlight rather than isolated bright text.
      if (
        gray[i - 2] > 245 &&
        gray[i + 2] > 245 &&
        gray[i - 2 * w] > 245 &&
        gray[i + 2 * w] > 245
      )
        patch++;
    }
  }
  const hints = [];
  if (n && detail / n < 32) hints.push("Possible blur. Check fine text.");
  if (n && patch / n > 0.009 && white / n < 0.33)
    hints.push("Possible glare. Tilt away from the light.");
  return hints;
}

export function framingHint(corners?: Quad) {
  if (!corners)
    return "No clear outline. Check the edges or use Fix perspective.";
  if (corners.some(({ x, y }) => Math.min(x, y, 1 - x, 1 - y) < 0.015))
    return "Very close to an edge. Check for cut-off corners.";
  const xs = corners.map((p) => p.x),
    ys = corners.map((p) => p.y);
  if (
    (Math.max(...xs) - Math.min(...xs)) * (Math.max(...ys) - Math.min(...ys)) <
    0.18
  )
    return "Small artwork in frame. Move closer for more detail.";
  return "";
}
