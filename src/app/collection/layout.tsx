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
import viewer from "@/components/player/viewer.module.css";
import { ViewerHeading } from "@/components/player/viewer-heading";
import styles from "./collection.module.css";

// The cover lives above both routes so the viewer can draw underneath it.
export default function MusicLayout({ children }: { children: ReactNode }) {
  const [lift, begin] = useState<Lift | null>(null);
  const [ready, setReady] = useState(false);
  const arrived = useCallback(() => setReady(true), []);
  const [landed, setLanded] = useState(false);
  const router = useRouter();
  const path = usePathname();
  const clear = useCallback(() => {
    begin(null);
    setReady(false);
    setLanded(false);
  }, []);

  useEffect(() => {
    if (!lift) return;
    // Switch routes once the shelf has faded, while the cover is still turning.
    const navigate = window.setTimeout(() => {
      router.push(`/collection/${lift.album.id}`);
    }, 680);
    const minimum = window.setTimeout(() => setLanded(true), 1100);
    // Also release on a failed navigation or a lost WebGL context.
    const safety = window.setTimeout(clear, 5500);
    function key(event: KeyboardEvent) {
      if (event.key === "Escape") clear();
    }
    window.addEventListener("popstate", clear);
    window.addEventListener("keydown", key);
    return () => {
      clearTimeout(navigate);
      clearTimeout(minimum);
      clearTimeout(safety);
      window.removeEventListener("popstate", clear);
      window.removeEventListener("keydown", key);
    };
  }, [lift, clear, router]);

  const reveal = landed && ready;
  useEffect(() => {
    if (!reveal) return;
    const timer = window.setTimeout(clear, 260);
    return () => clearTimeout(timer);
  }, [reveal, clear]);

  return (
    <ShelfLift.Provider value={{ begin, lifting: !!lift }}>
      <ViewerReady.Provider
        value={lift && path === `/collection/${lift.album.id}` ? arrived : null}
      >
        {children}
      </ViewerReady.Provider>
      {lift && <CaseLift {...lift} reveal={reveal} />}
    </ShelfLift.Provider>
  );
}

function CaseLift({
  album,
  placement,
  jewel,
  print,
  reveal,
}: Lift & { reveal: boolean }) {
  const scan = album.cover || album.back;
  const target = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const stage = target.current;
    if (!stage) return;
    const bounds = stage.getBoundingClientRect();
    for (const [name, value] of Object.entries(placement(bounds)))
      stage.style.setProperty(name, String(value));
  }, [placement]);
  const edge = useRef<HTMLCanvasElement>(null);
  useLayoutEffect(() => {
    const canvas = edge.current;
    if (!canvas || !print?.width) return;
    canvas.width = print.width;
    canvas.height = print.height;
    canvas.getContext("2d")?.drawImage(print, 0, 0);
  }, [print]);
  return (
    <div className={styles.lift} data-reveal={reveal} aria-hidden="true">
      {/* Use the viewer's own flow, including multiline credits, from frame one. */}
      <div inert className="invisible wrap-anywhere">
        <ViewerHeading copy={album} count={album.count} rating={album.rating} />
      </div>
      <div className={`${viewer.stage} ${styles.target}`} ref={target}>
        <div className={styles.flight}>
          <div className={styles.case} data-jewel={jewel}>
            <div className={styles.cover}>
              <span>
                {album.artist}
                <br />
                {album.title}
              </span>
              {scan && (
                <div
                  style={{
                    backgroundImage: `url(/artwork/${scan}?texture), url(/artwork/${scan}?thumb)`,
                  }}
                />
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
