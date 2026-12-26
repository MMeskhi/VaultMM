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
              favorite: z.boolean().optional(),
              duration: z.string().regex(/^(?:\d{1,3}:[0-5]\d)?$/),
            }),
          )
          .max(150),
      }),
    )
    .min(1)
    .max(20),
  review: z.string().trim().max(10000),
  rating: z.string().regex(/^(?:[1-4](?:\.5)?|5)?$/),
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
