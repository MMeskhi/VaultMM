export type Hit = {
  label: string;
  activate: () => void;
  drag?: "lift" | "return" | "spin" | "open" | "close";
  slide?: -1 | 1;
  number?: number;
};

type Point = { x: number; y: number };
type Actions = {
  hit: (x: number, y: number) => Hit | undefined;
  hover: (hit?: Hit, x?: number, y?: number) => void;
  rotate: (dx: number, dy: number) => void;
  spin: (angle: number) => void;
  coast: (speed: number) => void;
  brake: () => boolean;
  glide: (dx: number, dy: number) => void;
  pull: (hit: Hit, progress: number) => void;
  settle: (hit: Hit, complete: boolean) => void;
  zoom: (factor: number) => void;
};

// Lock to the intended action after the tap threshold. A sleeve can also
// be lifted upward when there is no space for an outward swipe on a phone.
function pullAxis(
  hit: Hit | undefined,
  dx: number,
  dy: number,
): Point | undefined {
  const horizontal = Math.abs(dx) > Math.abs(dy);
  if (horizontal) {
    if (hit?.drag === "open" && dx < 0) return { x: -1, y: 0 };
    if (hit?.drag === "close" && dx > 0) return { x: 1, y: 0 };
    if (hit?.drag === "lift" && hit.slide && dx * hit.slide > 0)
      return { x: hit.slide, y: 0 };
  } else {
    if (hit?.drag === "lift" && dy < 0) return { x: 0, y: -1 };
    if (hit?.drag === "return" && dy > 0) return { x: 0, y: 1 };
  }
}

// Track pointers on the canvas only. The page on either side stays scrollable.
export function gestures(canvas: HTMLCanvasElement, actions: Actions) {
  const events = new AbortController();
  const options = { signal: events.signal };
  const fingers = new Map<number, Point>();
  let start: Point | undefined;
  let grabbed: Hit | undefined;
  let dragging = false;
  let interrupted = false;
  let lastTime = 0;
  let velocity = 0;
  let axis: Point | undefined;
  let progress = 0;
  let vx = 0;
  let vy = 0;
  function finishPull(released: boolean) {
    if (!axis || !grabbed) return;
    // A decisive flick carries the object forward. Reversing the drag
    // before release can bring it back even after crossing halfway.
    const momentum = Math.max(-0.32, Math.min(0.32, velocity * 85));
    actions.settle(grabbed, released && progress + momentum >= 0.5);
    axis = undefined;
  }

  let pending: PointerEvent | undefined;
  let frame = 0;
  let bounds: DOMRect;
  let span = 1;

  function point(e: PointerEvent, bounds: DOMRect) {
    return {
      x: e.clientX - bounds.left - bounds.width / 2,
      y: e.clientY - bounds.top - bounds.height / 2,
    };
  }
  function distance() {
    const [a, b] = fingers.values();
    return Math.max(1, Math.hypot(a.x - b.x, a.y - b.y));
  }
  function cancelHover() {
    if (frame) cancelAnimationFrame(frame);
    frame = 0;
    pending = undefined;
  }
  function clearHover() {
    cancelHover();
    canvas.style.cursor = fingers.size ? "grabbing" : "grab";
    actions.hover();
  }

  // Use only the most recent mouse or pen position for each rendered frame.
  function hover() {
    frame = 0;
    if (!pending) return;
    const rect = canvas.getBoundingClientRect();
    const { x, y } = point(pending, rect);
    pending = undefined;
    const hit = actions.hit(x, y);
    const cursor =
      hit?.drag === "open" || hit?.drag === "close"
        ? "ew-resize"
        : hit?.drag === "lift" || hit?.drag === "return"
          ? "grab"
          : hit
            ? "pointer"
            : "grab";
    if (canvas.style.cursor !== cursor) canvas.style.cursor = cursor;
    actions.hover(hit, x + rect.width / 2, y + rect.height / 2);
  }
  canvas.addEventListener(
    "pointerdown",
    (e) => {
      if (e.button !== 0) return;
      finishPull(false);
      progress = velocity = vx = vy = 0;
      interrupted = actions.brake();
      canvas.setPointerCapture(e.pointerId);
      if (!fingers.size) {
        bounds = canvas.getBoundingClientRect();
        span = Math.max(1, Math.min(bounds.width, bounds.height));
      }
      const p = point(e, bounds);
      fingers.set(e.pointerId, p);
      start = fingers.size === 1 ? p : undefined;
      grabbed = start && actions.hit(p.x, p.y);
      lastTime = e.timeStamp;
      dragging = false;
      clearHover();
    },
    options,
  );
  canvas.addEventListener(
    "pointermove",
    (e) => {
      const prev = fingers.get(e.pointerId);
      if (!prev) {
        if (!fingers.size && e.pointerType !== "touch") {
          pending = e;
          if (!frame) frame = requestAnimationFrame(hover);
        }
        return;
      }
      const p = point(e, bounds);
      if (fingers.size >= 2) {
        const before = distance();
        fingers.set(e.pointerId, p);
        actions.zoom(distance() / before);
        return;
      }
      if (!start) return;
      if (!dragging) {
        if (Math.hypot(p.x - start.x, p.y - start.y) < 5) return;
        dragging = true;
        axis = pullAxis(grabbed, p.x - start.x, p.y - start.y);
      }
      const elapsed = Math.max(8, e.timeStamp - lastTime);
      const weight = Math.min(1, elapsed / 32);
      if (axis && grabbed) {
        const distance = (p.x - start.x) * axis.x + (p.y - start.y) * axis.y;
        const length =
          span *
          (grabbed.drag === "open" || grabbed.drag === "close"
            ? 0.57
            : grabbed.slide && axis.x
              ? 0.26
              : 0.38);
        const next = Math.min(1, Math.max(0, distance / length));
        const step = next - progress;
        if (step * velocity < 0) velocity = 0;
        velocity += (step / elapsed - velocity) * weight;
        progress = next;
        actions.pull(grabbed, progress);
      } else if (grabbed?.drag === "spin") {
        const delta = Math.atan2(p.y, p.x) - Math.atan2(prev.y, prev.x);
        const angle = -Math.atan2(Math.sin(delta), Math.cos(delta));
        actions.spin(angle);
        velocity += (angle / elapsed - velocity) * weight;
      } else {
        const scale = (Math.PI * 1.4) / span;
        const dx = (p.x - prev.x) * scale;
        const dy = (p.y - prev.y) * scale;
        vx += (dx / elapsed - vx) * weight;
        vy += (dy / elapsed - vy) * weight;
        actions.rotate(dx, dy);
      }
      lastTime = e.timeStamp;
      fingers.set(e.pointerId, p);
    },
    options,
  );
  function release(e: PointerEvent) {
    if (!fingers.delete(e.pointerId)) return;
    const recent = e.timeStamp - lastTime < 75;
    if (!recent) velocity = 0;
    if (axis) finishPull(e.type === "pointerup");
    else if (start && e.type === "pointerup") {
      if (!dragging) {
        if (!interrupted) grabbed?.activate();
      } else if (recent && grabbed?.drag === "spin") actions.coast(velocity);
      else if (recent && (vx || vy)) actions.glide(vx, vy);
    }
    vx = vy = velocity = 0;
    lastTime = e.timeStamp;
    start = fingers.size === 1 ? fingers.values().next().value : undefined;
    grabbed = undefined;
    dragging = Boolean(start);
    clearHover();
  }
  canvas.addEventListener("pointerup", release, options);
  canvas.addEventListener("lostpointercapture", release, options);
  canvas.addEventListener("pointercancel", release, options);
  canvas.addEventListener("pointerleave", clearHover, options);
  return () => {
    events.abort();
    cancelHover();
  };
}
