import * as THREE from "three";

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
