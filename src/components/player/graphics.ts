let startup: Promise<void> | undefined;

// Share the first initialization across the homepage, viewer and editor.
// A blocked worker or unavailable OffscreenCanvas must not disable WebGL.
export function warmGraphics() {
  if (typeof OffscreenCanvas === "undefined" || typeof Worker === "undefined")
    return;
  startup ??= new Promise<void>((resolve) => {
    let worker: Worker;
    try {
      worker = new Worker(new URL("./graphics.worker.ts", import.meta.url));
    } catch {
      resolve();
      return;
    }
    function finish() {
      clearTimeout(timeout);
      worker.terminate();
      resolve();
    }
    const timeout = window.setTimeout(finish, 2800);
    worker.onmessage = finish;
    worker.onerror = finish;
  });
  return startup;
}
