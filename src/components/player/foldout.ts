import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { block, hub, mould, print, seat } from "./paper";
import type { Parts, Structure } from "./structure";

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
function clearTray(parent: THREE.Group) {
  const plastic = new THREE.MeshPhongMaterial({
    color: 0xc7cacc,
    transparent: true,
    opacity: 0.17,
    depthWrite: false,
    shininess: 85,
    specular: 0xffffff,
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
  return hub(parent, 0, 1.04);
}

export function makeDigipak(options: Parts): Structure {
  const { pair, maps } = options;
  const root = new THREE.Group();
  const leftHeight = pair ? 12 : 8;
  const left = seat(root, -69, 0, leftHeight);
  const right = seat(root, 69, 0, 5.5);
  block(root, board, 0, 0, -1, 138, 130, 1.9);
  panel(root, options, "Back", 0, -2, true);
  if (maps.has("Center panel") || pair)
    panel(root, options, "Center panel", 0, 0);
  else {
    block(root, 0x292725, 0, 0, 0, 135, 128, 0.1);
    const lines = Array.from({ length: 13 }, (_, i) =>
      new THREE.RingGeometry(7 + i * 3.8, 8 + i * 3.8, 128).translate(
        12 - i,
        0,
        0.1,
      ),
    );
    root.add(
      new THREE.Mesh(
        mergeGeometries(lines),
        new THREE.MeshBasicMaterial({ color: 0xf34b23 }),
      ),
    );
  }
  spine(root, options, leftHeight, board);
  block(root, board, 69, 0, 1.75, 2, 130, 7.5, 0.4);
  // The two flaps live at different heights so they stack around the trays.
  for (const [wing, x] of [
    [left, 69],
    [right, -69],
  ] as const) {
    block(wing, board, x, 0, 0, 137, 130, 1.6, 0.55);
    block(wing, 0x827965, Math.sign(x) * 1.4, 0, 0, 0.6, 129, 1.75);
  }
  panel(left, options, "Front", 69, 0.86);
  panel(
    left,
    options,
    !pair && !maps.has("Inside left") && maps.has("Booklet")
      ? "Booklet"
      : "Inside left",
    69,
    -0.86,
    true,
  );
  panel(right, options, "Inside right", -69, -0.86, true);
  // The reverse of the tucked-in panel is unprinted stock.
  block(right, 0xe4dece, -69, 0, 0.82, 135, 128, 0.07);
  const seats: THREE.Group[] = [];
  function mount(wing: THREE.Group, x: number) {
    const liner = seat(wing, x, 0, -0.88);
    liner.rotation.y = PI;
    seats.push(clearTray(liner));
  }
  if (pair) mount(left, 69);
  mount(right, -69);
  return {
    root,
    seats,
    width: 466,
    height: 190,
    clearance: 84,
    pose(open, hover) {
      const first = smoothstep(open, 0, 0.57);
      const last = smoothstep(open, 0.43, 1);
      left.rotation.y = -(PI - 0.036) * first - 0.024 * hover;
      right.rotation.y = (PI - 0.036) * last;
      root.position.x = 67 * (first - last);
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
