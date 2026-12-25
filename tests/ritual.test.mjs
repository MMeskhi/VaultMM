import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import test from "node:test";
import { Vector3 } from "three";
import { dispose } from "../src/components/player/dispose.ts";
import {
  assembly,
  closedTime,
  openTime,
  spineScale,
  turnToShelf,
} from "../src/components/ritual/assembly.ts";

const hooks = registerHooks({
  resolve(name, context, next) {
    return next(
      /^(?:\.\.\/player\/|\.\/)[\w-]+$/.test(name) ? `${name}.ts` : name,
      context,
    );
  },
});
const { objects } = await import("../src/components/ritual/objects.ts");
const { player } = await import("../src/components/ritual/deck.ts");
hooks.deregister();

// Supply only the print surface. The hinge, seat and leaves are real geometry.
function volume(t) {
  const context = {
    save() {},
    restore() {},
    translate() {},
    rotate() {},
    scale() {},
    drawImage() {},
    fill() {},
    fillRect() {},
    fillText() {},
    beginPath() {},
    arc() {},
    stroke() {},
    createRadialGradient() {
      return { addColorStop() {} };
    },
    createConicGradient() {
      return { addColorStop() {} };
    },
    createLinearGradient() {
      return { addColorStop() {} };
    },
  };
  globalThis.Path2D = class {};
  globalThis.document = {
    createElement: () => ({ getContext: () => context }),
  };
  t.after(() => {
    delete globalThis.document;
    delete globalThis.Path2D;
  });
  const parts = objects({}, { naturalWidth: 1024 });
  t.after(() => {
    for (const root of [
      parts.jewel,
      parts.red,
      parts.olive,
      parts.disc,
      parts.book.root,
    ])
      dispose(root);
  });
  return { ...parts, sample: assembly(parts) };
}

test("the printed strip stays rigid on the outer lid during assembly and reversal", (t) => {
  const { sample, wrap, insert } = volume(t);
  assert.equal(wrap.parent, insert.parent);
  const relative = () => {
    wrap.updateWorldMatrix(true, false);
    insert.updateWorldMatrix(true, false);
    return insert.matrixWorld.clone().invert().multiply(wrap.matrixWorld);
  };
  sample(0, 1, 0, 0);
  const start = relative().elements;
  for (const time of [
    0.19,
    0.33,
    0.52,
    openTime,
    openTime + 0.26,
    closedTime,
    0.49,
    0,
  ]) {
    sample(time, 4, -0.6, 0.5);
    const frame = relative().elements;
    assert.ok(frame.every((n, i) => Math.abs(n - start[i]) < 1e-6));
  }
});

test("the shelf turn starts at the closed pose and lands spine out, label upright", (t) => {
  const { sample, jewel } = volume(t);
  sample(closedTime, 2, 0.7, -0.2);
  jewel.updateMatrix();
  const original = jewel.matrix.clone();
  const turn = turnToShelf(jewel);
  turn(0, 0);
  jewel.updateMatrix();
  assert.ok(jewel.matrix.equals(original));
  turn(1, 1);
  const normal = new Vector3(-1, 0, 0).applyQuaternion(jewel.quaternion);
  const baseline = new Vector3(0, -1, 0).applyQuaternion(jewel.quaternion);
  assert.ok(normal.z > 0.996 && baseline.x > 0.999);
  // At contact, the spine is centered and a narrow strip of cover remains visible.
  jewel.updateMatrix();
  const hinge = new Vector3(-71, 0, 0).applyMatrix4(jewel.matrix);
  assert.ok(Math.abs(hinge.y) < 0.01);
  assert.ok(normal.y < -0.06 && normal.y > -0.09);
  assert.equal(jewel.scale.x, spineScale);
});
test("the disc stays seated and label up through the closing hinge", (t) => {
  const { sample, disc, seat, silver, book, lining, jacket, olive, red } =
    volume(t);
  for (const time of [openTime, openTime + 0.1, openTime + 0.3, closedTime]) {
    sample(time, 5, 0.6, -0.3);
    assert.ok(
      disc.position.distanceTo(seat.getWorldPosition(new Vector3())) < 1e-6,
    );
    assert.ok(
      silver
        .getWorldDirection(new Vector3())
        .dot(seat.getWorldDirection(new Vector3())) > 0.9999,
    );
    assert.equal(book.root.visible, false);
    assert.equal(lining.visible, true);
    assert.equal(jacket.visible, false);
    assert.ok(!red.visible && !olive.visible);
  }
});

test("reversing assembly restores the floating pages, sleeves and disc", (t) => {
  const { sample, disc, book, red, olive, lining, insert } = volume(t);
  function snapshot(time) {
    sample(time, 3, -0.5, 0.4);
    return [disc, book.root, ...book.root.children, insert, red, olive].map(
      (object) => {
        object.updateWorldMatrix(true, false);
        return object.matrixWorld.toArray();
      },
    );
  }
  const start = snapshot(0);
  const midpoint = snapshot(0.43);
  snapshot(openTime);
  assert.deepEqual(snapshot(0.43), midpoint);
  assert.deepEqual(snapshot(0), start);
  assert.ok(red.visible && olive.visible && book.root.visible);
  assert.equal(lining.visible, false);
  for (const page of book.root.children)
    assert.equal(page.morphTargetInfluences[0], 0);
});

test("the player uses the case disc and keeps its centre on the spindle", (t) => {
  const parts = volume(t);
  const deck = player(parts);
  t.after(() => dispose(deck.root));
  const { disc, sample, jewel, seat } = parts;
  const hub = new Vector3();
  const onAxis = new Vector3(0, 0, 1);
  let cabinet;
  for (const x of [-1, 0, 1]) {
    sample(openTime, 1, x, 0);
    deck.pose(1, 12, true, (x + 1) / 2);
    deck.root.updateMatrix();
    cabinet ??= deck.root.matrix.clone();
    assert.ok(
      cabinet.equals(deck.root.matrix),
      "cabinet stays planted during lid travel",
    );
    assert.equal(jewel.visible, false);
    assert.ok(deck.root.visible);
    deck.root.localToWorld(hub.set(0, 0, 3.35));
    assert.ok(hub.distanceTo(disc.position) < 1e-6);
    assert.ok(
      onAxis
        .clone()
        .applyQuaternion(disc.quaternion)
        .dot(onAxis.clone().applyQuaternion(deck.root.quaternion)) > 0.9999,
    );
    assert.ok(disc.scale.equals(deck.root.scale));
  }
  sample(openTime, 1, 0, 0);
  deck.pose(0, 12, false);
  assert.ok(jewel.visible);
  assert.equal(deck.root.visible, false);
  assert.ok(disc.position.distanceTo(seat.getWorldPosition(hub)) < 1e-6);
});

test("the disc transfer can reverse mid-lift without changing its path", (t) => {
  const parts = volume(t);
  const deck = player(parts);
  t.after(() => dispose(deck.root));
  const snapshot = (progress) => {
    parts.sample(openTime, 0, 0, 0);
    deck.pose(progress, 0, false);
    return [parts.jewel, parts.disc, deck.root].map((part) => {
      part.updateMatrix();
      return part.matrix.toArray();
    });
  };
  const lift = snapshot(0.3);
  const landing = snapshot(0.8);
  snapshot(1);
  assert.deepEqual(snapshot(0.8), landing);
  assert.deepEqual(snapshot(0.3), lift);
});
