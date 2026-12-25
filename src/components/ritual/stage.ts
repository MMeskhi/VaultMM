import * as THREE from "three";
import { dispose } from "../player/dispose";
import { warmGraphics } from "../player/graphics";
import { prepareScene } from "../player/prepare";
import { yieldToPage } from "../player/render-budget";
import { lightStudio } from "../player/studio";
import {
  assembly,
  closedTime,
  openTime,
  spineScale,
  turnToShelf,
} from "./assembly";
import { player } from "./deck";
import { carry, lidShare, wash, washTransfer } from "./handoff";
import { objects } from "./objects";
import { returningVolume } from "./return";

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

export async function mount(
  host: HTMLSpanElement,
  photo: HTMLImageElement,
  sheet: HTMLImageElement,
  dialog: HTMLDialogElement,
  signal: AbortSignal,
  failed: () => void,
) {
  const canvas = document.createElement("canvas");
  const opening = host.closest("main")?.parentElement;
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

  let lift: ReturnType<typeof returningVolume>;
  let unfolding = false;
  let sweepStart = 0;
  let time = 0,
    last = 0,
    frame = 0,
    visible = true,
    closed = false;
  let x = 0,
    y = 0,
    aimX = 0,
    aimY = 0;
  // Reduce the drawing buffer once if the device cannot sustain the animation.
  let slowFrames = 0;
  let pixelBudget = 1_150_000;
  let deck: ReturnType<typeof player> | undefined;
  let loaded = false;
  let held = false;
  let travel = 0;
  let seconds = 0;
  let lid = 0;
  let lidTarget = 0;
  let pressTime = 0;
  let knobTime = 0;
  let position = 0,
    destination = 0;
  let navigate: (() => void) | undefined;
  let deadline: number | undefined;
  // Both directions use the same camera projection and hinged case.
  function shelfPose() {
    const rotate = turnToShelf(jewel);
    const distance = camera.position.z - 71 * spineScale;
    const span =
      2 *
      distance *
      Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) *
      camera.aspect;
    disc.visible = false;
    return {
      edge: (125 * spineScale) / span,
      render(turn: number, land: number) {
        rotate(turn, land);
        base.position.y = THREE.MathUtils.lerp(-111, -40, turn);
        base.scale.x = 1 + 0.18 * turn;
        base.material.uniforms.strength.value = 0.33 * (1 - land);
        ambient.material.uniforms.strength.value = 0.15 * (1 - turn);
        renderer.render(scene, camera);
      },
    };
  }

  function resetPoster() {
    opening?.style.removeProperty("--departure");
    opening?.style.removeProperty("--wash");
  }
  function finish(transfer = false) {
    const next = navigate;
    navigate = undefined;
    window.clearTimeout(deadline);
    if (!next) return;
    try {
      if (
        transfer &&
        active() &&
        !motion.matches &&
        !renderer.getContext().isContextLost()
      ) {
        const pose = shelfPose();
        detach();
        carry(canvas, pose.edge, pose.render, () => {
          release();
          // If navigation is still pending after an interruption, leave
          // the original printed homepage usable until the route commits.
          if (host.isConnected) {
            resetPoster();
            failed();
          }
        });
      }
    } finally {
      next();
    }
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
    const shut = smoothstep(position, openTime, closedTime);
    if (navigate || unfolding) {
      const progress = Math.max(
        0,
        (position - sweepStart) / (closedTime - sweepStart),
      );
      opening?.style.setProperty("--wash", wash(progress * lidShare));
      opening?.style.setProperty(
        "--departure",
        String(1 - smoothstep(progress, 0.22, 0.59)),
      );
      if (unfolding && position === 0) {
        unfolding = false;
        resetPoster();
      }
    }
    const spread = settled * (1 - shut);
    const lift = book.root.position.y + 65;
    // Follow the book until it joins the lid. The second pool of light
    // then belongs to the tray and merges with the first as the lid closes.
    base.position.x = lerp(jewel.position.x + 6, -60, spread);
    base.position.y = lerp(-111, -99, spread);
    base.rotation.z = lerp(0.058, -0.058, spread);
    base.scale.set(
      1.03 - 0.14 * spread,
      1 + 0.42 * spread + jewel.position.y * 0.006,
      1,
    );
    base.material.uniforms.strength.value =
      0.32 - 0.11 * spread - 0.003 * jewel.position.y;
    paper.position.x = lerp(book.root.position.x + 6, 68, settled);
    paper.position.y = lerp(-121, -105, settled);
    paper.rotation.z = lerp(-0.035, -0.055, settled);
    paper.scale.set(
      1 + 0.24 * settled,
      lerp(1 + 0.01 * lift, 1.67, settled),
      1,
    );
    paper.material.uniforms.strength.value =
      lerp(0.36 - 0.003 * lift, 0.25, settled) * (1 - shut);
    paper.visible = shut < 1;
    ambient.position.y = -105 + 6 * spread;
    ambient.scale.x = 1 + 0.06 * spread;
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
  function returnHome(source: NonNullable<typeof lift>) {
    const rect = canvas.getBoundingClientRect();
    const spine = source.print.getBoundingClientRect();
    const { lerp, smoothstep } = THREE.MathUtils;
    position = closedTime;
    unfolding = true;
    draw();
    const pose = shelfPose();
    const start = performance.now();
    source.layer.append(canvas);
    canvas.style.width = `${rect.width}px`;
    canvas.style.height = `${rect.height}px`;
    source.signal.addEventListener(
      "abort",
      () => {
        cancelAnimationFrame(frame);
        lift = undefined;
        if (closed) return;
        canvas.removeAttribute("style");
        host.append(canvas);
        disc.visible = true;
        ambient.material.uniforms.strength.value = 0.15;
        sync();
      },
      { once: true },
    );

    function rise(now: number) {
      const ms = now - start;
      washTransfer(source.layer, 740 - ms);
      const glide = smoothstep(ms, 30, 740);
      const turn = 1 - smoothstep(ms, 100, 740);
      const x = lerp(
        spine.left + spine.width / 2,
        rect.left + rect.width / 2,
        glide,
      );
      const y =
        lerp(spine.top + spine.height / 2, rect.top + rect.height / 2, glide) -
        Math.sin(Math.PI * glide) * Math.min(55, innerHeight * 0.06);
      const scale = lerp(spine.width / (rect.width * pose.edge), 1, glide);
      canvas.style.transform = `translate3d(${x - rect.width / 2}px,${y - rect.height / 2}px,0) scale(${scale})`;
      canvas.style.opacity = String(smoothstep(ms, 0, 85));
      source.print.style.opacity = String(1 - smoothstep(ms, 45, 100));
      pose.render(turn, 1 - smoothstep(ms, 60, 390));
      if (glide === 1) source.end();
      else frame = requestAnimationFrame(rise);
    }
    rise(start);
  }

  function active() {
    return !closed && visible && !document.hidden && !dialog.open;
  }
  function tick(now: number) {
    frame = 0;
    if (!active() || motion.matches) return;
    // Preserve native refresh for gestures and transfers. The idle float and
    // steady spindle need no more than 60 renders/s on high-refresh displays.
    const steady =
      !navigate &&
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
    // Even from the already-open case, give the print time to clear.
    const rate = navigate ? Math.min(1, (closedTime - sweepStart) / 1.1) : 1;
    const shift = THREE.MathUtils.clamp(
      destination - position,
      -remaining * rate,
      remaining * rate,
    );
    position += shift;
    remaining -= Math.abs(shift) / rate;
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
    if (position === closedTime && navigate) {
      finish(true);
      return;
    }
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
    if (lift) return;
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
      finish();
    }
    if (!active()) return;
    if (motion.matches) {
      time = x = y = 0;
    }
    draw();
    if (position === closedTime && navigate) finish(true);
    else if (!motion.matches) frame = requestAnimationFrame(tick);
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
  function detach() {
    closed = true;
    lift?.end();
    window.clearTimeout(deadline);
    navigate = undefined;
    cancelAnimationFrame(frame);
    observer.disconnect();
    size.disconnect();
    modal.disconnect();
    document.removeEventListener("visibilitychange", sync);
    motion.removeEventListener("change", sync);
    window.removeEventListener("pointermove", move);
    document.removeEventListener("pointerleave", reset);
    canvas.removeEventListener("webglcontextlost", lost);
  }
  function release() {
    canvas.remove();
    dispose(scene);
    renderer.dispose();
    if (!renderer.getContext().isContextLost()) renderer.forceContextLoss();
  }
  function stop() {
    if (closed) return;
    detach();
    release();
  }
  function lost() {
    finish();
    stop();
    resetPoster();
    failed();
  }
  try {
    // Keep the printed case usable while shaders compile and scans upload.
    await yieldToPage(signal);
    await prepareScene(renderer, scene, camera, signal);
    if (context.isContextLost())
      throw new Error("WebGL context lost during setup");
    lift = returningVolume();
    resetPoster();
    host.append(canvas);
    resize();
    if (lift) returnHome(lift);
    observer.observe(canvas);
    size.observe(canvas);
    modal.observe(dialog, { attributes: true, attributeFilter: ["open"] });
    document.addEventListener("visibilitychange", sync);
    motion.addEventListener("change", sync);
    window.addEventListener("pointermove", move, { passive: true });
    document.addEventListener("pointerleave", reset);
    canvas.addEventListener("webglcontextlost", lost);
  } catch (error) {
    stop();
    throw error;
  }
  return {
    stop,
    load(value: boolean) {
      if (closed || navigate) return;
      if (value && !deck) {
        deck = player(parts);
        studio.add(deck.root);
      }
      held = false;
      if (!value && travel === 1) pressTime = 0.2;
      lidTarget = 0;
      loaded = value;
      destination = openTime;
      sync();
    },
    hold(value: boolean) {
      if (closed || navigate) return;
      held = value;
      knobTime = 0.18;
      if (held) {
        aimX = x;
        aimY = y;
      }
      sync();
    },
    closeLid(close: boolean) {
      if (!loaded || navigate) return;
      lidTarget = Number(close);
      sync();
    },
    seek(delta: number) {
      if (!deck || !loaded || travel !== 1 || navigate) return;
      const next = Math.max(0, seconds + delta);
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
      if (closed || navigate) return;
      loaded = false;
      destination = open ? openTime : 0;
      sync();
    },
    browse(next: () => void) {
      if (closed || !active() || motion.matches) return false;
      if (navigate) return true;
      loaded = false;
      sweepStart = Math.min(position, openTime);
      destination = closedTime;
      navigate = next;
      if (!frame) frame = requestAnimationFrame(tick);
      // Navigation must survive a stalled renderer.
      deadline = window.setTimeout(() => finish(), 2800);
      return true;
    },
  };
}
