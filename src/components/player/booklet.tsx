import Image from "next/image";
import {
  type PointerEvent,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { pageRange, turningLeaf } from "@/catalog/booklet";
import { type Photo, textureUrl } from "./artwork";
import styles from "./reader.module.css";

function Scan({ photo }: { photo: Photo }) {
  const [failed, fail] = useState(false);
  return (
    <Image
      fill
      unoptimized
      loading="eager"
      draggable={false}
      alt=""
      className="object-contain"
      src={
        failed ? textureUrl(photo) : (photo.preview ?? `/artwork/${photo.id}`)
      }
      onError={() => fail(true)}
    />
  );
}

type Props = {
  pages: Photo[];
  start: number;
  end: number;
  from: number | null;
  spread: boolean;
  finish: () => void;
  move: (step: number) => void;
  zoom: (index: number) => void;
};

// Only mount the visible scans and the leaf currently crossing the binding.
// During a forward turn the old left page stays beneath the moving leaf.
// Its reverse is the new left page. Backward turns mirror that arrangement.
export function BookletPages({
  pages,
  start: current,
  end: last,
  from: departing,
  spread,
  finish,
  move,
  zoom,
}: Props) {
  const binding = useRef<HTMLDivElement>(null);
  const drag = useRef<{
    id: number;
    x: number;
    y: number;
    step: number;
    distance: number;
    time: number;
  } | null>(null);
  const swiped = useRef(false);
  const [gesture, setGesture] = useState<{
    page: number;
    step: number;
    spread: boolean;
  }>();
  const preview =
    gesture?.page === current && gesture.spread === spread ? gesture.step : 0;
  const from = preview ? current : departing;
  const requested =
    preview > 0 ? last + 1 : preview < 0 ? current - 1 : current;
  const { start, end } = pageRange(requested, pages.length, spread);
  const previous = pageRange(from ?? start, pages.length, spread);
  const forward = previous.start < start;
  const side = (index: number) =>
    !spread ? "single" : index === 0 || index % 2 === 0 ? "right" : "left";
  const turn =
    from !== null && from !== start
      ? turningLeaf(from, start, pages.length, spread)
      : null;
  const stationary =
    turn?.underneath ?? (start === end ? [start] : [start, end]);
  const position = (a: number, b: number) =>
    spread && a === b ? (a === 0 ? "cover" : "back") : "open";
  const offset = position(start, end);
  const before = position(previous.start, previous.end);
  const reduced = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
  // Warm only the neighbouring scans, including the reverse of the next leaf.
  useEffect(() => {
    const neighbours = pages
      .slice(Math.max(0, current - (spread ? 2 : 1)), current)
      .concat(pages.slice(last + 1, last + (spread ? 3 : 2)));
    const cache = neighbours.map((p) => {
      const img = new window.Image();
      img.fetchPriority = "low";
      img.decoding = "async";
      img.src = p.preview ?? `/artwork/${p.id}`;
      return img;
    });
    return () => {
      for (const img of cache) if (!img.complete) img.removeAttribute("src");
    };
  }, [pages, current, last, spread]);

  // Scrub the same animations used for a button turn. Keeping the leaf
  // mounted on release avoids restarting the turn from the binding.
  function scrub() {
    if (!drag.current || !binding.current) return;
    const fraction = Math.min(
      0.94,
      drag.current.distance /
        (binding.current.clientWidth * (spread ? 0.52 : 0.8)),
    );
    for (const motion of binding.current.getAnimations({ subtree: true })) {
      motion.pause();
      motion.currentTime =
        fraction * Number(motion.effect?.getTiming().duration);
    }
  }
  useLayoutEffect(() => {
    if (preview) scrub();
  });
  function pull(e: PointerEvent<HTMLDivElement>) {
    const d = drag.current;
    if (!d || e.pointerId !== d.id) return;
    const dx = e.clientX - d.x;
    if (!d.step) {
      if (Math.abs(dx) < 7 || Math.abs(dx) < Math.abs(e.clientY - d.y)) return;
      swiped.current = true;
      d.step = dx < 0 ? 1 : -1;
      if (!pages[d.step > 0 ? last + 1 : current - 1]) {
        drag.current = null;
        return;
      }
      if (e.type === "pointermove") {
        e.currentTarget.setPointerCapture(e.pointerId);
        if (!reduced() && departing === null) {
          setGesture({ page: current, step: d.step, spread });
        }
      }
    }
    d.distance = Math.max(0, -d.step * dx);
    if (preview) scrub();
  }
  function release(cancel = false) {
    const d = drag.current;
    drag.current = null;
    if (!d?.step) return;
    const commit =
      !cancel && d.distance > (performance.now() - d.time < 250 ? 20 : 44);
    const motions = binding.current?.getAnimations({ subtree: true }) ?? [];
    if (preview && !commit && d.distance > 0 && motions.length) {
      for (const motion of motions) {
        motion.playbackRate = -2;
        motion.play();
      }
      Promise.allSettled(motions.map((m) => m.finished)).then(() =>
        setGesture(undefined),
      );
      return;
    }
    if (preview)
      for (const motion of motions) {
        motion.playbackRate = 1.3;
        motion.play();
      }
    setGesture(undefined);
    if (commit) move(d.step);
  }
  return (
    <div
      className={styles.desk}
      data-spread={spread}
      onPointerDown={(e) => {
        if (!e.isPrimary || e.button !== 0 || preview) return;
        swiped.current = false;
        drag.current = {
          id: e.pointerId,
          x: e.clientX,
          y: e.clientY,
          step: 0,
          distance: 0,
          time: performance.now(),
        };
      }}
      onPointerMove={pull}
      onPointerCancel={() => release(true)}
      onPointerUp={(e) => {
        if (drag.current?.id === e.pointerId) {
          pull(e);
          release();
        }
      }}
      onLostPointerCapture={(e) => {
        if (e.currentTarget === e.target) release(true);
      }}
    >
      <div
        ref={binding}
        className={styles.binding}
        data-position={offset}
        data-before={turn && before !== offset ? before : undefined}
      >
        {stationary.map((i) => (
          <button
            type="button"
            key={pages[i].id}
            className={styles.page}
            data-side={side(i)}
            aria-label={`Zoom into page ${i + 1}`}
            onClick={(e) => {
              if (!turn && (!swiped.current || !e.detail)) zoom(i);
            }}
          >
            <Scan photo={pages[i]} />
          </button>
        ))}
        {turn && (
          <div
            key={`${from}-${start}`}
            className={styles.turn}
            data-forward={forward}
            aria-hidden="true"
          >
            <div
              className={styles.leaf}
              onAnimationEnd={(e) => {
                if (e.currentTarget === e.target && !e.pseudoElement) finish();
              }}
            >
              <div className={styles.face}>
                <Scan photo={pages[turn.front]} />
              </div>
              {turn.back !== null && (
                <div className={styles.reverse}>
                  <Scan photo={pages[turn.back]} />
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
