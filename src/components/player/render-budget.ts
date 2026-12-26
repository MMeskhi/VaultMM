// Three uses Y up. The CSS lift reverses X and Z rotations for screen space.
export const closedPose = { distance: 510, x: -0.14, y: 0.21, z: -0.055 };

export function jewelLidZ(double: boolean, pair: boolean) {
  return double || pair ? 6.3 : 4;
}

// Vertical field in millimetres. The lifting cover and the closed WebGL
// case share this framing, including the fit on narrow phones.
export function closedHeight(aspect: number) {
  return Math.max(174, 195 / aspect);
}

// Ignore the first frame after a pause and isolated misses. On a struggling
// display, lower the pixel cost of motion, then redraw at full quality on idle.
export function motionBudget() {
  let last = 0;
  let misses = 0;
  let scale = 1;
  return {
    sample(now: number) {
      const elapsed = now - last;
      if (!last || elapsed > 125) misses = 0;
      else if (elapsed > 21) misses++;
      else misses = Math.max(0, misses - 1);
      last = now;
      if (misses >= 5) {
        scale = Math.max(0.6, scale * 0.8);
        misses = 0;
      }
      return scale;
    },
    reset() {
      last = misses = 0;
      scale = 1;
    },
  };
}

// Yield to input and paint between CPU model construction and WebGL setup.
// A timer also works on browsers without the Prioritized Task Scheduling API.
export async function yieldToPage(signal: AbortSignal) {
  await new Promise<void>((resolve) => setTimeout(resolve, 0));
  signal.throwIfAborted();
}

// The compiler runs in parallel on supported browsers. Feed the GPU small
// batches of decoded images in the meantime, yielding between expensive uploads.
export async function uploadReady<T>(
  pending: Set<T>,
  upload: (item: T) => void,
  signal: AbortSignal,
) {
  let start = performance.now();
  for (const item of pending) {
    signal.throwIfAborted();
    pending.delete(item);
    upload(item);
    if (pending.size && performance.now() - start >= 4) {
      await yieldToPage(signal);
      start = performance.now();
    }
  }
}
