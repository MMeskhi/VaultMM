import assert from "node:assert/strict";
import test from "node:test";
import {
  bookletPages,
  bookletPositions,
  pageRange,
  splitBounds,
  turningLeaf,
} from "../src/catalog/booklet.ts";

test("splitting a spread keeps all columns once, left before right", () => {
  assert.deepEqual(splitBounds(1001, 50), [
    { x: 0, width: 501 },
    { x: 501, width: 500 },
  ]);
  assert.deepEqual(splitBounds(1200, 47.5), [
    { x: 0, width: 570 },
    { x: 570, width: 630 },
  ]);
  assert.deepEqual(splitBounds(2, 10), [
    { x: 0, width: 1 },
    { x: 1, width: 1 },
  ]);
  assert.throws(() => splitBounds(1, 50));
});

test("turning back from pages 4–5 exposes page 3 only on the reverse of page 4", () => {
  // Page indexes are zero-based. The stationary sheets are pages 2 and 5.
  const leaf = { front: 2, back: 3, underneath: [1, 4] };
  assert.deepEqual(turningLeaf(3, 1, 6, true), leaf);
  assert.deepEqual(turningLeaf(1, 3, 6, true), leaf);
});

test("covers and single pages keep their artwork on the same face in both directions", () => {
  for (const [from, to, spread, expected] of [
    [0, 1, true, { front: 0, back: 1, underneath: [2] }],
    [3, 5, true, { front: 4, back: 5, underneath: [3] }],
    [2, 3, false, { front: 2, back: null, underneath: [3] }],
  ]) {
    assert.deepEqual(turningLeaf(from, to, 6, spread), expected);
    assert.deepEqual(turningLeaf(to, from, 6, spread), expected);
  }
  assert.deepEqual(turningLeaf(1, 0, 2, true), {
    front: 0,
    back: 1,
    underneath: [],
  });
});

test("jewel inserts reuse both covers without treating a tray or lone front as a booklet", () => {
  const front = { role: "Front" },
    inside = { role: "Inside cover" },
    page = { role: "Booklet" };
  assert.deepEqual(bookletPages([front], true), []);
  assert.deepEqual(bookletPages([front, inside], true), [front, inside]);
  assert.deepEqual(bookletPages([front, inside, page], true), [
    front,
    page,
    inside,
  ]);
  assert.deepEqual(bookletPages([front, inside, page], false), [page]);
});

test("spreads keep the cover separate and pair interior pages from either side", () => {
  for (const count of [1, 2, 3, 4, 5, 6, 41]) {
    const seen = [];
    for (let i = 0; i < count; ) {
      const { start, end } = pageRange(i, count, true);
      assert.equal(i, start);
      assert.ok(end < count);
      for (let n = start; n <= end; n++) {
        assert.deepEqual(pageRange(n, count, true), { start, end });
        assert.deepEqual(pageRange(n, count, false), { start: n, end: n });
        seen.push(n);
      }
      i = end + 1;
    }
    assert.deepEqual(
      seen,
      Array.from({ length: count }, (_, i) => i),
    );
  }
  assert.deepEqual(pageRange(0, 6, true), { start: 0, end: 0 });
  assert.deepEqual(pageRange(2, 6, true), { start: 1, end: 2 });
  assert.deepEqual(pageRange(5, 6, true), { start: 5, end: 5 });
});

const existing = [
  { id: "a", role: "Booklet", position: 2 },
  { id: "x", role: "Back", position: 3 },
  { id: "b", role: "Booklet", position: 5 },
];
const uploads = [{ role: "Front" }, { role: "Booklet" }];
test("saved and uploaded pages share a sequence without moving other photos", () => {
  assert.deepEqual(
    [...bookletPositions(["b", "new:1", "a"], existing, uploads, 5)],
    [
      ["b", 2],
      ["new:1", 5],
      ["a", 7],
    ],
  );
  assert.deepEqual(
    [...bookletPositions(["b", "a"], existing, [], 5)],
    [
      ["b", 2],
      ["a", 5],
    ],
  );
});
test("reject foreign, duplicate, non-booklet and missing pages", () => {
  for (const order of [
    ["a", "b"],
    ["b", "b", "new:1"],
    ["b", "foreign", "new:1"],
    ["b", "x", "new:1"],
    ["a", "b", "new:0"],
  ])
    assert.equal(bookletPositions(order, existing, uploads, 5), null);
});
