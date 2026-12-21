import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { block, hub, mould, pocket, print, seat } from "./paper";
import type { Parts, Structure } from "./structure";
import { acrylic } from "./studio";

const { smoothstep } = THREE.MathUtils;
const { PI } = Math;
const board = 0xb9ab95;
const cloth = 0x323232;

function panel(
  parent: THREE.Group,
  options: Parts,
  role: string,
  x: number,
  z: number,
  back = false,
) {
  const photo = print(options, role, 135, 128);
  photo.position.set(x, 0, z);
  if (back) photo.rotation.y = PI;
  parent.add(photo);
}

function spine(
  parent: THREE.Group,
  options: Parts,
  height: number,
  color: number,
) {
  block(parent, color, -69, 0, height / 2 - 1, 2, 130, height + 2, 0.65);
  const side = print(options, "Spine", height + 1, 128);
  side.position.set(-70.05, 0, height / 2 - 1);
  side.rotation.y = -PI / 2;
  parent.add(side);
}

// Clear moulded trays are glued to the inside of the printed board.
function tray(parent: THREE.Group, color = "Clear") {
  const clear = color === "Clear";
  const resin =
    color === "White" ? 0xeeeae2 : color === "Black" ? 0x242426 : 0xc7cacc;
  const plastic = clear
    ? acrylic("tray")
    : new THREE.MeshPhongMaterial({
        color: resin,
        shininess: 85,
        specular: 0x636366,
      });
  const sheet = new THREE.Mesh(new THREE.BoxGeometry(126, 125, 0.85), plastic);
  sheet.position.z = 0.59;
  parent.add(sheet);
  const trim = mould(parent);
  for (const sign of [-1, 1]) {
    trim.block(0x8d8880, sign * 62.7, 0, 1.18, 0.75, 125, 2.18);
    trim.block(0xdedcd6, 0, sign * 62.2, 1.18, 125, 0.66, 2.18);
    for (const x of [-1, 1])
      trim.block(0x888682, x * 58.4, sign * 59, 1.1, 6, 1, 2);
  }
  trim.assemble();
  return hub(parent, 0, 1.04, resin);
}

export function makeDigipak(options: Parts): Structure {
  const { pair, maps, plan } = options;
  const count = plan?.panels ?? 3;
  const places = plan?.places ?? (pair ? [0, 2] : [2]);
  const printed = plan?.roles ?? [
    "Inside left",
    "Center panel",
    "Inside right",
  ];
  const root = new THREE.Group();
  const depth = (options.binding ?? (pair ? 13 : 9)) - 1;
  // Each strip of board has two scores. Share the rotation between
  // them so the spines lie flat rather than leaving the trays on steps.
  const binding = seat(root, -69, 0, -1);
  const left = seat(binding, 0, 0, depth + 1);
  spine(seat(binding, 69, 0, 1), options, depth, board);
  block(root, board, 0, 0, -1, 138, 130, 1.9);
  panel(root, options, "Back", 0, -2, true);
  const surfaces: THREE.Group[] = [];
  function wing(parent: THREE.Group, x: number, flip: boolean) {
    block(parent, board, x, 0, 0, 137, 130, 1.6, 0.55);
    block(parent, 0x827965, Math.sign(x) * 1.4, 0, 0, 0.6, 129, 1.75);
    const surface = seat(parent, x, 0, flip ? -0.88 : 0.88);
    if (flip) surface.rotation.y = PI;
    return surface;
  }
  surfaces.push(wing(left, 69, true), seat(root, 0, 0, 0));
  panel(left, options, "Front", 69, 0.86);
  // The fourth panel folds against the third before the pair tucks inside.
  const rightDepth = count === 4 ? 16 : depth >= 14 ? 9.5 : 5.5;
  const joint = seat(root, 69, 0, -1);
  const right = count > 2 ? seat(joint, 0, 0, rightDepth + 1) : undefined;
  if (right) {
    block(joint, board, 0, 0, rightDepth / 2, 2, 130, rightDepth + 2, 0.4);
    surfaces.push(wing(right, -69, true));
    block(right, 0xe4dece, -69, 0, 0.82, 135, 128, 0.07);
  }
  const fold = right && count === 4 ? seat(right, -138, 0, 0) : undefined;
  const flap = fold ? seat(fold, 0, 0, -10) : undefined;
  if (flap && fold) {
    block(fold, board, 0, 0, -5, 1.3, 130, 10);
    surfaces.push(wing(flap, 69, false));
    block(flap, 0xe4dece, 69, 0, -0.82, 135, 128, 0.07);
  }
  surfaces.forEach((surface, i) => {
    const role = printed[i];
    if (
      role === "Center panel" &&
      !maps.has(role) &&
      !pair &&
      !places.includes(i)
    ) {
      block(surface, 0x292725, 0, 0, 0, 135, 128, 0.1);
      const lines = Array.from({ length: 13 }, (_, n) =>
        new THREE.RingGeometry(7 + n * 3.8, 8 + n * 3.8, 128).translate(
          12 - n,
          0,
          0.1,
        ),
      );
      surface.add(
        new THREE.Mesh(
          mergeGeometries(lines),
          new THREE.MeshBasicMaterial({ color: 0xf34b23 }),
        ),
      );
    } else {
      const booklet =
        i === 0 &&
        plan?.booklet === undefined &&
        !places.includes(i) &&
        !maps.has(role) &&
        maps.has("Booklet");
      panel(surface, options, booklet ? "Booklet" : role, 0, 0);
    }
    if (plan?.booklet === i) pocket(surface, options, 0.14);
  });
  const seats = places.map((i) => tray(surfaces[i], plan?.tray));
  return {
    root,
    seats,
    width:
      count * 138 + 52 + depth + (right ? rightDepth : 0) + (flap ? 10 : 0),
    height: 190,
    clearance: count === 4 ? 116 : 84,
    pose(open, hover) {
      const first = smoothstep(
        open,
        0,
        count === 2 ? 1 : count === 4 ? 0.39 : 0.57,
      );
      const second = right
        ? smoothstep(open, count === 4 ? 0.32 : 0.43, count === 4 ? 0.72 : 1)
        : 0;
      const last = flap ? smoothstep(open, 0.67, 1) : 0;
      binding.rotation.y = left.rotation.y =
        (-(PI - 0.018) * first - 0.024 * hover) / 2;
      if (right)
        joint.rotation.y = right.rotation.y = ((PI - 0.018) * second) / 2;
      if (flap && fold) fold.rotation.y = flap.rotation.y = (PI * last) / 2;
      root.position.x =
        ((139 + depth) * first - (139 + rightDepth) * second - 148 * last) / 2;
    },
  };
}

// Generic editions get a cloth-bound folio with a sliding elastic band.
export function makeFolio(options: Parts): Structure {
  const root = new THREE.Group();
  const height = options.pair ? 10 : 6;
  const left = seat(root, -69, 0, height);
  spine(root, options, height, cloth);
  block(root, cloth, 0, 0, -1, 138, 132, 2, 0.7);
  panel(root, options, "Back", 0, -2.06, true);
  block(left, cloth, 69, 0, 0, 137, 132, 2, 0.8);
  panel(left, options, "Front", 69, 1.05);
  panel(
    left,
    options,
    options.maps.has("Booklet") && !options.pair ? "Booklet" : "Interior",
    69,
    -1.05,
    true,
  );
  const strap = seat(left, 118, 0, 1.55);
  block(strap, cloth, 0, 0, 0, 8, 132, 0.72);
  for (const x of [-3, 3]) block(strap, 0x787164, x, 0, 0.38, 0.3, 132, 0.1);
  block(strap, 0xc33a22, 0, -35, 0.5, 8.2, 13, 0.9);
  const seats: THREE.Group[] = [];
  if (options.pair) {
    const liner = seat(left, 69, 0, -1.15);
    liner.rotation.y = PI;
    seats.push(hub(liner, 0, 0));
  }
  if (
    !options.pair &&
    options.maps.has("Booklet") &&
    options.maps.has("Interior")
  )
    panel(root, options, "Interior", 0, 0.05);
  seats.push(hub(root, 0, 0.1));
  return {
    root,
    seats,
    width: 320,
    pose(open, hover) {
      const unfold = smoothstep(open, 0.15, 1);
      strap.position.x = 118 + 16 * smoothstep(open, 0, 0.15);
      strap.position.z = 1.55 + hover * 0.35;
      left.rotation.y = -(PI - 0.06) * unfold - 0.018 * hover;
      root.position.x = 69 * unfold;
    },
  };
}
