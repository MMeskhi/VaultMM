import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";

export function printedLabel(
  title: string,
  artist: string,
  number: number,
  name?: string,
) {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 1024;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;
  ctx.scale(canvas.width / 120, canvas.height / 120);
  ctx.fillStyle = "#f7f5ee";
  ctx.fillRect(0, 0, 120, 120);
  ctx.fillStyle = "#f34b23";
  ctx.fillRect(0, 34, 120, 52);
  ctx.strokeStyle = ctx.fillStyle = "#1b1b19";
  for (let r = 16; r <= 26; r += 2) {
    ctx.beginPath();
    ctx.arc(60, 60, r, 0, 2 * Math.PI);
    ctx.stroke();
  }
  ctx.textAlign = "center";
  ctx.font = '10px "Newsreader Variable", Georgia, serif';
  ctx.fillText(title, 60, 21, 70);
  ctx.font = 'bold 4px "Geist Variable", sans-serif';
  ctx.fillText(artist, 60, 28, 84);
  ctx.font = "bold 3px monospace";
  ctx.fillText("VAULT", 18, 61);
  ctx.fillText("/ MM", 102, 61);
  ctx.font = "bold 6px monospace";
  ctx.fillText(`DISC  ${String(number).padStart(2, "0")}`, 60, 98);
  ctx.font = "2.5px monospace";
  ctx.fillText(name || "COMPACT DISC  /  DIGITAL AUDIO", 60, 105, 58);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}

// The data tracks form a circular diffraction grating. Approximate two studio
// lights splitting into bands of colour along the local radial direction.
function silver() {
  return new THREE.ShaderMaterial({
    vertexShader: `
      varying vec3 radial;
      varying vec3 eye;
      varying vec3 n;
      varying vec2 point;
      void main() {
        vec4 pos = modelViewMatrix * vec4(position, 1.);
        radial = mat3(modelViewMatrix) * vec3(position.xy, 0.);
        eye = isOrthographic ? vec3(0., 0., 1.) : -pos.xyz;
        n = normalize(normalMatrix * normal);
        point = position.xy;
        gl_Position = projectionMatrix * pos;
      }
    `,
    fragmentShader: `
      varying vec3 radial;
      varying vec3 eye;
      varying vec3 n;
      varying vec2 point;
      vec3 diffraction(vec3 base, float offset, float strength) {
        vec3 spectrum = .5 + .5 * cos(10. * offset + vec3(2., 0., -2.));
        return mix(base, .14 + spectrum * .95, strength * exp(-14. * offset * offset));
      }
      void main() {
        float r = length(point);
        vec3 ray = reflect(-normalize(eye), n);
        vec3 axis = normalize(radial);
        vec3 tangent = cross(n, axis);
        float sweep = dot(tangent, vec3(.8, .6, .35) - .65 * ray);
        float fill = dot(tangent, vec3(-.35, .93, .5) - .5 * ray);
        float gleam = .57 + .18 * cos(7. * fill) + .33 * cos(4. * sweep);
        float glint = abs(sweep) - .44;
        vec3 metal = vec3(.93, .97, 1.) * (gleam + .34 * exp(-160. * glint * glint));
        vec3 data = diffraction(metal, sweep, .88);
        data = diffraction(data, fill, .46);
        data *= .98 + .02 * cos(8. * r);
        data *= 1. - .11 * smoothstep(54.2, 54.4, r);
        // Unrecorded lead-out and the etched matrix band around the spindle.
        vec3 color = mix(metal, data, smoothstep(23., 23.2, r) * (1. - smoothstep(57.6, 57.8, r)));
        if (r < 21.) {
          float angle = atan(point.y, point.x);
          float ticks = step(.35, sin(75. * angle) + sin(129. * angle));
          color *= r > 18. && angle > 0. && angle < 1.8 ? .74 + ticks * .26 : .91;
        }
        float band = min(abs(r - 17.), min(abs(r - 22.7), abs(r - 58.6)));
        color *= .36 + .64 * smoothstep(.05, .29, band);
        gl_FragColor = vec4(color, 1.);
        #include <colorspace_fragment>
      }
    `,
  });
}

// Both discs in a pair share their geometry and all but the printed material.
export function makeDiscs(labels: (THREE.Texture | null)[]): THREE.Group[] {
  const face = new THREE.RingGeometry(15, 59.4, 192);
  const tracks = silver();

  // Revolve radial cross-sections in millimetres to leave the spindle hole open.
  function profile(points: [number, number][]) {
    return new THREE.LatheGeometry(
      points.map(([r, z]) => new THREE.Vector2(r, z)),
      192,
    ).rotateX(Math.PI / 2);
  }
  const edge = new THREE.MeshStandardMaterial({
    color: 0xa1abb0,
    roughness: 0.14,
    metalness: 0.26,
  });
  const rims = mergeGeometries([
    profile([
      [59.4, -0.6],
      [59.9, -0.6],
      [60, -0.45],
      [60, 0.45],
      [59.9, 0.6],
      [59.4, 0.6],
    ]),
    profile([
      [8, 0.6],
      [7.5, 0.42],
      [7.5, -0.42],
      [8, -0.6],
    ]),
    profile([
      [14.6, -0.6],
      [15, -0.6],
      [15, 0.6],
      [14.6, 0.6],
    ]),
  ]);
  const spindle = profile([
    [8, -0.6],
    [11.6, -0.6],
    [11.8, -0.48],
    [12, -0.6],
    [14.6, -0.6],
    [14.6, 0.6],
    [12, 0.6],
    [11.8, 0.48],
    [11.6, 0.6],
    [8, 0.6],
  ]);
  const plastic = new THREE.MeshStandardMaterial({
    color: 0xdce0e2,
    transparent: true,
    opacity: 0.41,
    depthWrite: false,
    roughness: 0.17,
  });
  return labels.map((map) => {
    const disc = new THREE.Group();
    const print = new THREE.Mesh(
      face,
      new THREE.MeshStandardMaterial({ map, roughness: 0.44 }),
    );
    print.name = "print";
    print.position.z = 0.6;
    const back = new THREE.Mesh(face, tracks);
    back.rotation.x = Math.PI;
    back.position.z = -0.6;
    disc.add(
      print,
      back,
      new THREE.Mesh(rims, edge),
      new THREE.Mesh(spindle, plastic),
    );
    return disc;
  });
}
