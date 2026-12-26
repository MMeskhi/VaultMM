import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import test from "node:test";
import { Raycaster, Texture, Vector3 } from "three";
import { packages } from "../src/catalog/album.ts";
import { slots } from "../src/catalog/packaging.ts";
import { photoFrame } from "../src/catalog/photo-frame.ts";
import { spineSize } from "../src/components/player/spine.ts";

// Node's native TS loader needs the file extension for the shared helpers.
const hooks = registerHooks({
  resolve(name, context, next) {
    return next(
      /^\.\/(paper|stock|studio|render-budget)$/.test(name)
        ? `${name}.ts`
        : name,
      context,
    );
  },
});
const { makeBox } = await import("../src/components/player/box.ts");
const { makeCase } = await import("../src/components/player/case.ts");
const { makeDigipak, makeFolio } = await import(
  "../src/components/player/foldout.ts"
);
const { makeSleeve } = await import("../src/components/player/sleeve.ts");
hooks.deregister();

const build = {
  "Jewel case": makeCase,
  "Double jewel case": makeCase,
  Digipak: makeDigipak,
  Digisleeve: makeSleeve,
  "Cardboard sleeve": makeSleeve,
  "Box set": makeBox,
  Other: makeFolio,
};
const direction = (mesh) => mesh.getWorldDirection(new Vector3());
const position = (mesh) => mesh.getWorldPosition(new Vector3());

for (const packaging of packages) {
  for (const count of [1, 2]) {
    test(`${packaging} opens and exposes ${count} disc(s)`, () => {
      const maps = new Map(
        [...slots(packaging, count), "Spine"].map((role) => [
          role,
          new Texture({ width: 1024, height: role === "Spine" ? 74 : 1024 }),
        ]),
      );
      const model = build[packaging]({
        packaging,
        count,
        pair: count === 2,
        maps,
        title: "Record",
        artist: "Artist",
      });
      const { root, seats, slide } = model;
      assert.equal(seats.length, count);
      const art = new Map();
      root.traverse((node) => {
        const role = node.userData.role;
        if (node.isMesh && role && !art.has(role)) art.set(role, node);
      });
      for (const role of maps.keys()) {
        if (role.startsWith("Disc ")) continue;
        const face = art.get(role);
        assert.ok(face, role);
        // The generated horizontal strip turns down the side of the case.
        face.geometry.computeBoundingBox();
        const size = face.geometry.boundingBox
          .getSize(new Vector3())
          .multiply(face.getWorldScale(new Vector3()));
        const [w, h] = role === "Spine" ? [size.y, size.x] : [size.x, size.y];
        const [length, depth] = spineSize(packaging, count);
        const { width, height } =
          role === "Spine"
            ? { width: length, height: depth }
            : photoFrame(packaging, role, count);
        assert.ok(
          Math.abs(width - w) < 0.0001 && Math.abs(height - h) < 0.0001,
          `${role} frame ${width} × ${height} mm differs from mesh ${w} × ${h} mm`,
        );
      }
      function pose(open, turn = 0) {
        model.pose(open, 0, turn);
        root.updateMatrixWorld(true);
        root.traverse((node) =>
          assert.ok(node.matrixWorld.elements.every(Number.isFinite)),
        );
      }
      pose(0);
      const front = art.get("Front");
      const closed = front.matrixWorld.clone();
      assert.ok(direction(front).z > 0.99);
      assert.ok(direction(art.get("Back")).z < -0.99);
      pose(0.1);
      if (packaging === "Other")
        assert.ok(
          front.matrixWorld.equals(closed),
          "release strap before opening",
        );
      pose(0.5);
      if (packaging === "Box set")
        assert.ok(position(front).z > 50, "lift lid clear of the box");
      pose(1);
      if (packaging === "Jewel case")
        assert.ok(direction(front).z < -0.99 && !model.swing);
      if (packaging === "Digipak") {
        const middle = position(art.get("Center panel")).x;
        assert.ok(position(art.get("Inside left")).x < middle - 120);
        assert.ok(position(art.get("Inside right")).x > middle + 120);
      }
      if (packaging === "Digisleeve") {
        for (const [i, disc] of seats.entries()) {
          const side = i === count - 1 ? 1 : -1;
          const panel = art.get(side === 1 ? "Inside right" : "Inside left");
          const edge = side * (position(disc).x - position(panel).x) - 66;
          assert.ok(Math.abs(edge) < 5 && position(disc).y === 0);
          assert.ok(slide[i].x * side + edge > 60 && slide[i].y === 0);
          const hidden = disc.localToWorld(new Vector3(-side * 30, 0, 100));
          const ray = new Raycaster(hidden, new Vector3(0, 0, -1), 0, 100);
          assert.equal(ray.intersectObject(root)[0]?.object, panel);
          const exit = disc.localToWorld(new Vector3(-side * 59, 0, 0));
          assert.equal(
            new Raycaster(exit, new Vector3(side, 0, 0)).intersectObject(root)
              .length,
            0,
          );
        }
      }
      if (packaging === "Cardboard sleeve")
        assert.ok(
          slide.every((offset) => Math.abs(offset.x) > 35) &&
            direction(front).z > 0.99,
        );
      for (const [i, seat] of seats.entries()) {
        if (i === 1 && model.swing) pose(1, 1);
        assert.ok(direction(seat).z > 0.99);
        // A ray through the label, away from the hub, must reach the disc
        // before hitting a cover, pocket or swinging tray.
        const target = seat.localToWorld(
          new Vector3(
            packaging === "Digisleeve" ? Math.sign(slide[i].x) * 30 : 0,
            30,
            0.6,
          ),
        );
        target.z += 200;
        const ray = new Raycaster(target, new Vector3(0, 0, -1), 0, 200);
        assert.equal(
          ray.intersectObject(root).length,
          0,
          `disc ${i + 1} obstructed`,
        );
      }
      if (packaging === "Double jewel case") {
        pose(1, 1);
        assert.ok(direction(art.get("Front tray")).z < -0.99);
        assert.ok(direction(art.get("Back tray")).z > 0.99);
      }
      pose(0);
      assert.ok(front.matrixWorld.equals(closed));
    });
  }
}
