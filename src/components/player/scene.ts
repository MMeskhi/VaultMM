import * as THREE from "three";
import { gestures, type Hit } from "./gestures";
import { buildModel, type Copy, dispose } from "./model";
import {
  closedHeight,
  motionBudget,
  uploadReady,
  yieldToPage,
} from "./render-budget";
import { actions } from "./structure";
import { lightStudio } from "./studio";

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
  let prepared = false;
  const pendingTextures = new Set<THREE.Texture>();
  const model = buildModel(copy, signal, (map) => {
    if (map?.image) {
      if (prepared) renderer.initTexture(map);
      else pendingTextures.add(map);
    }
    draw();
  });
  await yieldToPage(signal);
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
  scene.add(pivot);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  const shadowSize =
    canvas.clientWidth < 600 ? (design.width > 450 ? 768 : 512) : 1024;
  const shadow = lightStudio(scene, pivot, design.width, shadowSize);
  renderer.shadowMap.autoUpdate = false;
  const canHideDiscs =
    copy.packaging !== "Cardboard sleeve" || !model.plan.notch;
  const receivers: THREE.Mesh[] = [];
  for (const { disc } of mounts)
    disc.traverse((node) => {
      if (node instanceof THREE.Mesh && node.receiveShadow)
        receivers.push(node);
    });
  let clearanceStep = -1;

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
  let drawingRatio = 0;
  let refine = 0;
  const budget = motionBudget();
  let poseDirty = true;
  let mode: Mode = "closed";
  let target = 0;
  let position = 0;
  let goalZoom = 1;
  let zoom = 1;
  let hover = 0;
  let lift = 0;
  let speed = 0;
  let driftX = 0;
  let driftY = 0;
  let pulling: Hit | undefined;
  let lowering = false;
  const beforePull = new THREE.Quaternion();
  let previousZoom = 1;
  const caseAngle = new THREE.Quaternion();
  let caseZoom = 1;
  const looseAngle = new THREE.Quaternion().setFromEuler(
    new THREE.Euler(-0.14, -0.045, -0.055),
  );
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
  function stopMotion() {
    speed = driftX = driftY = 0;
  }
  function brake() {
    const moving =
      Math.abs(speed) > 0.0004 || Math.hypot(driftX, driftY) > 0.001;
    stopMotion();
    if (moving) aim.copy(pivot.quaternion);
    return moving;
  }
  function rememberCase() {
    caseAngle.copy(pivot.quaternion);
    caseZoom = zoom;
  }
  function rest() {
    aim.setFromEuler(
      angles.set(
        -0.14,
        mode === "closed" ? 0.21 : -0.045,
        mode === "open" ? -0.018 : -0.055,
      ),
    );
    stopMotion();
    goalZoom = 1;
    draw();
  }
  function turnTray(back = !backTray) {
    if (!design.swing || reading || pulling) return;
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
    if (pulling) return;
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
    const returning = next === "open" && mode === "held";
    if (!pulling && (returning || next === "held")) lowering = returning;
    if (mode === "open" && next === "held" && !pulling) rememberCase();
    pulling = undefined;
    if (reading) returnBook();
    if (next === "closed" || (next === "held" && mounts.length === 1))
      turnTray(false);
    mode = next;
    poseDirty = true;
    target = next === "closed" ? 0 : next === "open" ? 1 : 2;
    highlight();
    rest();
    if (returning) {
      aim.copy(caseAngle);
      goalZoom = caseZoom;
    }
    callbacks.mode(mode);
  }
  function rotate(dx: number, dy: number) {
    stopMotion();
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
  function glide(dx: number, dy: number) {
    if (reduced.matches) return;
    // Limit the extra travel to about a quarter turn even on fast swipes.
    const scale = Math.min(1, 0.008 / Math.hypot(dx, dy));
    driftX = dx * scale;
    driftY = dy * scale;
    draw();
  }
  function coast(velocity: number) {
    stopMotion();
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
  function pull(hit: Hit, progress: number) {
    if (!pulling) {
      const from =
        hit.drag === "return"
          ? "held"
          : hit.drag === "open"
            ? "closed"
            : "open";
      if (mode !== from) return;
      if (reading || travel || turnPosition !== Number(backTray)) return;
      pulling = hit;
      lowering = hit.drag === "return";
      beforePull.copy(pivot.quaternion);
      previousZoom = zoom;
      if (hit.drag === "lift") {
        rememberCase();
        if (hit.number) changeDisc(hit.number);
      }
    }
    if (pulling !== hit) return;
    if (hit.drag === "lift" || hit.drag === "return") {
      const lifting = hit.drag === "lift";
      position = target = lifting ? 1 + progress : 2 - progress;
      // Unwind a flipped disc before the tray comes back into view.
      const mix = lifting
        ? smoothstep(progress, 0.18, 1)
        : smoothstep(progress, 0, 0.5);
      aim.copy(beforePull).slerp(lifting ? looseAngle : caseAngle, mix);
      goalZoom = lerp(previousZoom, lifting ? 1 : caseZoom, mix);
    } else {
      // Invert the hinge's smoothstep so small pulls move the cover immediately.
      const phase = 0.5 - Math.sin(Math.asin(1 - 2 * progress) / 3);
      position = target = hit.drag === "open" ? phase : 1 - phase;
    }
    poseDirty = true;
    draw();
  }
  function settle(hit: Hit, complete: boolean) {
    if (hit !== pulling) return;
    if (complete) {
      go(
        hit.drag === "lift" ? "held" : hit.drag === "close" ? "closed" : "open",
      );
      return;
    }
    pulling = undefined;
    target = mode === "closed" ? 0 : mode === "open" ? 1 : 2;
    aim.copy(beforePull);
    goalZoom = previousZoom;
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
      reading ||
      travel > 0 ||
      pulling ||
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
      if (!contact || contact.point.distanceToSquared(centre) < 21 ** 2)
        return { label: "Pull down to return", drag: "return", activate: flip };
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
            label: mount.slide
              ? `Slide disc ${n} ${mount.slide.x < 0 ? "left" : "right"}`
              : `Lift disc ${n} upward`,
            slide: mount.slide ? (mount.slide.x < 0 ? -1 : 1) : undefined,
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
          drag: "open",
          activate: () => go("open"),
        };
      return {
        label: unpack,
        activate: () => go("open"),
      };
    }
    const inside = body.worldToLocal(point);
    const closingEdge = !backTray && inside.x < -design.width * 0.32 && x < 0;
    if (object.userData.readBook || role === "Booklet")
      return { ...inspect("Booklet"), drag: closingEdge ? "close" : undefined };
    if (design.swing && (backTray || inside.x > 7 || object.userData.turn)) {
      if (role && !object.userData.turn) return inspect(role);
      return {
        label: backTray ? "Return tray" : "Turn tray",
        activate: () => turnTray(),
      };
    }
    if (closingEdge)
      return {
        label: "Pull right to close",
        drag: "close",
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
    const concealed = canHideDiscs && position === 0 && lift === 0;
    for (const mesh of receivers) mesh.receiveShadow = body.visible;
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
      disc.visible = !concealed && (active || body.visible);
      disc.quaternion.setFromRotationMatrix(carrier);
      disc.position.setFromMatrixPosition(carrier);
      if (mount.slide) disc.position.addScaledVector(mount.slide, 0.14 * peek);
      else disc.position.z += peek * 2;
      if (active) {
        disc.position.sub(offset).add(extraction);
        disc.position.lerp(origin, held);
        const clear = raised * (1 - held);
        disc.position.z += 35 * clear;
        // On the way back the hand lowers the disc, then aligns the hole
        // with the spindle. A sleeve stays level once its lip is reached.
        disc.position.y += lowering ? -21 * Math.sin(PI * held) : 26 * clear;
        disc.quaternion.slerp(neutral, held);
        // The near edge rises only once the disc clears the spindle or lip.
        disc.rotateX(-0.14 * clear);
      }
    }
    // Fit the full spread on portrait screens without shrinking the loose disc.
    const size = lerp(
      lerp(
        closedHeight(camera.aspect),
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
    const peeking = lift !== hover;
    const adjusting = zoom !== goalZoom || peeking;
    zoom = lerp(zoom, goalZoom, ease);
    lift = lerp(lift, hover, ease);
    if (Math.abs(zoom - goalZoom) < 0.0001) zoom = goalZoom;
    if (Math.abs(lift - hover) < 0.001) lift = hover;
    if (reduced.matches) stopMotion();
    if (Math.hypot(driftX, driftY) > 0.00004) {
      const damping = Math.exp(-dt / 155);
      const distance = 155 * (1 - damping);
      turn.setFromEuler(angles.set(driftY * distance, driftX * distance, 0));
      aim.premultiply(turn).normalize();
      driftX *= damping;
      driftY *= damping;
    }
    if (Math.abs(speed) > 0.00003) {
      spin(speed * dt);
      speed *= Math.exp(-dt / 450);
    }
    const rotating = pivot.quaternion.angleTo(aim) > 0.0001;
    pivot.quaternion.slerp(aim, ease);
    const handling =
      travel > 0 || (reading && position === 1 && turnPosition === 0);
    if (handling) {
      const speed = reduced.matches ? 1 : dt / (exitLeft ? 640 : 465);
      travel += clamp(Number(reading) - travel, -speed, speed);
      if (exitLeft) poseDirty = true;
    }
    // Zoom, texture arrivals and a loose spinning disc do not move a
    // shadow caster relative to a receiver. Keep the previous depth map.
    const shadowChanged =
      poseDirty || moving || handling || rotating || peeking;
    if (poseDirty || moving || adjusting) {
      pose();
      poseDirty = false;
    }
    if (handling) liftBook();
    renderer.shadowMap.needsUpdate = body.visible && shadowChanged;
    // Soften the silhouette on the page as the copy tips up or the disc
    // clears the tray. Quantize to CSS pixels so idle frames do no DOM work.
    const { x, y } = pivot.quaternion;
    const tilt = 1 - Math.abs(1 - 2 * (x * x + y * y));
    const clearance = Math.round(6 * tilt + 5 * smoothstep(position, 1.25, 2));
    if (clearance !== clearanceStep) {
      clearanceStep = clearance;
      canvas.style.setProperty("--clearance", `${clearance}px`);
    }
    if (refine) {
      window.clearTimeout(refine);
      refine = 0;
    }
    const scale = budget.sample(now);
    setResolution(Math.min(ratio, Math.max(1, ratio * scale)));
    renderer.render(scene, camera);
    frame = 0;
    if (
      travel !== Number(reading) ||
      position !== target ||
      turnPosition !== Number(backTray) ||
      pivot.quaternion.angleTo(aim) > 0.0001 ||
      Math.abs(speed) > 0.00003 ||
      Math.hypot(driftX, driftY) > 0.00004 ||
      zoom !== goalZoom ||
      hover !== lift
    ) {
      last = now;
      draw();
    } else {
      last = 0;
      if (drawingRatio !== ratio) {
        refine = window.setTimeout(() => {
          refine = 0;
          budget.reset();
          draw();
        }, 180);
      }
    }
  }
  function draw() {
    if (prepared && !frame && !signal.aborted)
      frame = requestAnimationFrame(render);
  }
  function setResolution(scale: number) {
    if (drawingRatio === scale) return;
    renderer.setDrawingBufferSize(width, height, scale);
    drawingRatio = scale;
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
    drawingRatio = 0;
    budget.reset();
    setResolution(scale);
    poseDirty = true;
    draw();
  }
  const observer = new ResizeObserver(resize);
  const removeGestures = gestures(canvas, {
    hit,
    rotate,
    spin,
    brake,
    coast,
    pull,
    settle,
    glide,
    zoom: magnify,
    hover: highlight,
  });
  signal.addEventListener(
    "abort",
    () => {
      cancelAnimationFrame(frame);
      window.clearTimeout(refine);
      observer.disconnect();
      removeGestures();
      canvas.style.removeProperty("--clearance");
      dispose(proxy);
      dispose(scene);
      shadow.dispose();
      renderer.dispose();
    },
    { once: true },
  );
  rest();
  pivot.quaternion.copy(aim);
  resize();
  await yieldToPage(signal);
  // Keep the static cover visible and the page responsive while the GPU
  // links programs. Secondary scans may finish decoding during this wait.
  pivot.traverse((node) => {
    if (!(node instanceof THREE.Mesh)) return;
    for (const material of Array.isArray(node.material)
      ? node.material
      : [node.material]) {
      if (material.map?.image) pendingTextures.add(material.map);
      if (material.bumpMap) pendingTextures.add(material.bumpMap);
    }
  });
  await Promise.all([
    model.prepareArtwork(),
    renderer.compileAsync(scene, camera),
    uploadReady(pendingTextures, (map) => renderer.initTexture(map), signal),
  ]);
  // Upload scans and fallback prints that arrived while compiling.
  if (pendingTextures.size)
    await uploadReady(
      pendingTextures,
      (map) => renderer.initTexture(map),
      signal,
    );
  signal.throwIfAborted();
  observer.observe(canvas);
  prepared = true;
  render(performance.now());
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
