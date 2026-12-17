export type Hit = {
  label: string;
  activate: () => void;
  drag?: "lift" | "spin";
  edge?: "left" | "right";
  number?: number;
};

type Point = { x: number; y: number };
type Actions = {
  hit: (x: number, y: number) => Hit | undefined;
  hover: (hit?: Hit, x?: number, y?: number) => void;
  rotate: (dx: number, dy: number) => void;
  spin: (angle: number) => void;
  coast: (speed: number) => void;
  fold: (distance?: number) => void;
  zoom: (factor: number) => void;
};

// Track pointers on the canvas only. The page on either side stays scrollable.
export function gestures(canvas: HTMLCanvasElement, actions: Actions) {
  const events = new AbortController();
  const options = { signal: events.signal };
  const fingers = new Map<number, Point>();
  let start: Point | undefined;
  let grabbed: Hit | undefined;
  let dragging = false;
  let lastTime = 0;
  let velocity = 0;
  let pulling = false;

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
    const cursor = hit?.edge ? "ew-resize" : hit ? "pointer" : "grab";
    if (canvas.style.cursor !== cursor) canvas.style.cursor = cursor;
    actions.hover(hit, x + rect.width / 2, y + rect.height / 2);
  }
  canvas.addEventListener(
    "pointerdown",
    (e) => {
      if (e.button !== 0) return;
      if (pulling) actions.fold();
      pulling = false;
      velocity = 0;
      actions.coast(0);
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
        const dx = p.x - start.x;
        pulling =
          Math.abs(dx) > Math.abs(p.y - start.y) &&
          (grabbed?.edge === "right"
            ? dx < 0
            : grabbed?.edge === "left" && dx > 0);
        if (grabbed?.drag === "lift") grabbed.activate();
      }
      if (pulling) {
        actions.fold((start.x - p.x) / span);
      } else if (grabbed?.drag === "spin") {
        const delta = Math.atan2(p.y, p.x) - Math.atan2(prev.y, prev.x);
        const angle = -Math.atan2(Math.sin(delta), Math.cos(delta));
        actions.spin(angle);
        velocity = angle / Math.max(10, e.timeStamp - lastTime);
      } else {
        const scale = (Math.PI * 1.4) / span;
        actions.rotate((p.x - prev.x) * scale, (p.y - prev.y) * scale);
      }
      lastTime = e.timeStamp;
      fingers.set(e.pointerId, p);
    },
    options,
  );
  function release(e: PointerEvent) {
    if (!fingers.delete(e.pointerId)) return;
    if (pulling) actions.fold();
    pulling = false;
    if (start && e.type === "pointerup") {
      if (!dragging) grabbed?.activate();
      else if (grabbed?.drag === "spin" && e.timeStamp - lastTime < 75)
        actions.coast(velocity);
    }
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
