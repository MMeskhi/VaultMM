import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { stock } from "./stock";
import { acrylic, studio } from "./studio";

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
  ctx.fillStyle = stock.paper;
  ctx.fillRect(0, 0, 120, 120);
  ctx.fillStyle = stock.signal;
  ctx.fillRect(0, 34, 120, 52);
  ctx.strokeStyle = ctx.fillStyle = stock.ink;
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

// Approximate the first diffraction orders of the circular track. The
// spectral fans follow the tangent at each point as the disc is tilted.
function silver(metallicFace: boolean) {
  return new THREE.ShaderMaterial({
    defines: metallicFace ? { SCREEN_PRINT: 1 } : {},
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
      ${studio}
      vec3 diffraction(vec3 light, vec3 v, vec3 tangent, vec3 axis, float spread) {
        vec3 halfway = light + v;
        float offset = dot(tangent,halfway);
        float slope = abs(dot(axis,halfway));
        // A strip light spreads the spectrum across a narrow angular fan.
        float a = offset / spread;
        vec3 wavelength = (a + vec3(-.55,0.,.55)) * 2.4;
        vec3 bands = exp(-wavelength*wavelength);
        float glow = exp(-1.25*a*a);
        return (bands + glow*.09) * smoothstep(.1,.5,slope) * smoothstep(-.1,.36,dot(n,light));
      }
      void main() {
        float r = length(point);
        vec3 v = normalize(eye);
        vec3 ray = reflect(-v, n);
        vec3 axis = normalize(radial);
        vec3 tangent = cross(n, axis);
        float key = dot(tangent, keyLight + v);
        float fill = dot(tangent, fillLight + v);
        float satin = .33 + .13*cos(6.*key) + .11*cos(7.*fill);
        float glint = abs(key) - .31;
        vec3 metal = vec3(.94,.97,1.) * (satin + .46*exp(-240.*glint*glint));
        metal += softboxes(ray)*.38 + .11 * smoothstep(.42,.95,abs(ray.y));
        vec3 colors = diffraction(keyLight,v,tangent,axis,.245)
          + .72 * diffraction(fillLight,v,tangent,axis,.19)
          + .4 * diffraction(rimLight,v,tangent,axis,.13);
        vec3 data = metal*(1.-.57*min(1.,length(colors))) + colors*1.04;
        #ifdef SCREEN_PRINT
          // A satin metallic label diffuses the spectrum under the ink.
          vec3 foil = metal * vec3(1.08,1.015,.9);
          data = mix(foil,data,.5);
          metal = foil;
        #endif
        // Fade fine circular tracks before they alias at grazing angles.
        float detail = 1.-smoothstep(.15,.65,fwidth(r));
        data *= 1. + detail*(.021*sin(12.*r)+.014*cos(19.*r));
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
export function makeDiscs(
  labels: (THREE.Texture | null)[],
  metallicFace = false,
): THREE.Group[] {
  const face = new THREE.RingGeometry(15, 59.4, 192);
  const tracks = silver(false);

  // Revolve radial cross-sections in millimetres to leave the spindle hole open.
  function profile(points: [number, number][], segments = 64) {
    return new THREE.LatheGeometry(
      points.map(([r, z]) => new THREE.Vector2(r, z)),
      segments,
    ).rotateX(Math.PI / 2);
  }
  const edge = new THREE.MeshStandardMaterial({
    color: 0xa1abb0,
    roughness: 0.14,
    metalness: 0.26,
  });
  const rims = mergeGeometries([
    profile(
      [
        [59.4, -0.6],
        [59.9, -0.6],
        [60, -0.45],
        [60, 0.45],
        [59.9, 0.6],
        [59.4, 0.6],
      ],
      192,
    ),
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
  const plastic = acrylic("tray");
  return labels.map((map) => {
    const disc = new THREE.Group();
    const print = new THREE.Mesh(
      face,
      metallicFace
        ? silver(true)
        : new THREE.MeshStandardMaterial({ map, roughness: 0.44 }),
    );
    print.name = "print";
    print.position.z = 0.6;
    const back = new THREE.Mesh(face, tracks);
    back.rotation.x = Math.PI;
    back.position.z = -0.6;
    const rim = new THREE.Mesh(rims, edge);
    // The two faces already cast the annular shadow. The bevel is less
    // than a millimeter wide and needs no second pass through the light.
    rim.userData.trim = true;
    disc.add(print, back, rim, new THREE.Mesh(spindle, plastic));
    return disc;
  });
}
