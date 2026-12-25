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
import { textureUrl } from "@/components/player/artwork";
import { warmGraphics } from "@/components/player/graphics";
import { closedHeight } from "@/components/player/render-budget";
import { spineSize } from "@/components/player/spine";
import { archivePrint } from "@/components/ritual/archive-print";
import { HomeLink } from "@/components/ritual/home-link";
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

function ArchiveCase() {
  const print = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = print.current;
    if (!canvas) return;
    const draw = () => {
      if (!canvas.isConnected) return;
      const ctx = canvas.getContext("2d");
      if (!ctx) return;
      // Print at display resolution so small type survives the pullback.
      const density = Math.min(3, window.devicePixelRatio);
      canvas.width = Math.round(canvas.clientWidth * density);
      canvas.height = Math.round(canvas.clientHeight * density);
      ctx.scale(canvas.width / 1440, canvas.height / 100);
      archivePrint(ctx);
    };
    const observer = new ResizeObserver(draw);
    observer.observe(canvas);
    void document.fonts.ready.then(draw);
    return () => observer.disconnect();
  }, []);
  return (
    <HomeLink
      spine
      aria-label="Return to VaultMM, Volume 01"
      title="Return to VaultMM · Volume 01"
      className={styles.slot}
      data-archive-case=""
      data-jewel="true"
      draggable={false}
    >
      <span className={styles.binding} aria-hidden="true">
        <span className={styles.topFace} />
        <span className={styles.print}>
          <canvas ref={print} width={1440} height={100} />
        </span>
      </span>
    </HomeLink>
  );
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
    (id: string, delay: number) => {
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
      const scan = album.cover || album.back;
      if (scan)
        preload(
          textureUrl({ id: scan, role: album.cover ? "Front" : "Back" }),
          { as: "image", fetchPriority: "high" },
        );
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
      void warmGraphics();
      void import("@/components/player/scene").catch(() => {
        // The viewer handles unavailable 3D with its static cover.
      });
      if (
        !begin ||
        !spine ||
        window.matchMedia("(prefers-reduced-motion: reduce)").matches
      )
        return;
      event.preventDefault();
      router.prefetch(path, { kind: "full" });
      const rect = spine.getBoundingClientRect();
      // Meet the cover in the viewer's preview stage, above the mobile controls.
      const phone = window.matchMedia("(max-width: 48rem)").matches;
      const stage = phone
        ? Math.min(innerWidth * 0.96, innerHeight * 0.44)
        : Math.min(736, Math.max(336, innerHeight * 0.56));
      const center =
        (phone ? 120 : 92 + Math.min(64, innerWidth * 0.045)) + stage / 2;
      const width = phone
        ? innerWidth * 0.92
        : Math.min(innerWidth * 0.96, 1312);
      const unit = stage / closedHeight(width / stage);
      const jewel = dimensions(album).jewel && !album.layout?.slipcase;
      const frame = photoFrame(
        album.packaging,
        album.layout?.slipcase ? "Slipcase front" : "Front",
        album.count,
      );
      const size = (jewel ? 142 : frame.width) * unit;
      const height = (jewel ? 125 : frame.height) * unit;
      // The upright case's left edge spans the horizontal shelf slot.
      const scale = rect.width / height;
      const perspective = 510 * unit;
      // Match the sliver of cover already visible on a top or hovered case.
      const rise =
        spine.querySelector(`.${styles.topFace}`)?.getBoundingClientRect()
          .height ?? 0;
      const tilt = Math.acos(
        Math.min(1, rise * (1 / (size * scale) + 1 / perspective)),
      );
      begin({
        album,
        jewel,
        print: liftPrint(spine, album),
        style: {
          "--size": `${size}px`,
          "--height": `${height}px`,
          "--perspective": `${perspective}px`,
          "--tilt": `${tilt}rad`,
          "--x": `${rect.left + rect.width / 2 - innerWidth / 2}px`,
          "--center": `${center}px`,
          "--y": `${rect.top - center}px`,
          "--scale": scale,
          "--depth": `${rect.height / scale}px`,
          "--color": getComputedStyle(spine).getPropertyValue("--print-base"),
          "--ink": getComputedStyle(spine).getPropertyValue("--print-ink"),
        } as CSSProperties,
      });
    },
    [remember, row, router, begin, cancel],
  );
  return { open, lifting: transition?.lifting, predict, cancel };
}

const Spine = memo(function Spine({
  item,
  active,
  select,
  open,
  predict,
  cancel,
}: {
  item: ReturnType<typeof dimensions>;
  active: boolean;
  select: (id: string) => void;
  open: Open;
  predict: (id: string, delay: number) => void;
  cancel: () => void;
}) {
  const { album, jewel, thickness } = item;
  return (
    <Link
      href={`/collection/${album.id}`}
      prefetch={false}
      draggable={false}
      aria-label={`Open ${album.title} by ${album.artist}`}
      aria-current={active}
      title={`${album.artist} · ${album.title}`}
      className={styles.slot}
      tabIndex={active ? 0 : -1}
      data-jewel={jewel}
      style={
        {
          "--thickness": thickness,
        } as CSSProperties
      }
      onPointerEnter={(event) => {
        if (event.pointerType === "mouse" && !event.buttons)
          predict(album.id, 250);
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
          predict(album.id, 250);
        }
      }}
      onKeyDown={(event) => {
        const link = event.currentTarget;
        const stack = link.parentElement;
        const row = stack?.parentElement;
        if (!stack || !row) return;
        // Volume 01 is a separate Tab stop, outside album navigation.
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
  const { open, lifting, predict, cancel } = useShelfOpen(row, remember);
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
  const step = (n: number) => select(albums[(n + count) % count].id);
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
    if (!item.matches(":hover")) reveal();
    window.addEventListener("resize", reveal);

    // Let native touch scrolling finish before updating the caption.
    let timer: number;
    function scrolled() {
      clearTimeout(timer);
      timer = window.setTimeout(() => {
        if (!shelf || !(item instanceof HTMLElement)) return;
        const left = item.offsetLeft - shelf.scrollLeft;
        if (left + item.offsetWidth > 0 && left < shelf.clientWidth) return;
        const middle = shelf.scrollLeft + shelf.clientWidth / 2;
        const nearest = Array.from(shelf.children).findIndex(
          (el) =>
            el instanceof HTMLElement &&
            el.offsetLeft + el.offsetWidth > middle,
        );
        const first = stacks[nearest]?.[0];
        if (first) select(first.album.id);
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
          onPointerCancel={release}
          onClickCapture={(event) => {
            if (suppressClick.current && event.detail) {
              event.preventDefault();
              event.stopPropagation();
            }
            suppressClick.current = false;
          }}
        >
          {stacks.map((stack, column) => (
            <div className={styles.stack} key={stack[0].album.id}>
              {stack.map((item) => (
                <Spine
                  key={item.album.id}
                  item={item}
                  active={item.album === current}
                  select={select}
                  open={open}
                  predict={predict}
                  cancel={cancel}
                />
              ))}
              {column === 0 && <ArchiveCase />}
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
      <div className={styles.caption}>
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
              <Arrow />
            </button>
            <input
              type="range"
              min={1}
              max={count}
              value={index + 1}
              style={
                {
                  "--progress": `${(index / (count - 1)) * 100}%`,
                } as CSSProperties
              }
              aria-label="Album position"
              aria-valuetext={`${index + 1} of ${count}, ${current.title} by ${current.artist}`}
              onChange={(event) => step(Number(event.target.value) - 1)}
            />
            <button
              type="button"
              aria-label="Next album"
              onClick={() => step(index + 1)}
            >
              <Arrow next />
            </button>
          </div>
        )}
      </div>
    </section>
  );
});
