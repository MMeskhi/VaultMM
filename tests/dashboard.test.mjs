import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import test from "node:test";
import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import { initialAlbum } from "../src/catalog/editor.ts";
import { albums } from "../src/db/schema.ts";

const hooks = registerHooks({
  resolve(name, context, next) {
    return next(
      ["../../catalog/editor", "./schema"].includes(name) ? `${name}.ts` : name,
      context,
    );
  },
});
const { defaults, duplicates, results } = await import(
  "../src/app/admin/dashboard.ts"
);
const { editAlbums } = await import("../src/db/delete-albums.ts");
hooks.deregister();

const a = {
  ...initialAlbum({
    artist: "Björk",
    title: "Debut",
    catalogNumber: "CD-123",
    year: "1993",
  }),
  id: "a",
  addedAt: null,
  missing: ["Front"],
  missingTracks: true,
};
const b = {
  ...a,
  id: "b",
  title: "Post",
  catalogNumber: "CD123",
  published: true,
  missing: [],
  cover: "photo",
  addedAt: "2026-12-01",
  missingTracks: false,
};
const c = { ...b, id: "c", artist: "Someone else", addedAt: "2026-12-02" };
const items = [a, b, c];
const matches = duplicates(items);
const ids = (options) =>
  results(items, matches, { ...defaults, ...options }).map((row) => row.id);

test("search combines edition identifiers, diacritics and publication status", () => {
  assert.deepEqual(ids({ query: "bjork CD123", status: "Drafts" }), ["a"]);
  assert.deepEqual(ids({ filter: "duplicates" }), ["a", "b"]);
  assert.equal(matches.get("a"), "Same catalog number");
  assert.deepEqual(ids({ filter: "duplicates", status: "Published" }), ["b"]);
});
test("missing artwork and track filters and newest-first dates keep undated copies", () => {
  for (const filter of ["missing", "tracks", "cover"])
    assert.deepEqual(ids({ filter }), ["a"]);
  assert.deepEqual(ids({ sort: "added" }), ["c", "b", "a"]);
  assert.deepEqual(
    items.map((i) => i.id),
    ["a", "b", "c"],
  );
});
test("batch changes preserve private data and other fields and reject stale selections", async (t) => {
  const client = new PGlite();
  t.after(() => client.close());
  const db = drizzle(client);
  await migrate(db, { migrationsFolder: "drizzle" });
  const row = {
    artist: "M",
    title: "A",
    details: { genres: "Jazz", label: "Example" },
    personal: { notes: "Private" },
  };
  const saved = await db
    .insert(albums)
    .values([row, { ...row, published: true }, row])
    .returning();
  const copies = saved.map(({ id, updated }) => ({
    id,
    updated: updated.toISOString(),
  }));
  assert.equal(
    await editAlbums(db, copies.slice(0, 2), "genres", "Ambient"),
    true,
  );
  assert.equal(await editAlbums(db, copies.slice(1), "label", "New"), false);
  const rows = await db.select().from(albums);
  for (const item of rows) {
    assert.deepEqual(item.personal, row.personal);
    assert.equal(item.details.label, "Example");
    assert.equal(
      item.details.genres,
      item.id === copies[2].id ? "Jazz" : "Ambient",
    );
    assert.equal(item.published, item.id === copies[1].id);
  }
});
