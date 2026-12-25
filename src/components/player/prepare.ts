import * as THREE from "three";
import { uploadReady } from "./render-budget";

// Compile while uploading the cover, disc and printed inserts in small batches.
// Album scans can finish decoding during this pass, so share the pending set.
export async function prepareScene(
  renderer: THREE.WebGLRenderer,
  scene: THREE.Scene,
  camera: THREE.Camera,
  signal: AbortSignal,
  textures = new Set<THREE.Texture>(),
) {
  scene.traverse((node) => {
    if (!(node instanceof THREE.Mesh)) return;
    for (const material of Array.isArray(node.material)
      ? node.material
      : [node.material]) {
      if (material.map?.image) textures.add(material.map);
      if (material.bumpMap) textures.add(material.bumpMap);
    }
  });
  await Promise.all([
    renderer.compileAsync(scene, camera),
    uploadReady(textures, (map) => renderer.initTexture(map), signal),
  ]);
  signal.throwIfAborted();
}
