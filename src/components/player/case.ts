import * as THREE from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";

import { seat as anchor, block, hub, mould, print } from "./paper";
import type { Parts, Structure } from "./structure";

// Two soft studio lights reflected in the clear acrylic, moving with the view.
function acrylic() {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    vertexShader: `
      varying vec3 reflection;
      void main() {
        vec4 point = modelViewMatrix * vec4(position, 1.0);
        reflection = reflect(normalize(point.xyz), normalize(normalMatrix * normal));
        gl_Position = projectionMatrix * point;
      }
    `,
    fragmentShader: `
      varying vec3 reflection;
      void main() {
        vec3 ray = normalize(reflection);
        float window = dot(ray.xy, vec2(.84, -.54));
        float sheen = smoothstep(.21, .212, window) * (1.0 - smoothstep(.212, .35, window));
        float strip = 1.0 - smoothstep(.025, .045, abs(window + .2));
        float edge = pow(1.0 - abs(ray.z), 4.0);
        gl_FragColor = vec4(.94, .97, 1.0, .023 + .10 * sheen + .085 * strip + .13 * edge);
        #include <colorspace_fragment>
      }
    `,
  });
}

function ribs(
  geometry: THREE.BufferGeometry,
  material: THREE.Material,
  count: number,
  dx: number,
  dy: number,
) {
  const row = new THREE.InstancedMesh(geometry, material, count);
  const matrix = new THREE.Matrix4();
  for (let i = 0; i < count; i++) {
    row.setMatrixAt(i, matrix.makeTranslation(i * dx, i * dy, 0));
  }
  return row;
}

export function makeCase(options: Parts): Structure {
  const { maps, pair, packaging } = options;
  const trayColor = options.plan?.tray ?? "Black";
  const white = trayColor === "White",
    clear = trayColor === "Clear";
  const plastic = white ? 0xeeeae2 : clear ? 0xcad3d5 : 0x27272a;
  const swing = packaging === "Double jewel case";
  const root = new THREE.Group();
  const base = new THREE.Group();
  const lid = new THREE.Group();
  const tray = new THREE.Group();
  root.add(base, lid, tray);
  const bottom = mould(base);
  const top = mould(lid);

  const resin = new THREE.MeshPhongMaterial({
    color: plastic,
    specular: 0x404044,
    shininess: 28,
  });
  const black = new THREE.MeshPhongMaterial({
    color: white ? 0xd1cec6 : clear ? 0x9ca7ab : 0x101113,
    specular: 0x333337,
  });
  const rim = new THREE.MeshPhongMaterial({
    color: 0x818585,
    specular: 0xb8babb,
    shininess: 18,
  });
  const glint = new THREE.MeshPhongMaterial({
    color: 0xe8eeee,
    specular: 0xffffff,
  });

  const glass = acrylic();
  function face(
    group: THREE.Group,
    role: string,
    w: number,
    h: number,
    x: number,
    z: number,
    angle = 0,
    gloss = false,
  ) {
    const plane = print(options, role, w, h);
    plane.position.set(x, 0, z);
    plane.rotation.y = angle;
    group.add(plane);
    if (gloss) {
      const pane = new THREE.Mesh(plane.geometry, glass);
      pane.userData.role = plane.userData.role;
      pane.position.copy(plane.position);
      pane.rotation.copy(plane.rotation);
      pane.translateZ(0.48);
      group.add(pane);
    }
    return plane;
  }
  const depth = swing ? 7 : 0;
  const onLid = pair && !swing;
  lid.position.set(-66, 0, onLid || swing ? 6.3 : 4);
  bottom.block(rim, 0, 0, -3.8 - depth, 142, 125, 2.2, 0.5);
  bottom.block(black, -68.7, 0, -0.2 - depth / 2, 4.6, 124, 8.8 + depth);
  face(base, "Back", 138, 122, 0, -4.95 - depth, Math.PI, true);
  face(base, "Spine", 8.6 + depth, 122, -71.05, -0.2 - depth / 2, -Math.PI / 2);
  const center = 73.5;
  if (!onLid && (maps.has("Inside cover") || maps.has("Booklet"))) {
    // Both printed faces leave together. The clear pane stays in the lid.
    const book = anchor(lid, center, 0, -0.2);
    book.name = "removableBooklet";
    book.userData.jewel = true;
    block(book, 0xf5eedf, 0, 0, 0, 123, 121, 2.2);
    face(book, "Front", 122, 121, 0, 1.15);
    const reverse = face(
      book,
      maps.has("Inside cover") ? "Inside cover" : "Booklet",
      123,
      121,
      0,
      -1.15,
      Math.PI,
    );
    reverse.name = "";
    reverse.userData.readBook = true;
    const pane = new THREE.Mesh(new THREE.PlaneGeometry(125, 123), glass);
    pane.position.set(center, 0, 1.43);
    pane.userData.role = "Front";
    lid.add(pane);
  } else {
    top.block(rim, center, 0, -0.2, 126, 125, 2.2, 0.5);
    face(lid, "Front", 122, 121, center, 0.95, 0, true);
    if (!onLid) face(lid, "Inside cover", 123, 121, center, -1.35, Math.PI);
  }
  // Ribbed black hinge strip, acrylic edges and retaining tabs.
  bottom.block(black, -63.3, 0, 1 - depth / 2, 15, 122, 7.6 + depth);
  bottom.block(rim, 70, 0, -0.9 - depth / 2, 1.6, 122, 4.8 + depth);
  const hinge = ribs(
    new RoundedBoxGeometry(0.52, 121, 0.5, 1, 0.2),
    resin,
    18,
    0.8,
    0,
  );
  hinge.position.set(-70.1, 0, 4.8);
  base.add(hinge);
  for (const sign of [-1, 1]) {
    bottom.block(
      rim,
      0,
      sign * 61.7,
      -1.7 - depth / 2,
      141.5,
      1.25,
      5.5 + depth,
    );
    top.block(rim, 65.8, sign * 61.85, -1.85, 141, 1.25, 5.7);
    top.block(glint, 65.8, sign * 62, 1.02, 140, 0.42, 0.36);
    top.block(black, center, sign * 60.7, 0.92, 122.5, 0.42, 0.3);
    top.block(rim, 135.9, sign * 40, -1.68, 1.15, 24, 5.4);
    top.block(black, center + sign * 61.5, 0, 0.93, 0.64, 121.5, 0.3);
    top.block(glint, center + sign * 62.4, 0, 1.15, 0.52, 123, 0.4);
    for (const x of [32, 114]) {
      top.block(rim, x, sign * 60, -1.66, 8.7, 4, 0.5);
      top.block(glint, x, sign * 58.25, -1.92, 8, 0.37, 0.24);
    }
  }

  top.assemble();
  bottom.assemble();

  function bed(group: THREE.Group, role: string, d = 2.7) {
    const bed = block(group, plastic, 6, 0, -d / 2, 126, 123, d, 0.5);
    if (clear) {
      Object.assign(bed.material, {
        transparent: true,
        depthWrite: false,
        opacity: 0.2,
        shininess: 95,
      });
      if (!maps.has(role)) face(group, role, 125.7, 122.7, 6, -d + 0.05);
    }
    if (maps.has(role)) face(group, role, 125.7, 122.7, 6, 0.05);
    return hub(group, 5, 0.06, plastic);
  }
  const seats: THREE.Group[] = [];
  const leaf = anchor(root, -57, 0, 6);
  if (swing) {
    // A thick two-level case. The upper tray pivots over the booklet.
    tray.position.z = -depth;
    block(tray, plastic, 6, 0, -2.5, 126, 123, 2.4);
    const upper = anchor(leaf, 57, 0, -5);
    seats.push(bed(upper, "Front tray"));
    const back = bed(tray, "Back tray");
    if (pair) seats.push(back);
    const clips = mould(leaf);
    for (const sign of [-1, 1]) {
      clips.block(0x111114, 1.4, sign * 52, -3, 2.5, 14, 8);
      clips.block(0x969799, 1, sign * 52, 0, 2.8, 14, 2.4, 0.9);
    }
    clips.assemble();
    // Recessed rings on the underside and ribbed finger grip on the free edge.
    const ridges = mergeGeometries(
      [15, 56, 59].map(
        (radius) => new THREE.TorusGeometry(radius, 0.38, 6, 120),
      ),
    );
    const ridge = new THREE.Mesh(ridges, black);
    ridge.position.set(5, 0, -2.72);
    const grip = ribs(
      new RoundedBoxGeometry(2, 0.7, 3, 1, 0.2),
      new THREE.MeshPhongMaterial({ color: 0x919198, specular: 0x151515 }),
      13,
      0,
      2,
    );
    grip.position.set(67.5, -12, 0);
    grip.userData.turn = true;
    upper.add(ridge, grip);
  } else {
    if (onLid) {
      const left = anchor(lid, center + 5, 0, -1.4);
      left.rotation.y = Math.PI;
      seats.push(bed(left, "Inside cover", 1.9));
    }
    seats.push(bed(tray, "Tray"));
  }
  return {
    root,
    seats,
    swing,
    width: 318,
    pose(open, hover, turn) {
      root.position.x = 66 * open;
      lid.rotation.y = -open * (Math.PI - 0.045) - hover * 0.024;
      leaf.rotation.y = -turn * (Math.PI - 0.025);
      leaf.position.z = 6 + 5 * turn;
    },
  };
}
