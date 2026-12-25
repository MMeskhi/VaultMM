import * as THREE from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { stock } from "./stock";
import type { Parts } from "./structure";

// A paper insert for surfaces that haven't been photographed.
export function insert(side: string, title: string, artist: string) {
  const sheet = document.createElement("canvas");
  sheet.width = 1024;
  sheet.height = 1024;
  const ctx = sheet.getContext("2d");
  if (!ctx) throw new Error("Unable to print album insert");
  const { ink, paper, signal } = stock;
  const dark = side === "Back";
  ctx.fillStyle = dark ? stock.primary : paper;
  ctx.fillRect(0, 0, sheet.width, sheet.height);
  ctx.fillStyle = dark ? paper : ink;
  const front = side === "Front";
  ctx.font = "bold 25px monospace";
  ctx.fillText("VAULTMM", 52, 74);
  ctx.textAlign = "right";
  ctx.fillText("COMPACT DISC", 968, 74);
  ctx.fillRect(52, 98, 916, 3);
  ctx.textAlign = "left";
  ctx.font = 'bold 48px "Roboto Condensed", sans-serif';
  ctx.fillText(artist, 52, front ? 179 : 857, 916);
  ctx.font = 'italic 112px "Newsreader Variable", Georgia, serif';
  ctx.fillText(title, 45, front ? 294 : 972, 923);
  ctx.translate(512, front ? 829 : 454);
  ctx.fillStyle = signal;
  ctx.beginPath();
  ctx.arc(0, 0, front ? 474 : 290, 0, 2 * Math.PI);
  ctx.fill();
  ctx.strokeStyle = dark ? paper : ink;
  ctx.lineWidth = front ? 13 : 7;
  for (let i = 1; i <= 16; i++) {
    ctx.beginPath();
    ctx.arc((16 - i) * 5, 0, i * (front ? 27 : 16), 0, 2 * Math.PI);
    ctx.stroke();
  }
  const map = new THREE.CanvasTexture(sheet);
  map.colorSpace = THREE.SRGBColorSpace;
  return map;
}

// A single tile per copy. Short overlapping fibres break up the surface
// normal while the original scan stays untouched, including its ink colors.
export function fibres() {
  const size = 256;
  const pixels = new Uint8Array(size * size);
  let seed = 1637;
  function random() {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
    return seed / 4294967296;
  }
  for (let i = 0; i < pixels.length; i++) pixels[i] = 64 + 128 * random();
  for (let i = 0; i < 12000; i++) {
    const x = random() * size,
      y = random() * size;
    const angle = random() * Math.PI;
    const dx = Math.cos(angle),
      dy = Math.sin(angle);
    const shade = random() * 255;
    for (let j = 0; j < 5; j++) {
      const row = Math.floor(y + dy * j) & 255;
      const col = Math.floor(x + dx * j) & 255;
      const index = row * size + col;
      pixels[index] = (pixels[index] + shade) * 0.5;
    }
  }
  const map = new THREE.DataTexture(pixels, size, size, THREE.RedFormat);
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(1.6, 1.6);
  map.magFilter = THREE.LinearFilter;
  map.minFilter = THREE.LinearMipmapLinearFilter;
  map.generateMipmaps = true;
  map.needsUpdate = true;
  return map;
}

export function print(
  options: Parts,
  role: string,
  width: number,
  height: number,
) {
  const { title, artist, maps } = options;
  const paper =
    role === "Booklet" ||
    role === "Inside cover" ||
    options.packaging === "Jewel case" ||
    options.packaging === "Double jewel case";
  options.grain ??= fibres();
  const stock = {
    bumpMap: options.grain,
    bumpScale: paper ? 0.23 : 0.54,
    specular: paper ? 0x282624 : 0x1c1a18,
    shininess: paper ? 36 : 12,
  };
  // Leave bare stock beneath the clear trays when no lining was photographed.
  const underDisc =
    role === "Inside right" ||
    (options.pair && (role === "Inside left" || role === "Interior"));
  if (underDisc && !maps.has(role)) {
    return new THREE.Mesh(
      new THREE.PlaneGeometry(width, height),
      new THREE.MeshPhongMaterial({ color: 0xd5cfc2, ...stock }),
    );
  }
  const map = maps.get(role) ?? insert(role, title, artist);
  const landscape = role === "Spine" && map.width > map.height;
  const geometry = landscape
    ? new THREE.PlaneGeometry(height, width).rotateZ(-Math.PI / 2)
    : new THREE.PlaneGeometry(width, height);
  const plane = new THREE.Mesh(
    geometry,
    new THREE.MeshPhongMaterial({
      ...stock,
      color: 0xdadada,
      map,
      emissive: 0x939393,
      emissiveMap: map,
    }),
  );
  if (maps.has(role)) plane.userData.role = role;
  if (role === "Booklet" && maps.has(role)) plane.name = "removableBooklet";
  return plane;
}

function finish(color: number) {
  return new THREE.MeshPhongMaterial({ color, specular: 0x151515 });
}

// Keep each moving panel independent, batching its fixed parts by material.
export function mould(parent: THREE.Group) {
  const parts = new Map<number | THREE.Material, THREE.BufferGeometry[]>();
  function block(
    material: number | THREE.Material,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    radius = 0.2,
  ) {
    const shape = new RoundedBoxGeometry(w, h, d, 1, radius);
    const batch = parts.get(material) ?? [];
    batch.push(shape.translate(x, y, z));
    parts.set(material, batch);
  }
  function assemble() {
    for (const [key, shapes] of parts) {
      const material = typeof key === "number" ? finish(key) : key;
      const geometry =
        shapes.length === 1 ? shapes[0] : mergeGeometries(shapes);
      parent.add(new THREE.Mesh(geometry, material));
    }
    parts.clear();
  }
  return { block, assemble };
}

export function block(
  parent: THREE.Object3D,
  color: number,
  x: number,
  y: number,
  z: number,
  w: number,
  h: number,
  d: number,
  radius = 0.2,
) {
  const mesh = new THREE.Mesh(
    new RoundedBoxGeometry(w, h, d, 1, radius),
    finish(color),
  );
  mesh.position.set(x, y, z);
  parent.add(mesh);
  return mesh;
}
export function seat(parent: THREE.Group, x: number, y: number, z: number) {
  const anchor = new THREE.Group();
  anchor.position.set(x, y, z);
  parent.add(anchor);
  return anchor;
}

export function hub(
  parent: THREE.Group,
  x: number,
  z: number,
  color = 0x262528,
) {
  const anchor = seat(parent, x, 0, z + 1.5);
  const resin = new THREE.MeshPhongMaterial({
    color,
    specular: 0x555555,
    shininess: 33,
  });
  const rings = mergeGeometries([
    new THREE.TorusGeometry(60.8, 0.58, 8, 144).translate(0, 0, -0.96),
    new THREE.RingGeometry(7.3, 11, 80).translate(0, 0, -1.38),
  ]);
  const teeth = new THREE.InstancedMesh(
    new RoundedBoxGeometry(3.5, 2.1, 2.5, 1, 0.4),
    resin,
    12,
  );
  const matrix = new THREE.Matrix4();
  for (let i = 0; i < 12; i++) {
    const angle = (i * Math.PI) / 6;
    teeth.setMatrixAt(
      i,
      matrix
        .makeRotationZ(angle)
        .setPosition(5.55 * Math.cos(angle), 5.55 * Math.sin(angle), -0.22),
    );
  }
  anchor.add(new THREE.Mesh(rings, resin), teeth);
  return anchor;
}

// A thin booklet sits behind a printed retaining flap. Its upper edge and
// stepped page block remain visible even before a booklet scan is supplied.
export function pocket(parent: THREE.Group, options: Parts, z: number) {
  const page = print(options, "Booklet", 118, 118);
  page.position.set(0, 2, z + 0.88);
  // Keep the loose paper block with its cover when it clears the flap.
  block(page, 0xeae4d6, 0, 0, -0.46, 119, 119, 0.8);
  page.userData.pocket = true;
  parent.add(page);
  const flap = block(parent, 0xb9ab95, 0, -43, z + 1.18, 130, 41, 0.5);
  if (options.maps.has("Booklet")) flap.userData.role = "Booklet";
  block(parent, 0xe6decc, 0, -23, z + 1.46, 130, 0.65, 0.1);
  for (const side of [-1, 1])
    block(parent, 0xb9ab95, side * 63, -43, z + 0.5, 3, 41, 1);
}
