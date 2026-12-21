import assert from "node:assert/strict";
import test from "node:test";
import { gestures } from "../src/components/player/gestures.ts";

function setup(t, drag, slide, moving = false) {
  const canvas = Object.assign(new EventTarget(), {
    style: {},
    clientWidth: 200,
    clientHeight: 200,
    getBoundingClientRect: () => ({ left: 0, top: 0, width: 200, height: 200 }),
    setPointerCapture() {},
  });
  const calls = [];
  const log =
    (name) =>
    (...args) =>
      calls.push([name, ...args]);
  const hits = [];
  const remove = gestures(canvas, {
    hit: (x, y) => {
      hits.push([x, y]);
      return { drag, slide, activate: log("activate") };
    },
    hover() {},
    rotate: log("rotate"),
    zoom: log("zoom"),
    spin: log("spin"),
    brake: () => {
      calls.push(["brake"]);
      return moving;
    },
    coast: log("coast"),
    pull: (hit, progress) => calls.push(["pull", hit.drag, progress]),
    settle: (hit, complete) => calls.push(["settle", hit.drag, complete]),
    glide: log("glide"),
  });
  t.after(remove);
  function pointer(type, x, y, ms, pointerId = 1) {
    const event = new Event(`pointer${type}`);
    Object.defineProperty(event, "timeStamp", { value: ms });
    Object.assign(event, { pointerId, button: 0, clientX: x, clientY: y });
    canvas.dispatchEvent(event);
  }
  return { calls, pointer, hits, remove, canvas };
}

test("only the latest hover is picked and pending frames never survive a leave, grab or unmount", (t) => {
  const frames = new Map();
  let next = 0;
  globalThis.requestAnimationFrame = (fn) => {
    frames.set(++next, fn);
    return next;
  };
  globalThis.cancelAnimationFrame = (id) => frames.delete(id);
  t.after(() => {
    delete globalThis.requestAnimationFrame;
    delete globalThis.cancelAnimationFrame;
  });
  const { pointer, hits, remove } = setup(t);
  for (let i = 0; i < 100; i++) pointer("move", i, 105, i);
  assert.equal(frames.size, 1);
  assert.equal(hits.length, 0);
  frames.get(next)();
  frames.clear();
  assert.deepEqual(hits, [[-1, 5]]);
  pointer("move", 20, 110, 101);
  pointer("leave", 20, 110, 102);
  assert.equal(frames.size, 0);
  pointer("move", 105, 100, 103);
  pointer("down", 120, 100, 104);
  assert.equal(frames.size, 0);
  assert.deepEqual(hits.at(-1), [20, 0]);
  pointer("up", 120, 100, 105);
  pointer("move", 100, 100, 106);
  remove();
  assert.equal(frames.size, 0);
});

test("dragging measures the canvas only at the start of the gesture", (t) => {
  const { canvas, pointer } = setup(t);
  const bounds = t.mock.method(canvas, "getBoundingClientRect");
  pointer("down", 110, 105, 0);
  for (let i = 1; i < 50; i++) pointer("move", 110 + i, 105, i);
  pointer("up", 160, 105, 50);
  assert.equal(bounds.mock.callCount(), 1);
});

test("the edge follows an inward pull and settles on release", (t) => {
  const { pointer, calls } = setup(t, "open");
  pointer("down", 180, 100, 0);
  pointer("move", 100, 100, 10);
  pointer("move", 130, 100, 20);
  pointer("up", 130, 100, 30);
  assert.ok(calls[1][2] > calls[2][2]);
  assert.deepEqual(calls.at(-1), ["settle", "open", false]);
});

test("tap tolerates slight movement and activates once on release", (t) => {
  const { calls, pointer } = setup(t);
  pointer("down", 100, 100, 0);
  pointer("move", 102, 101, 10);
  assert.deepEqual(calls, [["brake"]]);
  pointer("up", 102, 101, 20);
  assert.deepEqual(calls.slice(1), [["activate"]]);
});

test("a tap stops a spinning disc without flicking it again", (t) => {
  const { calls, pointer } = setup(t, "spin", undefined, true);
  pointer("down", 180, 100, 0);
  pointer("up", 180, 100, 40);
  assert.deepEqual(calls, [["brake"]]);
});

test("a seated disc follows an upward drag and stays in its tray on a short pull", (t) => {
  const { calls, pointer } = setup(t, "lift");
  pointer("down", 100, 100, 0);
  pointer("move", 100, 81, 100);
  pointer("up", 100, 81, 210);
  assert.deepEqual(calls.slice(1), [
    ["pull", "lift", 0.25],
    ["settle", "lift", false],
  ]);
  pointer("down", 100, 100, 300);
  pointer("move", 100, 43, 420);
  pointer("up", 100, 43, 540);
  assert.deepEqual(calls.slice(-2), [
    ["pull", "lift", 0.75],
    ["settle", "lift", true],
  ]);
});

test("a quick pull completes, but reversing before release or cancelling returns the disc", (t) => {
  const { calls, pointer } = setup(t, "return");
  pointer("down", 100, 50, 0);
  pointer("move", 100, 75, 24);
  pointer("up", 100, 75, 30);
  assert.deepEqual(calls.at(-1), ["settle", "return", true]);
  pointer("down", 100, 50, 100);
  pointer("move", 100, 125, 210);
  pointer("move", 100, 96, 245);
  pointer("up", 100, 96, 250);
  assert.deepEqual(calls.at(-1), ["settle", "return", false]);
  pointer("down", 100, 50, 300);
  pointer("move", 100, 145, 400);
  pointer("cancel", 100, 145, 404);
  assert.deepEqual(calls.at(-1), ["settle", "return", false]);
});

test("sleeves slide only toward their opening, with an upward alternative", (t) => {
  for (const sign of [-1, 1]) {
    const { calls, pointer } = setup(t, "lift", sign);
    pointer("down", 100, 100, 0);
    pointer("move", 100 + sign * 45, 100, 60);
    pointer("up", 100 + sign * 45, 100, 170);
    assert.deepEqual(calls.at(-1), ["settle", "lift", true]);
    pointer("down", 100, 100, 200);
    pointer("move", 100 - sign * 45, 100, 260);
    pointer("up", 100 - sign * 45, 100, 400);
    assert.equal(calls.at(-1)[0], "rotate");
    pointer("down", 100, 100, 500);
    pointer("move", 100, 40, 570);
    pointer("up", 100, 40, 640);
    assert.deepEqual(calls.at(-1), ["settle", "lift", true]);
  }
});

test("a second finger cancels a pull before zooming, and never activates the disc", (t) => {
  const { calls, pointer } = setup(t, "lift");
  pointer("down", 100, 100, 0);
  pointer("move", 100, 45, 100);
  pointer("down", 150, 45, 150, 2);
  pointer("move", 175, 45, 200, 2);
  pointer("up", 175, 45, 220, 2);
  pointer("up", 100, 45, 230);
  assert.deepEqual(calls.filter(([name]) => name !== "brake").slice(1), [
    ["settle", "lift", false],
    ["zoom", 1.5],
  ]);
});

test("rotation coasts after a flick, but stops after a pause", (t) => {
  const { calls, pointer } = setup(t);
  pointer("down", 100, 100, 0);
  pointer("move", 120, 110, 30);
  pointer("up", 120, 110, 40);
  assert.equal(calls.at(-1)[0], "glide");
  assert.ok(calls.at(-1)[1] > calls.at(-1)[2]);
  pointer("down", 100, 100, 60);
  pointer("move", 120, 110, 120);
  pointer("up", 120, 110, 220);
  assert.equal(calls.at(-1)[0], "rotate");
});

test("rim momentum starts on flick release and stops when held", (t) => {
  const { calls, pointer } = setup(t, "spin");
  pointer("down", 180, 100, 0);
  pointer("move", 100, 180, 50);
  assert.deepEqual(calls, [["brake"], ["spin", -Math.PI / 2]]);
  pointer("up", 100, 180, 60);
  assert.deepEqual(calls.at(-1), ["coast", -Math.PI / 100]);
  pointer("down", 180, 100, 70);
  pointer("move", 100, 20, 100);
  pointer("up", 100, 20, 300);
  assert.deepEqual(calls.slice(3), [["brake"], ["spin", Math.PI / 2]]);
});

test("pinch zoom resumes one-finger rotation without triggering a tap", (t) => {
  const { calls, pointer } = setup(t, "lift");
  pointer("down", 50, 100, 0);
  pointer("down", 100, 100, 10, 2);
  pointer("move", 150, 100, 20, 2);
  pointer("up", 150, 100, 30, 2);
  pointer("move", 60, 100, 40);
  pointer("up", 60, 100, 50);
  const moves = calls.filter(([name]) => name !== "brake");
  assert.deepEqual(moves[0], ["zoom", 2]);
  assert.deepEqual(
    moves.slice(1).map(([name]) => name),
    ["rotate", "glide"],
  );
});
