"use client";

import { usePathname, useRouter } from "next/navigation";
import {
  type ReactNode,
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { type Lift, ShelfLift, ViewerReady } from "@/components/player/arrival";
import { prepareCover } from "@/components/player/artwork";
import { closedHeight } from "@/components/player/render-budget";
import viewer from "@/components/player/viewer.module.css";
import { ViewerHeading } from "@/components/player/viewer-heading";
import styles from "./collection.module.css";

// The cover lives above both routes so the viewer can draw underneath it.
export default function MusicLayout({ children }: { children: ReactNode }) {
  const [lift, begin] = useState<Lift | null>(null);
  // Undefined while loading, null for the static fallback.
  const [destination, arrived] = useState<HTMLCanvasElement | null>();
  const [landed, setLanded] = useState(false);
  const router = useRouter();
  const path = usePathname();
  const clear = useCallback(() => {
    begin(null);
    arrived(undefined);
    setLanded(false);
  }, []);

  useEffect(() => {
    if (!lift) return;
    // Release on a failed navigation or a lost WebGL context.
    const safety = window.setTimeout(clear, 5500);
    function key(event: KeyboardEvent) {
      if (event.key === "Escape") clear();
    }
    window.addEventListener("popstate", clear);
    window.addEventListener("keydown", key);
    return () => {
      clearTimeout(safety);
      window.removeEventListener("popstate", clear);
      window.removeEventListener("keydown", key);
    };
  }, [lift, clear]);

  // Prefetch starts on the shelf. Mounting a cached page can synchronously
  // create a WebGL context, so give the final pose a paint before pushing.
  useEffect(() => {
    if (!lift || !landed || path !== "/collection") return;
    let frame = requestAnimationFrame(() => {
      frame = requestAnimationFrame(() =>
        router.push(`/collection/${lift.album.id}`),
      );
    });
    return () => cancelAnimationFrame(frame);
  }, [lift, landed, path, router]);

  const entered = !!lift && path === `/collection/${lift.album.id}`;
  const reveal = landed && destination !== undefined;
  useEffect(() => {
    if (!reveal) return;
    const timer = window.setTimeout(clear, 260);
    return () => clearTimeout(timer);
  }, [reveal, clear]);

  return (
    <ShelfLift.Provider value={{ begin, lifting: !!lift }}>
      <ViewerReady.Provider
        value={entered ? { arrived, landed: reveal } : null}
      >
        {children}
      </ViewerReady.Provider>
      {lift && (
        <CaseLift
          {...lift}
          onLand={setLanded}
          entered={entered}
          destination={reveal ? destination : null}
          reveal={reveal}
        />
      )}
    </ShelfLift.Provider>
  );
}

function CaseLift({
  album,
  placement,
  destination,
  jewel,
  print,
  reveal,
  entered,
  onLand,
}: Lift & {
  destination: HTMLCanvasElement | null;
  reveal: boolean;
  entered: boolean;
  onLand: (done: boolean) => void;
}) {
  const scan =
    (album.layout?.slipcase && album.sleeve) || album.cover || album.back;
  const [decoded, setDecoded] = useState(false);
  useLayoutEffect(() => {
    if (!scan) return;
    let active = true;
    void prepareCover(scan).full.then((image) => {
      if (active && image) setDecoded(true);
    });
    return () => {
      active = false;
    };
  }, [scan]);
  const target = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const stage = target.current;
    if (!stage) return;
    const bounds = stage.getBoundingClientRect();
    for (const [name, value] of Object.entries(placement(bounds)))
      stage.style.setProperty(name, String(value));
  }, [placement]);
  // The browser can change the viewport or wrap credits differently during
  // navigation. Keep both layers registered through the final crossfade.
  const flight = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const proxy = flight.current;
    if (!destination || !proxy || !target.current) return;
    const from = proxy.getBoundingClientRect();
    const to = destination.getBoundingClientRect();
    if (!from.width || !to.width || !to.height) return;
    const x = to.left + to.width / 2 - (from.left + from.width / 2);
    const y = to.top + to.height / 2 - (from.top + from.height / 2);
    const unit = Number.parseFloat(
      target.current.style.getPropertyValue("--mm"),
    );
    const scale = to.height / closedHeight(to.width / to.height) / unit;
    if (Math.hypot(x, y) < 0.5 && Math.abs(scale - 1) < 0.001) return;
    const timing = { duration: 190, easing: "ease-out" };
    const move = (dx: number, dy: number, ratio: number) =>
      `translate(${dx}px,${dy}px) scale(${ratio})`;
    const overlay = proxy.animate(
      [{ transform: "none" }, { transform: move(x, y, scale) }],
      { ...timing, fill: "forwards" },
    );
    const live = destination.animate(
      [{ transform: move(-x, -y, 1 / scale) }, { transform: "none" }],
      timing,
    );
    return () => {
      overlay.cancel();
      live.cancel();
    };
  }, [destination]);
  // A busy GPU or a background tab can delay the actual last frame.
  // Wait for both the turn and the phone framing animation, even if cancelled.
  const turning = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    let active = true;
    const animations = turning.current?.getAnimations() ?? [];
    void Promise.allSettled(
      animations.map((animation) => animation.finished),
    ).then(() => {
      if (active) onLand(true);
    });
    return () => {
      active = false;
    };
  }, [onLand]);
  const edge = useRef<HTMLCanvasElement>(null);
  useLayoutEffect(() => {
    const canvas = edge.current;
    if (!canvas || !print?.width) return;
    canvas.width = print.width;
    canvas.height = print.height;
    canvas.getContext("2d")?.drawImage(print, 0, 0);
  }, [print]);
  return (
    <div
      className={styles.lift}
      data-entered={entered}
      data-reveal={reveal}
      aria-hidden="true"
    >
      {/* Reveal the real credits during the turn without mounting the viewer. */}
      <div inert className={styles.wash}>
        <div className={`${styles.liftCredits} wrap-anywhere`}>
          <ViewerHeading
            copy={album}
            count={album.count}
            rating={album.rating}
          />
        </div>
      </div>
      <div className={`${viewer.stage} ${styles.target}`} ref={target}>
        <div ref={flight} className={styles.flight}>
          <div className={styles.case} data-jewel={jewel} ref={turning}>
            <div className={styles.cover}>
              <span>
                {album.artist}
                <br />
                {album.title}
              </span>
              {scan && (
                <div
                  style={{
                    backgroundImage: `url(/artwork/${scan}?thumb)`,
                  }}
                >
                  {decoded && (
                    <span
                      className={styles.fullCover}
                      style={{
                        backgroundImage: `url(/artwork/${scan}?texture)`,
                      }}
                    />
                  )}
                </div>
              )}
            </div>
            <div className={styles.edge}>
              <canvas ref={edge} />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
