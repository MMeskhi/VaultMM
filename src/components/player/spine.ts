import type { AlbumInput } from "@/catalog/album";

export type SpineDetails = Pick<
  AlbumInput,
  "artist" | "title" | "packaging" | "layout"
> & {
  label?: string;
  catalogNumber?: string;
  releaseYear?: string;
};

export function spineDetails(
  album: Pick<
    AlbumInput,
    | "artist"
    | "title"
    | "packaging"
    | "layout"
    | "label"
    | "catalogNumber"
    | "editionYear"
    | "year"
  >,
): SpineDetails {
  return {
    artist: album.artist.trim() || "Artist",
    title: album.title.trim() || "Untitled album",
    packaging: album.packaging,
    ...(album.layout ? { layout: album.layout } : {}),
    label: album.label.trim(),
    catalogNumber: album.catalogNumber.trim(),
    releaseYear: album.editionYear || album.year,
  };
}

// Physical print dimensions in mm, laid out horizontally before the model
// turns the texture down the edge of the case.
export function spineSize(
  packaging: AlbumInput["packaging"],
  count: number,
  layout?: AlbumInput["layout"],
): [number, number] {
  const pair = count === 2;
  switch (packaging) {
    case "Jewel case":
      return [122, 8.6];
    case "Double jewel case":
      return [122, 15.6];
    case "Digipak":
      if (layout?.panels === 4) return [128, 23];
      if (layout?.panels === 2) return [128, pair ? 11 : 8];
      if (layout?.panels === 3 && count === 3) return [128, 17];
      if (layout?.places || layout?.booklet !== undefined) return [128, 15];
      return [128, pair ? 13 : 9];
    case "Digisleeve":
      return [130, 7];
    case "Cardboard sleeve":
      return [130, pair ? 2.9 : 3.6];
    case "Box set":
      return [136, 20];
    case "Other":
      return [128, pair ? 11 : 7];
  }
}

type RGB = [number, number, number];
const black: RGB = [12, 12, 13],
  white: RGB = [255, 254, 249];
function luminance(rgb: RGB) {
  const [r, g, b] = rgb.map((v) =>
    v <= 10 ? v / 3294.6 : ((v / 255 + 0.055) / 1.055) ** 2.4,
  );
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
export function contrast(a: RGB, b: RGB) {
  const x = luminance(a) + 0.05,
    y = luminance(b) + 0.05;
  return Math.max(x, y) / Math.min(x, y);
}
function legible(color: RGB): RGB {
  const ink = contrast(color, white) > contrast(color, black) ? white : black;
  if (contrast(color, ink) >= 4.5) return ink;
  return luminance(color) > 0.179 ? [0, 0, 0] : [255, 255, 255];
}
function distance(a: RGB, b: RGB) {
  return Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
}

// Group similar shades rather than averaging unrelated colors into gray.
// Give extra weight to the edge that meets the binding.
export function palette(data: ArrayLike<number>, width: number) {
  const groups: { color: RGB; weight: number }[] = [];
  for (let i = 0; i < data.length; i += 4) {
    if (data[i + 3] < 160) continue;
    const rgb: RGB = [data[i], data[i + 1], data[i + 2]];
    const weight = (i / 4) % width < width * 0.14 ? 2 : 1;
    const group = groups.find((g) => distance(g.color, rgb) < 48);
    if (!group) {
      if (groups.length < 64) groups.push({ color: rgb, weight });
      continue;
    }
    group.weight += weight;
    for (let j = 0; j < 3; j++)
      group.color[j] += ((rgb[j] - group.color[j]) * weight) / group.weight;
  }
  groups.sort((a, b) => b.weight - a.weight);
  const base = groups[0]?.color ?? [34, 34, 31];
  const ink = legible(base);
  let accent = groups.length ? ink : ([243, 75, 35] as RGB);
  let best = 0;
  for (const { color, weight } of groups.slice(1)) {
    const saturation = Math.max(...color) - Math.min(...color);
    if (contrast(base, color) < 1.8) continue;
    const score =
      Math.sqrt(weight) * (1 + saturation / 70) * distance(base, color);
    if (score > best) {
      best = score;
      accent = color;
    }
  }
  return { base, ink, accent };
}

export function coverPalette(image?: HTMLCanvasElement | HTMLImageElement) {
  if (image) {
    const sample = document.createElement("canvas");
    sample.width = sample.height = 36;
    const ctx = sample.getContext("2d", { willReadFrequently: true });
    if (ctx) {
      ctx.drawImage(image, 0, 0, 36, 36);
      return palette(ctx.getImageData(0, 0, 36, 36).data, 36);
    }
  }
  return palette([], 1);
}

function css(color: RGB) {
  return `rgb(${color.map(Math.round).join(" ")})`;
}

// Canvas text does not reflow when a webfont finishes downloading.
let fonts: Promise<void> | undefined;
let fontsReady = false;
export function loadSpineFonts() {
  if (fontsReady || !document.fonts) return;
  fonts ??= Promise.allSettled([
    document.fonts.load('600 80px "Roboto Condensed"'),
    document.fonts.load('600 80px "Geist Variable"'),
    document.fonts.load('600 80px "Newsreader Variable"'),
    document.fonts.load('italic 460 80px "Newsreader Variable"'),
  ]).then(() => {
    fontsReady = true;
  });
  return fonts;
}

// Public photo IDs change on replacement. Keep only the sampled colors,
// never decoded pixels, private previews, blob URLs or failed requests.
export type SpinePrint = {
  colors: ReturnType<typeof coverPalette>;
  artwork?: string;
};
const thumbnails = new Map<string, SpinePrint>();
export function cachedSpine(url?: string) {
  return url ? thumbnails.get(url) : undefined;
}

export async function spineArtwork(
  front: string | undefined,
  back: string | undefined,
  signal: AbortSignal,
) {
  if (signal.aborted || (!front && !back)) return;
  const cached = cachedSpine(front || back);
  if (cached) return cached;
  const image = new Image();
  const cancel = () => image.removeAttribute("src");
  signal.addEventListener("abort", cancel, { once: true });
  try {
    for (const url of [front, back]) {
      if (!url || signal.aborted) continue;
      image.src = url;
      try {
        await image.decode();
        if (signal.aborted) return;
        const print = { colors: coverPalette(image), artwork: url };
        if (url.startsWith("/artwork/") && url.endsWith("?thumb")) {
          if (thumbnails.size >= 256) {
            const oldest = thumbnails.keys().next().value;
            if (oldest) thumbnails.delete(oldest);
          }
          thumbnails.set(url, print);
        }
        return print;
      } catch {
        // Try the other side if the first scan is missing.
      }
    }
  } finally {
    signal.removeEventListener("abort", cancel);
  }
}

export function spineThumbnail(id?: string | null) {
  return id ? `/artwork/${id}?thumb` : undefined;
}

// The same 2048-unit strip is printed at case depth for WebGL and at
// half resolution for the shelf. A thinner fold changes only its height.
export function drawSpine(
  canvas: HTMLCanvasElement,
  details: SpineDetails,
  count: number,
  colors: ReturnType<typeof palette>,
  shelf = false,
) {
  const [length, depth] = spineSize(details.packaging, count, details.layout);
  const w = 2048;
  const h = Math.round((w * depth) / length);
  canvas.width = shelf ? w / 2 : w;
  canvas.height = shelf ? 72 : h;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Unable to draw album spine.");
  const base = css(colors.base);
  const ink = css(colors.ink);
  const accent = css(colors.accent);
  const height = shelf ? 144 : Math.max(144, h);
  if (shelf || height !== h)
    ctx.scale(canvas.width / w, canvas.height / height);
  const middle = height / 2;
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, w, height);
  const artist = details.artist.trim() || "Artist";
  const title = details.title.trim() || "Untitled album";
  // Keep a consistent type treatment for releases by the same artist.
  const style =
    Array.from(artist).reduce((n, c) => (n * 31 + c.charCodeAt(0)) >>> 0, 0) %
    6;
  const condensed = '"Roboto Condensed", "Arial Narrow", sans-serif';
  const sans = '"Geist Variable", Arial, sans-serif';
  const serif = '"Newsreader Variable", Georgia, serif';
  const spaced = style === 0 || style === 3;
  const artistFace =
    style === 2 ? serif : style === 3 || style === 5 ? sans : condensed;
  const titleFace = style === 2 || style === 4 ? serif : artistFace;
  const artistWeight =
    style === 0 || style === 1 ? 750 : style === 3 ? 550 : 640;
  const titleWeight = style === 0 ? 550 : 460;
  const size = spaced ? 70 : 72;
  const left = 72;
  const right = w - left;
  const span = right - left;

  // Measure with the exact tracking used for print. The two main runs
  // share a baseline even when their typefaces have different metrics.
  const run = (text: string, font: string, tracking: number) => {
    ctx.font = font;
    ctx.letterSpacing = `${tracking}px`;
    return {
      text,
      font,
      tracking,
      width: ctx.measureText(text).width,
      cap: ctx.measureText("H").actualBoundingBoxAscent,
    };
  };
  // Reserve the catalog number before fitting the names. Even unusually
  // long catalog strings keep their full text without taking over the strip.
  const code = details.catalogNumber?.trim();
  const number = code ? run(code, `540 46px ${condensed}`, 1) : undefined;
  const numberWidth = Math.min(number?.width ?? 0, span * 0.3);
  const clearance = 96;
  const available = number ? span - numberWidth - clearance : span;
  const measure = (point: number, tight: boolean) => {
    const a = run(
      artist,
      `${artistWeight} ${point}px ${artistFace}`,
      tight ? 0 : spaced || style === 4 ? 2 : 1,
    );
    const dash = run("–", `460 ${point}px ${condensed}`, 0);
    const space = point * 0.16;
    const t = run(
      title,
      `${style === 2 ? "italic " : ""}${titleWeight} ${point}px ${titleFace}`,
      tight || !spaced ? 0 : 1,
    );
    return {
      a,
      dash,
      space,
      t,
      width: a.width + dash.width + 2 * space + t.width,
    };
  };
  let type = measure(size, false);
  if (type.width > available) type = measure(size, true);
  if (type.width > available) {
    // Protect the height of especially long titles, then compress horizontally.
    const smaller = Math.max(56, Math.floor((size * available) / type.width));
    type = measure(smaller, true);
  }
  const fit = Math.min(1, available / Math.max(1, type.width));
  ctx.textBaseline = "alphabetic";
  const print = (
    part: ReturnType<typeof run>,
    x: number,
    scale = 1,
    color = ink,
    cap = part.cap,
  ) => {
    ctx.font = part.font;
    ctx.letterSpacing = `${part.tracking}px`;
    ctx.fillStyle = color;
    ctx.fillText(part.text, x, middle + cap / 2, part.width * scale);
  };

  if (number) print(number, right - numberWidth, numberWidth / number.width);
  // The optional label only uses leftover space.
  const label = details.label?.trim();
  if (label && (!number || style % 2 === 0)) {
    const part = run(label, `700 46px ${condensed}`, 2);
    const x = right - numberWidth - (number ? 44 : 0) - part.width;
    if (part.width <= span * 0.24 && x >= left + type.width + clearance)
      print(part, x);
  }
  const secondInk = contrast(colors.base, colors.accent) >= 4.5 ? accent : ink;
  print(type.a, left, fit, style === 1 || style === 4 ? secondInk : ink);
  const dashX = left + (type.a.width + type.space) * fit;
  print(type.dash, dashX, fit, ink, type.a.cap);
  print(
    type.t,
    dashX + (type.dash.width + type.space) * fit,
    fit,
    ink,
    type.a.cap,
  );
  return { base, ink, fit };
}
