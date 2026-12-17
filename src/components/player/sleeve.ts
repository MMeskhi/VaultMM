import * as THREE from "three";
import { block, mould, print, seat } from "./paper";
import type { Parts, Structure } from "./structure";

const { PI } = Math;
const width = 132;
const height = 130;
const board = 0.65;
const kraft = 0xb2a18c;

// Die-cut through the stock so that the thumb notch reveals the disc even
// when the viewer is looking along the mouth of the sleeve.
function cutSheet(
  face: THREE.Mesh<THREE.BufferGeometry, THREE.Material>,
  h: number,
  notch: "left" | "right" | "top",
  fullBleed = false,
) {
  const x = width / 2;
  const y = h / 2;
  const r = 13;
  const outline = new THREE.Shape();
  outline.moveTo(-x, -y);
  outline.lineTo(x, -y);
  if (notch === "right") outline.absarc(x, 0, r, -PI / 2, -1.5 * PI, true);
  outline.lineTo(x, y);
  if (notch === "top") outline.absarc(0, y, r, 0, -PI, true);
  outline.lineTo(-x, y);
  if (notch === "left") outline.absarc(-x, 0, r, PI / 2, -PI / 2, true);
  outline.closePath();

  const sheet = new THREE.ExtrudeGeometry(outline, {
    depth: board,
    bevelEnabled: false,
    curveSegments: 24,
  }).translate(0, 0, -board);
  const { position, uv } = sheet.attributes;
  for (let i = 0; i < position.count; i++) {
    uv.setXY(
      i,
      (position.getX(i) + x) / width,
      (position.getY(i) + y) / (fullBleed ? height : h),
    );
  }
  const rim = new THREE.MeshStandardMaterial({ color: kraft });
  const cut = new THREE.Mesh(sheet, [face.material, rim]);
  cut.userData.role = face.userData.role;
  if (!fullBleed) face.geometry.dispose();
  return cut;
}

function gatefold(options: Parts): Structure {
  const root = new THREE.Group();
  const spread = seat(root, 0, 0, 0);
  const binding = 7;
  const spine = seat(spread, 0, 0, -binding / 2);
  block(spine, kraft, -binding / 2, 0, board / 2, binding, height, board);
  const edge = print(options, "Spine", binding, height);
  edge.position.set(-binding / 2, 0, -0.02);
  edge.rotation.y = PI;
  spine.add(edge);
  const hinge = seat(spine, -binding, 0, 0);
  const left = seat(hinge, -width / 2, 0, binding / 2);
  const right = seat(spread, width / 2, 0, 0);

  for (const panel of [left, right]) {
    const stock = mould(panel);
    stock.block(kraft, 0, 0, -3, width, height, 1);
    const cover = print(
      options,
      panel === left ? "Front" : "Back",
      width,
      height,
    );
    cover.rotation.y = PI;
    cover.position.z = -3.52;
    const inside = panel === left ? "Inside left" : "Inside right";
    const role =
      panel === left &&
      !options.pair &&
      !options.maps.has(inside) &&
      options.maps.has("Booklet")
        ? "Booklet"
        : inside;
    const lining = print(options, role, width, height);
    lining.position.z = -2.48;
    panel.add(cover, lining);
    if (panel === left && !options.pair) {
      stock.assemble();
      continue;
    }

    // Use the lower strip of the interior print when the flap has no scan.
    const h = 57;
    const y = (h - height) / 2;
    const scanned = options.maps.has("Pocket");
    const paper = scanned ? print(options, "Pocket", width, h) : lining.clone();
    if (!scanned && !options.maps.has(role)) {
      paper.material = new THREE.MeshPhongMaterial({
        color: 0x332f2b,
        specular: 0x151515,
      });
    }
    const flap = cutSheet(paper, h, "top", !scanned);
    flap.position.set(0, y, -0.13);
    panel.add(flap);
    for (const side of [-1, 1]) {
      stock.block(kraft, side * (width / 2 - 1.4), y, -1.63, 2.8, h, 1.72);
    }
    stock.block(kraft, 0, -height / 2 + 1, -1.63, width, 2, 1.72);
    stock.assemble();
  }

  const seats = (options.pair ? [left, right] : [right]).map((panel) =>
    seat(panel, 0, 0, -1.63),
  );
  return {
    root,
    seats,
    width: 330,
    slide: seats.map(() => new THREE.Vector3(0, 52, 0)),
    pose(open, hover) {
      // Two real folds share the angle, keeping the printed spine rigid.
      spine.rotation.y = hinge.rotation.y =
        ((1 - open) * (PI - 0.035 * hover)) / 2;
      spread.position.x = THREE.MathUtils.lerp(-width / 2, binding / 2, open);
      const reveal = THREE.MathUtils.smoothstep(open, 0.53, 1);
      spread.position.y = -4 * reveal;
      for (const disc of seats) disc.position.y = 13 * reveal;
    },
  };
}

function slipcase(options: Parts): Structure {
  const root = new THREE.Group();
  const envelope = seat(root, 0, 0, 0);
  const depth = options.pair ? 5.8 : 3.6;
  const front = cutSheet(
    print(options, "Front", width, height),
    height,
    "right",
  );
  const back = cutSheet(
    print(options, "Back", width, height),
    height,
    options.pair ? "right" : "left",
  );
  front.position.z = depth / 2;
  back.rotation.y = PI;
  back.position.z = -depth / 2;
  envelope.add(front, back);
  const stock = mould(envelope);
  for (const side of [-1, 1]) {
    stock.block(
      kraft,
      0,
      side * (height / 2 - 1.5),
      0,
      width,
      3,
      depth - board * 2,
    );
  }

  const spine = print(options, "Spine", depth, height);
  spine.rotation.y = -PI / 2;
  spine.position.x = -width / 2 - 0.02;
  if (options.pair) {
    // Opposing slots, separated by a thin card, reveal both labels at once.
    stock.block(kraft, 0, 0, 0, width, height - 6, 0.5);
    stock.block(kraft, -65, 0, 1.2, 2, height - 6, 2);
    stock.block(kraft, 65, 0, -1.2, 2, height - 6, 2);
    spine.scale.x = 0.5;
    spine.position.z = depth / 4;
  } else {
    stock.block(kraft, -65, 0, 0, 2, height - 6, depth - board * 2);
  }
  stock.assemble();
  envelope.add(spine);
  const insert = options.maps.has("Insert")
    ? print(options, "Insert", 124, 124)
    : undefined;
  if (insert) {
    insert.position.z = options.pair ? 0.28 : -1.1;
    envelope.add(insert);
  }
  const slots = options.pair ? [-1, 1] : [1];
  const seats = slots.map((side) =>
    seat(envelope, 0, 0, options.pair ? side * 1.26 : 0),
  );
  return {
    root,
    seats,
    width: options.pair ? 340 : 265,
    clearance: 0,
    slide: slots.map((side) => new THREE.Vector3(side * 40, 0, 0)),
    pose(open, hover) {
      const distance = open * 90 + (1 - open) * hover * 4;
      envelope.position.x = options.pair ? 0 : -distance / 2;
      if (insert) insert.position.x = distance * 0.63;
      seats.forEach((disc, i) => {
        disc.position.x = slots[i] * distance;
      });
    },
  };
}

export function makeSleeve(options: Parts): Structure {
  return options.packaging === "Digisleeve"
    ? gatefold(options)
    : slipcase(options);
}
