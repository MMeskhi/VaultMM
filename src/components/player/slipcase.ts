import * as THREE from "three";
import { photoFrame } from "@/catalog/photo-frame";
import { block, print } from "./paper";
import type { Parts, Structure } from "./structure";

// An open-ended paper jacket. Measure the folded structure so thicker tray
// stacks and box lids clear both faces throughout extraction.
export function wrap(design: Structure, parts: Parts): Structure {
  design.pose(0, 0, 0);
  const bounds = new THREE.Box3().setFromObject(design.root, true);
  const root = new THREE.Group();
  const sleeve = new THREE.Group();
  root.add(design.root, sleeve);
  const { width, height } = photoFrame(
    parts.packaging,
    "Slipcase front",
    parts.count,
  );
  const depth = bounds.max.z - bounds.min.z + 2;
  const middle = (bounds.max.z + bounds.min.z) / 2;
  for (const side of [-1, 1]) {
    const face = side === 1 ? "Front" : "Back";
    const role = side === 1 ? "Slipcase front" : "Slipcase back";
    const cover = print(
      parts,
      parts.maps.has(role) ? role : face,
      width,
      height,
    );
    cover.position.z = side * (depth / 2 + 0.36);
    if (side < 0) cover.rotation.y = Math.PI;
    sleeve.add(cover);
    block(sleeve, 0xb9aa93, 0, 0, (side * depth) / 2, width, height, 0.65);
    block(
      sleeve,
      0xe1d6c3,
      0,
      (side * (height - 0.7)) / 2,
      0,
      width,
      0.7,
      depth,
    );
  }
  block(sleeve, 0xb9aa93, -width / 2, 0, 0, 0.7, height, depth);
  const edge = print(parts, "Spine", depth, height);
  edge.rotation.y = -Math.PI / 2;
  edge.position.x = -width / 2 - 0.4;
  sleeve.add(edge);
  return {
    ...design,
    root,
    pose(open, hover, turn) {
      // First slide free, then lower the jacket out of the viewing area.
      const slide = THREE.MathUtils.smoothstep(open, 0, 0.18);
      const drop = THREE.MathUtils.smoothstep(open, 0.17, 0.36);
      sleeve.position.set(
        -(width + 10) * slide - 1.5 * hover,
        -360 * drop,
        middle - 140 * drop,
      );
      sleeve.visible = drop < 1;
      design.pose(Math.max(0, (open - 0.24) / 0.76), 0, turn);
    },
  };
}
