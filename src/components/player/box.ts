import * as THREE from "three";
import { block, hub, mould, print } from "./paper";
import type { Parts, Structure } from "./structure";

const cloth = 0x262524;
const lining = 0x403c38;
const foil = 0xb9a27b;

// A thin pressed line around the artwork, cut as one continuous strip.
function border(parent: THREE.Group, size: number, depth: number) {
  const r = size / 2;
  const inner = r - 0.45;
  const shape = new THREE.Shape();
  shape.moveTo(-r, -r).lineTo(r, -r).lineTo(r, r).lineTo(-r, r).closePath();
  const hole = new THREE.Path();
  hole
    .moveTo(-inner, -inner)
    .lineTo(-inner, inner)
    .lineTo(inner, inner)
    .lineTo(inner, -inner)
    .closePath();
  shape.holes.push(hole);
  const rule = new THREE.Mesh(
    new THREE.ShapeGeometry(shape),
    new THREE.MeshPhongMaterial({
      color: foil,
      specular: 0xffe5a6,
      shininess: 20,
      side: THREE.DoubleSide,
    }),
  );
  rule.position.z = depth;
  parent.add(rule);
}

// Both halves are built from the outer face up, with the interior towards +Z.
function shell(size: number, depth: number) {
  const group = new THREE.Group();
  const d = 2.4;
  const walls = mould(group);
  walls.block(cloth, 0, 0, d / 2, size, size, d, 0.6);
  for (const sign of [-1, 1]) {
    const offset = (sign * (size - d)) / 2;
    walls.block(cloth, offset, 0, depth / 2, d, size, depth, 0.3);
    walls.block(cloth, 0, offset, depth / 2, size - 2 * d, d, depth, 0.3);
  }
  walls.assemble();
  border(group, size - 2.8, depth + 0.02);
  return group;
}

export function makeBox(options: Parts): Structure {
  const root = new THREE.Group();
  const base = shell(140, 21);
  const lid = shell(148, 22);
  root.add(base, lid);

  const cover = print(options, "Front", 138, 138);
  cover.rotation.y = Math.PI;
  cover.position.z = -0.06;
  lid.add(cover);
  border(lid, 140.6, -0.05);
  const spine = print(
    options,
    "Spine",
    options.maps.has("Spine") ? 20 : 10,
    136,
  );
  spine.rotation.y = Math.PI / 2;
  spine.position.set(74.06, 0, 11);
  lid.add(spine);
  const back = print(options, "Back", 134, 134);
  back.rotation.y = Math.PI;
  back.position.z = -0.06;
  base.add(back);

  // The nested pads end below the rim, leaving space for both disc hubs.
  block(base, lining, 0, 0, 7.5, 134.6, 134.6, 11, 1);
  block(lid, lining, 0, 0, 4.2, 142.6, 142.6, 3.6, 1);
  if (options.maps.has("Box interior")) {
    const floor = print(options, "Box interior", 133, 133);
    floor.position.z = 13.06;
    base.add(floor);
  }
  const seats = [hub(base, 0, 13.1)];
  if (!options.pair || options.maps.has("Insert")) {
    // A small ribbon peeks out from under the loose paper insert.
    block(lid, 0xb54329, 0, -60, 6.12, 12, 21, 0.22);
    block(lid, 0xe7dfce, 0, 0, 6.52, 130, 130, 0.72, 0.14);
    const role = options.maps.has("Insert") ? "Insert" : "Booklet";
    const insert = print(options, role, 129.6, 129.6);
    insert.position.z = 6.94;
    lid.add(insert);
  }
  if (options.pair) seats.unshift(hub(lid, 0, 7));

  function pose(open: number, hover: number) {
    const { smoothstep } = THREE.MathUtils;
    // Lift free of the telescoping walls before moving sideways. The extra
    // clearance follows the lower corner as the lid turns over in midair.
    const spread = smoothstep(open, 0.2, 0.94);
    const turn = smoothstep(open, 0.3, 0.91);
    const angle = Math.PI * (1 - turn);
    const lift = smoothstep(open, 0, 0.19) * (1 - smoothstep(open, 0.82, 1));
    base.position.set(81 * spread, 0, -14);
    lid.rotation.y = angle;
    lid.position.set(
      -81 * spread,
      0,
      14 - 28 * spread + lift * (26 + 71 * Math.sin(angle)) + hover * 3,
    );
  }
  pose(0, 0);
  return { root, seats, pose, width: 356, height: 194, clearance: 76 };
}
