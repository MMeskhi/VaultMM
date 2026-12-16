import * as THREE from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";

// A paper insert for surfaces that haven't been photographed.
function insert(
  side: "Front" | "Back" | "Inside" | "Spine",
  title: string,
  artist: string,
) {
  const sheet = document.createElement("canvas");
  sheet.width = 1024;
  sheet.height = side === "Spine" ? 76 : 1024;
  const ctx = sheet.getContext("2d");
  if (!ctx) throw new Error("Unable to print album insert");
  const ink = "#1b1b19";
  const signal = "#f34b23";
  const paper = "#f7f5ee";
  const dark = side === "Back" || side === "Spine";
  ctx.fillStyle = dark ? ink : paper;
  ctx.fillRect(0, 0, sheet.width, sheet.height);
  ctx.fillStyle = dark ? paper : ink;
  if (side === "Spine") {
    ctx.font = "bold 39px sans-serif";
    ctx.fillText(`${artist}   /   ${title}`, 28, 51, 960);
  } else {
    const front = side === "Front";
    ctx.font = "bold 25px monospace";
    ctx.fillText("VAULTMM", 52, 74);
    ctx.textAlign = "right";
    ctx.fillText("COMPACT DISC", 968, 74);
    ctx.fillRect(52, 98, 916, 3);
    ctx.textAlign = "left";
    ctx.font = "bold 48px sans-serif";
    ctx.fillText(artist, 52, front ? 179 : 857, 916);
    ctx.font = "italic 112px Georgia, serif";
    ctx.fillText(title, 45, front ? 294 : 972, 923);
    ctx.translate(512, front ? 829 : 454);
    ctx.fillStyle = signal;
    ctx.beginPath();
    ctx.arc(0, 0, front ? 474 : 290, 0, 2 * Math.PI);
    ctx.fill();
    ctx.strokeStyle = dark ? paper : ink;
    ctx.lineWidth = front ? 13 : 7;
    for (let i = 1; i <= 16; i++) {
      ctx.beginPath();
      ctx.arc((16 - i) * 5, 0, i * (front ? 27 : 16), 0, 2 * Math.PI);
      ctx.stroke();
    }
  }
  const map = new THREE.CanvasTexture(sheet);
  map.colorSpace = THREE.SRGBColorSpace;
  return map;
}

// Two soft studio lights reflected in the clear acrylic, moving with the view.
function acrylic() {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    vertexShader: `
      varying vec3 reflection;
      void main() {
        vec4 point = modelViewMatrix * vec4(position, 1.0);
        reflection = reflect(normalize(point.xyz), normalize(normalMatrix * normal));
        gl_Position = projectionMatrix * point;
      }
    `,
    fragmentShader: `
      varying vec3 reflection;
      void main() {
        vec3 ray = normalize(reflection);
        float window = dot(ray.xy, vec2(.84, -.54));
        float sheen = smoothstep(.21, .212, window) * (1.0 - smoothstep(.212, .35, window));
        float strip = 1.0 - smoothstep(.025, .045, abs(window + .2));
        float edge = pow(1.0 - abs(ray.z), 4.0);
        gl_FragColor = vec4(.94, .97, 1.0, .023 + .10 * sheen + .085 * strip + .13 * edge);
        #include <colorspace_fragment>
      }
    `,
  });
}

// Batch repeated mouldings, including teeth and ribs, by material.
function mould(group: THREE.Group) {
  const parts = new Map<THREE.Material, THREE.BufferGeometry[]>();
  function block(
    material: THREE.Material,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    radius = 0.2,
    angle = 0,
  ) {
    const shape = new RoundedBoxGeometry(w, h, d, 1, radius);
    shape.rotateZ(angle).translate(x, y, z);
    const batch = parts.get(material) ?? [];
    batch.push(shape);
    parts.set(material, batch);
  }
  function finish() {
    for (const [material, shapes] of parts) {
      group.add(new THREE.Mesh(mergeGeometries(shapes), material));
    }
  }
  return { block, finish };
}

export function makeCase(
  packaging: string,
  textures: Map<string, THREE.Texture>,
  title: string,
  artist: string,
  pair = false,
) {
  const base = new THREE.Group();
  const lid = new THREE.Group();
  const tray = new THREE.Group();
  const jewel = packaging === "Jewel case" || packaging === "Double jewel case";
  const hub = jewel || packaging === "Digipak" || packaging === "Box set";
  const bottom = mould(base);
  const top = mould(lid);
  const seat = mould(tray);
  const resin = new THREE.MeshPhongMaterial({
    color: 0x27272a,
    specular: 0x404044,
    shininess: 28,
  });
  const black = new THREE.MeshPhongMaterial({
    color: 0x101113,
    specular: 0x333337,
  });
  const rim = new THREE.MeshPhongMaterial({
    color: 0x818585,
    specular: 0xb8babb,
    shininess: 18,
  });
  const glint = new THREE.MeshPhongMaterial({
    color: 0xe8eeee,
    specular: 0xffffff,
  });
  const card = new THREE.MeshPhongMaterial({ color: 0xcac3b5 });
  const glass = acrylic();

  function face(
    group: THREE.Group,
    side: Parameters<typeof insert>[0],
    roles: string[],
    w: number,
    h: number,
    x: number,
    z: number,
    gloss = false,
  ) {
    const role = roles.find((key) => textures.has(key));
    const map = role ? textures.get(role) : insert(side, title, artist);
    const print = new THREE.MeshPhongMaterial({
      color: 0xc7c7c7,
      map,
      emissive: 0xababab,
      emissiveMap: map,
    });
    const wide = side === "Spine" && map && map.width > map.height;
    const geometry = wide
      ? new THREE.PlaneGeometry(h, w).rotateZ(-Math.PI / 2)
      : new THREE.PlaneGeometry(w, h);
    const plane = new THREE.Mesh(geometry, print);
    plane.userData.role = role;
    plane.position.set(x, 0, z);
    if (side === "Spine") plane.rotation.y = -Math.PI / 2;
    else if (side === "Back" || side === "Inside") plane.rotation.y = Math.PI;
    group.add(plane);
    if (gloss) {
      const pane = new THREE.Mesh(geometry, glass);
      pane.userData.role = role;
      pane.position.copy(plane.position);
      pane.rotation.copy(plane.rotation);
      pane.translateZ(0.48);
      group.add(pane);
    }
  }

  // All measurements in millimetres. The hinge is the lid's rotation origin.
  lid.position.set(-66, 0, pair ? 6.3 : 4);
  bottom.block(jewel ? rim : card, 0, 0, -3.8, 142, 125, 2.2, 0.5);
  bottom.block(jewel ? black : card, -68.7, 0, -0.2, 4.6, 124, 8.8);
  face(
    base,
    "Back",
    ["Back"],
    jewel ? 138 : 141.5,
    jewel ? 122 : 124.5,
    0,
    -4.95,
    jewel,
  );
  face(base, "Spine", ["Spine"], 8.6, 122, -71.05, -0.2);
  const center = jewel ? 73.5 : 68.5;
  const width = jewel ? 126 : 137;
  top.block(jewel ? rim : card, center, 0, -0.2, width, 125, 2.2, 0.5);
  face(
    lid,
    "Front",
    ["Front"],
    jewel ? 122 : 136.5,
    jewel ? 121 : 124.5,
    center,
    0.95,
    jewel,
  );
  if (!pair)
    face(
      lid,
      "Inside",
      ["Inside cover", "Inside left", "Insert", "Booklet"],
      width - 3,
      121,
      center,
      -1.35,
    );
  if (jewel) {
    // Ribbed black hinge strip, acrylic edges and retaining tabs.
    bottom.block(black, -63.3, 0, 1, 15, 122, 7.6);
    bottom.block(rim, 70, 0, -0.9, 1.6, 122, 4.8);
    for (let i = 0; i < 18; i++) {
      bottom.block(resin, -70.1 + i * 0.8, 0, 4.8, 0.52, 121, 0.5);
    }
    for (const sign of [-1, 1]) {
      bottom.block(rim, 0, sign * 61.7, -1.7, 141.5, 1.25, 5.5);
      top.block(rim, 65.8, sign * 61.85, -1.85, 141, 1.25, 5.7);
      top.block(glint, 65.8, sign * 62, 1.02, 140, 0.42, 0.36);
      top.block(black, center, sign * 60.7, 0.92, 122.5, 0.42, 0.3);
      top.block(rim, 135.9, sign * 40, -1.68, 1.15, 24, 5.4);
      top.block(black, center + sign * 61.5, 0, 0.93, 0.64, 121.5, 0.3);
      top.block(glint, center + sign * 62.4, 0, 1.15, 0.52, 123, 0.4);
      for (const x of [32, 114]) {
        top.block(rim, x, sign * 60, -1.66, 8.7, 4, 0.5);
        top.block(glint, x, sign * 58.25, -1.92, 8, 0.37, 0.24);
      }
    }
  } else {
    const fold = new THREE.MeshPhongMaterial({ color: 0x8e8679 });
    top.block(fold, 2.2, 0, -0.2, 0.55, 124, 2.5);
    bottom.block(fold, -65, 0, -0.8, 1.9, 124, 9.5);
  }

  const trayRole = [
    "Tray",
    "Back tray",
    "Front tray",
    "Inside right",
    "Pocket",
    "Box interior",
    "Center panel",
    "Interior",
  ].find((key) => textures.has(key));
  seat.block(jewel ? resin : card, 6, 0, -1.35, 128, 123, 2.7, 0.5);
  function addPanel(group: THREE.Group, role: string) {
    const panel = new THREE.Mesh(
      new THREE.PlaneGeometry(127, 122),
      new THREE.MeshPhongMaterial({ map: textures.get(role) }),
    );
    panel.userData.role = role;
    panel.position.set(6, 0, 0.05);
    group.add(panel);
  }
  if (hub) {
    const lip = new THREE.Mesh(
      new THREE.TorusGeometry(60.7, 0.65, 8, 160),
      resin,
    );
    lip.position.set(5, 0, 0.5);
    tray.add(lip);
    const inset = new THREE.Mesh(new THREE.RingGeometry(7.4, 11, 80), black);
    inset.position.set(5, 0, 0.12);
    tray.add(inset);
    for (let i = 0; i < 12; i++) {
      const angle = (i * Math.PI) / 6;
      seat.block(
        resin,
        5 + Math.cos(angle) * 5.6,
        Math.sin(angle) * 5.6,
        1.25,
        3.5,
        2.15,
        2.5,
        0.45,
        angle,
      );
    }
  }
  top.finish();
  bottom.finish();
  seat.finish();
  // The second tray faces inward and travels with the hinged cover.
  const left = new THREE.Group();
  if (pair) {
    left.position.set(center + 5, 0, -1.45);
    left.rotation.y = Math.PI;
    const lining = tray.clone();
    lining.scale.z = 0.75;
    left.add(lining);
    const role = ["Front tray", "Inside cover", "Inside left", "Insert"].find(
      (k) => textures.has(k),
    );
    if (role) addPanel(left, role);
    lid.add(left);
  }
  if (trayRole && !(pair && trayRole === "Front tray"))
    addPanel(tray, trayRole);
  return { base, lid, tray, left };
}
