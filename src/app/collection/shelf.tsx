import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  type CSSProperties,
  memo,
  type PointerEvent,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { preload } from "react-dom";
import { photoFrame } from "@/catalog/photo-frame";
import { shelfScrollLeft, stackCases } from "@/catalog/shelf";
import { ShelfLift } from "@/components/player/arrival";
import { prepareCover, textureUrl } from "@/components/player/artwork";
import { warmGraphics } from "@/components/player/graphics";
import {
  closedHeight,
  closedPose,
  jewelLidZ,
} from "@/components/player/render-budget";
import { spineSize } from "@/components/player/spine";
import type { PublicAlbum } from "@/db/catalog";
import styles from "./collection.module.css";
import { liftPrint, useShelfPrints } from "./use-shelf-prints";

function dimensions(album: PublicAlbum) {
  const [, depth] = spineSize(
    album.packaging,
    album.count,
    album.layout ?? undefined,
  );
  const jewel =
    album.packaging === "Jewel case" || album.packaging === "Double jewel case";
  // Preserve a legible minimum even for cardboard sleeves.
  const thickness = Math.max(11, Math.round(depth + (jewel ? 3 : 1)));
  return { album, jewel, thickness };
}

function Binding({ album }: { album: PublicAlbum }) {
  return (
    <span className={styles.binding} data-binding={album.id}>
      <span className={styles.topFace} aria-hidden="true" />
      <span className={styles.print} aria-hidden="true">
        <canvas width={0} height={0} />
      </span>
    </span>
  );
}

function warmAlbum(album: PublicAlbum, coverOnly = false) {
  const scan =
    (album.layout?.slipcase && album.sleeve) || album.cover || album.back;
  if (scan) prepareCover(scan);
  void warmGraphics();
  void import("@/components/player/scene").catch(() => {
    // The viewer handles unavailable 3D with its static cover.
  });
  if (coverOnly) return;
  if (album.firstDisc) {
    preload(textureUrl({ id: album.firstDisc, role: "Disc 1" }), {
      as: "image",
    });
  }
  if (album.cover && album.back) {
    preload(textureUrl({ id: album.back, role: "Back" }), {
      as: "image",
      fetchPriority: "low",
    });
  }
}

type Open = (event: { preventDefault(): void }, album: PublicAlbum) => void;

function useShelfOpen(
  row: React.RefObject<HTMLDivElement | null>,
  remember: (id: string) => void,
) {
  const router = useRouter();
  const transition = useContext(ShelfLift);
  const begin = transition?.begin;
  const timer = useRef<number | undefined>(undefined);
  const cancel = useCallback(() => clearTimeout(timer.current), []);
  useEffect(() => cancel, [cancel]);
  const predict = useCallback(
    (id: string, delay: number, album?: PublicAlbum) => {
      cancel();
      const connection = (
        navigator as Navigator & {
          connection?: { saveData?: boolean; effectiveType?: string };
        }
      ).connection;
      if (connection?.saveData || connection?.effectiveType?.includes("2g"))
        return;
      timer.current = window.setTimeout(() => {
        router.prefetch(`/collection/${id}`, { kind: "full" });
        if (album) warmAlbum(album, delay > 0);
      }, delay);
    },
    [cancel, router],
  );
  const open = useCallback<Open>(
    (event, album) => {
      const path = `/collection/${album.id}`;
      const spine = row.current?.querySelector<HTMLElement>(
        `a[href="${path}"] > span`,
      );
      cancel();
      remember(album.id);
      warmAlbum(album);
      if (
        !begin ||
        !spine ||
        window.matchMedia("(prefers-reduced-motion: reduce)").matches
      )
        return;
      event.preventDefault();
      router.prefetch(path, { kind: "full" });
      const rect = spine.getBoundingClientRect();
      const jewel = dimensions(album).jewel && !album.layout?.slipcase;
      const frame = photoFrame(
        album.packaging,
        album.layout?.slipcase ? "Slipcase front" : "Front",
        album.count,
      );
      const color = getComputedStyle(spine).getPropertyValue("--print-base");
      const ink = getComputedStyle(spine).getPropertyValue("--print-ink");
      const rise = spine.firstElementChild?.getBoundingClientRect().height ?? 0;
      begin({
        album,
        jewel,
        print: liftPrint(spine, album),
        placement(stage) {
          const center = stage.top + stage.height / 2;
          const unit = stage.height / closedHeight(stage.width / stage.height);
          const size = (jewel ? 142 : frame.width) * unit;
          const height = (jewel ? 125 : frame.height) * unit;
          // The upright case's left edge spans the horizontal shelf slot.
          const scale = rect.width / height;
          const perspective = closedPose.distance * unit;
          const faceZ = jewel
            ? jewelLidZ(
                album.packaging === "Double jewel case",
                album.count === 2,
              ) + 0.95
            : 0;
          // Match the sliver of cover already visible on a top or hovered case.
          const tilt = Math.acos(
            Math.min(1, rise * (1 / (size * scale) + 1 / perspective)),
          );
          return {
            "--rx": `${closedPose.x * -1}rad`,
            "--ry": `${closedPose.y}rad`,
            "--rz": `${closedPose.z * -1}rad`,
            "--face-z": `${faceZ * unit}px`,
            "--mm": `${unit}px`,
            "--size": `${size}px`,
            "--height": `${height}px`,
            "--perspective": `${perspective}px`,
            "--tilt": `${tilt}rad`,
            "--x": `${rect.left + rect.width / 2 - stage.left - stage.width / 2}px`,
            "--y": `${rect.top - center}px`,
            "--scale": scale,
            "--depth": `${rect.height / scale}px`,
            "--color": color,
            "--ink": ink,
          } as CSSProperties;
        },
      });
    },
    [remember, row, router, begin, cancel],
  );
  return { open, lifting: transition?.lifting, predict, cancel };
}

const Spine = memo(function Spine({
  item,
  active,
  pulled,
  pull,
  select,
  open,
  predict,
  cancel,
}: {
  item: ReturnType<typeof dimensions>;
  active: boolean;
  pulled: boolean;
  pull: (album: PublicAlbum) => void;
  select: (id: string) => void;
  open: Open;
  predict: (id: string, delay: number, album?: PublicAlbum) => void;
  cancel: () => void;
}) {
  const { album, jewel, thickness } = item;
  return (
    <Link
      href={`/collection/${album.id}`}
      prefetch={false}
      draggable={false}
      aria-label={`Open ${album.title} by ${album.artist}${album.rating ? `, rated ${album.rating} out of 5` : ""}`}
      aria-current={active}
      title={`${album.artist} · ${album.title}`}
      className={styles.slot}
      tabIndex={active ? 0 : -1}
      data-pulled={pulled ? "" : undefined}
      onClick={(event) => {
        // Keep keyboard activation, modified clicks and desktop links direct.
        if (
          pulled ||
          !event.detail ||
          event.metaKey ||
          event.ctrlKey ||
          event.shiftKey ||
          event.altKey ||
          !matchMedia("(width < 52rem)").matches
        )
          return;
        event.preventDefault();
        pull(album);
      }}
      data-jewel={jewel}
      style={
        {
          "--thickness": thickness,
        } as CSSProperties
      }
      onPointerEnter={(event) => {
        if (event.pointerType === "mouse" && !event.buttons)
          predict(album.id, 250, album);
      }}
      onPointerLeave={cancel}
      onPointerDown={(event) => {
        if (event.pointerType === "touch") predict(album.id, 85);
      }}
      onPointerCancel={cancel}
      onPointerUp={cancel}
      onBlur={cancel}
      onPointerMove={(event) => {
        if (event.pointerType === "mouse" && !event.buttons && !active)
          select(album.id);
      }}
      onFocus={(event) => {
        if (event.currentTarget.matches(":focus-visible")) {
          select(album.id);
          predict(album.id, 250, album);
        }
      }}
      onKeyDown={(event) => {
        const link = event.currentTarget;
        const stack = link.parentElement;
        const row = stack?.parentElement;
        if (!stack || !row) return;
        const albums = (column: Element | null) =>
          Array.from(column?.querySelectorAll(":scope > [aria-current]") ?? []);
        const entries = albums(stack);
        const level = entries.indexOf(link);
        const previous = albums(stack.previousElementSibling);
        const next = albums(stack.nextElementSibling);
        const target = {
          ArrowUp: entries[level + 1] ?? next[0],
          ArrowDown: entries[level - 1] ?? previous.at(-1),
          ArrowRight: next[level] ?? next.at(-1),
          ArrowLeft: previous[level] ?? previous.at(-1),
          Home: albums(row.firstElementChild)[0],
          End: albums(row.lastElementChild).at(-1),
        }[event.key];
        if (target instanceof HTMLElement) {
          event.preventDefault();
          target.focus({ preventScroll: true });
        }
      }}
      onNavigate={(event) => open(event, album)}
    >
      <Binding album={album} />
      {album.rating && (
        <span className={styles.shelfScore}>★ {album.rating} / 5</span>
      )}
    </Link>
  );
});

function Arrow({ next = false }: { next?: boolean }) {
  return (
    <svg
      aria-hidden="true"
      width="21"
      height="21"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.65"
      strokeLinecap="round"
      strokeLinejoin="round"
      style={{ transform: next ? "rotate(180deg)" : undefined }}
    >
      <path d="M20 12H4m7-7-7 7 7 7" />
    </svg>
  );
}

export const Shelf = memo(function Shelf({
  albums,
  selected,
  select,
  remember,
}: {
  albums: PublicAlbum[];
  selected: string;
  select: (id: string) => void;
  remember: (id: string) => void;
}) {
  const { stacks, positions } = useMemo(() => {
    const stacks = stackCases(albums.map(dimensions));
    const positions = new Map<string, { index: number; column: number }>();
    let index = 0;
    for (const [column, stack] of stacks.entries()) {
      for (const { album } of stack)
        positions.set(album.id, { index: index++, column });
    }
    return { stacks, positions };
  }, [albums]);
  const { index, column } = positions.get(selected) ?? { index: 0, column: 0 };
  const current = albums[index];
  const path = `/collection/${current.id}`;
  const count = albums.length;
  const row = useRef<HTMLDivElement>(null);
  useShelfPrints(row, albums);
  // Pay the one-time graphics startup cost while browsing, not mid-turn.
  // The homepage may already have warmed it. No scene or scans are loaded.
  useEffect(() => {
    if (!("requestIdleCallback" in window)) return;
    const idle = window.requestIdleCallback(() => {
      if (!document.hidden) void warmGraphics();
    });
    return () => window.cancelIdleCallback(idle);
  }, []);
  const { open, lifting, predict, cancel } = useShelfOpen(row, remember);
  const [pulled, setPulled] = useState("");
  const pull = useCallback(
    (album: PublicAlbum) => {
      select(album.id);
      setPulled(album.id);
      predict(album.id, 0, album);
    },
    [select, predict],
  );
  useEffect(() => {
    if (!pulled) return;
    function dismiss(event: Event) {
      const target = event.target;
      if (
        target instanceof Element &&
        (target.closest("[data-spines] a") ||
          target.closest("[data-shelf-preview]"))
      )
        return;
      setPulled("");
    }
    const mobile = matchMedia("(width < 52rem)");
    const reset = () => setPulled("");
    document.addEventListener("pointerdown", dismiss);
    mobile.addEventListener("change", reset);
    return () => {
      document.removeEventListener("pointerdown", dismiss);
      mobile.removeEventListener("change", reset);
    };
  }, [pulled]);
  const [edges, setEdges] = useState({ left: false, right: false });

  function shift(direction: number) {
    const shelf = row.current;
    if (!shelf || shelf.children.length < 2) return;
    const distance =
      shelf.children[1].getBoundingClientRect().left -
      shelf.children[0].getBoundingClientRect().left;
    shelf.scrollBy({
      left: direction * distance,
      behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches
        ? "instant"
        : "smooth",
    });
  }

  useEffect(() => {
    const shelf = row.current;
    if (!shelf || stacks.length < 2) return;
    const update = () => {
      const left = shelf.scrollLeft > 1;
      const right =
        shelf.scrollLeft + shelf.clientWidth < shelf.scrollWidth - 1;
      setEdges((prev) =>
        prev.left === left && prev.right === right ? prev : { left, right },
      );
    };
    const observer = new ResizeObserver(update);
    observer.observe(shelf);
    shelf.addEventListener("scroll", update);
    return () => {
      observer.disconnect();
      shelf.removeEventListener("scroll", update);
    };
  }, [stacks.length]);

  const drag = useRef<{
    x: number;
    left: number;
    pointer: number;
    active: boolean;
  } | null>(null);
  const suppressClick = useRef(false);
  const step = (n: number) => pull(albums[(n + count) % count]);
  const scan = current.cover || current.back;

  useEffect(() => {
    const shelf = row.current;
    const item = shelf?.children[column];
    if (!shelf || !(item instanceof HTMLElement)) return;

    function reveal() {
      if (!shelf || !(item instanceof HTMLElement)) return;
      shelf.scrollLeft = shelfScrollLeft(
        item.offsetLeft,
        item.offsetWidth,
        shelf.scrollLeft,
        shelf.clientWidth,
        shelf.scrollWidth,
      );
    }
    // Don't move a partly clipped case out from under the pointer.
    if (!item.matches(":hover") || matchMedia("(hover: none)").matches)
      reveal();
    window.addEventListener("resize", reveal);

    // Let native touch scrolling finish before updating the caption.
    let timer: number;
    function scrolled() {
      clearTimeout(timer);
      timer = window.setTimeout(() => {
        if (!shelf || !(item instanceof HTMLElement)) return;
        const left = item.offsetLeft - shelf.scrollLeft;
        // A narrow peek at the previous stack should not keep its caption active.
        const center = left + item.offsetWidth / 2;
        if (center > 0 && center < shelf.clientWidth) return;
        const middle = shelf.scrollLeft + shelf.clientWidth / 2;
        const nearest = Array.from(shelf.children).findIndex(
          (el) =>
            el instanceof HTMLElement &&
            el.offsetLeft + el.offsetWidth > middle,
        );
        const first = stacks[nearest]?.[0];
        if (first) {
          setPulled("");
          select(first.album.id);
        }
      }, 120);
    }
    shelf.addEventListener("scroll", scrolled);
    return () => {
      clearTimeout(timer);
      window.removeEventListener("resize", reveal);
      shelf.removeEventListener("scroll", scrolled);
    };
  }, [stacks, column, select]);

  function move(event: PointerEvent<HTMLDivElement>) {
    const start = drag.current;
    if (!start || start.pointer !== event.pointerId || event.buttons !== 1)
      return;
    const dx = event.clientX - start.x;
    const shelf = event.currentTarget;
    if (!start.active) {
      if (Math.abs(dx) < 6) return;
      start.active = true;
      suppressClick.current = true;
      shelf.setPointerCapture(event.pointerId);
      shelf.dataset.dragging = "true";
    }
    shelf.scrollLeft = start.left - dx;
  }

  function release(event: PointerEvent<HTMLDivElement>) {
    if (drag.current?.pointer !== event.pointerId) return;
    drag.current = null;
    delete event.currentTarget.dataset.dragging;
  }

  return (
    <section
      aria-label="CD shelf"
      className={styles.shelf}
      data-lifting={lifting ? "" : undefined}
    >
      <div className={styles.cabinet}>
        <div
          className={styles.row}
          ref={row}
          data-spines=""
          onPointerDown={(event) => {
            suppressClick.current = false;
            if (event.pointerType !== "mouse" || event.button !== 0) return;
            drag.current = {
              x: event.clientX,
              left: event.currentTarget.scrollLeft,
              pointer: event.pointerId,
              active: false,
            };
          }}
          onPointerMove={move}
          onPointerUp={release}
          onPointerCancel={(event) => {
            release(event);
            setPulled("");
          }}
          onClickCapture={(event) => {
            if (suppressClick.current && event.detail) {
              event.preventDefault();
              event.stopPropagation();
            }
            suppressClick.current = false;
          }}
        >
          {stacks.map((stack) => (
            <div className={styles.stack} key={stack[0].album.id}>
              {stack.map((item) => (
                <Spine
                  key={item.album.id}
                  item={item}
                  active={item.album === current}
                  pulled={item.album === current && pulled === item.album.id}
                  pull={pull}
                  select={select}
                  open={open}
                  predict={predict}
                  cancel={cancel}
                />
              ))}
            </div>
          ))}
        </div>
        {stacks.length > 1 && (
          <>
            <button
              type="button"
              className={styles.shift}
              aria-label="Previous stack"
              disabled={!edges.left}
              onClick={() => shift(-1)}
            >
              <Arrow />
            </button>
            <button
              type="button"
              className={styles.shift}
              aria-label="Next stack"
              disabled={!edges.right}
              onClick={() => shift(1)}
            >
              <Arrow next />
            </button>
          </>
        )}
      </div>
      <div className={styles.caption} data-shelf-preview="">
        <Link
          href={path}
          prefetch={false}
          className={styles.summary}
          aria-label={`Open album: ${current.title} by ${current.artist}`}
          onPointerDown={(event) => {
            if (event.pointerType === "touch") predict(current.id, 85);
          }}
          onPointerCancel={cancel}
          onPointerUp={cancel}
          onNavigate={(event) => open(event, current)}
        >
          {scan && (
            <span
              className={styles.thumb}
              style={{ backgroundImage: `url(/artwork/${scan}?thumb)` }}
            />
          )}
          <div className={styles.details} aria-live="polite" aria-atomic="true">
            <span className={styles.position}>
              {String(index + 1).padStart(2, "0")} /{" "}
              {String(count).padStart(2, "0")}
              {current.rating && (
                <span className={styles.score}> · ★ {current.rating} / 5</span>
              )}
            </span>
            <h2>{current.title}</h2>
            <p>
              {[current.artist, current.year || current.releaseYear]
                .filter(Boolean)
                .join("   ·   ")}
            </p>
          </div>
          <svg
            aria-hidden="true"
            width="22"
            height="22"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.75"
          >
            <path d="M5 19 19 5M5 5h14v14" />
          </svg>
        </Link>
        {count > 1 && (
          <div className={styles.steps}>
            <button
              type="button"
              aria-label="Previous album"
              onClick={() => step(index - 1)}
            >
              <Arrow /> Previous
            </button>
            <button
              type="button"
              aria-label="Next album"
              onClick={() => step(index + 1)}
            >
              Next <Arrow next />
            </button>
          </div>
        )}
      </div>
    </section>
  );
});
