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
import styles from "./collection.module.css";

// The cover lives above both routes so the viewer can draw underneath it.
export default function MusicLayout({ children }: { children: ReactNode }) {
  const [lift, begin] = useState<Lift | null>(null);
  const [stage, setStage] = useState<DOMRect | null>(null);
  const [landed, setLanded] = useState(false);
  const router = useRouter();
  const path = usePathname();
  const clear = useCallback(() => {
    begin(null);
    setStage(null);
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

  const reveal = landed && !!stage;
  useEffect(() => {
    if (!reveal) return;
    const timer = window.setTimeout(clear, 260);
    return () => clearTimeout(timer);
  }, [reveal, clear]);

  return (
    <ShelfLift.Provider value={{ begin, lifting: !!lift }}>
      <ViewerReady.Provider
        value={
          lift && path === `/collection/${lift.album.id}` ? setStage : null
        }
      >
        {children}
      </ViewerReady.Provider>
      {lift && <CaseLift {...lift} stage={stage} reveal={reveal} />}
    </ShelfLift.Provider>
  );
}

function CaseLift({
  album,
  style,
  jewel,
  print,
  stage,
  reveal,
}: Lift & { stage: DOMRect | null; reveal: boolean }) {
  const scan = album.cover || album.back;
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
      style={style}
      data-reveal={reveal}
      aria-hidden="true"
    >
      <div
        className={styles.flight}
        style={stage ? { top: stage.top + stage.height / 2 } : undefined}
      >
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
  );
}
