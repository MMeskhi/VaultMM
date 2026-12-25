import * as THREE from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { makeCase } from "../player/case";
import { makeDiscs } from "../player/disc";
import { fibres } from "../player/paper";
import { stock } from "../player/stock";
import { archivePrint } from "./archive-print";

function print(
  width: number,
  height: number,
  draw: (ctx: CanvasRenderingContext2D) => void,
) {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Cannot print the archive edition");
  draw(ctx);
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;
  return map;
}

function discInk() {
  const map = print(768, 768, (c) => {
    c.textAlign = "center";
    c.fillStyle = stock.ink;
    c.font = '800 38px "Geist Variable", sans-serif';
    c.fillText("VaultMM", 384, 131);
    c.font = 'italic 58px "Newsreader Variable", serif';
    c.fillText("Analog Archive", 384, 205);
    c.font = '600 24px "Roboto Condensed", sans-serif';
    c.fillText("COMPACT", 143, 379);
    c.fillText("DISC", 143, 406);
    c.font = "bold 27px monospace";
    c.fillText("1999", 384, 605);
    c.font = "20px monospace";
    c.fillText("VMM-CD-001", 384, 638);
    c.fillStyle = stock.signal;
    c.font = '700 82px "Roboto Condensed", sans-serif';
    c.fillText("01", 630, 415);
  });
  const ink = new THREE.Mesh(
    new THREE.PlaneGeometry(120, 120),
    new THREE.MeshBasicMaterial({ map, transparent: true, depthWrite: false }),
  );
  ink.position.z = 0.67;
  return ink;
}

function archiveEdition(
  photo: HTMLImageElement,
  inside: THREE.Texture,
  grain: THREE.DataTexture,
) {
  const front = print(960, 960, (c) => {
    c.drawImage(photo, 0, 0, 960, 960);
    const edge = c.createLinearGradient(100, 0, 145, 0);
    edge.addColorStop(0, "#17191677");
    edge.addColorStop(1, "transparent");
    c.fillStyle = edge;
    c.fillRect(100, 0, 45, 960);
    c.fillStyle = stock.paper;
    c.font = '56px "Newsreader Variable", Georgia, serif';
    c.fillText("Analog", 151, 895);
    c.font = 'italic 56px "Newsreader Variable", Georgia, serif';
    c.fillText("Archive", 343, 895);
    c.font = "24px monospace";
    c.fillText("1999", 742, 895);
  });
  const band = print(200, 1200, (c) => {
    c.fillStyle = stock.paper;
    c.fillRect(0, 0, 200, 1200);
    const crease = c.createLinearGradient(0, 0, 200, 0);
    crease.addColorStop(0, "#343b3244");
    crease.addColorStop(0.028, "#fffbe4a0");
    crease.addColorStop(0.05, "transparent");
    crease.addColorStop(0.96, "transparent");
    crease.addColorStop(1, "#343b3230");
    c.fillStyle = crease;
    c.fillRect(0, 0, 200, 1200);
    c.save();
    c.translate(35, 46);
    c.scale(3.6, 3.6);
    c.fillStyle = stock.signal;
    c.fill(new Path2D("M0 3h7l7 18-4 9zm10 0h7l2 5-4 10zm18 0h8L25 30h-8z"));
    c.restore();
    c.save();
    c.translate(64, 196);
    c.rotate(Math.PI / 2);
    c.fillStyle = stock.ink;
    c.font = '780 93px "Geist Variable", sans-serif';
    c.letterSpacing = "-6px";
    c.fillText("VaultMM", 0, 0, 382);
    c.letterSpacing = "1px";
    c.font = '600 24px "Roboto Condensed", sans-serif';
    c.fillText("COMPACT DISC ARCHIVE", 404, -16, 270);
    c.restore();
    c.fillStyle = stock.primary;
    c.fillRect(26, 898, 148, 3);
    c.fillStyle = stock.signal;
    c.textAlign = "center";
    c.font = '650 130px "Roboto Condensed", sans-serif';
    c.fillText("01", 100, 1023);
    c.fillStyle = stock.ink;
    c.font = "22px monospace";
    c.fillText("VMM-CD-001", 100, 1065);
    for (let i = 0; i < 149; i += 7)
      c.fillRect(26 + i, 1090, 2 + ((i * 13) % 5), 76);
  });
  const spine = print(100, 1440, (c) => {
    c.translate(100, 0);
    c.rotate(Math.PI / 2);
    archivePrint(c);
  });
  const { root, seats, pose } = makeCase({
    title: "Analog Archive",
    artist: "VaultMM",
    packaging: "Jewel case",
    grain,
    pair: false,
    count: 1,
    maps: new Map([
      ["Front", front],
      ["Inside cover", inside],
      ["Back", front],
      ["Spine", spine],
    ]),
  });
  const insert = root.getObjectByName("removableBooklet");
  if (!insert?.parent) throw new Error("Volume 01 needs a booklet in the lid");
  // The strip is printed on the outside of the moving lid. Its back faces
  // the hinge, and its dimensions stay constant throughout the entire turn.
  const stockEdge = new THREE.MeshLambertMaterial({ color: stock.paper });
  const paper = new THREE.MeshPhongMaterial({
    map: band,
    bumpMap: grain,
    bumpScale: 0.13,
    shininess: 12,
    specular: 0x161510,
  });
  const wrap = new THREE.Mesh(new THREE.BoxGeometry(20.5, 124.6, 0.32), [
    stockEdge,
    stockEdge,
    stockEdge,
    stockEdge,
    paper,
    stockEdge,
  ]);
  wrap.position.set(17.75, 0, 1.83);
  insert.parent.add(wrap);
  const lining = insert.children.find((part) => part.userData.readBook);
  if (!(lining instanceof THREE.Mesh))
    throw new Error("Volume 01 needs a printed lining");
  // The back of the jacket is exposed while the booklet is in flight.
  const backing = print(512, 512, (c) => {
    c.drawImage(photo, 0, 0, 512, 512);
    c.fillStyle = "#232b22bc";
    c.fillRect(0, 0, 512, 512);
    const shade = c.createLinearGradient(434, 0, 512, 0);
    shade.addColorStop(0, "transparent");
    shade.addColorStop(1, "#171916aa");
    c.fillStyle = shade;
    c.fillRect(434, 0, 78, 512);
    c.fillStyle = stock.paper;
    c.font = "16px monospace";
    c.fillText("VMM-CD-001", 30, 49);
    c.fillRect(30, 62, 452, 1);
    c.font = 'italic 44px "Newsreader Variable",serif';
    c.fillText("Platform 1999", 30, 461);
  });
  const jacket = new THREE.Mesh(
    new THREE.PlaneGeometry(123, 121),
    new THREE.MeshPhongMaterial({
      map: backing,
      bumpMap: grain,
      bumpScale: 0.19,
      specular: 0x151614,
    }),
  );
  jacket.rotation.y = Math.PI;
  jacket.position.z = -1.15;
  insert.add(jacket);
  const seat = seats[0];
  // Recessed well, including the short shadow below the label as it lands.
  const well = new THREE.Mesh(
    new THREE.RingGeometry(7.7, 61.5, 144),
    new THREE.ShaderMaterial({
      uniforms: { contact: { value: 0 } },
      vertexShader: `varying vec2 point;
    void main(){point=position.xy;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
      fragmentShader: `varying vec2 point;
    uniform float contact;
    void main(){
      float r=length(point);
      float edge=smoothstep(54.,60.,r);
      float light=.17+.035*(point.y-point.x)/60.;
      float rim=.12*smoothstep(60.,61.,r);
      float shade=(light-.083*edge+rim)*(1.-contact*.65);
      gl_FragColor=vec4(shade*.95,shade,shade*.94,1.);
    }`,
    }),
  );
  well.position.z = -1.42;
  seat.add(well);
  return { jewel: root, seat, well, wrap, insert, lining, jacket, pose };
}

// Quadrants of a single print sheet, inset to avoid bleed at the folds.
function crop(
  c: CanvasRenderingContext2D,
  sheet: HTMLImageElement,
  index: number,
  x: number,
  y: number,
  w: number,
  h: number,
) {
  const half = sheet.naturalWidth / 2;
  c.drawImage(
    sheet,
    (index % 2) * half + 5,
    Math.floor(index / 2) * half + 5,
    half - 10,
    half - 10,
    x,
    y,
    w,
    h,
  );
}

function sleeve(
  sheet: HTMLImageElement,
  index: number,
  grain: THREE.DataTexture,
) {
  const map = print(512, 512, (c) => {
    crop(c, sheet, index, 0, 0, 512, 512);
    c.fillStyle = stock.paper;
    c.font = "14px monospace";
    c.fillText(index ? "VMM  /  03" : "VMM  /  02", 22, 37);
    c.fillRect(20, 49, 87, 1);
    const fold = c.createLinearGradient(0, 0, 19, 0);
    fold.addColorStop(0, "#17191666");
    fold.addColorStop(0.25, "#eeede366");
    fold.addColorStop(0.6, "#17191633");
    fold.addColorStop(1, "transparent");
    c.fillStyle = fold;
    c.fillRect(0, 0, 19, 512);
  });
  const root = new THREE.Group();
  const shell = new THREE.Mesh(
    new RoundedBoxGeometry(103, 101, 3.6, 2, 1.1),
    new THREE.MeshPhongMaterial({
      color: index ? 0x3a4033 : 0xb5361a,
      shininess: 12,
    }),
  );
  const face = new THREE.Mesh(
    new THREE.PlaneGeometry(102, 100),
    new THREE.MeshPhongMaterial({
      map,
      bumpMap: grain,
      bumpScale: 0.32,
      specular: 0x161815,
      shininess: 9,
    }),
  );
  face.position.z = 1.82;
  root.add(shell, face);
  return root;
}

function booklet(sheet: HTMLImageElement, lining: THREE.MeshPhongMaterial) {
  const cover = lining.clone();
  cover.side = THREE.DoubleSide;
  const root = new THREE.Group();
  const leaves: THREE.Mesh[] = [];
  for (const side of [-1, 1]) {
    const map = print(448, 464, (c) => {
      c.fillStyle = stock.paper;
      c.fillRect(0, 0, 448, 464);
      crop(c, sheet, side === 1 ? 3 : 2, 18, 21, 412, 374);
      c.fillStyle = stock.ink;
      c.font = "13px monospace";
      c.fillText(side === 1 ? "02   /   FUJI" : "01   /   TOKYO", 22, 430);
      c.fillRect(300, 425, 124, 2);
      const shade = c.createLinearGradient(
        side === 1 ? 0 : 448,
        0,
        side === 1 ? 85 : 363,
        0,
      );
      shade.addColorStop(0, "#17191677");
      shade.addColorStop(1, "transparent");
      c.fillStyle = shade;
      c.fillRect(0, 0, 448, 464);
    });
    // Each leaf bows from a common binding. The printed surface faces the camera.
    for (let i = 0; i < 5; i++) {
      const g = new THREE.PlaneGeometry(58, 61, 24, 1);
      const v = g.attributes.position;
      const flat = v.clone();
      for (let j = 0; j < v.count; j++) {
        const t = 0.5 + (side * v.getX(j)) / 58;
        flat.setX(j, side * t * 58);
        v.setX(j, side * t * 58);
        v.setZ(j, Math.sin(t * Math.PI) * (5 - i * 0.65) + t * (3 - i * 0.65));
      }
      g.morphAttributes.position = [flat];
      g.computeVertexNormals();
      const normal = g.attributes.normal.clone();
      for (let j = 0; j < normal.count; j++) normal.setXYZ(j, 0, 0, 1);
      g.morphAttributes.normal = [normal];
      // The outside of the last leaf becomes the visible inside cover.
      const outside = side === 1 && i === 4;
      if (outside) {
        const uv = g.attributes.uv;
        for (let j = 0; j < uv.count; j++) uv.setX(j, 1 - uv.getX(j));
      }
      // Darken the inner fold and the recessed edges of the page stack.
      const color = [];
      for (let j = 0; j < v.count; j++) {
        const t = Math.abs(v.getX(j)) / 58;
        const value = outside
          ? 1
          : 1 - 0.2 * Math.exp(-t * 12) - 0.14 * Math.min(1, i) * (1 - t * t);
        color.push(value, value, value);
      }
      g.setAttribute("color", new THREE.Float32BufferAttribute(color, 3));
      const page = new THREE.Mesh(
        g,
        outside
          ? cover
          : new THREE.MeshLambertMaterial({
              map,
              color: i === 0 ? 0xffffff : i % 2 ? 0xaaa591 : 0xd8d2be,
              side: THREE.DoubleSide,
              vertexColors: true,
            }),
      );
      page.position.z = -i * 0.42;
      root.add(page);
      leaves.push(page);
    }
  }
  return {
    root,
    flutter(time: number, fold = 0) {
      for (let i = 0; i < leaves.length; i++) {
        const side = i < 5 ? -1 : 1;
        const n = i % 5;
        const page = leaves[i];
        const angle =
          0.55 - n * 0.13 + Math.sin(time * 1.08 + n * 0.32 + side) * 0.07;
        page.rotation.y = THREE.MathUtils.lerp(
          -side * angle,
          side === 1 ? -Math.PI : 0,
          fold,
        );
        page.position.z = THREE.MathUtils.lerp(
          -n * 0.42,
          side * (n + 1) * 0.045,
          fold,
        );
        if (page.morphTargetInfluences) page.morphTargetInfluences[0] = fold;
      }
    },
  };
}

export function objects(photo: HTMLImageElement, sheet: HTMLImageElement) {
  const inside = print(768, 768, (c) => {
    c.fillStyle = stock.paper;
    c.fillRect(0, 0, 768, 768);
    crop(c, sheet, 2, 32, 32, 704, 565);
    c.fillStyle = stock.ink;
    c.font = 'italic 74px "Newsreader Variable", serif';
    c.fillText("Analog Archive", 32, 692);
    c.fillStyle = stock.signal;
    c.font = '600 68px "Roboto Condensed", sans-serif';
    c.fillText("01", 658, 692);
    c.fillStyle = stock.ink;
    c.fillRect(32, 709, 704, 2);
    c.font = "18px monospace";
    c.fillText("VMM-CD-001     /     TOKYO     1999", 34, 740);
  });

  const disc = new THREE.Group();
  const [silver] = makeDiscs([null], true);
  const ink = discInk();
  silver.add(ink);
  silver.rotation.x = Math.PI;
  disc.add(silver);
  const grain = fibres();
  const edition = archiveEdition(photo, inside, grain);
  const book = booklet(sheet, edition.lining.material);
  const red = sleeve(sheet, 0, grain);
  const olive = sleeve(sheet, 1, grain);
  return { ...edition, red, olive, disc, silver, ink, book };
}
