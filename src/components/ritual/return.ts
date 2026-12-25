import { warmGraphics } from "../player/graphics";

// Hold only the physical spine across navigation. The homepage supplies its
// own renderer once the cover, booklet and shaders are ready.
type Lift = {
  layer: HTMLDivElement;
  print: HTMLElement;
  signal: AbortSignal;
  end: () => void;
};

let pending: Lift | undefined;

export function liftVolume(home?: () => void) {
  const link = document.querySelector<HTMLAnchorElement>(
    "[data-spines] [data-archive-case]",
  );
  if (!link) return false;
  const motion = matchMedia("(prefers-reduced-motion: reduce)");
  if (motion.matches || document.hidden) return false;
  if (pending) return true;
  const binding = link.firstElementChild;
  const ink = link.querySelector("canvas");
  if (!binding || !ink) return false;
  const box = binding.getBoundingClientRect();
  if (!box.width || !box.height) return false;
  const layer = document.createElement("div");
  layer.className = "case-transfer";
  layer.setAttribute("aria-hidden", "true");
  const paper = document.createElement("div");
  const print = document.createElement("span");
  print.className = link.className;
  print.dataset.archiveCase = "";
  print.dataset.jewel = "true";
  print.append(binding.cloneNode(true));
  const ctx = print.querySelector("canvas")?.getContext("2d");
  if (!ctx || !ink.width) return false;
  void warmGraphics();
  ctx.drawImage(ink, 0, 0);
  Object.assign(print.style, {
    position: "absolute",
    containerType: "inline-size",
    left: `${Math.max(-box.width, box.left)}px`,
    top: `${box.top}px`,
    width: `${box.width}px`,
    height: `${box.height}px`,
  });
  layer.append(paper, print);
  document.body.append(layer);
  link.dataset.departing = "";
  const lift = Math.max(0, Math.min(40, box.top - 48));
  print.animate(
    [{ transform: "translateY(0)" }, { transform: `translateY(-${lift}px)` }],
    { duration: 260, easing: "cubic-bezier(.2,.55,.3,1)", fill: "both" },
  );
  // History traversal has already committed its URL. Cover the incoming
  // poster immediately so it cannot flash behind the lifted spine.
  if (home)
    paper.animate([{ opacity: 0 }, { opacity: 1 }], {
      duration: 240,
      easing: "ease-in-out",
      fill: "both",
    });

  const controller = new AbortController();
  const { signal } = controller;
  let sent = false;
  function navigate() {
    if (sent) return;
    sent = true;
    home?.();
  }
  function end() {
    if (signal.aborted) return;
    clearTimeout(route);
    clearTimeout(timeout);
    pending = undefined;
    delete link?.dataset.departing;
    layer.remove();
    controller.abort();
  }
  function skip() {
    end();
    navigate();
  }
  const route = home ? window.setTimeout(navigate, 250) : undefined;
  const timeout = window.setTimeout(skip, 3000);
  pending = { layer, print, signal, end };
  window.addEventListener("popstate", end, { signal, capture: true });
  window.addEventListener("pagehide", end, { signal });
  window.addEventListener("resize", skip, { signal });
  window.addEventListener("keydown", skip, { signal });
  window.addEventListener("wheel", skip, { signal, passive: true });
  document.addEventListener("visibilitychange", skip, { signal });
  motion.addEventListener("change", skip, { signal });
  layer.addEventListener("pointerdown", skip, { signal });
  return true;
}

export function returningVolume() {
  return pending;
}
