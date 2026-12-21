import type { AlbumInput } from "@/catalog/album";

export type SpineDetails = Pick<
  AlbumInput,
  "artist" | "title" | "packaging" | "layout"
> & {
  label?: string;
  catalogNumber?: string;
  releaseYear?: string;
  format?: string;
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
    | "discs"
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
    format: album.discs.every((d) => d.format === "CD-R") ? "CD-R" : "CD",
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
  return { base, ink, accent, stamp: legible(accent) };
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

export function drawSpine(
  canvas: HTMLCanvasElement,
  details: SpineDetails,
  count: number,
  colors: ReturnType<typeof palette>,
) {
  const [length, depth] = spineSize(details.packaging, count, details.layout);
  const w = 2048,
    h = Math.round((w * depth) / length);
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Unable to draw album spine.");
  const base = css(colors.base),
    ink = css(colors.ink),
    accent = css(colors.accent);
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, w, h);
  const thin = h < 100;
  const label = details.label || "";
  const number = [details.catalogNumber, details.releaseYear]
    .filter(Boolean)
    .join("  ·  ");
  const type = `${count > 1 ? `${count}×` : ""}${details.format ?? "CD"}`;
  const cap = thin ? 108 : Math.min(196, Math.max(132, h));
  ctx.fillStyle = accent;
  ctx.fillRect(0, 0, cap, h);
  ctx.fillRect(w - 14, 0, 14, h);
  ctx.textBaseline = "middle";
  // Shrink before truncating. A very long title should never eat the
  // catalog number or produce unreadably compressed type.
  const text = (
    value: string,
    x: number,
    y: number,
    room: number,
    size: number,
    face: string,
    weight: string,
    color: string,
    align: CanvasTextAlign = "left",
  ) => {
    if (!value) return;
    ctx.fillStyle = color;
    ctx.textAlign = align;
    const font = (px: number) => `${weight} ${px}px ${face}`;
    ctx.font = font(size);
    const measured = ctx.measureText(value).width;
    if (measured > room) {
      ctx.font = font(Math.max(size * 0.67, (size * room) / measured));
      if (ctx.measureText(value).width > room) {
        const chars = Array.from(value);
        let lo = 0,
          hi = chars.length;
        while (lo + 1 < hi) {
          const mid = Math.floor((lo + hi) / 2);
          if (ctx.measureText(`${chars.slice(0, mid).join("")}…`).width <= room)
            lo = mid;
          else hi = mid;
        }
        value = `${chars.slice(0, lo).join("").trimEnd()}…`;
      }
    }
    ctx.fillText(value, x, y, room);
  };
  const sans = '"Geist Variable", Arial, sans-serif';
  const mono = 'Consolas, "Courier New", monospace';
  const serif = 'Georgia, "Times New Roman", serif';
  const stamp = css(colors.stamp);
  const center = h / 2;
  if (!thin) {
    const radius = Math.min(h * 0.16, 33);
    for (const r of [radius, radius * 0.27]) {
      ctx.beginPath();
      ctx.arc(cap / 2, h * 0.32, r, 0, 2 * Math.PI);
      ctx.strokeStyle = stamp;
      ctx.lineWidth = Math.max(3, radius * 0.14);
      ctx.stroke();
    }
  }
  text(
    type,
    cap / 2,
    thin ? center : h * 0.72,
    cap * 0.84,
    Math.min(h * (thin ? 0.55 : 0.27), 44),
    sans,
    "800",
    stamp,
    "center",
  );
  const info = label || number;
  const infoWidth = info ? (thin ? 620 : 470) : 0;
  const start = cap + 36;
  const end = w - infoWidth - 52;
  if (info) {
    ctx.fillStyle = accent;
    ctx.fillRect(end, h * 0.18, 5, h * 0.64);
    const right = w - 48;
    const width = infoWidth - 30;
    if (thin) {
      const size = h * 0.52;
      ctx.font = `bold ${size}px ${mono}`;
      const numberRoom = label
        ? Math.min(width * 0.6, ctx.measureText(number).width + 4)
        : width;
      const offset = number ? numberRoom + 25 : 0;
      text(
        label,
        right - offset,
        center,
        width - offset,
        size,
        mono,
        "bold",
        ink,
        "right",
      );
      text(number, right, center, numberRoom, size, mono, "bold", ink, "right");
    } else {
      const both = label && number;
      text(
        label,
        right,
        both ? h * 0.34 : center,
        width,
        Math.min(h * 0.32, 52),
        sans,
        "700",
        ink,
        "right",
      );
      text(
        number,
        right,
        both ? h * 0.7 : center,
        width,
        Math.min(h * 0.28, 44),
        mono,
        "bold",
        ink,
        "right",
      );
    }
  }
  const room = end - start - (info ? 36 : 0);
  const artist = details.artist;
  const title = details.title;
  const size = Math.min(86, h * 0.58);
  ctx.font = `800 ${size}px ${sans}`;
  const artistWidth = ctx.measureText(artist).width;
  ctx.font = `italic ${size * 1.16}px ${serif}`;
  const titleWidth = ctx.measureText(title).width;
  if (h >= 185 && artistWidth + titleWidth > room * 0.88) {
    text(artist, start, h * 0.29, room, h * 0.34, sans, "800", ink);
    text(title, start, h * 0.71, room, h * 0.44, serif, "italic", ink);
  } else {
    const gap = thin ? 48 : 76;
    const available = room - gap;
    const fraction = Math.max(
      0.23,
      Math.min(0.63, artistWidth / Math.max(1, artistWidth + titleWidth)),
    );
    const split = start + Math.min(available * fraction, artistWidth);
    text(artist, start, center, split - start, size, sans, "800", ink);
    ctx.fillStyle = contrast(colors.base, colors.accent) > 2.5 ? accent : ink;
    const dot = Math.min(16, h * 0.18);
    ctx.fillRect(split + (gap - dot) / 2, center - dot / 2, dot, dot);
    text(
      title,
      split + gap,
      center,
      start + available - split,
      size * 1.16,
      serif,
      "italic",
      ink,
    );
  }
}
