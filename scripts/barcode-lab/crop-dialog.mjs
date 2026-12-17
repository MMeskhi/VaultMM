import {
  constrain,
  cropPhoto,
  framePath,
  scaleFor,
} from "../../src/app/admin/crop.ts";
import { photoFrame } from "../../src/catalog/photo-frame.ts";

const initial = { x: 0, y: 0, zoom: 1, rotation: 0 };

// Render a small preview using the same frame, rotation and clipping as the
// editor. Only encode the full-size file once, when the owner accepts the crop.
export function cropDialog({
  source,
  previous,
  roles,
  packaging,
  count,
  signal,
  suggestion,
  occupied,
  save,
  close,
}) {
  const dialog = document.createElement("dialog");
  dialog.setAttribute("aria-label", "Assign artwork");
  dialog.innerHTML = `
    <div class="row"><strong></strong><button type="button" class="cancel">Close</button></div>
    <p class="note"></p>
    <label>Use for<select></select></label>
    <p role="status">Opening image…</p>
    <div class="controls" hidden>
      <canvas tabindex="0" aria-label="Drag or use arrow keys to position the image"></canvas>
      <p class="note guide"></p>
      <label>Zoom<input type="range" min="1" max="12" value="1" step="0.01"></label>
      <div class="row">
        <button type="button" class="rotate">Rotate 90°</button>
        <button type="button" class="reset">Reset</button>
        <a target="_blank" rel="noreferrer">Original ↗</a>
      </div>
      <button type="button" class="use primary"></button>
    </div>
    <button type="button" class="retry" hidden>Retry image</button>`;
  const find = (selector) => dialog.querySelector(selector);
  find("strong").textContent = source.name;
  find(".note").textContent = source.comment || "";
  const select = find("select");
  const status = find("[role=status]");
  const canvas = find("canvas");
  const zoom = find("input");
  const use = find(".use");
  const retry = find(".retry");
  const image = new Image();
  let frame;
  let crop = previous?.crop ?? initial;
  let drag;
  for (const role of roles) select.add(new Option(role, role));
  select.value = previous?.role || suggestion || roles[0];
  find("a").href = source.url;
  find(".cancel").onclick = () => dialog.close();
  const cancel = () => dialog.close();
  signal.addEventListener("abort", cancel, { once: true });
  dialog.onclose = () => {
    signal.removeEventListener("abort", cancel);
    image.removeAttribute("src");
    dialog.remove();
    close();
  };
  document.body.append(dialog);
  dialog.showModal();

  function draw(next) {
    const width = image.naturalWidth;
    const height = image.naturalHeight;
    const ratio = frame.width / frame.height;
    crop = constrain(width, height, ratio, next);
    zoom.value = String(crop.zoom);
    const ctx = canvas.getContext("2d");
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.save();
    ctx.scale(canvas.width / frame.width, canvas.height / frame.height);
    ctx.clip(new Path2D(framePath(frame)), "evenodd");
    ctx.translate((crop.x + 0.5) * frame.width, (crop.y + 0.5) * frame.height);
    ctx.rotate((crop.rotation * Math.PI) / 180);
    const scale =
      scaleFor(width, height, ratio, crop.rotation) * crop.zoom * frame.width;
    ctx.scale(scale, scale);
    ctx.drawImage(image, -width / 2, -height / 2);
    ctx.restore();
  }
  function update(next) {
    const role = select.value;
    frame = photoFrame(packaging, role, count);
    if (role === "Booklet") {
      const ratio = image.naturalWidth / image.naturalHeight;
      frame = {
        ...frame,
        width: 120 * (next.rotation % 180 ? 1 / ratio : ratio),
      };
    }
    const ratio = frame.width / frame.height;
    canvas.width = Math.max(1, Math.round(900 * Math.min(1, ratio)));
    canvas.height = Math.max(1, Math.round(900 * Math.min(1, 1 / ratio)));
    find(".guide").textContent = `${frame.guide} Drag to position.`;
    use.textContent = occupied(role)
      ? `Replace ${role}`
      : previous
        ? "Update selection"
        : `Use for ${role}`;
    draw(next);
  }
  zoom.oninput = () => draw({ ...crop, zoom: Number(zoom.value) });
  find(".rotate").onclick = () =>
    update({ ...initial, rotation: (crop.rotation + 90) % 360 });
  find(".reset").onclick = () => update(initial);
  canvas.onpointerdown = (event) => {
    canvas.setPointerCapture(event.pointerId);
    drag = { x: event.clientX, y: event.clientY, crop };
  };
  canvas.onpointermove = (event) => {
    if (!drag || !canvas.hasPointerCapture(event.pointerId)) return;
    draw({
      ...drag.crop,
      x: drag.crop.x + (event.clientX - drag.x) / canvas.clientWidth,
      y: drag.crop.y + (event.clientY - drag.y) / canvas.clientHeight,
    });
  };
  canvas.onlostpointercapture = () => {
    drag = null;
  };
  canvas.onkeydown = (event) => {
    const delta = {
      ArrowUp: [0, -1],
      ArrowDown: [0, 1],
      ArrowLeft: [-1, 0],
      ArrowRight: [1, 0],
    }[event.key];
    if (!delta) return;
    event.preventDefault();
    draw({ ...crop, x: crop.x + delta[0] * 0.02, y: crop.y + delta[1] * 0.02 });
  };
  use.onclick = async () => {
    const role = select.value;
    const chosen = crop;
    use.disabled = select.disabled = true;
    try {
      const blob = await cropPhoto(image, frame, chosen);
      if (!dialog.open || signal.aborted) return;
      save(role, chosen, blob);
      dialog.close();
    } catch {
      status.textContent = "Unable to crop this file. Try a smaller photo.";
    } finally {
      use.disabled = select.disabled = false;
    }
  };
  image.onload = () => {
    if (!dialog.open) return;
    status.textContent = "";
    select.onchange = () => update(initial);
    update(crop);
    find(".controls").hidden = false;
  };
  image.onerror = () => {
    if (!dialog.open) return;
    status.textContent = source.url.startsWith("blob:")
      ? "Try a JPEG or PNG photo."
      : "Can’t open the original. Retry or choose another scan.";
    retry.hidden = source.url.startsWith("blob:");
  };
  retry.onclick = () => {
    retry.hidden = true;
    status.textContent = "Opening image…";
    image.src = source.url;
  };
  image.src = source.url;
}
