import * as THREE from "three";
import { layoutPlan } from "@/catalog/packaging";
import { type Photo, textureUrl } from "./artwork";
import { makeBox } from "./box";
import { makeCase } from "./case";
import { makeDiscs, printedLabel } from "./disc";
import { makeDigipak, makeFolio } from "./foldout";
import { insert } from "./paper";
import { makeSleeve } from "./sleeve";
import { wrap } from "./slipcase";
import {
  cachedSpine,
  coverPalette,
  drawSpine,
  loadSpineFonts,
  type SpineDetails,
  spineArtwork,
  spineSize,
  spineThumbnail,
} from "./spine";
import type { Parts, Structure } from "./structure";

export type Copy = SpineDetails & {
  artwork: Photo[];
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
      if (material.bumpMap) resources.add(material.bumpMap);
      if (material.emissiveMap) resources.add(material.emissiveMap);
    }
  });
  for (const resource of resources) resource.dispose();
}

// Sample only the same-origin texture. CSS mixes this color with paper.
function tint(front?: HTMLImageElement | HTMLCanvasElement) {
  if (!front) return;
  const pixel = document.createElement("canvas");
  pixel.width = pixel.height = 1;
  const sample = pixel.getContext("2d", { willReadFrequently: true });
  if (!sample) return;
  sample.drawImage(front, 0, 0, 1, 1);
  const [r, g, b] = sample.getImageData(0, 0, 1, 1).data;
  return `rgb(${r} ${g} ${b})`;
}

// Local editor previews bypass the server's 1280px texture resize.
function fit(image: HTMLImageElement) {
  const { naturalWidth: w, naturalHeight: h } = image;
  const scale = 1280 / Math.max(w, h);
  if (scale >= 1) return image;
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(w * scale));
  canvas.height = Math.max(1, Math.round(h * scale));
  const ctx = canvas.getContext("2d");
  if (!ctx) return image;
  ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
  return canvas;
}

async function load(photo: Photo, signal: AbortSignal) {
  if (signal.aborted) return;
  const image = new Image();
  const cancel = () => image.removeAttribute("src");
  signal.addEventListener("abort", cancel, { once: true });
  try {
    image.decoding = "async";
    image.fetchPriority = photo.role === "Front" ? "high" : "auto";
    image.src = textureUrl(photo);
    await image.decode();
    if (!signal.aborted) return fit(image);
  } catch {
    // A missing scan should never prevent opening the rest of the album.
    return undefined;
  } finally {
    signal.removeEventListener("abort", cancel);
  }
}

// A texture with no image allocates no GPU storage until its first upload.
function texture(image?: HTMLImageElement | HTMLCanvasElement) {
  const map = new THREE.Texture(image);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;
  if (image) map.needsUpdate = true;
  return map;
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

export function buildModel(
  copy: Copy,
  signal: AbortSignal,
  redraw: (texture: THREE.Texture) => void,
) {
  const { title, artist, packaging, artwork } = copy;
  const pair = copy.discNames.length === 2;
  const plan = layoutPlan(packaging, copy.discNames.length, copy.layout);
  const photos = new Map<string, Photo>();
  for (const photo of artwork) {
    if (photo.role === "Spine") continue;
    // The last page faces the disc when the booklet is clipped into a jewel lid.
    if (
      !photos.has(photo.role) ||
      (plan.jewelInsert && photo.role === "Booklet")
    )
      photos.set(photo.role, photo);
  }
  let front: HTMLCanvasElement | HTMLImageElement | undefined;
  signal.throwIfAborted();
  const maps = new Map<string, THREE.Texture>();
  const binding = document.createElement("canvas");
  const cover = photos.get("Front");
  const back = photos.get("Back");
  const preview = cover?.preview || back?.preview;
  const frontUrl = !preview ? spineThumbnail(cover?.id) : undefined;
  const backUrl = !preview ? spineThumbnail(back?.id) : undefined;
  const cached = cachedSpine(frontUrl || backUrl);
  let printColors = cached?.colors ?? coverPalette();
  drawSpine(binding, copy, copy.discNames.length, printColors);
  const spine = texture(binding);
  maps.set("Spine", spine);
  for (const role of photos.keys()) {
    if (role.startsWith("Disc ")) continue;
    if (
      pair &&
      role === "Booklet" &&
      plan.booklet === undefined &&
      !plan.jewelInsert
    )
      continue;
    maps.set(role, texture());
  }
  const parts: Parts = {
    plan,
    binding: spineSize(packaging, copy.discNames.length, copy.layout)[1],
    title,
    artist,
    packaging,
    maps,
    pair,
    count: copy.discNames.length,
  };
  const bare = designs[packaging](parts);
  const design = plan.slipcase ? wrap(bare, parts) : bare;
  if (
    pair &&
    plan.places[0] === 1 &&
    packaging !== "Digipak" &&
    packaging !== "Digisleeve"
  ) {
    design.seats = [...design.seats].reverse();
    if (design.slide) design.slide = [...design.slide].reverse();
  }
  // Decode only the surfaces in this model. Compilation can run in parallel.
  const jobs: Promise<void>[] = [];
  const pending = new Map<THREE.Texture, () => void>();
  function paintSpine(colors = printColors) {
    printColors = colors;
    drawSpine(binding, copy, copy.discNames.length, printColors);
    spine.needsUpdate = true;
    redraw(spine);
  }
  void loadSpineFonts()?.then(() => {
    if (!signal.aborted) paintSpine();
  });
  // Match the shelf's thumbnail palette without blocking the first frame.
  let printed = Boolean(cached);
  if (!printed && (frontUrl || backUrl)) {
    void spineArtwork(frontUrl, backUrl, signal).then((print) => {
      if (print && !signal.aborted) {
        printed = true;
        paintSpine(print.colors);
      }
    });
  }
  function populate(
    map: THREE.Texture,
    photo: Photo,
    request: AbortSignal,
    fallback: () => THREE.CanvasTexture | null,
    initial = true,
  ) {
    function apply(image: HTMLImageElement | HTMLCanvasElement) {
      // A late scan can have a different size from the temporary print.
      if (map.image) map.dispose();
      map.image = image;
      map.needsUpdate = true;
      redraw(map);
    }
    function print() {
      if (request.aborted || map.image) return;
      const sheet = fallback();
      if (sheet) apply(sheet.image);
    }
    if (initial) pending.set(map, print);
    const job = load(photo, request).then((scan) => {
      pending.delete(map);
      if (request.aborted) return;
      if (!scan) return print();
      if (photo.role === "Front" || (!front && photo.role === "Back")) {
        front = scan;
        if (!printed) paintSpine(coverPalette(scan));
      }
      apply(scan);
    });
    if (initial) jobs.push(job);
  }

  async function prepareArtwork(limit = 1800) {
    // Don't stall on a missing scan. Keep its request alive to replace the
    // generated print if it arrives after the first frame.
    signal.throwIfAborted();
    const { promise: deadline, resolve } = Promise.withResolvers<void>();
    const release = () => resolve();
    const timer = setTimeout(release, limit);
    signal.addEventListener("abort", release, { once: true });
    try {
      await Promise.race([Promise.all(jobs), deadline]);
      signal.throwIfAborted();
      for (const print of pending.values()) print();
      pending.clear();
    } finally {
      clearTimeout(timer);
      signal.removeEventListener("abort", release);
    }
  }
  // Designs choose between an insert and booklet, and can share a single
  // print across multiple pockets. Only request the scans actually used.
  const used = new Set<string>();
  design.root.traverse(({ userData }) => {
    if (userData.role) used.add(userData.role);
  });
  for (const role of used) {
    const map = maps.get(role);
    const photo = photos.get(role);
    if (!map || !photo) continue;
    populate(map, photo, signal, () => insert(role, title, artist));
  }

  let labels = new AbortController();
  signal.addEventListener("abort", () => labels.abort(), { once: true });
  function label(number: number, initial = true) {
    const photo = photos.get(`Disc ${number}`);
    const fallback = () =>
      printedLabel(title, artist, number, copy.discNames[number - 1]);
    if (!photo) return fallback();
    const map = initial ? texture() : (fallback() ?? texture());
    populate(map, photo, labels.signal, fallback, initial);
    return map;
  }
  const discs = makeDiscs(design.seats.map((_, index) => label(index + 1)));
  const mounts = design.seats.map((tray, index) => ({
    tray,
    disc: discs[index],
    slide: design.slide?.[index],
  }));
  let current = 1;
  function changeDisc(number: number) {
    if (mounts.length > 1 || number === current || signal.aborted) return;
    const print = mounts[0].disc.getObjectByName("print");
    if (!(print instanceof THREE.Mesh)) return;
    labels.abort();
    labels = new AbortController();
    current = number;
    print.material.map?.dispose();
    print.material.map = label(number, false);
    redraw(print.material.map);
  }
  return {
    design,
    mounts,
    plan,
    changeDisc,
    prepareArtwork,
    get tint() {
      return tint(front);
    },
  };
}
