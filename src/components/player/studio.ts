import * as THREE from "three";

// The camera stays on +Z while the copy turns. Use the same directions for
// the diffuse lights and the softbox reflections in the two optical shaders.
const keyDirection = new THREE.Vector3(-0.52, 0.72, 1);
const fillDirection = new THREE.Vector3(0.92, 0.24, 0.68);
const rimDirection = new THREE.Vector3(0.32, 0.65, -1);

export function lightStudio(
  scene: THREE.Scene,
  pivot: THREE.Group,
  width: number,
  resolution = 1024,
) {
  const key = new THREE.DirectionalLight(0xfff1dc, 1.93);
  const fill = new THREE.DirectionalLight(0xdceaff, 0.76);
  const rim = new THREE.DirectionalLight(0xfff8ec, 1.28);
  key.position.copy(keyDirection).normalize().multiplyScalar(600);
  fill.position.copy(fillDirection);
  rim.position.copy(rimDirection);
  scene.add(
    key,
    fill,
    rim,
    new THREE.HemisphereLight(0xf5f8ff, 0xf3e6db, 1.45),
  );

  // Only the key casts a shadow. Fit one map to the unfolded package,
  // including the corner nearest the light when a wing rotates.
  const reach = Math.max(215, width * 0.59);
  const shadow = key.shadow;
  Object.assign(shadow.camera, {
    left: -reach,
    right: reach,
    bottom: -reach,
    top: reach,
    near: 80,
    far: 1120,
  });
  shadow.camera.updateProjectionMatrix();
  shadow.mapSize.set(resolution, resolution);
  shadow.bias = -0.00024;
  shadow.normalBias = 0.18;
  shadow.radius = (Math.min(3.4, 740 / reach) * resolution) / 1024;
  shadow.intensity = 0.82;
  key.castShadow = true;
  pivot.traverse((part) => {
    if (!(part instanceof THREE.Mesh)) return;
    const materials = Array.isArray(part.material)
      ? part.material
      : [part.material];
    // Transparent lid sheets would otherwise black out the art underneath.
    if (materials.every((m) => m.transparent)) return;
    part.castShadow = !part.userData.trim;
    part.receiveShadow = true;
  });
  return shadow;
}

export const studio = `
  const vec3 keyLight = normalize(vec3(${keyDirection.toArray()}));
  const vec3 fillLight = normalize(vec3(${fillDirection.toArray()}));
  const vec3 rimLight = normalize(vec3(${rimDirection.toArray()}));

  // Project the reflected ray into each light's rectangular aperture.
  float boxLight(vec3 ray, vec3 center, vec3 across, vec2 halfSize, float softness) {
    vec3 along = normalize(cross(center, across));
    vec3 right = cross(along, center);
    float depth = dot(center, ray);
    vec2 p = vec2(dot(ray, right), dot(ray, along)) / max(0.05,depth);
    vec2 d = abs(p) - halfSize;
    return (1. - smoothstep(-softness,softness,max(d.x,d.y))) * smoothstep(.0,.2,depth);
  }
  vec3 softboxes(vec3 ray) {
    float key = boxLight(ray,keyLight,vec3(.85,.53,0.),vec2(.76,.37),.075);
    float fill = boxLight(ray,fillLight,vec3(.34,.94,0.),vec2(.92,.48),.065);
    float strip = boxLight(ray,rimLight,vec3(1.,0.,0.),vec2(1.15,.13),.05);
    return vec3(1.,.95,.87)*key + vec3(.68,.84,1.)*fill*.76 + vec3(1.,.98,.93)*strip;
  }
`;

// A thin, clear sheet reflects only a few percent head-on. The polished
// moulded edges catch considerably more light than the flat viewing pane.
export function acrylic(kind: "pane" | "edge" | "tray") {
  return new THREE.ShaderMaterial({
    name: `Acrylic ${kind}`,
    transparent: true,
    depthWrite: false,
    // The inside of a lid is exposed while its booklet is out.
    side: kind === "pane" ? THREE.DoubleSide : THREE.FrontSide,
    forceSinglePass: true,
    uniforms: {
      thickness: { value: kind === "edge" ? 1 : kind === "tray" ? 0.25 : 0 },
    },
    vertexShader: `
      varying vec3 view;
      varying vec3 faceNormal;
      varying vec2 coords;
      void main() {
        vec4 p = modelViewMatrix * vec4(position, 1.);
        view = -p.xyz;
        faceNormal = normalMatrix * normal;
        coords = uv;
        gl_Position = projectionMatrix * p;
      }
    `,
    fragmentShader: `
      ${studio}
      varying vec3 view;
      varying vec3 faceNormal;
      varying vec2 coords;
      uniform float thickness;
      void main() {
        vec3 n = normalize(faceNormal);
        vec3 v = normalize(view);
        float facing = clamp(abs(dot(n,v)),0.,1.);
        vec3 ray = reflect(-v,n);
        float fresnel = .041 + .959 * pow(1. - facing,5.);
        vec3 lamps = softboxes(ray);
        // A narrow reflection at the edge of the fill softbox gives the
        // window a glossy finish without bleaching the artwork below it.
        float glint = boxLight(ray, normalize(vec3(.39,.28,1.)),vec3(.52,.85,0.),vec2(.68,.012),.016);
        vec2 border = min(coords,1.-coords);
        float lip = (1.-smoothstep(.0,.009,min(border.x,border.y))) * (1.-thickness);
        float intensity = max(lamps.r,max(lamps.g,lamps.b));
        vec3 resin = mix(vec3(.065,.092,.12),vec3(.43,.54,.58),facing);
        vec3 reflection = mix(resin,vec3(.88,.94,1.),.19+lip*.67) + lamps*.62 + .46*glint;
        float alpha = .009 + .34*thickness + lip*.34 + fresnel*.60 + (.15+.22*thickness)*intensity + .074*glint;
        gl_FragColor = vec4(reflection, min(.94,alpha));
        #include <colorspace_fragment>
      }
    `,
  });
}
