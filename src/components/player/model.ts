import * as THREE from "three";
import { type AlbumInput, slots } from "@/catalog/album";
import { makeCase } from "./case";
import { makeDisc } from "./disc";

export type Copy = Pick<AlbumInput, "artist" | "title" | "packaging"> & {
  artwork: { id: string; role: string }[];
  discNames: string[];
};

export function dispose(root: THREE.Object3D) {
  const resources = new Set<
    THREE.BufferGeometry | THREE.Material | THREE.Texture
  >();
  root.traverse((object) => {
    if (!(object instanceof THREE.Mesh)) return;
    resources.add(object.geometry);
    const materials = Array.isArray(object.material)
      ? object.material
      : [object.material];
    for (const material of materials) {
      resources.add(material);
      if (material.map) resources.add(material.map);
    }
  });
  for (const resource of resources) resource.dispose();
}

// Sample only the same-origin texture. CSS mixes this color with paper.
function tint(front?: THREE.Texture) {
  const sample = document.createElement("canvas").getContext("2d");
  if (!sample || !(front?.image instanceof HTMLImageElement)) return;
  sample.drawImage(front.image, 0, 0, 1, 1);
  const [r, g, b] = sample.getImageData(0, 0, 1, 1).data;
  return `rgb(${r} ${g} ${b})`;
}

async function load(id: string, signal: AbortSignal) {
  const image = new Image();
  const cancel = () => image.removeAttribute("src");
  signal.addEventListener("abort", cancel, { once: true });
  try {
    image.src = `/artwork/${id}?texture`;
    await image.decode();
    const texture = new THREE.Texture(image);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.anisotropy = 4;
    texture.needsUpdate = true;
    return texture;
  } catch {
    // A missing scan should never prevent opening the rest of the album.
    return undefined;
  } finally {
    signal.removeEventListener("abort", cancel);
  }
}

export async function buildModel(copy: Copy, signal: AbortSignal) {
  const { title, artist, packaging, artwork } = copy;
  const maps = new Map<string, THREE.Texture>();
  const pair = copy.discNames.length === 2;
  const roles = slots(packaging, pair ? 2 : 1);
  if (!pair) roles.push("Booklet");
  await Promise.all(
    roles.map(async (role) => {
      const photo = artwork.find((p) => p.role === role);
      if (!photo) return;
      const map = await load(photo.id, signal);
      if (map) maps.set(role, map);
    }),
  );
  signal.throwIfAborted();
  const { base, lid, tray, left } = makeCase(
    packaging,
    maps,
    title,
    artist,
    pair,
  );
  const disc = new THREE.Group();
  const rightNumber = pair ? 2 : 1;
  disc.add(
    makeDisc(
      maps.get(`Disc ${rightNumber}`),
      title,
      artist,
      rightNumber,
      copy.discNames[rightNumber - 1],
    ),
  );
  const mounts = [{ tray, disc }];
  if (pair)
    mounts.unshift({
      tray: left,
      disc: makeDisc(maps.get("Disc 1"), title, artist, 1, copy.discNames[0]),
    });
  let revision = 0;
  function changeDisc(number: number) {
    const current = ++revision;
    const role = `Disc ${number}`;
    const photo = artwork.find((p) => p.role === role);
    dispose(disc);
    disc.clear();
    const surface = makeDisc(
      undefined,
      title,
      artist,
      number,
      copy.discNames[number - 1],
    );
    disc.add(surface);
    if (!photo) return;
    return load(photo.id, signal).then((texture) => {
      if (!texture || current !== revision || signal.aborted) return;
      const print = surface.getObjectByName("print");
      if (print instanceof THREE.Mesh) {
        print.material.map?.dispose();
        print.material.map = texture;
        print.material.needsUpdate = true;
      }
    });
  }
  return { base, lid, tray, mounts, changeDisc, tint: tint(maps.get("Front")) };
}
