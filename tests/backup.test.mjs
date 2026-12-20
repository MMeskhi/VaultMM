import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import test from "node:test";
import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import { unzipSync } from "fflate";
import sharp from "sharp";
import { initialAlbum } from "../src/catalog/editor.ts";
import { albums, photos } from "../src/db/schema.ts";

const hooks = registerHooks({
  resolve(name, context, next) {
    return next(
      ["./album", "./schema", "./backup", "../catalog/backup"].includes(name)
        ? `${name}.ts`
        : name,
      context,
    );
  },
});
const { archive, restore, snapshot, digest } = await import(
  "../src/db/backup.ts"
);
const { inspect } = await import("../src/catalog/check-backup.ts");
const { catalog, csv } = await import("../src/catalog/backup.ts");
hooks.deregister();

test("portable backups preserve copies, photos and private provenance", async (t) => {
  const client = new PGlite();
  t.after(() => client.close());
  const db = drizzle(client);
  await migrate(db, { migrationsFolder: "drizzle" });
  const source = crypto.randomUUID(),
    photoId = crypto.randomUUID();
  const {
    artist,
    title,
    published,
    price,
    condition,
    notes,
    shop,
    acquired,
    ...details
  } = initialAlbum({
    artist: "Å",
    title: '=HYPERLINK("test")',
    notes: "Private,\nnotes",
    price: "12",
    releaseId: source,
  });
  details.discs[0].tracks.push({ title: "One", duration: "3:10" });
  const row = {
    artist,
    title,
    published,
    details,
    personal: { price, condition, notes, shop, acquired },
  };
  const [draft, live] = await db
    .insert(albums)
    .values([
      row,
      {
        ...row,
        published: true,
        personal: {
          ...row.personal,
          artworkSources: { [photoId]: { release: source, image: "234" } },
        },
      },
    ])
    .returning();
  const image = await sharp({
    create: { width: 10, height: 10, channels: 3, background: "orange" },
  })
    .webp()
    .toBuffer();
  await db.insert(photos).values([
    { id: photoId, albumId: live.id, role: "Booklet", position: 1, image },
    {
      albumId: live.id,
      role: "Booklet",
      position: 2,
      objectKey: "photos/2.webp",
    },
    { albumId: draft.id, role: "Spine", position: 0, image },
    { role: "pending", position: 0, objectKey: "private-unused" },
  ]);
  const data = await snapshot(db);
  assert.equal(data.photos.length, 3);
  assert.ok(!JSON.stringify(data).includes("objectKey"));
  assert.match(csv(data), /"'=HYPERLINK\(""test""\)"/);
  const chunks = [];
  for await (const part of archive(db, data, async (key) => {
    assert.equal(key, "photos/2.webp");
    return image;
  }))
    chunks.push(part);
  const bytes = Buffer.concat(chunks);
  const files = unzipSync(bytes);
  assert.equal(Object.keys(files).length, 6);
  const checked = await inspect(new Blob([bytes]), () => {});
  assert.deepEqual(checked.data, data);
  await t.test(
    "rejects truncated archives, corrupt photos, broken references and unknown versions",
    async () => {
      await assert.rejects(
        inspect(new Blob([bytes.subarray(0, -8)]), () => {}),
      );
      const damaged = Buffer.from(bytes);
      const start = damaged.indexOf(image);
      assert.ok(start > 0);
      damaged[start + 3] ^= 1;
      await assert.rejects(
        inspect(new Blob([damaged]), () => {}),
        /Checksum/,
      );
      assert.equal(
        catalog.safeParse({ ...data, format: "VaultMM/2" }).success,
        false,
      );
      assert.equal(catalog.safeParse({ ...data, photos: [] }).success, false);
    },
  );
  const staged = [];
  for (const p of data.photos) {
    const blob = files[`photos/${p.id}.webp`];
    const hash = digest(blob),
      id = crypto.randomUUID();
    await db
      .insert(photos)
      .values({ id, role: `restore:${hash}`, position: 0, image: blob });
    staged.push({ id, hash });
  }
  assert.equal(await restore(db, data, staged), false);
  // This database exists in memory only.
  await db.delete(albums);
  await t.test(
    "a missing staged image rolls back all album and photo changes",
    async () => {
      const broken = structuredClone(staged);
      broken.at(-1).id = crypto.randomUUID();
      await assert.rejects(restore(db, data, broken));
      assert.equal(await db.$count(albums), 0);
      assert.equal(await db.$count(photos), 4);
    },
  );
  assert.equal(await restore(db, data, staged), true);
  const restored = await snapshot(db);
  assert.deepEqual({ ...restored, exported: data.exported }, data);
  assert.equal(await db.$count(photos), 4);
});
