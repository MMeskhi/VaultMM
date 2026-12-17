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

export function slots(packaging: AlbumInput["packaging"], discCount: number) {
  const inside = {
    "Jewel case": ["Tray", "Inside cover"],
    "Double jewel case": ["Front tray", "Back tray", "Inside cover"],
    Digipak: ["Inside left", "Inside right", "Center panel"],
    Digisleeve: ["Inside left", "Inside right", "Pocket"],
    "Cardboard sleeve": ["Insert"],
    "Box set": ["Box interior", "Insert"],
    Other: ["Interior"],
  };
  return [
    "Front",
    "Back",
    "Spine",
    ...inside[packaging],
    ...Array.from({ length: discCount }, (_, i) => `Disc ${i + 1}`),
  ];
}
