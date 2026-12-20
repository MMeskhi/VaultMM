import { createHash } from "node:crypto";
import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { getMigrations } from "better-auth/db/migration";
import { drizzle as embedded } from "drizzle-orm/pglite";
import { drizzle } from "drizzle-orm/postgres-js";
import { migrate } from "drizzle-orm/postgres-js/migrator";
import postgres from "postgres";
import { createAuth } from "../src/db/auth.ts";
import { albums, photos } from "../src/db/schema.ts";
import { putPhoto, readPhoto, removePhoto } from "../src/db/storage.ts";

const connection = process.env.MIGRATION_DATABASE_URL;
if (!connection)
  throw new Error("Set MIGRATION_DATABASE_URL in .env.local first.");
const sql = postgres(connection, { max: 1, ssl: "require", prepare: false });
const db = drizzle(sql);
const digest = (bytes) => createHash("sha256").update(bytes).digest("hex");

async function copyLocal() {
  if (!existsSync("vault-data/PG_VERSION"))
    throw new Error("Local database missing.");
  if (
    (await db.select({ id: albums.id }).from(albums).limit(1)).length ||
    (await db.select({ id: photos.id }).from(photos).limit(1)).length
  )
    throw new Error("Destination must be empty. No records copied.");
  const client = new PGlite(resolve("vault-data"));
  const local = embedded(client);
  try {
    const rows = await local.select().from(albums);
    const { id, albumId, position, role } = photos;
    const sources = await local
      .select({ id, albumId, position, role })
      .from(photos);
    const copies = [];
    for (const photo of sources) {
      const key = `photos/${crypto.randomUUID()}.webp`;
      const {
        rows: [{ image }],
      } = await client.query("select image from photos where id=$1", [
        photo.id,
      ]);
      if (!image?.length) throw new Error("Expected a locally stored image.");
      await putPhoto(key, image);
      const check = await fetch(await readPhoto(key));
      if (
        !check.ok ||
        digest(new Uint8Array(await check.arrayBuffer())) !== digest(image)
      )
        throw new Error("Image verification failed. No rows copied.");
      copies.push({ ...photo, objectKey: key });
    }
    await db.transaction(async (tx) => {
      if (rows.length) await tx.insert(albums).values(rows);
      if (copies.length) await tx.insert(photos).values(copies);
      const ids = await tx.select({ id: albums.id }).from(albums);
      const photoIds = await tx.select({ id: photos.id }).from(photos);
      if (ids.length !== rows.length || photoIds.length !== copies.length)
        throw new Error("Unexpected destination contents. Rolling back.");
    });
    console.log(
      `Copied ${rows.length} albums and verified ${copies.length} photos. Local data retained.`,
    );
  } finally {
    await client.close();
  }
}

async function cleanPending() {
  const expired =
    await sql`select id,object_key from photos where album_id is null and (role='pending' or role like 'restore:%') and created < now()-interval '24 hours'`;
  for (const photo of expired) {
    await sql.begin(async (tx) => {
      const detached =
        await tx`delete from photos where id=${photo.id} and album_id is null returning object_key`;
      if (detached.length) await removePhoto(photo.object_key);
    });
  }
  console.log("Checked expired uploads:", expired.length);
}

try {
  switch (process.argv[2]) {
    case "migrate":
    case "owner":
      {
        await migrate(db, { migrationsFolder: "drizzle" });
        const { auth, pool } = createAuth(connection, {
          bootstrap: process.argv[2] === "owner",
        });
        try {
          await (await getMigrations(auth.options)).runMigrations();
          if (process.argv[2] === "owner") {
            const email = process.env.VAULT_OWNER_EMAIL?.trim().toLowerCase();
            const password = process.env.VAULT_SETUP_PASSWORD;
            if (!email || !password || password.length < 12)
              throw new Error(
                "Set VAULT_OWNER_EMAIL and VAULT_SETUP_PASSWORD (12+ characters).",
              );
            await auth.api.signUpEmail({
              body: { name: "VaultMM", email, password },
            });
            console.log(
              "Owner created. Remove VAULT_SETUP_PASSWORD from .env.local.",
            );
          } else console.log("Hosted schema ready.");
        } finally {
          await pool.end();
        }
      }
      break;
    case "copy":
      await copyLocal();
      break;
    case "clean":
      await cleanPending();
      break;
    default:
      throw new Error("Choose migrate, copy or clean.");
  }
} finally {
  await sql.end();
}
