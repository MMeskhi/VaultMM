import assert from "node:assert/strict";
import test from "node:test";
import {
  browse,
  moveAlbum,
  preferences,
  shelfScrollLeft,
  stackCases,
} from "../src/catalog/shelf.ts";

const albums = [
  {
    id: "c",
    artist: "Yuki",
    title: "Shortcuts",
    year: "",
    releaseYear: "1997",
    label: "First Press",
  },
  {
    id: "a",
    artist: "Air",
    title: "Moon Safari",
    year: "1998",
    releaseYear: "2023",
    packaging: "Digipak",
    catalogNumber: "ALB 001",
  },
  { id: "d", artist: "Ana", title: "Before", year: "", releaseYear: "" },
  {
    id: "b",
    artist: "Air",
    title: "10 000 Hz Legend",
    year: "2001",
    releaseYear: "2001",
  },
];
const ids = (rows) => rows.map((album) => album.id);
const sorted = (sort, order) =>
  ids(browse(albums, preferences({ sort, order }), ""));

test("highest ratings sort first with unrated albums last", () => {
  const rows = albums.map((album, i) => ({
    ...album,
    rating: ["4.5", "", "4", "5"][i],
  }));
  assert.deepEqual(ids(browse(rows, preferences({ sort: "Rating" }), "")), [
    "b",
    "c",
    "d",
    "a",
  ]);
});
test("saved views never override Shelf, but custom order survives", () => {
  for (const view of ["List", "Grid"]) {
    assert.deepEqual(preferences({ view, sort: "Custom", order: ["b", "a"] }), {
      view: "Shelf",
      sort: "Custom",
      order: ["b", "a"],
    });
  }
});

test("shelf defaults to artist and keeps the server's date-added order intact", () => {
  assert.deepEqual(preferences(), { sort: "Artist", view: "Shelf", order: [] });
  assert.deepEqual(sorted("Artist"), ["b", "a", "d", "c"]);
  assert.deepEqual(sorted("Year"), ["c", "a", "b", "d"]);
  assert.deepEqual(sorted("Date added"), ["c", "a", "d", "b"]);
  assert.deepEqual(ids(albums), ["c", "a", "d", "b"]);
});

test("custom shelf order ignores removed albums and appends new copies alphabetically", () => {
  const order = moveAlbum(albums, 2, 0);
  assert.deepEqual(order, ["d", "c", "a", "b"]);
  assert.deepEqual(sorted("Custom", order), order);
  assert.deepEqual(
    sorted("Custom", ["d", "missing", "c"]),
    order.slice(0, 2).concat(["b", "a"]),
  );
  assert.deepEqual(
    preferences({ view: "Old", sort: "Unknown", order: "abc" }),
    preferences(),
  );
});

test("search combines words across public metadata and preserves custom order", () => {
  const search = (query) =>
    ids(
      browse(albums, preferences({ sort: "Custom", order: ["a", "b"] }), query),
    );
  assert.deepEqual(search("AIR"), ["a", "b"]);
  assert.deepEqual(search("  001 digiPAK  2023 Moon  "), ["a"]);
  assert.deepEqual(search("first YUKI"), ["c"]);
  assert.deepEqual(search("unlisted"), []);
});

test("a visible album keeps its place while offscreen selections come into view", () => {
  assert.equal(shelfScrollLeft(145, 24, 100, 360, 1200), 100);
  assert.equal(shelfScrollLeft(560, 20, 100, 360, 1200), 390);
  assert.equal(shelfScrollLeft(0, 20, 400, 360, 1200), 0);
  assert.equal(shelfScrollLeft(1180, 20, 0, 360, 1200), 840);
  assert.equal(shelfScrollLeft(110, 20, 0, 360, 200), 0);
});
test("shelf fills each stack in order, accounting for double cases and boxes", () => {
  const copies = [12, 12, 16, 10, 20, 11].map((thickness, id) => ({
    thickness,
    id,
  }));
  const stacks = stackCases(copies, 40);
  assert.deepEqual(
    stacks.map((stack) => stack.map((copy) => copy.id)),
    [[0, 1, 2], [3, 4], [5]],
  );
  assert.deepEqual(stacks.flat(), copies);
  assert.deepEqual(stackCases([]), []);
  assert.deepEqual(stackCases(copies.slice(0, 1)), [copies.slice(0, 1)]);
});
