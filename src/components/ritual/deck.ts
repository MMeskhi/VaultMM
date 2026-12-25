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
    [0, "#aaa89e"],
    [0.11, "#e1ded2"],
    [0.35, "#bbb9af"],
    [0.67, "#93938c"],
    [0.87, "#c5c3b9"],
    [1, "#a19f94"],
  ] as const)
    light.addColorStop(at, ink);
  ctx.fillStyle = light;
  ctx.fillRect(0, 0, width, height);
  // Broken hairlines keep brushed alloy from reading as a striped print.
  let seed = 31;
  const random = () => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  };
  for (let y = 0; y < height; y++) {
    for (let n = 0; n < 14; n++) {
      ctx.fillStyle = random() > 0.5 ? "#171916" : "#fffef5";
      ctx.globalAlpha = random() * 0.14;
      ctx.fillRect(random() * (width + 200) - 200, y, 30 + random() * 250, 1);
    }
  }
  ctx.globalAlpha = 1;
  ctx.fillStyle = "#fffef2";
  ctx.fillRect(0, 0, width, 4);
  ctx.fillStyle = "#393a3566";
  ctx.fillRect(0, height - 6, width, 6);
  return { ctx, map };
}

function panel() {
  const { ctx: c, map } = brushed(1600, 280);
  c.fillStyle = "#f24a26";
  c.fill(
    new Path2D("M70 51h16l15 32-8 18zm22 0h14l5 10-7 15zm27 0h17l-23 50H97z"),
  );
  c.fillStyle = "#22231f";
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
  c.fillText("PUSH  ▶ Ⅱ", 1390, 34);
  for (const [x, y, w, h] of [
    [730, 146, 315, 99],
    [1130, 162, 98, 68],
    [1384, 159, 125, 125],
  ]) {
    const shade = c.createRadialGradient(x, y, 0, x, y, w);
    shade.addColorStop(0.55, "#19181195");
    shade.addColorStop(1, "#19181100");
    c.save();
    c.translate(x, y);
    c.scale(1, h / w);
    c.translate(-x, -y);
    c.fillStyle = shade;
    c.fillRect(x - w, y - w, 2 * w, 2 * w);
    c.restore();
  }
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
        float windowLight = smoothstep(-52., -51., diagonal) * (1.-smoothstep(-32., 12., diagonal));
        float rim = smoothstep(.977, .99, max(abs(p.x)/81., abs(p.y)/69.));
        vec3 tint = vec3(.10,.125,.126) + .065 * glint + .12 * edge + .19 * windowLight + .28 * rim;
        tint += disc * (vec3(.15,.15,.14) + .10 * rainbow);
        gl_FragColor = vec4(tint, .46 + edge * .34);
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
  const shell = metal(0x343633);
  const alloy = metal(0xaaa99f, 85);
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
  const sidePanel = print(800, 180);
  const side = sidePanel.ctx;
  const finish = side.createLinearGradient(0, 0, 0, 180);
  finish.addColorStop(0, "#494b48");
  finish.addColorStop(0.12, "#2d302f");
  finish.addColorStop(1, "#171918");
  side.fillStyle = finish;
  side.fillRect(0, 0, 800, 180);
  for (let i = 0; i < 16; i++) {
    side.fillStyle = "#61615b";
    side.fillRect(315 + i * 23, 34, 11, 90);
    side.fillStyle = "#101211";
    side.fillRect(315 + i * 23, 32, 11, 90);
  }
  place(
    new THREE.PlaneGeometry(140, 31),
    flat(sidePanel.map),
    99.04,
    1,
    -18.4,
  ).rotation.set(Math.PI / 2, Math.PI / 2, 0, "ZXY");
  box(196, 143, 3, 1.5, rubber, 0, 0, -36);
  box(200, 6, 37, 1.2, alloy, 0, -73, -18.5);
  front(198.8, 35.6, flat(panel()), 0, -76.04, -18.5);
  box(197, 1, 1.3, 0.3, black, 0, -75, -37.4);
  box(74, 0.65, 22, 0.3, trim, -9, -76.15, -18);
  box(72, 1.3, 20, 0.65, rubber, -9, -76.3, -18);
  const display = readout();
  front(69, 16.8, flat(display.map), -9, -77.01, -18);
  box(18, 2, 12, 0.8, rubber, 41, -76.4, -20);
  const eject = box(16.5, 3.7, 10.6, 0.65, silver, 41, -77.1, -20);
  const icon = print(150, 90);
  icon.ctx.fillStyle = "#22251e";
  icon.ctx.fill(new Path2D("M43 55l32-35 32 35zM43 60h64v10H43z"));
  const symbol = front(
    15,
    9,
    new THREE.MeshBasicMaterial({ map: icon.map, transparent: true }),
    41,
    -79,
    -20,
  );
  // Turned aluminium switch with a chamfer, a dark collar and a radial grain.
  wheel(13, 3, rubber, 73, -76, -20).rotateX(Math.PI / 2);
  const barrel = wheel(11.6, 7, trim, 73, -79, -20).rotateX(Math.PI / 2);
  const bevel = wheel(11.2, 1, silver, 73, -82.5, -20).rotateX(Math.PI / 2);
  const dial = print(256, 256);
  const band = dial.ctx.createConicGradient(0, 128, 128);
  for (let i = 0; i <= 12; i++)
    band.addColorStop(
      i / 12,
      ["#999282", "#f6f1de", "#bcb7a5", "#726e64"][i % 4],
    );
  dial.ctx.fillStyle = band;
  dial.ctx.fillRect(0, 0, 256, 256);
  for (let r = 4; r < 127; r += 3) {
    dial.ctx.strokeStyle = "#39373126";
    dial.ctx.beginPath();
    dial.ctx.arc(128, 128, r, 0, 2 * Math.PI);
    dial.ctx.stroke();
  }
  dial.ctx.fillStyle = "#282924";
  dial.ctx.fillRect(123, 4, 10, 39);
  const knob = place(
    new THREE.CircleGeometry(10.8, 64),
    flat(dial.map),
    73,
    -83.06,
    -20,
  ).rotateX(Math.PI / 2);

  const dialGroup = new THREE.Group();
  root.add(dialGroup);
  dialGroup.add(barrel, bevel, knob);
  const plate = brushed(1188, 864);
  const c = plate.ctx;
  c.fillStyle = "#16191538";
  c.fillRect(95, 20, 998, 838);
  c.fillStyle = "#3a3a34";
  c.font = '500 18px "IBM Plex Sans"';
  c.fillText("01", 1118, 608);
  c.fillRect(1118, 621, 26, 4);
  for (let i = 0; i < 5; i++) {
    c.fillStyle = "#888678";
    c.fillRect(51 + i * 22, 290, 13, 258);
    c.fillStyle = "#11140f";
    c.fillRect(51 + i * 22, 288, 13, 257);
  }
  box(199, 145, 2, 0.8, alloy, 0, 2, -1);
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
  // Ground the feet and the underside in the same plane as the chassis.
  const floor = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    vertexShader: `varying vec2 xy;
    void main(){xy=position.xy;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader: `varying vec2 xy;
    void main(){
      vec2 d=max(abs(xy-vec2(4.,3.))-vec2(91.,65.),0.);
      float foot=length(abs(xy)-vec2(82.,63.));
      float a=.45*exp(-dot(d,d)/360.)+.35*exp(-dot(d,d)/40.);
      gl_FragColor=vec4(.075,.066,.05,max(a,.94*(1.-smoothstep(8.,16.,foot))));
    }`,
  });
  place(new THREE.PlaneGeometry(284, 216), floor, 0, 0, -47.6);
  wheel(68, 0.5, trim, 0, 0, 0.2);
  wheel(67, 1, black, 0, 0, 0.4);
  wheel(64, 0.6, rubber, 0, 0, 0.95);
  wheel(15, 1.5, black, 0, 0, 1.9);
  wheel(7.2, 6.8, trim, 0, 0, 4.1);
  wheel(6.7, 1.4, silver, 0, 0, 7.5);
  wheel(5.8, 0.7, black, 0, 0, 8.3);
  const lid = new THREE.Group();
  root.add(lid);
  lid.position.set(0, 69, 10);
  const smoke = smokedGlass();
  const pane = place(new THREE.PlaneGeometry(162, 138), smoke, 0, -69, 0, lid);
  for (const side of [-1, 1]) {
    box(2.2, 139, 3.2, 0.85, shell, 81.5 * side, -69, 0, lid);
    box(164, 2.2, 3.2, 0.85, shell, 0, side * 69 - 69, 0, lid);
  }
  box(44, 5, 4, 0.7, black, 0, -138, 0, lid);
  box(39, 1.4, 1.2, 0.4, trim, 0, -140.4, 0.7, lid);
  for (const side of [-1, 1]) {
    box(12, 6, 8, 1.2, black, side * 64, 69, 7);
    box(1, 135, 0.65, 0.25, trim, 81.5 * side, -69, 1.55, lid);
  }
  return { root, lid, display, eject, symbol, knob, dialGroup, pane, smoke };
}

export function player(parts: ReturnType<typeof objects>) {
  const { root, lid, display, eject, symbol, knob, dialGroup, pane, smoke } =
    deckBody();
  const { jewel, disc, silver, ink, well } = parts;
  const hub = new THREE.Vector3();
  const face = new THREE.Quaternion();
  const hit = new THREE.Raycaster();
  const inverse = new THREE.Quaternion();
  let dialAngle = 0;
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
    control(
      point: THREE.Vector2,
      camera: THREE.Camera,
      width: number,
      height: number,
    ) {
      hit.setFromCamera(point, camera);
      // Make the two small mechanical controls finger-sized in screen space.
      for (const [name, mesh] of [
        ["knob", knob],
        ["eject", eject],
      ] as const) {
        const p = mesh.getWorldPosition(new THREE.Vector3()).project(camera);
        if (
          Math.hypot(
            ((p.x - point.x) * width) / 2,
            ((p.y - point.y) * height) / 2,
          ) < Math.max(21, width * (name === "knob" ? 0.046 : 0.034))
        )
          return name;
      }
      if (hit.intersectObject(lid, true).length) return "lid";
      if (hit.intersectObject(disc, true).length) return "knob";
    },
    turn(delta: number) {
      dialAngle -= (delta * Math.PI) / 30;
      knob.rotation.z = dialAngle;
    },
    pushDial(amount: number) {
      dialGroup.position.y = 1.8 * amount;
    },
    press(amount: number) {
      eject.position.y = -77.1 + amount * 1.6;
      symbol.position.y = -79 + amount * 1.6;
    },
    // The case and the deck take turns below the same airborne disc. Sample
    // from the open-case pose every time so eject can reverse mid-transfer.
    pose(t: number, seconds: number, running: boolean, closure = 0) {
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
      root.rotation.set(-1.075, -0.37, -0.065, "ZYX");
      root.position.set(0, -9 - (1 - enter) * 233, -80 * (1 - enter));
      lid.rotation.x =
        -1.08 * smoothstep(t, 0.36, 0.75) * (1 - smoothstep(closure, 0, 1));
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
