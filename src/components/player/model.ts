import * as THREE from "three";
import { type AlbumInput, slots } from "@/catalog/album";
import { makeBox } from "./box";
import { makeCase } from "./case";
import { makeDisc } from "./disc";
import { makeDigipak, makeFolio } from "./foldout";
import { makeSleeve } from "./sleeve";
import type { Parts, Structure } from "./structure";

export type Copy = Pick<AlbumInput, "artist" | "title" | "packaging"> & {
  artwork: { id: string; role: string; preview?: string }[];
  discNames: string[];
};

export function dispose(root: THREE.Object3D) {
  const resources = new Set<
    THREE.BufferGeometry | THREE.Material | THREE.Texture
  >();
  root.traverse((object) => {
    if (!(object instanceof THREE.Mesh)) return;
    if (object instanceof THREE.InstancedMesh) object.dispose();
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

function textureUrl(photo: Copy["artwork"][number]) {
  if (photo.preview?.startsWith("blob:")) return photo.preview;
  return `/artwork/${photo.id}?texture${photo.preview ? "&preview" : ""}`;
}
async function load(photo: Copy["artwork"][number], signal: AbortSignal) {
  const image = new Image();
  const cancel = () => image.removeAttribute("src");
  signal.addEventListener("abort", cancel, { once: true });
  try {
    image.src = textureUrl(photo);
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

const designs = {
  "Jewel case": makeCase,
  "Double jewel case": makeCase,
  Digipak: makeDigipak,
  Digisleeve: makeSleeve,
  "Cardboard sleeve": makeSleeve,
  "Box set": makeBox,
  Other: makeFolio,
} satisfies Record<Parts["packaging"], (options: Parts) => Structure>;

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
      const map = await load(photo, signal);
      if (map) maps.set(role, map);
    }),
  );
  signal.throwIfAborted();
  const design: Structure = designs[packaging]({
    title,
    artist,
    packaging,
    maps,
    pair,
    count: copy.discNames.length,
  });
  const mounts = design.seats.map((tray, index) => {
    const disc = new THREE.Group();
    disc.add(
      makeDisc(
        maps.get(`Disc ${index + 1}`),
        title,
        artist,
        index + 1,
        copy.discNames[index],
      ),
    );
    return { tray, disc, slide: design.slide?.[index] };
  });
  let revision = 0;
  function changeDisc(number: number) {
    const current = ++revision;
    const role = `Disc ${number}`;
    const photo = artwork.find((p) => p.role === role);
    const { disc } = mounts[0];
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
    return load(photo, signal).then((texture) => {
      if (!texture || current !== revision || signal.aborted) return;
      const print = surface.getObjectByName("print");
      if (print instanceof THREE.Mesh) {
        print.material.map?.dispose();
        print.material.map = texture;
        print.material.needsUpdate = true;
      }
    });
  }
  return { design, mounts, changeDisc, tint: tint(maps.get("Front")) };
}
