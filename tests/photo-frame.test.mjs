import assert from "node:assert/strict";
import test from "node:test";
import { packages, slots } from "../src/catalog/album.ts";
import { photoFrame } from "../src/catalog/photo-frame.ts";

test("every photo slot has a guide and a positive crop size", () => {
  for (const packaging of packages) {
    for (const count of [1, 2, 20]) {
      for (const role of [...slots(packaging, count), "Booklet"]) {
        const frame = photoFrame(packaging, role, count);
        assert.ok(frame.width > 0 && frame.height > 0);
        assert.ok(frame.guide.trim().length > 0);
        if (role.startsWith("Disc ")) {
          assert.equal(frame.shape, "disc");
          assert.equal(frame.width, 120);
          assert.equal(frame.height, 120);
        }
        if (role === "Spine") {
          assert.equal(frame.shape, "spine");
          assert.ok(frame.width > frame.height);
        }
      }
    }
  }
});

test("larger sets use the single-tray layout and booklet pages default to square", () => {
  for (const packaging of packages) {
    for (const role of slots(packaging, 1)) {
      assert.deepEqual(
        photoFrame(packaging, role, 3),
        photoFrame(packaging, role, 1),
      );
    }
    const page = photoFrame(packaging, "Booklet", 1);
    assert.deepEqual([page.width, page.height], [120, 120]);
  }
});

test("thumb notches match the pocket and the two sleeve openings", () => {
  const pocket = photoFrame("Digisleeve", "Pocket", 1);
  assert.deepEqual(
    [pocket.shape, pocket.width, pocket.height],
    ["pocket", 132, 57],
  );
  assert.equal(photoFrame("Cardboard sleeve", "Front", 1).notch, "right");
  assert.equal(photoFrame("Cardboard sleeve", "Back", 1).notch, "left");
  assert.equal(photoFrame("Cardboard sleeve", "Back", 2).notch, "right");
  assert.equal(photoFrame("Cardboard sleeve", "Insert", 2).notch, undefined);
  assert.equal(photoFrame("Digisleeve", "Front", 1).notch, undefined);
});
