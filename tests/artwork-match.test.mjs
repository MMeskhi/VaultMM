import assert from "node:assert/strict";
import test from "node:test";
import {
  leftPanel,
  matchArtwork,
  rimZoom,
} from "../src/catalog/artwork-match.ts";
import { slots } from "../src/catalog/packaging.ts";

const art = (id, types, comment = "") => ({
  id: String(id),
  types: types.split(","),
  comment,
});
const plan = (items, pack = "Digisleeve", count = 1) =>
  matchArtwork(items, slots(pack, count));
const ids = (matches) =>
  Object.fromEntries(matches.map((m) => [m.role, m.art.id]));

test("Getting Killed favors clean covers, reserves both panels and skips matrix scans", () => {
  const result = plan([
    art(1, "Front,Sticker"),
    art(2, "Back,Spine"),
    art(3, "Medium"),
    art(4, "Matrix/Runout"),
    art(5, "Panel"),
    art(6, "Panel"),
    art(7, "Front"),
    art(8, "Back"),
  ]);
  assert.deepEqual(ids(result.matches), {
    Front: "7",
    Back: "8",
    "Disc 1": "3",
  });
  assert.deepEqual(
    result.pair.map((a) => a.id),
    ["5", "6"],
  );
});
test("only numbered media fill multi-disc editions, never guessed from archive order", () => {
  const items = [
    art(1, "Medium", "Disc 2"),
    art(2, "Medium", "CD 1"),
    art(3, "Medium", "underside"),
  ];
  assert.deepEqual(ids(plan(items, "Double jewel case", 2).matches), {
    "Disc 1": "2",
    "Disc 2": "1",
  });
  assert.equal(
    plan([art(1, "Medium"), art(2, "Medium")], "Digisleeve", 2).matches.length,
    0,
  );
  assert.equal(plan([art(1, "Medium"), art(2, "Medium")]).matches.length, 0);
});
test("packaging, explicit sides and ambiguous sets constrain placement", () => {
  const pair = [
    art(1, "Other", "inner gatefold"),
    art(2, "Other", "inner gatefold"),
  ];
  assert.equal(plan(pair).pair.length, 2);
  assert.equal(plan(pair, "Jewel case").pair.length, 0);
  assert.equal(plan(pair, "Digipak").pair.length, 0);
  assert.equal(plan([...pair, art(3, "Panel")]).pair.length, 0);
  const explicit = plan(
    [
      art(1, "Panel", "inside right"),
      art(2, "Panel", "left"),
      art(3, "Panel", "centre"),
    ],
    "Digipak",
  );
  assert.deepEqual(ids(explicit.matches), {
    "Inside right": "1",
    "Inside left": "2",
    "Center panel": "3",
  });
  assert.ok(explicit.matches.every((m) => m.review));
});
test("combined artwork and duplicate covers require review, unrelated scans stay out", () => {
  const { matches } = plan([
    art(1, "Back,Spine"),
    art(2, "Front"),
    art(3, "Front"),
    art(4, "Front,Back"),
    art(5, "Spine"),
    art(6, "Medium,Matrix/Runout"),
  ]);
  assert.deepEqual(ids(matches), { Front: "2", Back: "1" });
  assert.ok(matches.every((m) => m.review));
});
test("booklets use unique page numbers or preserve archive order without repeating the front", () => {
  const pages = [
    art(1, "Booklet", "Page 10"),
    art(2, "Booklet", "Page 2"),
    art(3, "Front,Booklet"),
  ];
  assert.deepEqual(
    plan(pages).pages.map((p) => p.id),
    ["2", "1"],
  );
  pages.push(art(4, "Booklet"));
  assert.deepEqual(
    plan(pages).pages.map((p) => p.id),
    ["1", "2", "4"],
  );
});
function sample(value) {
  const data = new Uint8ClampedArray(96 * 96 * 4);
  for (let i = 0; i < 96 * 96; i++)
    data.fill(value(i % 96, Math.floor(i / 96)), i * 4, i * 4 + 3);
  return { width: 96, height: 96, data };
}
test("a continuous seam resolves reversed panels, flat or unrelated edges do not", () => {
  const a = sample((x, y) => (x === 95 ? y * 2 : 10));
  const b = sample((x, y) => (x === 0 ? y * 2 : 230));
  assert.equal(leftPanel(a, b), 0);
  assert.equal(leftPanel(b, a), 1);
  assert.equal(leftPanel(a, a), undefined);
  assert.equal(
    leftPanel(
      sample(() => 2),
      sample(() => 2),
    ),
    undefined,
  );
});
test("only a consistent circular rim triggers a bounded zoom", () => {
  const disc = sample((x, y) =>
    Math.hypot(x - 47.5, y - 47.5) < 44 ? 0 : 255,
  );
  assert.ok(rimZoom(disc) > 1 && rimZoom(disc) <= 1.1);
  assert.equal(rimZoom(sample(() => 255)), 1);
});
