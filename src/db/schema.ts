import {
  boolean,
  customType,
  integer,
  jsonb,
  pgTable,
  text,
  timestamp,
  uuid,
} from "drizzle-orm/pg-core";
import type { AlbumInput } from "../catalog/album";

export const albums = pgTable("albums", {
  id: uuid().defaultRandom().primaryKey(),
  artist: text().notNull(),
  title: text().notNull(),
  published: boolean().notNull().default(false),
  details: jsonb()
    .$type<
      Omit<
        AlbumInput,
        | "artist"
        | "title"
        | "published"
        | "price"
        | "shop"
        | "notes"
        | "acquired"
        | "condition"
      >
    >()
    .notNull(),
  personal: jsonb()
    .$type<
      Pick<
        AlbumInput,
        "price" | "shop" | "notes" | "acquired" | "condition"
      > & {
        addedAt?: string;
        dismissedArtwork?: string[];
        artworkSources?: Record<string, { release: string; image: string }>;
      }
    >()
    .notNull(),
  updated: timestamp({ withTimezone: true }).defaultNow().notNull(),
}).enableRLS();

const bytes = customType<{ data: Uint8Array }>({ dataType: () => "bytea" });
export const photos = pgTable("photos", {
  id: uuid().defaultRandom().primaryKey(),
  albumId: uuid("album_id").references(() => albums.id, {
    onDelete: "cascade",
  }),
  role: text().notNull(),
  position: integer().notNull(),
  image: bytes(),
  objectKey: text("object_key").unique(),
  created: timestamp({ withTimezone: true }).defaultNow().notNull(),
}).enableRLS();
