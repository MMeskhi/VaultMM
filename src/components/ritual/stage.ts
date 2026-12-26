import * as THREE from "three";
import { dispose } from "../player/dispose";
import { warmGraphics } from "../player/graphics";
import { prepareScene } from "../player/prepare";
import { yieldToPage } from "../player/render-budget";
import { lightStudio } from "../player/studio";
import { assembly, openTime } from "./assembly";
import { player } from "./deck";
import { objects } from "./objects";

// Soft contact patches on the paper. No shadow maps or blur passes per frame.
function shadow(width: number, depth: number, opacity: number) {
  const mesh = new THREE.Mesh(
    new THREE.PlaneGeometry(width, depth),
    new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms: { strength: { value: opacity } },
      vertexShader: `varying vec2 p;
   void main(){p=uv*2.-1.;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
      fragmentShader: `varying vec2 p;uniform float strength;
   void main(){
     // A short contact core surrounded by softer light falloff.
     vec2 d = vec2(max(abs(p.x)-.28,0.)*1.39, p.y);
     float falloff = max(0., 1. - dot(d,d));
     float halo = max(0., 1. - dot(p,p));
     float a = .66*falloff*falloff*falloff + .34*halo*halo;
     gl_FragColor=vec4(.115,.135,.09,strength*a);
   }`,
    }),
  );
  mesh.position.z = -45;
  return mesh;
}

// Rebuild from this pose if the browser evicts the parked WebGL context.
export type ScenePose = {
  time: number;
  x: number;
  y: number;
  position: number;
  open: boolean;
  loaded: boolean;
  travel: number;
  seconds: number;
  held: boolean;
  lid: number;
  lidTarget: number;
  dial: number;
};

export async function mount(
  photo: HTMLImageElement,
  sheet: HTMLImageElement,
  signal: AbortSignal,
  resume?: ScenePose,
) {
  let dialog: HTMLDialogElement | undefined;
  let failed: (() => void) | undefined;
  const canvas = document.createElement("canvas");
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(18, 1, 10, 1300);
  camera.position.z = 800;
  const studio = new THREE.Group();
  const parts = objects(photo, sheet);
  const { jewel, red, olive, disc, book } = parts;
  const assemble = assembly(parts);
  studio.add(red, olive, disc, jewel, book.root);
  scene.add(studio);
  lightStudio(scene, studio, 340);
  const base = shadow(244, 39, 0.32);
  const paper = shadow(174, 30, 0.36);
  const ambient = shadow(345, 70, 0.15);
  scene.add(base, paper, ambient);
  base.position.set(-59, -109, -45);
  paper.position.set(84, -120, -45);
  ambient.position.set(2, -107, -45);

  // Build the physical scene in parallel with graphics startup, then yield
  // before touching the GPU. The worker is shared with the album viewer.
  await Promise.all([warmGraphics(), yieldToPage(signal)]);
  signal.throwIfAborted();
  const context = canvas.getContext("webgl2", {
    alpha: true,
    antialias: true,
    powerPreference: "low-power",
  });
  if (!context) return null;
  const renderer = new THREE.WebGLRenderer({
    canvas,
    context,
    alpha: true,
    antialias: true,
  });
  const motion = matchMedia("(prefers-reduced-motion: reduce)");

  let time = resume?.time ?? 0,
    last = 0,
    frame = 0,
    visible = true,
    closed = false;
  let x = resume?.x ?? 0,
    y = resume?.y ?? 0,
    aimX = x,
    aimY = y;
  // Reduce the drawing buffer once if the device cannot sustain the animation.
  let slowFrames = 0;
  let pixelBudget = 1_150_000;
  let deck: ReturnType<typeof player> | undefined;
  let loaded = resume?.loaded ?? false;
  let held = resume?.held ?? false;
  let travel = resume?.travel ?? 0;
  let seconds = resume?.seconds ?? 0;
  let lid = resume?.lid ?? 0;
  let lidTarget = resume?.lidTarget ?? 0;
  let dial = resume?.dial ?? 0;
  let pressTime = 0;
  let knobTime = 0;
  let position = resume?.position ?? 0;
  let destination = resume?.open ? openTime : 0;
  function prepareDeck() {
    if (deck) return;
    deck = player(parts);
    deck.turn(dial);
    studio.add(deck.root);
  }
  let atRest = false;
  let lastIdle = 0;
  function draw() {
    const running = loaded && !held && !motion.matches;
    // Once seated, only the disc and readout move until the pointer moves.
    if (
      deck &&
      atRest &&
      lid === lidTarget &&
      travel === 1 &&
      Math.abs(x - aimX) + Math.abs(y - aimY) < 0.001
    ) {
      deck.spin(seconds, running);
      renderer.render(scene, camera);
      return;
    }
    atRest = travel === 1 && lid === lidTarget;
    const settled = assemble(position, time, x, y, motion.matches);
    const { lerp, smoothstep } = THREE.MathUtils;
    const lift = book.root.position.y + 65;
    // Follow the book until it joins the lid, then shade the tray.
    base.position.x = lerp(jewel.position.x + 6, -60, settled);
    base.position.y = lerp(-111, -99, settled);
    base.rotation.z = lerp(0.058, -0.058, settled);
    base.scale.set(
      1.03 - 0.14 * settled,
      1 + 0.42 * settled + jewel.position.y * 0.006,
      1,
    );
    base.material.uniforms.strength.value =
      0.32 - 0.11 * settled - 0.003 * jewel.position.y;
    paper.position.x = lerp(book.root.position.x + 6, 68, settled);
    paper.position.y = lerp(-121, -105, settled);
    paper.rotation.z = lerp(-0.035, -0.055, settled);
    paper.scale.set(
      1 + 0.24 * settled,
      lerp(1 + 0.01 * lift, 1.67, settled),
      1,
    );
    paper.material.uniforms.strength.value = lerp(
      0.36 - 0.003 * lift,
      0.25,
      settled,
    );
    ambient.position.y = -105 + 6 * settled;
    ambient.scale.x = 1 + 0.06 * settled;
    ambient.material.uniforms.strength.value = 0.15;
    if (deck) {
      canvas.toggleAttribute(
        "data-loading-disc",
        travel > 0.12 && travel < 0.78,
      );
      deck.root.visible = false;
      jewel.visible = true;
      if (travel > 0) {
        const weight = smoothstep(travel, 0.48, 0.84);
        deck.pose(travel, seconds, running, lid);
        base.position.x = lerp(base.position.x, 0, weight);
        base.position.y = lerp(base.position.y, -101, weight);
        base.scale.set(lerp(0.9, 1.38, weight), 1.7, 1);
        base.material.uniforms.strength.value = lerp(0.09, 0, weight);
        ambient.material.uniforms.strength.value *= 1 - weight;
        paper.material.uniforms.strength.value *=
          1 - smoothstep(travel, 0, 0.34);
      }
    }
    renderer.render(scene, camera);
  }
  function active() {
    return !closed && !!dialog && visible && !document.hidden && !dialog.open;
  }
  function tick(now: number) {
    frame = 0;
    if (!active() || motion.matches) return;
    // Preserve native refresh for gestures and transfers. The idle float and
    // steady spindle need no more than 60 renders/s on high-refresh displays.
    const steady =
      position === destination &&
      !pressTime &&
      !knobTime &&
      lid === lidTarget &&
      travel === (loaded ? 1 : 0) &&
      Math.abs(x - aimX) + Math.abs(y - aimY) < 0.001;
    const interval = 1000 / 60;
    if (steady && last && now - lastIdle < interval - 0.5) {
      frame = requestAnimationFrame(tick);
      return;
    }
    lastIdle =
      steady && last
        ? Math.min(now, Math.max(now - interval, lastIdle + interval))
        : now;
    const elapsed = last ? Math.max(0, (now - last) / 1000) : 0;
    const dt = Math.min(0.05, elapsed);
    // Park at the open case before either disc transfer. Use only the remaining
    // frame time on the second movement, even after a slow frame.
    let remaining = elapsed;
    if (!loaded) lidTarget = 0;
    if (knobTime > 0 && deck) {
      knobTime = Math.max(0, knobTime - elapsed);
      deck.pushDial(Math.sin((Math.PI * knobTime) / 0.18));
    }
    if (pressTime > 0 && deck) {
      pressTime = Math.max(0, pressTime - elapsed);
      deck.press(Math.sin((Math.PI * pressTime) / 0.2));
    }
    if (lid !== lidTarget && (!loaded || travel === 1)) {
      const step = Math.min(remaining, Math.abs(lidTarget - lid) * 0.62);
      lid += THREE.MathUtils.clamp(lidTarget - lid, -step / 0.62, step / 0.62);
      if (Math.abs(lid - lidTarget) < 0.0001) lid = lidTarget;
      atRest = false;
      if (!loaded) remaining -= step;
    }
    if (!loaded && travel > 0 && lid === 0 && !pressTime) {
      const ejectTime = travel * 1.25;
      const step = Math.min(remaining, ejectTime);
      travel = (ejectTime - step) / 1.25;
      remaining -= step;
      if (travel === 0) seconds = 0;
    }
    if (!loaded && travel > 0) remaining = 0;
    const shift = THREE.MathUtils.clamp(
      destination - position,
      -remaining,
      remaining,
    );
    position += shift;
    remaining -= Math.abs(shift);
    if (loaded && position === openTime) {
      const loadingTime = (1 - travel) * 1.35;
      if (remaining >= loadingTime) {
        travel = 1;
        if (!held) seconds += remaining - loadingTime;
      } else travel += Math.max(0, remaining) / 1.35;
    }
    last = now;
    time = Math.min(4.8, time + dt);
    if (
      pixelBudget > 500_000 &&
      canvas.width * canvas.height > 510_000 &&
      time > 0.3
    ) {
      slowFrames = dt > 0.025 ? slowFrames + 1 : Math.max(0, slowFrames - 1);
      if (slowFrames >= 7) {
        pixelBudget = 500_000;
        resize();
        return;
      }
    }
    const ease = 1 - Math.exp(-5 * dt);
    x += (aimX - x) * ease;
    y += (aimY - y) * ease;
    draw();
    // Nothing moves in the inspection pose until the pointer moves again.
    if (
      lid === lidTarget &&
      !pressTime &&
      !knobTime &&
      ((!loaded && travel === 0) || (held && travel === 1)) &&
      (position === openTime || (position === 0 && time >= 4.8)) &&
      destination === position &&
      Math.abs(x - aimX) + Math.abs(y - aimY) < 0.001
    ) {
      last = 0;
      return;
    }
    frame = requestAnimationFrame(tick);
  }
  function sync() {
    cancelAnimationFrame(frame);
    frame = last = 0;
    if (!active() || motion.matches) {
      position = destination;
      travel = loaded ? 1 : 0;
      lid = lidTarget = loaded ? lidTarget : 0;
      atRest = false;
      pressTime = 0;
      deck?.press(0);
      knobTime = 0;
      deck?.pushDial(0);
      if (!loaded) seconds = 0;
    }
    if (!active()) return;
    if (motion.matches) {
      time = x = y = 0;
    }
    draw();
    if (!motion.matches) frame = requestAnimationFrame(tick);
  }
  function resize() {
    const { clientWidth: w, clientHeight: h } = canvas;
    if (!w || !h) return;
    const ratio = Math.min(
      devicePixelRatio,
      2,
      Math.sqrt(pixelBudget / (w * h)),
    );
    const width = Math.round(w * ratio);
    const height = Math.round(h * ratio);
    if (
      canvas.width === width &&
      canvas.height === height &&
      camera.aspect === w / h
    )
      return;
    renderer.setSize(width, height, false);
    camera.aspect = w / h;
    camera.fov = THREE.MathUtils.radToDeg(
      2 * Math.atan(Math.max(274, 345 / camera.aspect) / 1600),
    );
    camera.updateProjectionMatrix();
    sync();
  }
  function move(e: PointerEvent) {
    if (loaded || motion.matches || e.pointerType === "touch") return;
    aimX = (e.clientX / innerWidth) * 2 - 1;
    aimY = 1 - (e.clientY / innerHeight) * 2;
    wake();
  }
  function wake() {
    if (
      !frame &&
      !motion.matches &&
      (position === openTime || position === 0) &&
      active()
    )
      frame = requestAnimationFrame(tick);
  }
  function reset() {
    if (loaded) return;
    aimX = aimY = 0;
    wake();
  }
  const observer = new IntersectionObserver(([entry]) => {
    if (visible === entry.isIntersecting) return;
    visible = entry.isIntersecting;
    sync();
  });
  const size = new ResizeObserver(resize);
  const modal = new MutationObserver(sync);
  function park() {
    // No frames, input listeners or route DOM retained while off the homepage.
    cancelAnimationFrame(frame);
    frame = last = 0;
    dialog = undefined;
    failed = undefined;
    canvas.remove();
    observer.disconnect();
    size.disconnect();
    modal.disconnect();
    document.removeEventListener("visibilitychange", sync);
    motion.removeEventListener("change", sync);
    window.removeEventListener("pointermove", move);
    document.removeEventListener("pointerleave", reset);
  }
  function release() {
    canvas.removeEventListener("webglcontextlost", lost);
    dispose(scene);
    renderer.dispose();
    if (!renderer.getContext().isContextLost()) renderer.forceContextLoss();
  }
  function stop() {
    if (closed) return;
    closed = true;
    park();
    release();
  }
  function lost() {
    const notify = failed;
    stop();
    notify?.();
  }
  try {
    if (loaded || travel > 0) prepareDeck();
    await yieldToPage(signal);
    await prepareScene(renderer, scene, camera, signal);
    if (context.isContextLost())
      throw new Error("WebGL context lost during setup");
    canvas.addEventListener("webglcontextlost", lost);
  } catch (error) {
    stop();
    throw error;
  }
  return {
    stop,
    park,
    attach(
      host: HTMLSpanElement,
      viewer: HTMLDialogElement,
      onFailure: () => void,
    ) {
      if (closed || renderer.getContext().isContextLost()) return false;
      dialog = viewer;
      failed = onFailure;
      visible = true;
      host.append(canvas);
      // A detached canvas needs a fresh draw even if its dimensions match.
      resize();
      if (!frame) sync();
      observer.observe(canvas);
      size.observe(canvas);
      modal.observe(viewer, { attributes: true, attributeFilter: ["open"] });
      document.addEventListener("visibilitychange", sync);
      motion.addEventListener("change", sync);
      window.addEventListener("pointermove", move, { passive: true });
      document.addEventListener("pointerleave", reset);
      return true;
    },
    snapshot(): ScenePose {
      return {
        time,
        x,
        y,
        position,
        open: destination === openTime,
        loaded,
        travel,
        seconds,
        held: loaded && held,
        lid,
        lidTarget: loaded ? lidTarget : 0,
        dial,
      };
    },
    load(value: boolean) {
      if (closed) return;
      if (value) prepareDeck();
      held = false;
      if (!value && travel === 1) pressTime = 0.2;
      lidTarget = 0;
      loaded = value;
      destination = openTime;
      sync();
    },
    hold(value: boolean) {
      if (closed) return;
      held = value;
      knobTime = 0.18;
      if (held) {
        aimX = x;
        aimY = y;
      }
      sync();
    },
    closeLid(close: boolean) {
      if (!loaded) return;
      lidTarget = Number(close);
      sync();
    },
    seek(delta: number) {
      if (!deck || !loaded || travel !== 1) return;
      const next = Math.max(0, seconds + delta);
      dial += next - seconds;
      deck.turn(next - seconds);
      seconds = next;
      if (motion.matches) draw();
      else wake();
    },
    controlAt(clientX: number, clientY: number) {
      if (!deck || travel < 1) return false;
      const rect = canvas.getBoundingClientRect();
      return deck.control(
        new THREE.Vector2(
          ((clientX - rect.left) / rect.width) * 2 - 1,
          1 - ((clientY - rect.top) / rect.height) * 2,
        ),
        camera,
        rect.width,
        rect.height,
      );
    },
    inspect(open: boolean) {
      if (closed) return;
      loaded = false;
      destination = open ? openTime : 0;
      sync();
    },
  };
}
