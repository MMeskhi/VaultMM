import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import test from "node:test";
import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import { albums, photos } from "../src/db/schema.ts";

const hooks = registerHooks({
  resolve(name, context, next) {
    return next(
      [
        "./schema",
        "./connection",
        "../catalog/packaging",
        "../catalog/statistics",
        "./groups",
      ].includes(name)
        ? `${name}.ts`
        : name,
      context,
    );
  },
});
const {
  getAlbum,
  dashboardCopies,
  listAlbums,
  collectionStatistics,
  publishedDiscCount,
} = await import("../src/db/catalog.ts");
const { statistics, purchasePrice } = await import(
  "../src/catalog/statistics.ts"
);
hooks.deregister();

test("catalog reads isolate private data and preserve ordered artwork in one query", async (t) => {
  const client = new PGlite();
  const queries = [];
  const db = drizzle(client, {
    logger: {
      logQuery(query) {
        queries.push(query);
      },
    },
  });
  globalThis.vaultDb = Promise.resolve(db);
  t.after(async () => {
    delete globalThis.vaultDb;
    await client.close();
  });
  await migrate(db, { migrationsFolder: "drizzle" });
  const input = {
    artist: "Example",
    title: "Live",
    details: {
      packaging: "Jewel case",
      rating: "4.5",
      discs: [{ format: "CD", tracks: [{ title: "One", favorite: true }] }],
    },
    personal: {
      notes: "private note",
      acquired: "2025-05-10",
      price: "USD 12.67",
      shop: "secret shop",
    },
  };
  const [live, draft] = await db
    .insert(albums)
    .values([{ ...input, published: true }, input])
    .returning();
  const rows = await db
    .insert(photos)
    .values(
      ["Booklet", "Front", "Booklet", "Spine", "Pocket", "Back"].map(
        (role, i) => ({
          role,
          albumId: live.id,
          position: [3, 0, 2, 4, 5, 1][i],
          image: new Uint8Array([i]),
        }),
      ),
    )
    .returning();
  assert.equal(await getAlbum(draft.id), undefined);
  assert.equal((await getAlbum(draft.id, true)).notes, "private note");
  assert.deepEqual(
    (await listAlbums()).map((a) => a.id),
    [live.id],
  );
  assert.equal((await listAlbums())[0].rating, "4.5");
  queries.length = 0;
  const stats = await collectionStatistics();
  assert.equal(queries.length, 1);
  assert.equal(stats.albums, 1);
  assert.equal(stats.artists.length, 1);
  assert.equal(await publishedDiscCount(), 1);
  assert.deepEqual(stats.spending, [
    { currency: "USD", cents: 1267, count: 1 },
  ]);
  assert.deepEqual(stats.covers, [rows[1].id]);
  assert.doesNotMatch(
    JSON.stringify(stats),
    /private note|secret shop|2025-05-10|USD 12.67/,
  );
  assert.ok(!JSON.stringify(stats).includes(draft.id));
  queries.length = 0;
  const copy = await getAlbum(live.id);
  assert.equal(queries.length, 1);
  assert.doesNotMatch(queries[0], /personal|object_key|"image"/);
  assert.ok(!("notes" in copy));
  assert.equal(copy.discs[0].tracks[0].favorite, true);
  assert.deepEqual(
    copy.artwork,
    [1, 5, 2, 0].map((i) => ({ id: rows[i].id, role: rows[i].role })),
  );
  queries.length = 0;
  const items = await dashboardCopies();
  assert.equal(queries.length, 1);
  assert.equal(items.length, 2);
  const published = items.find((a) => a.published);
  assert.equal(published.cover, rows[1].id);
  assert.equal(published.tracks, 1);
  assert.deepEqual(published.missing, ["Tray", "Disc 1"]);
  const empty = items.find((a) => !a.published);
  assert.equal(empty.cover, undefined);
  assert.equal(empty.missing.length, empty.total);
});

test("spending separates currencies, accepts decimal commas and skips notes", () => {
  assert.deepEqual(purchasePrice("₾ 12,50"), { currency: "GEL", cents: 1250 });
  assert.deepEqual(purchasePrice("12.50"), { currency: "USD", cents: 1250 });
  assert.deepEqual(purchasePrice("0 usd"), { currency: "USD", cents: 0 });
  for (const invalid of [
    "",
    "gift",
    "USD 20 EUR",
    "20-30",
    "12.345",
    "10 + 5",
    "20 off",
  ]) {
    assert.equal(purchasePrice(invalid), undefined);
  }
});

test("statistics count copies once per genre, use original decades and only dated acquisitions", () => {
  const base = {
    artist: "Air",
    title: "Album",
    genres: "Pop, POP; Rock",
    year: "1997",
    releaseYear: "2024",
    rating: "",
    acquired: "",
    price: "$0.10",
  };
  const data = statistics([
    { ...base, id: "a", acquired: "2025-02-01", rating: "3" },
    {
      ...base,
      id: "b",
      acquired: "2023-05-04",
      rating: "5",
      price: "0.20",
    },
    { ...base, id: "c", artist: "AIR", genres: "", year: "", price: "€14" },
  ]);
  assert.equal(data.albums, 3);
  assert.equal(data.artists.length, 1);
  assert.equal(
    statistics([base, { ...base, artist: "Blur" }]).artists.length,
    2,
  );
  assert.deepEqual(data.artists, [{ name: "Air", count: 3 }]);
  assert.deepEqual(data.genres, [
    { name: "Pop", count: 2 },
    { name: "Rock", count: 2 },
  ]);
  assert.deepEqual(data.decades, [
    { name: "1990s", count: 2 },
    { name: "2020s", count: 1 },
  ]);
  assert.deepEqual(data.growth, [
    { name: "2023", count: 1, added: 1 },
    { name: "2025", count: 2, added: 1 },
  ]);
  assert.deepEqual(
    data.recent.map((a) => a.id),
    ["a", "b"],
  );
  assert.deepEqual(
    data.highest.map((a) => a.id),
    ["b", "a"],
  );
  assert.deepEqual(data.spending, [
    { currency: "USD", cents: 30, count: 2 },
    { currency: "EUR", cents: 1400, count: 1 },
  ]);
  assert.deepEqual(statistics([]).spending, []);
});
