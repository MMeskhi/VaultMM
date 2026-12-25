import { MathUtils } from "three";

const { smoothstep, lerp } = MathUtils;

// Share one sweep across the route boundary. At the cut the vermilion
// band is still visible above the case, on both the page and the overlay.
export const lidShare = 0.62;
export function wash(progress: number) {
  return String(smoothstep(progress, 0, 1));
}

export function washTransfer(layer: HTMLElement, elapsed: number) {
  layer.style.setProperty(
    "--wash",
    wash(lerp(lidShare, 1, MathUtils.clamp(elapsed / 700, 0, 1))),
  );
}

// The shelf restores its view and horizontal scroll after hydration. Only
// measure a visible stack, never a skeleton or a column outside the cabinet.
function destination(waited: number) {
  const view = document.querySelector<HTMLElement>("[data-collection-view]")
    ?.dataset.collectionView;
  if (!view) return;
  if (view !== "Shelf") return null;
  const row = document.querySelector<HTMLElement>("[data-spines]");
  const catalog = row?.closest<HTMLElement>("[data-catalog]");
  const volume = row?.querySelector<HTMLElement>("[data-archive-case]");
  if (!row || !volume || !catalog) return null;
  const bounds = row.getBoundingClientRect();
  const box = volume.getBoundingClientRect();
  if (
    !box.width ||
    box.left < bounds.left - 1 ||
    box.right > bounds.right + 1 ||
    box.top < 0 ||
    box.bottom > innerHeight
  )
    return null;
  if (!volume.parentElement?.querySelector("[data-painted]") && waited < 920)
    return;

  catalog.dataset.landing = "";
  return {
    x: box.left + box.width / 2,
    y: box.top + box.height / 2,
    width: box.width,
    catalog,
    volume,
  };
}

// Keep the live WebGL surface above both pages. Only the paper dissolves,
// leaving the real cabinet and its saved arrangement underneath the case.
export function carry(
  canvas: HTMLCanvasElement,
  edgeFraction: number,
  render: (turn: number, landing: number) => void,
  release: () => void,
) {
  const rect = canvas.getBoundingClientRect();
  const layer = document.createElement("div");
  layer.className = "case-transfer";
  layer.setAttribute("aria-hidden", "true");
  const paper = document.createElement("div");
  layer.append(paper, canvas);
  document.body.append(layer);
  canvas.style.width = `${rect.width}px`;
  canvas.style.height = `${rect.height}px`;
  const start = performance.now();
  const cx = innerWidth / 2,
    cy = innerHeight * 0.415;
  const motion = matchMedia("(prefers-reduced-motion: reduce)");
  const width = rect.width * edgeFraction;
  let frame = 0,
    done = false;
  let target: ReturnType<typeof destination>;
  let arrival = 0;
  let lastTurn = -1,
    lastLand = -1;
  const safety = window.setTimeout(end, 3300);
  function end() {
    if (done) return;
    done = true;
    cancelAnimationFrame(frame);
    clearTimeout(safety);
    if (target) {
      target.volume.style.removeProperty("opacity");
      target.catalog.style.removeProperty("--catalog-opacity");
      delete target.catalog.dataset.landing;
    }
    layer.remove();
    window.removeEventListener("popstate", end);
    window.removeEventListener("pagehide", end);
    window.removeEventListener("resize", end);
    window.removeEventListener("keydown", end);
    window.removeEventListener("wheel", end);
    document.removeEventListener("visibilitychange", end);
    canvas.removeEventListener("webglcontextlost", end);
    motion.removeEventListener("change", end);
    release();
  }
  function tick(now: number) {
    const elapsed = now - start;
    if (location.pathname !== "/" && location.pathname !== "/collection")
      return end();
    washTransfer(layer, elapsed);
    const turn = smoothstep(elapsed, 0, 620);
    if (elapsed >= 210 && target === undefined) {
      target = destination(elapsed);
      if (target !== undefined) arrival = now;
    }
    const since = arrival ? now - arrival : 0;
    const land = target ? smoothstep(since, 0, 680) : 0;
    const dissolve = smoothstep(since, 0, 370);
    const center = smoothstep(elapsed, 0, 510);
    let x = lerp(rect.left + rect.width / 2, cx, center);
    const clearance = Math.min(40, innerHeight * 0.06);
    let y = lerp(rect.top + rect.height / 2, cy - clearance, center);
    let caseScale = 1;
    if (target) {
      // The cabinet stays fixed. Align above the destination before the
      // final short vertical drop, then exchange matching printed surfaces.
      const glide = smoothstep(since, 0, 545);
      x = lerp(x, target.x, glide);
      y =
        lerp(y, target.y - clearance, glide) +
        clearance * smoothstep(since, 420, 680);
      caseScale = lerp(1, target.width / width, glide);
      paper.style.opacity = String(1 - smoothstep(since, 245, 570));
      target.volume.style.opacity = String(smoothstep(since, 650, 695));
      canvas.style.opacity = String(1 - smoothstep(since, 695, 790));
      target.catalog.style.setProperty(
        "--catalog-opacity",
        String(smoothstep(since, 550, 910)),
      );
    } else if (target === null) {
      y -= 15 * dissolve;
      caseScale = lerp(1, 0.75, dissolve);
      paper.style.opacity = String(1 - dissolve);
      canvas.style.opacity = String(1 - dissolve);
    }
    canvas.style.transform = `translate3d(${x - rect.width / 2}px,${y - rect.height / 2}px,0) scale(${caseScale})`;
    if (turn !== lastTurn || land !== lastLand) {
      render(turn, land);
      lastTurn = turn;
      lastLand = land;
    }
    if (target ? since >= 910 : dissolve >= 1) return end();
    frame = requestAnimationFrame(tick);
  }
  window.addEventListener("popstate", end);
  window.addEventListener("pagehide", end);
  window.addEventListener("resize", end);
  window.addEventListener("keydown", end);
  window.addEventListener("wheel", end, { passive: true });
  document.addEventListener("visibilitychange", end);
  canvas.addEventListener("webglcontextlost", end);
  motion.addEventListener("change", end);
  layer.addEventListener("pointerdown", end);
  tick(start);
}
