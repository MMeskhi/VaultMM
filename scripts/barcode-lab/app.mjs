import { canonicalBarcode } from "../../src/catalog/barcode.mjs";
import { resetLookup, scanned } from "./results.mjs";

const get = (id) => document.getElementById(id);
const expected = get("expected");
const status = get("status");
const frame = get("frame");
const preview = document.querySelector("canvas");
let image;
let worker;
let busy = false;
let photoNumber = 0;

function read(pixels) {
  if (!worker) {
    const url = URL.createObjectURL(
      new Blob([get("reader").textContent], { type: "text/javascript" }),
    );
    worker = new Worker(url);
    URL.revokeObjectURL(url);
  }
  return new Promise((resolve, reject) => {
    worker.onmessage = ({ data }) => (data ? resolve(data) : reject());
    worker.onerror = () => reject();
    worker.postMessage(pixels, [pixels.data.buffer]);
  });
}

function crop(x, y) {
  const clamp = (n) => Math.max(0, Math.min(0.5, n - 0.25));
  return [clamp(x), clamp(y), 0.5];
}
const full = [0, 0, 1];
const corners = [crop(0, 0), crop(1, 0), crop(0, 1), crop(1, 1)];

function draw(canvas, [x, y, fraction], maxSide) {
  const { width, height } = image;
  const scale = Math.min(fraction, maxSide / Math.max(width, height));
  canvas.width = Math.max(1, Math.round(width * scale));
  canvas.height = Math.max(1, Math.round(height * scale));
  const ctx = canvas.getContext("2d", {
    willReadFrequently: canvas !== preview,
  });
  ctx.drawImage(
    image,
    x * width,
    y * height,
    fraction * width,
    fraction * height,
    0,
    0,
    canvas.width,
    canvas.height,
  );
  return ctx;
}

function log(label, codes, target, elapsed) {
  const row = document.createElement("li");
  const result = document.createElement("b");
  result.textContent = codes.join(" / ") || "No read";
  const details = document.createElement("div");
  details.className = "note";
  const verdict = !codes.length
    ? "Miss"
    : codes.length > 1
      ? "Multiple codes"
      : !target
        ? "Unchecked"
        : codes[0] === target
          ? "Match"
          : "Mismatch";
  details.textContent = [
    `Photo ${photoNumber}`,
    label,
    `${elapsed} ms`,
    verdict,
    target && `Expected ${target}`,
  ]
    .filter(Boolean)
    .join(" · ");
  row.append(result, details);
  get("scans").prepend(row);
  get("history").hidden = false;
  status.textContent = codes.length
    ? `${target ? verdict : "Scanned"} · ${result.textContent} · ${elapsed} ms`
    : "No barcode found. Try tapping the code or taking a sharper close-up.";
  scanned(codes);
}

function validExpectation() {
  if (expected.value.trim() && !canonicalBarcode(expected.value)) {
    get("comparison").open = true;
    expected.setCustomValidity(
      "Check the 12 or 13 digits, or leave this blank.",
    );
    expected.reportValidity();
    return false;
  }
  return true;
}

async function scan(label, regions, file) {
  if (busy || !validExpectation()) return;
  resetLookup();
  get("digits").value = "";
  const target = canonicalBarcode(expected.value);
  busy = true;
  const controls = document.querySelectorAll(
    "button, #expected, #digits, #automatic",
  );
  for (const control of controls) control.disabled = true;
  status.textContent = "Reading barcode…";
  const start = performance.now();
  try {
    if (file) {
      const next = await createImageBitmap(file);
      image?.close();
      image = next;
      photoNumber++;
      draw(preview, full, 720);
      get("preview").hidden = false;
    }
    const codes = new Set();
    const canvas = document.createElement("canvas");
    const attempts = file ? [full, ...corners] : regions;
    for (const region of attempts) {
      const [x, y, fraction] = region;
      frame.hidden = fraction === 1;
      frame.style.cssText = `left:${100 * x}%;top:${100 * y}%;width:50%;height:50%`;
      const ctx = draw(canvas, region, 2880);
      const pixels = ctx.getImageData(0, 0, canvas.width, canvas.height);
      for (const code of await read(pixels)) codes.add(code);
      if (file && region === full && codes.size) break;
    }
    if (attempts.length > 1) frame.hidden = true;
    log(label, [...codes], target, Math.round(performance.now() - start));
  } catch (error) {
    worker?.terminate();
    worker = undefined;
    status.textContent =
      error?.name === "InvalidStateError"
        ? "Unable to open that photo. Try a JPEG or PNG."
        : "Could not start the reader. Try a smaller image or another browser.";
  } finally {
    for (const control of controls) control.disabled = false;
    busy = false;
  }
}

expected.oninput = () => expected.setCustomValidity("");
for (const [button, input, label] of [
  ["choose", "file", "Original"],
  ["take", "camera", "Close-up"],
]) {
  get(button).onclick = () => {
    if (validExpectation()) get(input).click();
  };
  get(input).onchange = (event) => {
    const file = event.target.files[0];
    event.target.value = "";
    if (file) scan(label, [full], file);
  };
}
preview.onclick = (event) => {
  const rect = preview.getBoundingClientRect();
  scan("Crop", [
    crop(
      (event.clientX - rect.left) / rect.width,
      (event.clientY - rect.top) / rect.height,
    ),
  ]);
};
get("again").onclick = () => scan("Original", [full]);
get("corners").onclick = () => scan("Four corners", corners);
get("clear").onclick = () => {
  image?.close();
  image = undefined;
  worker?.terminate();
  worker = undefined;
  photoNumber = 0;
  preview.width = 0;
  get("history").hidden = get("preview").hidden = true;
  get("scans").replaceChildren();
  const search = get("search");
  search.reset();
  search.elements.namedItem("catalog").setCustomValidity("");
  get("digits").value = "";
  resetLookup();
  expected.value = "";
  expected.setCustomValidity("");
  status.textContent = "Ready for EAN-13 or UPC-A.";
};
