import assert from "node:assert/strict";
import test from "node:test";
import { constrain, MAX_ZOOM, scaleFor } from "../src/app/admin/crop.ts";

function near(value, target) {
  assert.ok(
    Math.abs(value - target) < 1e-9,
    `${value} should be near ${target}`,
  );
}

test("crop scale uses frame width as its unit and swaps axes for quarter turns", () => {
  near(scaleFor(400, 200, 1, 0), 1 / 200);
  near(scaleFor(400, 200, 2, 0), 1 / 400);
  near(scaleFor(400, 200, 2, 90), 1 / 200);
  near(scaleFor(400, 200, 0.5, -90), 1 / 200);
  near(scaleFor(200, 200, 1, 45), Math.SQRT2 / 200);
});

test("pan follows screen axes and zoom remains inside the editor range", () => {
  const input = { x: 10, y: -10, rotation: 0, zoom: 0.1 };
  const upright = constrain(400, 200, 1, input);
  near(upright.x, 0.5);
  near(upright.y, 0);
  assert.equal(upright.zoom, 1);
  const rotated = constrain(400, 200, 1, { ...input, rotation: -90 });
  near(rotated.x, 0);
  near(rotated.y, -0.5);
  const magnified = constrain(400, 200, 2, { ...input, zoom: 100 });
  assert.equal(magnified.zoom, MAX_ZOOM);
  near(magnified.x, (MAX_ZOOM - 1) / 2);
  near(magnified.y, -(MAX_ZOOM - 1) / 2);
});

test("straightening and panning keep every frame corner over the image", () => {
  const [w, h] = [1920, 1080];
  for (const ratio of [0.65, 1, 132 / 57, 130 / 3.6]) {
    for (const rotation of [-103.5, -2.5, 0, 46, 89, 180, 361]) {
      const angle = (rotation * Math.PI) / 180;
      for (const zoom of [1, 1.7, MAX_ZOOM]) {
        const scale = scaleFor(w, h, ratio, rotation) * zoom;
        const crop = constrain(w, h, ratio, { x: -42, y: 64, zoom, rotation });
        const again = constrain(w, h, ratio, crop);
        near(crop.x, again.x);
        near(crop.y, again.y);
        for (const x of [-0.5, 0.5]) {
          for (const y of [-0.5, 0.5]) {
            const dx = x - crop.x;
            const dy = (y - crop.y) / ratio;
            const u = (dx * Math.cos(angle) + dy * Math.sin(angle)) / scale;
            const v = (-dx * Math.sin(angle) + dy * Math.cos(angle)) / scale;
            assert.ok(Math.abs(u) <= w / 2 + 1e-8);
            assert.ok(Math.abs(v) <= h / 2 + 1e-8);
          }
        }
      }
    }
  }
});
