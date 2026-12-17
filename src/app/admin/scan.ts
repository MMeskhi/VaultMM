// Keep the full-size original off the network and bound the working canvas.
// The second pass checks the four corners at higher effective resolution.
export async function scan(file: File, signal: AbortSignal) {
  const image = await createImageBitmap(file);
  let worker: Worker | undefined;
  const canvas = document.createElement("canvas");
  try {
    signal.throwIfAborted();
    worker = new Worker(new URL("./reader.worker.ts", import.meta.url));
    const reader = worker;
    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    if (!ctx) throw new Error();
    const codes = new Set<string>();
    const { width, height } = image;
    for (const [x, y, fraction] of [
      [0, 0, 1],
      [0, 0, 0.5],
      [0.5, 0, 0.5],
      [0, 0.5, 0.5],
      [0.5, 0.5, 0.5],
    ]) {
      signal.throwIfAborted();
      const scale = Math.min(fraction, 2880 / Math.max(width, height));
      canvas.width = Math.max(1, Math.round(width * scale));
      canvas.height = Math.max(1, Math.round(height * scale));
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
      const pixels = ctx.getImageData(0, 0, canvas.width, canvas.height);
      const found = await new Promise<string[]>((resolve, reject) => {
        const cancel = () => reject(new Error("Reader stopped"));
        const timer = setTimeout(cancel, 20000);
        signal.addEventListener("abort", cancel, { once: true });
        reader.onmessage = ({ data }) => {
          clearTimeout(timer);
          signal.removeEventListener("abort", cancel);
          if (data) resolve(data);
          else cancel();
        };
        reader.onerror = cancel;
        reader.postMessage(pixels, [pixels.data.buffer]);
      });
      for (const code of found) codes.add(code);
      if (fraction === 1 && codes.size) break;
    }
    return [...codes];
  } finally {
    worker?.terminate();
    image.close();
    canvas.width = canvas.height = 0;
  }
}
