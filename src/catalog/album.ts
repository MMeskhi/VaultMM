import { z } from "zod";

export const packages = [
  "Jewel case",
  "Double jewel case",
  "Digipak",
  "Digisleeve",
  "Cardboard sleeve",
  "Box set",
  "Other",
] as const;
const panel = z.int().min(0).max(3);
const customLayout = z.strictObject({
  tray: z.enum(["Black", "White", "Clear"]).optional(),
  panels: z.union([z.literal(2), z.literal(3), z.literal(4)]).optional(),
  places: z
    .array(panel)
    .min(1)
    .max(4)
    .refine((v) => new Set(v).size === v.length)
    .optional(),
  booklet: panel.optional(),
  inner: z.union([z.literal(0), z.literal(1)]).optional(),
  slipcase: z.boolean().optional(),
  notch: z.boolean().optional(),
});
export type Layout = z.infer<typeof customLayout>;

const text = z.string().trim().max(300);
const year = z.string().regex(/^(?:\d{4})?$/);
export const albumInput = z.object({
  releaseId: z.uuid().optional(),
  artist: text.min(1),
  title: text.min(1),
  year,
  editionYear: year,
  label: text,
  catalogNumber: text,
  barcode: text,
  country: text,
  genres: text,
  packaging: z.enum(packages),
  layout: customLayout.optional(),
  edition: text,
  discs: z
    .array(
      z.object({
        name: text,
        format: z.enum(["CD", "CD-R"]),
        tracks: z
          .array(
            z.object({
              title: text.min(1),
              duration: z.string().regex(/^(?:\d{1,3}:[0-5]\d)?$/),
            }),
          )
          .max(150),
      }),
    )
    .min(1)
    .max(20),
  review: z.string().trim().max(10000),
  rating: z.string().regex(/^[1-5]?$/),
  acquired: z.union([z.iso.date(), z.literal("")]),
  price: text,
  shop: text,
  condition: text,
  notes: z.string().trim().max(10000),
  published: z.boolean(),
});

export type AlbumInput = z.infer<typeof albumInput>;
export type Disc = AlbumInput["discs"][number];

export function parseTracks(lines: string) {
  return lines
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => {
      const duration = line.match(/\s+(\d{1,3}:\d{2})$/);
      return {
        title: duration ? line.slice(0, duration.index).trim() : line,
        duration: duration?.[1] ?? "",
      };
    });
}

// Panels are numbered from the left of the open package. Each physical
// carrier is assigned to a disc in tracklist order. Larger sets keep the
// existing single carrier and selector when they cannot fit side by side.
export function layoutPlan(
  packaging: AlbumInput["packaging"],
  count: number,
  layout?: Layout,
) {
  const pak = packaging === "Digipak";
  const sleeve = packaging === "Digisleeve";
  const swing = packaging === "Double jewel case";
  const jewel = packaging === "Jewel case" || swing;
  const panels = pak ? (layout?.panels ?? 3) : 2;
  const names =
    panels === 4
      ? ["Left", "Center left", "Center right", "Right"]
      : panels === 3
        ? ["Left", "Center", "Right"]
        : swing
          ? ["Front tray", "Back tray"]
          : ["Left", "Right"];
  const roles =
    panels === 4
      ? ["Inside left", "Center panel", "Inner right", "Inside right"]
      : panels === 3
        ? ["Inside left", "Center panel", "Inside right"]
        : ["Inside left", "Inside right"];
  const carriers =
    count === 2 || (pak && count <= panels && layout?.panels) ? count : 1;
  const defaults =
    carriers === 1
      ? [swing ? 0 : panels - 1]
      : carriers === 2
        ? [0, panels - 1]
        : carriers === 3 && panels === 4
          ? [0, 1, 3]
          : Array.from({ length: carriers }, (_, i) => i);
  const custom = layout?.places;
  const places =
    custom &&
    (pak || sleeve || count === 2) &&
    custom.length === carriers &&
    new Set(custom).size === carriers &&
    custom.every((p) => p >= 0 && p < panels)
      ? custom
      : defaults;
  const free = names.map((_, i) => i).filter((i) => !places.includes(i));
  const booklet = sleeve
    ? 0
    : pak && layout?.booklet !== undefined && free.includes(layout.booklet)
      ? layout.booklet
      : undefined;
  const inner =
    sleeve && layout?.inner !== undefined && places.includes(layout.inner)
      ? layout.inner
      : undefined;
  return {
    panels,
    names,
    jewelInsert: swing || (jewel && count !== 2),
    roles,
    places,
    free,
    booklet,
    inner,
    tray: pak || jewel ? (layout?.tray ?? (pak ? "Clear" : "Black")) : "Black",
    slipcase: !!layout?.slipcase,
    notch: layout?.notch ?? packaging === "Cardboard sleeve",
  };
}
export type LayoutPlan = ReturnType<typeof layoutPlan>;

export function slots(
  packaging: AlbumInput["packaging"],
  discCount: number,
  layout?: Layout,
) {
  const inside = {
    "Jewel case": ["Tray", "Inside cover"],
    "Double jewel case": ["Front tray", "Back tray", "Inside cover"],
    Digipak:
      layout?.panels === 2
        ? ["Inside left", "Inside right"]
        : layout?.panels === 4
          ? ["Inside left", "Center panel", "Inner right", "Inside right"]
          : ["Inside left", "Inside right", "Center panel"],
    Digisleeve: ["Inside left", "Inside right"],
    "Cardboard sleeve": ["Insert"],
    "Box set": ["Box interior", "Insert"],
    Other: ["Interior"],
  };
  return [
    "Front",
    "Back",
    ...inside[packaging],
    ...Array.from({ length: discCount }, (_, i) => `Disc ${i + 1}`),
    ...(layout?.slipcase ? ["Slipcase front", "Slipcase back"] : []),
  ];
}
