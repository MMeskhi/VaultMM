import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import test from "node:test";
import { setImmediate } from "node:timers/promises";
import { slots } from "../src/catalog/album.ts";

const hooks = registerHooks({
  resolve(name, context, next) {
    return next(/^\.\/\w+$/.test(name) ? `${name}.ts` : name, context);
  },
});
const { buildModel, dispose } = await import(
  "../src/components/player/model.ts"
);
hooks.deregister();

async function setup(t) {
  const scans = {};
  // Keep decode controllable even after cancellation to simulate a late result.
  globalThis.Image = class {
    width = 1024;
    height = 512;
    naturalWidth = this.width;
    naturalHeight = this.height;
    decode() {
      scans[this.src.slice("blob:".length)] = this;
      const { promise, resolve, reject } = Promise.withResolvers();
      Object.assign(this, { resolve, reject });
      return promise;
    }
    removeAttribute(name) {
      delete this[name];
    }
  };
  globalThis.document = {
    createElement: () => ({
      getContext: () => ({
        drawImage() {},
        getImageData: () => ({ data: [12, 34, 56, 255] }),
        fillRect() {},
        fillText() {},
        measureText: (value) => ({ width: value.length * 20 }),
        scale() {},
        beginPath() {},
        arc() {},
        stroke() {},
      }),
    }),
  };
  const controller = new AbortController();
  t.after(() => {
    controller.abort();
    delete globalThis.Image;
    delete globalThis.document;
  });
  const roles = [...slots("Jewel case", 3), "Booklet", "Spine"];
  const copy = {
    title: "Record",
    artist: "Artist",
    packaging: "Jewel case",
    discNames: ["One", "Two", "Three"],
    artwork: roles.map((role) => ({ role, id: role, preview: `blob:${role}` })),
  };
  const draw = t.mock.fn();
  const pending = buildModel(copy, controller.signal, draw);
  scans.Front.resolve();
  const model = await pending;
  const { root } = model.design;
  const { disc } = model.mounts[0];
  t.after(() => {
    dispose(root);
    dispose(disc);
  });
  const maps = {};
  root.traverse(({ userData, material }) => {
    if (material?.map) maps[userData.role] = material.map;
  });
  const print = disc.getObjectByName("print");
  return { scans, model, controller, draw, maps, print };
}

test("the cover is ready before other scans, with fallbacks for missing artwork", async (t) => {
  const { model, scans, maps, print, draw } = await setup(t);
  assert.equal(model.tint, "rgb(12 34 56)");
  assert.equal(maps.Front.image, scans.Front);
  assert.equal(scans.Booklet, undefined);
  assert.equal(scans["Disc 2"], undefined);
  assert.equal(draw.mock.callCount(), 0);
  assert.equal(scans.Spine, undefined, "ignore legacy spine files");
  scans["Disc 1"].reject(new Error("Missing label"));
  scans.Back.resolve();
  await setImmediate();
  assert.equal(maps.Back.image, scans.Back);
  assert.ok(maps.Spine.width > maps.Spine.height);
  assert.equal(
    maps.Spine.rotation,
    0,
    "the generated print is rotated by its geometry",
  );
  assert.ok(print.material.map.width > 0);
  assert.ok(draw.mock.callCount() > 0);
});

test("changing discs keeps the mesh and ignores superseded scans", async (t) => {
  const { model, scans, print, draw } = await setup(t);
  const released = t.mock.fn();
  print.material.map.addEventListener("dispose", released);
  model.changeDisc(2);
  model.changeDisc(3);
  assert.equal(released.mock.callCount(), 1);
  assert.equal(scans["Disc 2"].src, undefined);
  scans["Disc 3"].resolve();
  await setImmediate();
  const rendered = draw.mock.callCount();
  scans["Disc 2"].resolve();
  scans["Disc 1"].resolve();
  await setImmediate();
  assert.equal(model.mounts[0].disc.getObjectByName("print"), print);
  assert.equal(print.material.map.image, scans["Disc 3"]);
  assert.equal(draw.mock.callCount(), rendered);
});

test("closing cancels pending case and label scans without redrawing", async (t) => {
  const { controller, draw, maps, print, scans } = await setup(t);
  controller.abort();
  for (const scan of [scans.Back, scans["Disc 1"]]) {
    assert.equal(scan.src, undefined);
    scan.resolve();
  }
  await setImmediate();
  assert.notEqual(maps.Back.image, scans.Back);
  assert.notEqual(print.material.map.image, scans["Disc 1"]);
  assert.equal(draw.mock.callCount(), 0);
});
