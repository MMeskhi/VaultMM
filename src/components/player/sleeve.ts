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
  notch: "left" | "right",
) {
  const x = width / 2;
  const y = h / 2;
  const r = 13;
  const outline = new THREE.Shape();
  outline.moveTo(-x, -y);
  outline.lineTo(x, -y);
  if (notch === "right") outline.absarc(x, 0, r, -PI / 2, -1.5 * PI, true);
  outline.lineTo(x, y);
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
    uv.setXY(i, (position.getX(i) + x) / width, (position.getY(i) + y) / h);
  }
  const rim = new THREE.MeshStandardMaterial({ color: kraft });
  const cut = new THREE.Mesh(sheet, [face.material, rim]);
  cut.userData.role = face.userData.role;
  face.geometry.dispose();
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

  const places = options.plan?.places ?? (options.pair ? [0, 1] : [1]);
  const inner = options.plan?.inner;
  // An inward-opening lip lifts away from the spine as the spread flattens.
  const lips: THREE.Group[] = [];
  for (const panel of [left, right]) {
    const index = panel === left ? 0 : 1;
    const side = index === 0 ? -1 : 1;
    const inset = index === inner;
    const lip = seat(panel, inset ? (side * width) / 2 : 0, 0, -1.65);
    const sheet = seat(lip, -lip.position.x, 0, 1.65);
    lips.push(lip);
    const stock = mould(panel);
    const hasBook = panel === left && options.maps.has("Booklet");
    const disc = places.includes(index);
    // The booklet has a separate channel behind the disc on two-CD copies.
    if (hasBook && disc) {
      stock.block(kraft, 0, 0, -3.38, width, height, 0.24);
      stock.block(kraft, 0, 0, -2.6, width, height, 0.2);
      for (const sign of [-1, 1])
        stock.block(kraft, 0, sign * 63.5, -2.98, width, 3, 0.56);
      stock.block(kraft, 64.5, 0, -2.98, 3, height - 6, 0.56);
    } else stock.block(kraft, 0, 0, -3, width, height, 1);
    const cover = print(
      options,
      panel === left ? "Front" : "Back",
      width,
      height,
    );
    cover.rotation.y = PI;
    cover.position.z = -3.52;
    const inside = panel === left ? "Inside left" : "Inside right";
    const pocket = disc || panel === left;
    const face = print(options, inside, width, height);
    const cut = disc && options.plan?.notch;
    const lining = cut
      ? cutSheet(face, height, (index === 0) !== inset ? "left" : "right")
      : face;
    lining.position.z = pocket ? -0.13 : -2.48;
    panel.add(cover);
    sheet.add(lining);
    if (hasBook) {
      const page = print(options, "Booklet", 120, 120);
      page.position.z = disc ? -2.77 : -1.19;
      page.userData.exitLeft = disc && !inset ? 198 : 129;
      const thickness = disc ? 0.38 : 0.88;
      block(page, 0xf4eee1, 0, 0, -thickness / 2 - 0.025, 120, 120, thickness);
      panel.add(page);
      // Preserve the printed panel's own artwork role for texture loading.
      lining.userData.readBook = true;
    }
    if (pocket) {
      // The full interior print forms the pocket. Glue three edges and
      // leave the outer edge open for the 1.2 mm disc.
      if (!cut) block(sheet, kraft, 0, 0, -0.475, width, height, board);
      for (const side of [-1, 1])
        stock.block(kraft, 0, side * (height / 2 - 1.5), -1.65, width, 3, 1.7);
      const glued = side * (inset ? 1 : -1) * (width / 2 - 1.5);
      stock.block(kraft, glued, 0, -1.65, 3, height - 6, 1.7);
    }
    stock.assemble();
  }

  const sides = places.map((i) => (i === 0 ? -1 : 1));
  const exits = places.map((i, n) => (i === inner ? -sides[n] : sides[n]));
  const seats = places.map((i) => seat(lips[i], -lips[i].position.x, 0, 0));
  const revealDistance = width / 2 + 2;
  return {
    root,
    seats,
    width: options.pair ? 460 : 396,
    slide: exits.map(
      (side, i) =>
        new THREE.Vector3(side * 64, 0, places[i] === inner ? 3.2 : 0),
    ),
    pose(open, hover) {
      // Two real folds share the angle, keeping the printed spine rigid.
      spine.rotation.y = hinge.rotation.y =
        ((1 - open) * (PI - 0.035 * hover)) / 2;
      if (inner !== undefined)
        lips[inner].rotation.y =
          (inner === 0 ? -1 : 1) *
          0.05 *
          THREE.MathUtils.smoothstep(open, 0.58, 0.86);
      const distance =
        revealDistance *
        THREE.MathUtils.smoothstep(open, inner === undefined ? 0.53 : 0.82, 1);
      spread.position.x =
        THREE.MathUtils.lerp(-width / 2, binding / 2, open) -
        (sides.reduce(
          (sum, side, i) => sum + (places[i] === inner ? 0 : side),
          0,
        ) *
          distance) /
          2;
      seats.forEach((disc, i) => {
        disc.position.x = -lips[places[i]].position.x + exits[i] * distance;
      });
    },
  };
}

function slipcase(options: Parts): Structure {
  const root = new THREE.Group();
  const envelope = seat(root, 0, 0, 0);
  const depth = options.pair ? 5.8 : 3.6;
  function cover(role: string, notch: "left" | "right") {
    const face = print(options, role, width, height);
    if (options.plan?.notch !== false) return cutSheet(face, height, notch);
    const layer = seat(envelope, 0, 0, 0);
    block(layer, kraft, 0, 0, -board / 2 - 0.01, width, height, board);
    layer.add(face);
    return layer;
  }
  const front = cover("Front", "right");
  const back = cover("Back", options.pair ? "right" : "left");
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
