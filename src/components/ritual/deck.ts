import * as THREE from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import type { objects } from "./objects";

const { lerp, smoothstep } = THREE.MathUtils;

// Millimetres, with the top plate in XY and the operator facing the -Y edge.
function print(width: number, height: number) {
  const sheet = document.createElement("canvas");
  sheet.width = width;
  sheet.height = height;
  const ctx = sheet.getContext("2d");
  if (!ctx) throw new Error("Cannot print deck panel");
  const map = new THREE.CanvasTexture(sheet);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;
  return { ctx, map };
}

function brushed(width: number, height: number) {
  const { ctx, map } = print(width, height);
  const light = ctx.createLinearGradient(0, 0, width, height * 0.3);
  for (const [at, ink] of [
    [0, "#343730"],
    [0.18, "#525348"],
    [0.44, "#373b32"],
    [0.9, "#272b25"],
    [1, "#34362e"],
  ] as const)
    light.addColorStop(at, ink);
  ctx.fillStyle = light;
  ctx.fillRect(0, 0, width, height);
  for (let y = 0; y < height; y++) {
    ctx.fillStyle = y % 2 ? "#00000018" : "#fffce810";
    ctx.fillRect(0, y, width, 0.3 + Math.sin(y * 3.73) * 0.3);
  }
  return { ctx, map };
}

function panel() {
  const { ctx: c, map } = brushed(1600, 280);
  c.fillStyle = "#f24a26";
  c.fill(
    new Path2D("M70 51h16l15 32-8 18zm22 0h14l5 10-7 15zm27 0h17l-23 50H97z"),
  );
  c.fillStyle = "#eeede3";
  c.font = '750 55px "Geist Variable", sans-serif';
  c.letterSpacing = "-2px";
  c.fillText("VaultMM", 147, 99);
  c.letterSpacing = "2px";
  c.font = '600 24px "Roboto Condensed", sans-serif';
  c.fillText("COMPACT DISC PLAYER", 73, 179);
  c.font = "19px monospace";
  c.fillText("VMM-CD-001", 74, 216);
  c.textAlign = "center";
  c.font = '600 21px "Roboto Condensed", sans-serif';
  c.fillText("EJECT", 1135, 66);
  c.fillText("PLAY / PAUSE", 1390, 39);
  return map;
}

function readout() {
  const { ctx: c, map } = print(512, 124);
  let previous = "";
  function update(seconds: number, running: boolean, on: boolean) {
    const two = (n: number) => String(n % 60).padStart(2, "0");
    const stamp = `${two(Math.floor(seconds / 60))}:${two(Math.floor(seconds))}`;
    const key = on ? stamp + running : "off";
    if (key === previous) return;
    previous = key;
    const glass = c.createLinearGradient(0, 0, 0, 124);
    glass.addColorStop(0, "#272823");
    glass.addColorStop(0.45, "#10130f");
    glass.addColorStop(1, "#181914");
    c.fillStyle = glass;
    c.fillRect(0, 0, 512, 124);
    if (on) {
      c.shadowBlur = 7;
      c.shadowColor = "#ff5b1677";
      c.fillStyle = "#ff9850";
      c.font = '500 20px "Roboto Condensed", sans-serif';
      c.fillText("TRACK", 32, 32);
      c.fillText("TIME", 213, 32);
      c.font = "62px monospace";
      c.fillText("01", 28, 98);
      c.fillText(stamp, 205, 98);
      if (running) c.fill(new Path2D("M433 54l37 22-37 22z"));
      else {
        c.fillRect(432, 55, 10, 41);
        c.fillRect(450, 55, 10, 41);
      }
      c.shadowBlur = 0;
    }
    map.needsUpdate = true;
  }
  return { map, update };
}

// Reflect the disc analytically in the hinged acrylic. Intersect the
// reflected view ray with the moving disc plane instead of rendering twice.
function smokedGlass() {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    uniforms: {
      center: { value: new THREE.Vector3() },
      axis: { value: new THREE.Vector3() },
    },
    vertexShader: `
      varying vec3 p, eye;
      void main() {
        p = position;
        vec4 v = modelViewMatrix * vec4(position, 1.);
        eye = v.xyz * mat3(modelViewMatrix);
        gl_Position = projectionMatrix * v;
      }
    `,
    fragmentShader: `
      varying vec3 p, eye;
      uniform vec3 center, axis;
      void main() {
        vec3 ray = normalize(eye) * vec3(1., 1., -1.);
        float distanceToDisc = dot(center - p, axis) / dot(ray, axis);
        vec3 delta = p + distanceToDisc * ray - center;
        float r = length(delta);
        float disc = step(0., distanceToDisc) * smoothstep(10., 18., r) * (1.-smoothstep(55., 63., r));
        float diagonal = p.x + p.y * .67 - 55. * ray.x;
        float glint = 1. - smoothstep(0., 33., abs(diagonal + 25.));
        float edge = smoothstep(.92, 1., max(abs(p.x)/81., abs(p.y)/69.));
        float fan = (delta.x + .35 * delta.y) / max(r, 1.) * 4.;
        vec3 rainbow = exp(-pow(abs(vec3(fan) + vec3(-.7, 0., .7)), vec3(2.)));
        vec3 tint = vec3(.13,.14,.115) + .10 * glint + .12 * edge;
        tint += disc * (vec3(.24,.23,.21) + .23 * rainbow);
        gl_FragColor = vec4(tint, .69 + edge * .17);
      }
    `,
  });
}

function deckBody() {
  const root = new THREE.Group();
  const metal = (color: number, shine = 45) =>
    new THREE.MeshPhongMaterial({
      color,
      specular: 0x454337,
      shininess: shine,
    });
  const shell = metal(0x282c26);
  const trim = metal(0x737269);
  const silver = metal(0xc1bcab, 68);
  const rubber = new THREE.MeshLambertMaterial({ color: 0x10120f });
  const black = metal(0x161814);
  const flat = (map: THREE.Texture) => new THREE.MeshBasicMaterial({ map });
  function place(
    geometry: THREE.BufferGeometry,
    material: THREE.Material,
    x: number,
    y: number,
    z: number,
    parent = root,
  ) {
    const part = new THREE.Mesh(geometry, material);
    part.position.set(x, y, z);
    parent.add(part);
    return part;
  }
  function box(
    w: number,
    h: number,
    d: number,
    r: number,
    material: THREE.Material,
    x: number,
    y: number,
    z: number,
    parent = root,
  ) {
    return place(
      new RoundedBoxGeometry(w, h, d, 2, r),
      material,
      x,
      y,
      z,
      parent,
    );
  }
  function wheel(
    radius: number,
    height: number,
    material: THREE.Material,
    x: number,
    y: number,
    z: number,
  ) {
    return place(
      new THREE.CylinderGeometry(
        radius,
        radius,
        height,
        radius > 50 ? 128 : 36,
      ).rotateX(Math.PI / 2),
      material,
      x,
      y,
      z,
    );
  }
  function front(
    w: number,
    h: number,
    material: THREE.Material,
    x: number,
    y: number,
    z: number,
  ) {
    return place(new THREE.PlaneGeometry(w, h), material, x, y, z).rotateX(
      Math.PI / 2,
    );
  }

  box(198, 145, 34, 2, shell, 0, 1, -18.4);
  box(196, 143, 3, 1.5, rubber, 0, 0, -36);
  box(200, 6, 37, 1.2, shell, 0, -73, -18.5);
  front(198.8, 35.6, flat(panel()), 0, -76.04, -18.5);
  box(72, 1.3, 20, 0.65, rubber, -9, -76.3, -18);
  const display = readout();
  front(69, 16.8, flat(display.map), -9, -77.01, -18);
  box(18, 2, 12, 0.8, rubber, 41, -76.4, -20);
  const eject = box(16.5, 3.7, 10.6, 0.65, silver, 41, -77.1, -20);
  const icon = print(150, 90);
  icon.ctx.fillStyle = "#22251e";
  icon.ctx.fill(new Path2D("M43 55l32-35 32 35zM43 60h64v10H43z"));
  front(
    15,
    9,
    new THREE.MeshBasicMaterial({ map: icon.map, transparent: true }),
    41,
    -79,
    -20,
  );
  // Turned aluminium switch with a chamfer, a dark collar and a radial grain.
  wheel(13, 3, rubber, 73, -76, -20).rotateX(Math.PI / 2);
  wheel(11.6, 7, trim, 73, -79, -20).rotateX(Math.PI / 2);
  wheel(11.2, 1, silver, 73, -82.5, -20).rotateX(Math.PI / 2);
  const dial = print(256, 256);
  const band = dial.ctx.createConicGradient(0, 128, 128);
  for (let i = 0; i <= 12; i++)
    band.addColorStop(
      i / 12,
      ["#999282", "#f6f1de", "#bcb7a5", "#726e64"][i % 4],
    );
  dial.ctx.fillStyle = band;
  dial.ctx.fillRect(0, 0, 256, 256);
  place(
    new THREE.CircleGeometry(10.8, 48),
    flat(dial.map),
    73,
    -83.06,
    -20,
  ).rotateX(Math.PI / 2);

  const plate = brushed(1188, 864);
  const c = plate.ctx;
  for (let i = 0; i < 5; i++) {
    c.fillStyle = "#888678";
    c.fillRect(51 + i * 22, 290, 13, 258);
    c.fillStyle = "#11140f";
    c.fillRect(51 + i * 22, 288, 13, 257);
  }
  box(199, 145, 2, 0.8, shell, 0, 2, -1);
  place(new THREE.PlaneGeometry(197.8, 143.9), flat(plate.map), 0, 2, 0.02);
  for (const side of [-1, 1]) {
    for (const end of [-1, 1]) {
      wheel(11, 9, trim, 82 * side, 63 * end, -41);
      wheel(11.1, 1, silver, 82 * side, 63 * end, -44);
      wheel(10.6, 3, rubber, 82 * side, 63 * end, -46);
      wheel(3.1, 0.5, rubber, 92 * side, 63 * end + 2, 0.22);
      wheel(2.4, 0.55, trim, 92 * side, 63 * end + 2, 0.37);
      place(
        new THREE.PlaneGeometry(3.5, 0.62),
        rubber,
        92 * side,
        63 * end + 2,
        0.66,
      ).rotation.z = side * end * 0.65;
    }
    box(16, 8, 8, 1.4, trim, side * 64, 69, 2);
    box(12, 8.3, 8.3, 1.5, black, side * 64, 69, 2);
  }
  wheel(67, 1, black, 0, 0, 0.4);
  wheel(64, 0.6, rubber, 0, 0, 0.95);
  wheel(15, 1.5, black, 0, 0, 1.9);
  wheel(7.2, 6.8, trim, 0, 0, 4.1);
  wheel(6.7, 1.4, silver, 0, 0, 7.5);
  wheel(5.8, 0.7, black, 0, 0, 8.3);
  const lid = new THREE.Group();
  root.add(lid);
  lid.position.set(0, 69, 5);
  const smoke = smokedGlass();
  const pane = place(new THREE.PlaneGeometry(162, 138), smoke, 0, -69, 0, lid);
  for (const side of [-1, 1]) {
    box(2.2, 139, 3.2, 0.85, shell, 81.5 * side, -69, 0, lid);
    box(164, 2.2, 3.2, 0.85, shell, 0, side * 69 - 69, 0, lid);
  }
  return { root, lid, display, eject, pane, smoke };
}

export function player(parts: ReturnType<typeof objects>) {
  const { root, lid, display, eject, pane, smoke } = deckBody();
  const { jewel, disc, silver, ink, well } = parts;
  const hub = new THREE.Vector3();
  const face = new THREE.Quaternion();
  const hit = new THREE.Raycaster();
  const inverse = new THREE.Quaternion();
  function spin(seconds: number, running: boolean, t = 1) {
    const angle = (seconds * 3.3) % (2 * Math.PI);
    // Coast forward into the upright label during ejection.
    const rest = angle ? Math.PI * 2 - angle : 0;
    silver.rotation.z = rest * smoothstep(t, 0.1, 0.96);
    ink.rotation.z = 0;
    display.update(seconds, running, t === 1);
  }
  return {
    root,
    spin,
    ejectAt(point: THREE.Vector2, camera: THREE.Camera) {
      hit.setFromCamera(point, camera);
      return hit.intersectObject(eject).length > 0;
    },
    // The case and the deck take turns below the same airborne disc. Sample
    // from the open-case pose every time so eject can reverse mid-transfer.
    pose(t: number, seconds: number, running: boolean, x: number, y: number) {
      const away = smoothstep(t, 0.09, 0.48);
      const enter = smoothstep(t, 0.31, 0.79);
      const lift = smoothstep(t, 0, 0.31);
      const settle = smoothstep(t, 0.71, 1);
      const move = smoothstep(t, 0.06, 0.72);
      jewel.visible = away < 1;
      jewel.position.y -= away * 205;
      jewel.position.z -= away * 75;
      jewel.rotation.x -= away * 0.75;
      well.material.uniforms.contact.value = 1 - lift;
      root.visible = enter > 0;
      root.scale.setScalar(1.1);
      root.rotation.set(-1.025 + y * 0.045, -0.315 + x * 0.085, -0.03, "ZYX");
      root.position.set(0, -9 - (1 - enter) * 233, -80 * (1 - enter));
      lid.rotation.x = -1.08 * smoothstep(t, 0.36, 0.75);
      hub
        .set(0, 0, 3.35)
        .applyQuaternion(root.quaternion)
        .multiplyScalar(root.scale.x);
      hub.y -= 9;
      disc.position.lerp(hub, move);
      disc.position.y += (lift - settle) * 54;
      disc.position.z += (lift - settle) * 139;
      disc.quaternion.slerp(face.copy(root.quaternion), move);
      const { center, axis } = smoke.uniforms;
      pane.worldToLocal(center.value.copy(disc.position));
      pane.getWorldQuaternion(inverse).invert();
      axis.value
        .set(0, 0, 1)
        .applyQuaternion(disc.quaternion)
        .applyQuaternion(inverse);
      disc.scale.setScalar(lerp(disc.scale.x, root.scale.x, move));
      spin(seconds, running, t);
    },
  };
}
