// Initializing the browser's graphics process can block for seconds on a
// cold start. No artwork or persistent rendering resources enter the worker.
const gl = new OffscreenCanvas(1, 1).getContext("webgl2", {
  alpha: true,
  antialias: true,
  powerPreference: "low-power",
});
gl?.getExtension("WEBGL_lose_context")?.loseContext();
self.postMessage("ready");

export {};
