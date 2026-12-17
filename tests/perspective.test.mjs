import assert from "node:assert/strict";
import test from "node:test";
import { constrain, fitZoom, scaleFor } from "../src/app/admin/crop.ts";
import {
  detectEdges,
  projection,
  resample,
  validQuad,
} from "../src/app/admin/perspective.ts";

const quad = (coords) => coords.map(([x, y]) => ({ x, y }));
const blank = (width, height) => ({
  width,
  height,
  data: new Uint8ClampedArray(width * height * 4),
});
const square = quad([
  [0, 0],
  [1, 0],
  [1, 1],
  [0, 1],
]);
const angled = quad([
  [0.24, 0.26],
  [0.8, 0.315],
  [0.88, 0.72],
  [0.15, 0.69],
]);
function scene(points) {
  const photo = blank(300, 400);
  for (let y = 0; y < 400; y++)
    for (let x = 0; x < 300; x++) {
      const inside = points.every(({ x: a, y: b }, i) => {
        const c = points[(i + 1) % 4];
        return (x / 300 - a) * (c.y - b) - (y / 400 - b) * (c.x - a) <= 0;
      });
      const shade = inside
        ? (x + y) % 28 < 3
          ? 100
          : 184
        : 32 + Math.round(x / 10);
      photo.data.set([shade, shade, shade, 255], (y * 300 + x) * 4);
    }
  return photo;
}
test("a trapezoid flattens to a rectangle with each source corner in its proper place", () => {
  const m = projection(angled);
  for (const [i, { x, y }] of square.entries()) {
    const z = m.g * x + m.h * y + 1;
    assert.ok(Math.abs((m.ax * x + m.bx * y + m.cx) / z - angled[i].x) < 1e-9);
    assert.ok(Math.abs((m.ay * x + m.by * y + m.cy) / z - angled[i].y) < 1e-9);
  }
  const result = blank(80, 80);
  resample(scene(angled), result, angled);
  for (let y = 1; y < 79; y++)
    for (let x = 1; x < 79; x++) assert.ok(result.data[(y * 80 + x) * 4] >= 99);
});
test("identity mapping preserves all channels and rejects crossed or collapsed handles", () => {
  const source = blank(13, 7),
    out = blank(13, 7);
  source.data.forEach((_, i) => {
    source.data[i] = i % 241;
  });
  resample(source, out, square);
  assert.deepEqual(out, source);
  for (const invalid of [
    [square[0], square[2], square[1], square[3]],
    [...square.slice(0, 3), square[2]],
  ]) {
    assert.equal(validQuad(invalid), false);
    assert.throws(() => resample(source, out, invalid));
  }
});
test("edge detection returns the four boundaries of a tilted print", () => {
  for (const points of [
    angled,
    quad([
      [0.12, 0.24],
      [0.88, 0.24],
      [0.88, 0.81],
      [0.12, 0.81],
    ]),
    quad([
      [0.08, 0.37],
      [0.72, 0.2],
      [0.94, 0.68],
      [0.31, 0.84],
    ]),
  ]) {
    const detected = detectEdges(scene(points), 1);
    assert.ok(detected, JSON.stringify(points));
    for (const [i, p] of detected.entries()) {
      assert.ok(
        Math.abs(p.x - points[i].x) < 0.02 &&
          Math.abs(p.y - points[i].y) < 0.02,
        JSON.stringify(detected),
      );
    }
  }
});
test("low-detail images and one isolated edge do not trigger an automatic crop", () => {
  assert.equal(detectEdges(blank(300, 400), 1), undefined);
  assert.equal(
    detectEdges(
      scene(
        quad([
          [0, 0],
          [1, 0],
          [1, 0.5],
          [0, 0.5],
        ]),
      ),
      1,
    ),
    undefined,
  );
});
test("a low contrast rectangle is offered for manual review only", () => {
  const image = scene(angled);
  for (let i = 0; i < image.data.length; i += 4) {
    const tone = image.data[i] > 75 ? 134 : 100;
    image.data.fill(tone, i, i + 3);
  }
  assert.equal(detectEdges(image, 1), undefined);
  assert.ok(detectEdges(image, 1, true));
});

test("fit can show every rotated corner, while fill remains edge to edge", () => {
  for (const angle of [0, 90, 180, -90, 7.5]) {
    for (const ratio of [1, 1.14, 14]) {
      const zoom = fitZoom(480, 900, ratio, angle);
      const result = constrain(480, 900, ratio, {
        x: 0,
        y: 0,
        rotation: angle,
        zoom: 0,
        allowFit: true,
      });
      assert.equal(result.zoom, zoom);
      const scale = scaleFor(480, 900, ratio, angle) * zoom;
      const c = Math.abs(Math.cos((angle * Math.PI) / 180)),
        s = Math.abs(Math.sin((angle * Math.PI) / 180));
      assert.ok((480 * c + 900 * s) * scale <= 1.00001);
      assert.ok((480 * s + 900 * c) * scale * ratio <= 1.00001);
    }
  }
});
