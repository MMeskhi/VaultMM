import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import test from "node:test";
import { setImmediate } from "node:timers/promises";
import { Group, Raycaster, Scene, Vector3 } from "three";
import { albumInput } from "../src/catalog/album.ts";
import { layoutPlan, slots } from "../src/catalog/packaging.ts";
import { photoFrame } from "../src/catalog/photo-frame.ts";
import { lightStudio } from "../src/components/player/studio.ts";

const hooks = registerHooks({
  resolve(name, context, next) {
    if (name.startsWith("@/catalog/"))
      return next(
        new URL(`../src/${name.slice(2)}.ts`, import.meta.url).href,
        context,
      );
    return next(/^\.\/[\w-]+$/.test(name) ? `${name}.ts` : name, context);
  },
});
const { buildModel, dispose } = await import(
  "../src/components/player/model.ts"
);
hooks.deregister();

test("photo guides follow the opening and optional thumb notch", () => {
  const inner = layoutPlan("Digisleeve", 1, {
    places: [1],
    inner: 1,
    notch: true,
  });
  assert.equal(
    photoFrame("Digisleeve", "Inside right", 1, inner).notch,
    "left",
  );
  assert.equal(
    photoFrame("Digisleeve", "Inside left", 1, inner).notch,
    undefined,
  );
  const plain = layoutPlan("Cardboard sleeve", 1, { notch: false });
  assert.equal(
    photoFrame("Cardboard sleeve", "Front", 1, plain).notch,
    undefined,
  );
  assert.equal(photoFrame("Cardboard sleeve", "Front", 1).notch, "right");
});

async function setup(t, packaging = "Jewel case", count = 3, layout) {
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
        fill() {},
        fillRect() {},
        fillText() {},
        measureText: (value) => ({ width: value.length * 20 }),
        scale() {},
        translate() {},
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
  const roles = [...slots(packaging, count, layout), "Booklet", "Spine"];
  const copy = {
    title: "Record",
    artist: "Artist",
    packaging,
    layout,
    discNames: Array.from({ length: count }, (_, i) => String(i + 1)),
    artwork: roles.map((role) => ({ role, id: role, preview: `blob:${role}` })),
  };
  const draw = t.mock.fn();
  const model = buildModel(copy, controller.signal, draw);
  assert.ok(scans["Disc 1"], "label decoding starts alongside the cover");
  scans.Front.resolve();
  await setImmediate();
  draw.mock.resetCalls();
  const { root } = model.design;
  const { disc } = model.mounts[0];
  t.after(() => {
    dispose(root);
    for (const mount of model.mounts) dispose(mount.disc);
  });
  const maps = {};
  root.traverse(({ userData, material }) => {
    if (material?.map) maps[userData.role] = material.map;
  });
  const print = disc.getObjectByName("print");
  return { scans, model, controller, draw, maps, print };
}

test("the clear lid passes light to the insert while the disc casts onto the tray", async (t) => {
  const { model, print } = await setup(t, "Jewel case", 1, { tray: "Clear" });
  const scene = new Scene();
  const pivot = new Group();
  pivot.add(model.design.root, model.mounts[0].disc);
  scene.add(pivot);
  const shadow = lightStudio(scene, pivot, model.design.width);
  t.after(() => shadow.dispose());
  const panes = [];
  let front;
  pivot.traverse((part) => {
    if (part.material?.name === "Acrylic pane") panes.push(part);
    if (part.userData.role === "Front" && part.material?.map) front = part;
  });
  assert.ok(panes.length >= 2);
  for (const pane of panes) {
    assert.equal(pane.material.transparent, true);
    assert.equal(pane.material.depthWrite, false);
    assert.equal(pane.castShadow, false);
  }
  assert.equal(front.receiveShadow, true);
  assert.equal(print.castShadow, true);
  assert.equal(print.receiveShadow, true);
  assert.equal(
    scene.children.filter((object) => object.isLight && object.castShadow)
      .length,
    1,
  );
});

test("cardstock and booklet paper share one disposable grain texture per copy", async (t) => {
  const { model } = await setup(t, "Digisleeve", 1);
  const sheets = [];
  model.design.root.traverse((part) => {
    if (part.material?.bumpMap) sheets.push(part.material);
  });
  const grain = sheets[0].bumpMap;
  assert.ok(sheets.length > 2);
  assert.ok(
    sheets.every(
      (material) => material.bumpMap === grain && material.map !== grain,
    ),
  );
  assert.ok(new Set(sheets.map((material) => material.bumpScale)).size > 1);
  const released = t.mock.fn();
  grain.addEventListener("dispose", released);
  dispose(model.design.root);
  assert.equal(released.mock.callCount(), 1);
});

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

test("first frame waits for the actual case prints and mounted disc", async (t) => {
  const { model, scans, maps, print } = await setup(t, "Jewel case", 1);
  let ready = false;
  const result = model.prepareArtwork().then(() => {
    ready = true;
  });
  for (const [role, scan] of Object.entries(scans)) {
    if (role !== "Disc 1") scan.resolve();
  }
  await setImmediate();
  assert.equal(ready, false);
  scans["Disc 1"].resolve();
  await result;
  assert.equal(print.material.map.image, scans["Disc 1"]);
  assert.equal(maps.Back.image, scans.Back);
});

test("slow scans start with printed surfaces and can replace them later", async (t) => {
  const { model, scans, maps, print } = await setup(t);
  scans.Back.reject(new Error("missing"));
  await model.prepareArtwork(0);
  for (const map of [...Object.values(maps), print.material.map]) {
    assert.ok(map.image, "every surface has a texture before reveal");
  }
  const label = print.material.map;
  const released = t.mock.fn();
  label.addEventListener("dispose", released);
  scans["Disc 1"].resolve();
  await setImmediate();
  assert.equal(label.image, scans["Disc 1"]);
  assert.equal(released.mock.callCount(), 1);
  model.changeDisc(2);
  assert.ok(
    print.material.map.image,
    "swapping discs never exposes an empty label",
  );
});

test("cancelling an album releases its artwork wait before the deadline", async (t) => {
  const { model, controller, draw } = await setup(t);
  const ready = model.prepareArtwork();
  controller.abort();
  await assert.rejects(ready, { name: "AbortError" });
  assert.equal(draw.mock.callCount(), 0);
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

test("layout choices validate and adapt to a smaller format without duplicate seats", () => {
  assert.equal(
    albumInput.shape.layout.safeParse({ places: [0, 0] }).success,
    false,
  );
  assert.equal(albumInput.shape.layout.safeParse({ panels: 5 }).success, false);
  assert.deepEqual(
    layoutPlan("Digipak", 2, { panels: 2, places: [3, 1] }).places,
    [0, 1],
  );
  assert.equal(
    layoutPlan("Digipak", 2, { panels: 2, booklet: 1 }).booklet,
    undefined,
  );
  assert.equal(layoutPlan("Digipak", 5, { panels: 4 }).places.length, 1);
  assert.ok(!slots("Digipak", 1, { panels: 2 }).includes("Center panel"));
});

for (const panels of [2, 3, 4]) {
  test(`${panels}-panel Digipak seats stay aligned in reverse disc order and fold back into the slipcase`, async (t) => {
    const places = Array.from({ length: panels }, (_, i) => panels - i - 1);
    const { model, scans } = await setup(t, "Digipak", panels, {
      places,
      panels,
      slipcase: true,
      tray: "White",
    });
    const { design, mounts } = model;
    assert.equal(mounts.length, panels);
    assert.ok(scans["Slipcase front"] && scans["Slipcase back"]);
    const positions = () =>
      mounts.map((m) => m.tray.getWorldPosition(new Vector3()));
    design.pose(0, 0, 0);
    const closed = positions();
    assert.ok(closed.every((v) => Math.abs(v.x) < 2));
    assert.ok(design.root.children[1].visible);
    design.pose(0.18, 0, 0);
    assert.deepEqual(positions(), closed);
    design.pose(1, 0, 0);
    assert.equal(design.root.children[1].visible, false);
    const opened = positions();
    for (const [i, v] of opened.entries()) {
      if (i) assert.ok(opened[i - 1].x - v.x > 130);
      assert.ok(mounts[i].tray.getWorldDirection(new Vector3()).z > 0.99);
      assert.ok(scans[`Disc ${i + 1}`]);
    }
    design.pose(0, 0, 0);
    assert.deepEqual(positions(), closed);
  });
}

for (const type of ["Jewel case", "Double jewel case"]) {
  test(`${type} clips the inside cover to the removable front insert`, async (t) => {
    const { model } = await setup(t, type, type === "Jewel case" ? 1 : 2);
    const book = model.design.root.getObjectByName("removableBooklet");
    const front = book.children.find((p) => p.userData.role === "Front");
    const inside = book.children.find(
      (p) => p.userData.role === "Inside cover",
    );
    assert.ok(inside.userData.readBook);
    model.design.pose(0, 0, 0);
    assert.ok(front.getWorldDirection(new Vector3()).z > 0.99);
    model.design.pose(1, 0, 0);
    assert.ok(inside.getWorldDirection(new Vector3()).z > 0.99);
  });
}
test("a two-disc Digisleeve stores its booklet behind the left CD", async (t) => {
  const { model } = await setup(t, "Digisleeve", 2);
  model.design.pose(1, 0, 0);
  const book = model.design.root.getObjectByName("removableBooklet");
  const centre = book.getWorldPosition(new Vector3());
  const disc = model.mounts[0].tray.getWorldPosition(new Vector3());
  assert.ok(centre.x < 0 && centre.z < disc.z - 0.6);
  assert.ok(centre.x - book.userData.exitLeft + 60 < disc.x - 60);
});
for (const side of [0, 1]) {
  test(`inward sleeve ${side} clears the opposite panel and keeps the booklet hidden on the left`, async (t) => {
    const { model, scans } = await setup(t, "Digisleeve", 1, {
      places: [side],
      inner: side,
      booklet: 1 - side,
    });
    const seat = model.mounts[0];
    model.design.pose(1, 0, 0);
    assert.ok(scans.Booklet);
    const book = model.design.root.getObjectByName("removableBooklet");
    assert.equal(book.userData.role, "Booklet");
    const rest = book.getWorldPosition(new Vector3());
    assert.ok(rest.x < 0);
    const ray = new Raycaster(
      new Vector3(rest.x, 0, 100),
      new Vector3(0, 0, -1),
    );
    model.design.root.updateMatrixWorld(true);
    const panel = ray.intersectObject(model.design.root)[0].object;
    assert.equal(panel.userData.role, "Inside left");
    assert.ok(panel.userData.readBook);
    book.translateX(-book.userData.exitLeft);
    const out = book.getWorldPosition(new Vector3());
    assert.ok(out.x < rest.x - 126);
    assert.equal(out.y, rest.y);
    assert.equal(Math.sign(seat.slide.x), side === 0 ? 1 : -1);
    const start = seat.tray.getWorldPosition(new Vector3());
    assert.ok(start.z > 3 && Math.abs(start.x) < 6);
    assert.ok(Math.abs(start.x + seat.slide.x) > 61);
  });
}
test("paired cardboard sleeves reverse the labels and preserve extraction directions", async (t) => {
  const { model } = await setup(t, "Cardboard sleeve", 2, { places: [1, 0] });
  model.design.pose(1, 0, 0);
  for (const [index, m] of model.mounts.entries()) {
    assert.equal(
      Math.sign(m.tray.getWorldPosition(new Vector3()).x),
      index === 0 ? 1 : -1,
    );
    assert.equal(Math.sign(m.slide.x), index === 0 ? 1 : -1);
  }
});
