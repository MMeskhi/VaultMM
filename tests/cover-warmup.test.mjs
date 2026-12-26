import assert from "node:assert/strict";
import test from "node:test";
import {
  prepareCover,
  preparedCover,
} from "../src/components/player/artwork.ts";

test("the shelf and viewer share one decoded cover and release it after use", async (t) => {
  let expire;
  globalThis.window = {
    setTimeout(fn) {
      expire = fn;
    },
  };
  const pending = new Map();
  globalThis.Image = class {
    decode() {
      return new Promise((resolve) => pending.set(this.src, resolve));
    }
  };
  t.after(() => {
    expire?.();
    delete globalThis.window;
    delete globalThis.Image;
  });
  const first = prepareCover("one");
  assert.equal(prepareCover("one"), first);
  pending.get("/artwork/one?thumb")();
  await Promise.resolve();
  assert.equal(preparedCover("one").thumb.src, "/artwork/one?thumb");
  pending.get("/artwork/one?texture")();
  assert.equal((await first.full).src, "/artwork/one?texture");
  prepareCover("two");
  assert.equal(preparedCover("one"), undefined);
  expire();
  assert.equal(preparedCover("two"), undefined);
});
