import * as THREE from "three";
import { gestures, type Hit } from "./gestures";
import { buildModel, type Copy, dispose } from "./model";
import { actions } from "./structure";

export type Mode = "closed" | "open" | "held";
type Callbacks = {
  mode: (value: Mode) => void;
  select: (number: number) => void;
  turn: (back: boolean) => void;
  hint: (value: string, x: number, y: number) => void;
  read: (role: string, origin?: DOMRect) => void;
};
export type Player = Awaited<ReturnType<typeof createScene>>;
const { smoothstep, lerp, clamp } = THREE.MathUtils;
const { PI } = Math;

export async function createScene(
  canvas: HTMLCanvasElement,
  copy: Copy,
  callbacks: Callbacks,
  signal: AbortSignal,
) {
  const context = canvas.getContext("webgl2", { antialias: true, alpha: true });
  if (!context) throw new Error("WebGL unavailable");
  // A preview may close while its cover is still decoding. Release the
  // detached canvas after synchronous renderer cleanup, even in that case.
  signal.addEventListener(
    "abort",
    () => {
      queueMicrotask(() => {
        if (!canvas.isConnected && !context.isContextLost())
          context.getExtension("WEBGL_lose_context")?.loseContext();
      });
    },
    { once: true },
  );
  let frame = 0;
  const model = await buildModel(copy, signal, draw);
  signal.throwIfAborted();
  const { design, mounts } = model;
  const booklet = design.root.getObjectByName("removableBooklet");
  const exitLeft: number = booklet?.userData.exitLeft ?? 0;
  const home = booklet?.position.clone();
  const resting = booklet?.quaternion.clone();
  const facing = new THREE.Quaternion();
  const destination = new THREE.Vector3();
  const launch = new THREE.Vector3();
  let travel = 0;
  let reading = false;
  let pending = false;
  const [unpack, pack] = actions[copy.packaging];
  const renderer = new THREE.WebGLRenderer({
    canvas,
    context,
    alpha: true,
    antialias: true,
  });

  const camera = new THREE.PerspectiveCamera(22, 1, 20, 1200);
  camera.position.z = 510;
  const scene = new THREE.Scene();
  const pivot = new THREE.Group();
  const body = new THREE.Group();
  body.add(design.root);
  pivot.add(body, ...mounts.map((m) => m.disc));
  const key = new THREE.DirectionalLight(0xfff9f3, 2);
  key.position.set(-3, 4, 6);
  scene.add(pivot, key, new THREE.HemisphereLight(0xffffff, 0xfbf8f3, 1.7));

  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  const aim = new THREE.Quaternion();
  const angles = new THREE.Euler();
  const turn = new THREE.Quaternion();
  const axis = new THREE.Vector3(0, 0, 1);
  const ray = new THREE.Raycaster();
  const pointer = new THREE.Vector2();
  const hits: THREE.Intersection[] = [];
  // The disc edge and spindle contain thousands of triangles. Pick a single
  // solid cylinder instead, so the centre hole is still easy to tap.
  const proxy = new THREE.Mesh(
    new THREE.CylinderGeometry(60, 60, 1.2, 64).rotateX(Math.PI / 2),
  );
  body.traverse((node) => {
    if (node instanceof THREE.Mesh) node.geometry.computeBoundingBox();
  });
  let width = 0;
  let height = 0;
  let ratio = 0;
  let poseDirty = true;
  let mode: Mode = "closed";
  let target = 0;
  let position = 0;
  let goalZoom = 1;
  let zoom = 1;
  let hover = 0;
  let lift = 0;
  let speed = 0;
  let last = 0;
  const swingDisc = (back: boolean) =>
    model.plan.places.indexOf(Number(back)) + 1;
  let number = design.swing && mounts.length === 2 ? swingDisc(false) : 1;
  if (number !== 1) callbacks.select(number);
  let overDisc = 0;
  let turnPosition = 0;
  let backTray = false;
  const offset = new THREE.Vector3();
  const extraction = new THREE.Vector3();
  const centre = new THREE.Vector3();
  const origin = new THREE.Vector3();
  const neutral = new THREE.Quaternion();
  const localFrame = new THREE.Matrix4();
  const carrier = new THREE.Matrix4();
  function selected() {
    return mounts.length === 1 ? mounts[0] : mounts[number - 1];
  }
  function rest() {
    aim.setFromEuler(
      angles.set(
        -0.14,
        mode === "closed" ? 0.21 : -0.045,
        mode === "open" ? -0.018 : -0.055,
      ),
    );
    speed = 0;
    goalZoom = 1;
    draw();
  }
  function turnTray(back = !backTray) {
    if (!design.swing || reading) return;
    backTray = back;
    if (mounts.length === 2) changeDisc(swingDisc(back));
    callbacks.turn(back);
    highlight();
    draw();
  }
  function returnBook() {
    pending = reading = false;
    draw();
  }
  function takeBook() {
    if (!booklet || mode !== "open") {
      callbacks.read("Booklet");
      return;
    }
    if (reading) return;
    if (backTray) turnTray(false);
    pending = reading = true;
    highlight();
    rest();
  }
  function go(next: Mode) {
    if (reading) returnBook();
    if (next === "closed" || (next === "held" && mounts.length === 1))
      turnTray(false);
    mode = next;
    poseDirty = true;
    target = next === "closed" ? 0 : next === "open" ? 1 : 2;
    highlight();
    rest();
    callbacks.mode(mode);
  }
  function rotate(dx: number, dy: number) {
    speed = 0;
    turn.setFromEuler(angles.set(dy, dx, 0));
    aim.premultiply(turn).normalize();
    draw();
  }
  function magnify(factor: number) {
    goalZoom = clamp(goalZoom * factor, 0.7, 2.5);
    draw();
  }
  function flip() {
    rotate(PI, 0);
  }
  function spin(angle: number) {
    // Screen clockwise becomes local counterclockwise on the reverse side.
    const back = aim.x ** 2 + aim.y ** 2 > 0.5;
    aim
      .multiply(turn.setFromAxisAngle(axis, back ? -angle : angle))
      .normalize();
    draw();
  }
  function coast(velocity: number) {
    speed = reduced.matches ? 0 : clamp(velocity, -0.009, 0.009);
    if (speed) draw();
  }
  function flick() {
    spin(-0.5);
    coast(-0.008);
  }
  function changeDisc(n: number) {
    if (n === number || n < 1 || n > copy.discNames.length) return;
    number = n;
    callbacks.select(n);
    if (mounts.length === 1) model.changeDisc(n);
    poseDirty = true;
    draw();
  }
  function pickUp(n: number) {
    changeDisc(n);
    go("held");
  }
  function fold(distance?: number) {
    if (reading || travel > 0 || backTray || turnPosition > 0) return;
    if (distance === undefined) {
      go(position >= 0.5 ? "open" : "closed");
      return;
    }
    const start = mode === "open" ? 1 : 0;
    position = target = clamp(start + distance * 1.8, 0, 1);
    poseDirty = true;
    draw();
  }
  function highlight(hit?: Hit, x = 0, y = 0) {
    callbacks.hint(hit?.label ?? "", clamp(x, 85, width - 85), y);
    const next =
      !reduced.matches && (hit?.drag === "lift" || (hit && mode === "closed"))
        ? 1
        : 0;
    const disc = next && hit?.number ? hit.number : overDisc;
    if (next === hover && disc === overDisc) return;
    hover = next;
    overDisc = disc;
    poseDirty = true;
    draw();
  }

  function discHit(disc: THREE.Group) {
    proxy.matrixWorld.copy(disc.matrixWorld);
    hits.length = 0;
    return ray.intersectObject(proxy, false, hits)[0];
  }
  function hit(x: number, y: number): Hit | undefined {
    if (
      Math.abs(position - target) > 0.04 ||
      Math.abs(turnPosition - Number(backTray)) > 0.04
    )
      return;
    if (!width || !height) return;
    pointer.set((2 * x) / width, (-2 * y) / height);
    ray.setFromCamera(pointer, camera);
    if (mode === "held") {
      const disc = selected().disc;
      const contact = discHit(disc);
      if (!contact && Math.hypot(x, y) > height * 0.08 * zoom) return;
      centre.setFromMatrixPosition(disc.matrixWorld);
      if (contact && contact.point.distanceToSquared(centre) > 47 ** 2)
        return {
          label: "Drag the rim to spin",
          drag: "spin",
          activate: flick,
        };
      return { label: "Flip disc", activate: flip };
    }
    hits.length = 0;
    const [intersection] = ray.intersectObject(body, true, hits);
    if (mode === "open") {
      for (const [index, mount] of mounts.entries()) {
        if (design.swing && model.plan.places[index] !== Number(backTray))
          continue;
        const contact = discHit(mount.disc);
        if (!contact) continue;
        centre.setFromMatrixPosition(mount.disc.matrixWorld);
        // Allow the small protruding spindle, but not a pocket or a tray
        // in front of the disc, to count as part of the label.
        const tolerance =
          contact.point.distanceToSquared(centre) < 8 ** 2 ? 4 : 0;
        if (
          !intersection ||
          contact.distance <= intersection.distance + tolerance
        ) {
          const n = mounts.length === 1 ? number : index + 1;
          return {
            label: `Pick up disc ${n}`,
            drag: "lift",
            number: n,
            activate: () => pickUp(n),
          };
        }
      }
    }
    if (!intersection) return;
    const { object, point } = intersection;
    // Generated print has no corresponding scan in the photo reader.
    const role =
      object.userData.role === "Spine" ? undefined : object.userData.role;
    const inspect = (name: string) => ({
      label:
        name === "Booklet" ? "Read booklet" : `Inspect ${name.toLowerCase()}`,
      activate: name === "Booklet" ? takeBook : () => callbacks.read(name),
    });
    if (mode === "closed") {
      if (role && role !== "Front" && role !== "Slipcase front")
        return inspect(role);
      const cover = body.worldToLocal(point);
      if (cover.x > 42 && cover.z > 0 && x > 0)
        return {
          label: "Pull left to open",
          edge: "right",
          activate: () => go("open"),
        };
      return {
        label: unpack,
        activate: () => go("open"),
      };
    }
    if (object.userData.readBook) return inspect("Booklet");
    const inside = body.worldToLocal(point);
    if (design.swing && (backTray || inside.x > 7 || object.userData.turn)) {
      if (role && !object.userData.turn) return inspect(role);
      return {
        label: backTray ? "Return tray" : "Turn tray",
        activate: () => turnTray(),
      };
    }
    if (role === "Booklet") return inspect(role);
    if (inside.x < -design.width * 0.32 && x < 0)
      return {
        label: "Pull right to close",
        edge: "left",
        activate: () => go("closed"),
      };
    if (role) return inspect(role);
    if (inside.x < -66 && copy.artwork.some((p) => p.role === "Booklet"))
      return inspect("Booklet");
    return { label: pack, activate: () => go("closed") };
  }

  function pose() {
    const opened = smoothstep(position, 0, 1);
    const slide = selected().slide;
    const start = slide ? 1.39 : 1;
    const raised = smoothstep(position, start, start + 0.43);
    const held = smoothstep(position, start + 0.11, 2);
    const turned = smoothstep(turnPosition, 0, 1);
    design.pose(opened, mode === "closed" ? lift : 0, turned);
    // Follow the disc as it clears a pocket before lifting towards the viewer.
    extraction
      .copy(slide ?? origin)
      .multiplyScalar(smoothstep(position, 1, 1.38));
    const reach = exitLeft * smoothstep(travel, 0, 0.5);
    offset.set(0, -420 * held, -160 * held);
    body.position.copy(offset).addScaledVector(extraction, -0.72);
    body.position.x += reach / 2;
    body.visible = held < 1;
    // Compute each spindle in the pivot's coordinate system. Only the
    // selected disc leaves its carrier as the case drops out of view.
    for (const [index, mount] of mounts.entries()) {
      const { disc } = mount;
      const active = mount === selected();
      const n = mounts.length === 1 ? number : index + 1;
      const peek = mode === "open" && overDisc === n ? lift : 0;
      // Only update the ancestors of the seat. The renderer will update
      // the full scene once after every disc is in place.
      mount.tray.updateWorldMatrix(true, false);
      localFrame.copy(pivot.matrixWorld).invert();
      carrier.multiplyMatrices(localFrame, mount.tray.matrixWorld);
      disc.visible = active || body.visible;
      disc.quaternion.setFromRotationMatrix(carrier);
      disc.position.setFromMatrixPosition(carrier);
      if (mount.slide) disc.position.addScaledVector(mount.slide, 0.14 * peek);
      else disc.position.z += peek * 2;
      if (active) {
        disc.position.sub(offset).add(extraction);
        disc.position.lerp(origin, held);
        disc.position.z += 35 * (raised - held);
        disc.quaternion.slerp(neutral, held);
      }
    }
    // Fit the full spread on portrait screens without shrinking the loose disc.
    const size = lerp(
      lerp(
        Math.max(174, 195 / camera.aspect),
        Math.max(
          design.height ?? 180,
          ((design.width + reach) / camera.aspect) * (width > 720 ? 1.12 : 1),
        ),
        opened,
      ),
      Math.max(152, 156 / camera.aspect),
      held,
    );
    // The leading edge rises nearly 140 mm towards the perspective camera.
    const clearance =
      Math.sin(PI * opened) * (design.clearance ?? 72) +
      Math.sin(PI * turned) * 72;
    camera.zoom =
      (zoom * 2 * camera.position.z * Math.tan((camera.fov * PI) / 360)) /
      (size + clearance);
    camera.updateProjectionMatrix();
  }

  // Work in the carrier's local frame so a booklet on a folded wing
  // also lifts toward the camera when the viewer has rotated the case.
  // Ease the book in screen space as it approaches the camera.
  function liftBook() {
    if (!booklet?.parent || !home || !resting) return;
    const lift = smoothstep(travel, exitLeft ? 0.43 : 0.13, 1);
    const slide = smoothstep(travel, 0, exitLeft ? 0.5 : 0.34);
    booklet.position.copy(home);
    booklet.quaternion.copy(resting);
    if (exitLeft) booklet.translateX(-exitLeft * slide);
    else if (booklet.userData.jewel) booklet.translateZ(-16 * slide);
    else if (booklet.userData.pocket) booklet.translateY(45 * slide);
    else booklet.translateZ(10 * slide);
    if (travel) {
      booklet.parent.updateWorldMatrix(true, false);
      destination.set(
        0,
        0,
        Math.max(45, 510 - (390 * camera.zoom) / Math.min(1, camera.aspect)),
      );
      // Clear the lip before the sheet crosses back over the printed panel.
      booklet.parent.localToWorld(launch.copy(booklet.position));
      const near = camera.position.z - destination.z;
      const far = camera.position.z - launch.z;
      const depthMix = (lift * far) / lerp(near, far, lift);
      booklet.position.lerp(booklet.parent.worldToLocal(destination), depthMix);
      booklet.parent.getWorldQuaternion(facing).invert();
      booklet.quaternion.slerp(
        facing,
        booklet.userData.jewel ? smoothstep(travel, 0.12, 0.88) : lift,
      );
      booklet.rotateZ(-0.07 * Math.sin((exitLeft ? lift : travel) * PI));
    }
    if (pending && travel === 1) {
      pending = false;
      const rect = canvas.getBoundingClientRect();
      const size = Math.min(rect.width, rect.height) * 0.79;
      callbacks.read(
        "Booklet",
        new DOMRect(
          rect.left + (rect.width - size) / 2,
          rect.top + (rect.height - size) / 2,
          size,
          size,
        ),
      );
    }
  }

  // One continuous path: first swing the hinge, then lift off the hub.
  // Reversing mid-gesture follows the same path back into the tray.
  function render(now: number) {
    // Restart at a single frame after idling, without a jump on the first drag.
    const dt = last ? clamp(now - last, 1, 80) : 1000 / 60;
    const ease = reduced.matches ? 1 : 1 - Math.exp(-dt / 70);
    const unfolding = position < 1 || target === 0;
    const duration =
      620 +
      (model.plan.slipcase ? 310 : 0) +
      (copy.packaging === "Digipak" && model.plan.panels === 4 ? 260 : 0);
    const step = reduced.matches ? 2 : dt / (unfolding ? duration : 620);
    // Accept the next action immediately but keep the case open until
    // the booklet clears the hinge and the swing tray can turn safely.
    const trayGoal = travel > 0 ? 0 : Number(backTray);
    const waypoint = travel > 0 || turnPosition !== trayGoal ? 1 : target;
    const moving = position !== waypoint || turnPosition !== trayGoal;
    position += clamp(waypoint - position, -step, step);
    if (position === 1)
      turnPosition += clamp(trayGoal - turnPosition, -step, step);
    const adjusting = zoom !== goalZoom || lift !== hover;
    zoom = lerp(zoom, goalZoom, ease);
    lift = lerp(lift, hover, ease);
    if (Math.abs(zoom - goalZoom) < 0.0001) zoom = goalZoom;
    if (Math.abs(lift - hover) < 0.001) lift = hover;
    if (Math.abs(speed) > 0.00003) {
      spin(speed * dt);
      speed *= Math.exp(-dt / 450);
    }
    pivot.quaternion.slerp(aim, ease);
    const handling =
      travel > 0 || (reading && position === 1 && turnPosition === 0);
    if (handling) {
      const speed = reduced.matches ? 1 : dt / (exitLeft ? 640 : 465);
      travel += clamp(Number(reading) - travel, -speed, speed);
      if (exitLeft) poseDirty = true;
    }
    if (poseDirty || moving || adjusting) {
      pose();
      poseDirty = false;
    }
    if (handling) liftBook();
    renderer.render(scene, camera);
    frame = 0;
    if (
      travel !== Number(reading) ||
      position !== target ||
      turnPosition !== Number(backTray) ||
      pivot.quaternion.angleTo(aim) > 0.0001 ||
      Math.abs(speed) > 0.00003 ||
      zoom !== goalZoom ||
      hover !== lift
    ) {
      last = now;
      draw();
    } else {
      last = 0;
    }
  }
  function draw() {
    if (!frame && !signal.aborted) frame = requestAnimationFrame(render);
  }
  function resize() {
    const { clientWidth: w, clientHeight: h } = canvas;
    if (!w || !h) return;
    // Bound the multisampled buffer on large, high-density screens.
    const scale = Math.min(
      2,
      window.devicePixelRatio,
      Math.sqrt(2_000_000 / (w * h)),
    );
    if (width === w && height === h && ratio === scale) return;
    width = w;
    height = h;
    ratio = scale;
    camera.aspect = w / h;
    renderer.setDrawingBufferSize(w, h, scale);
    poseDirty = true;
    draw();
  }
  rest();
  pivot.quaternion.copy(aim);
  resize();
  const observer = new ResizeObserver(resize);
  observer.observe(canvas);
  const removeGestures = gestures(canvas, {
    hit,
    rotate,
    spin,
    coast,
    fold,
    zoom: magnify,
    hover: highlight,
  });
  signal.addEventListener(
    "abort",
    () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
      removeGestures();
      dispose(proxy);
      dispose(scene);
      renderer.dispose();
    },
    { once: true },
  );
  return {
    go,
    hasBooklet: !!booklet,
    takeBook,
    returnBook,
    turnTray,
    flip,
    rotate,
    reset: rest,
    zoom: magnify,
    changeDisc,
    pickUp,
    tint: model.tint,
    spin: flick,
  };
}
