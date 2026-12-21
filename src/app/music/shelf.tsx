import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  type CSSProperties,
  memo,
  type PointerEvent,
  startTransition,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { createPortal, preload } from "react-dom";
import { shelfScrollLeft, stackCases } from "@/catalog/shelf";
import { textureUrl } from "@/components/player/artwork";
import { coverPalette, spineSize } from "@/components/player/spine";
import type { PublicAlbum } from "@/db/catalog";
import styles from "./collection.module.css";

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
  const print = useRef<HTMLSpanElement>(null);
  const design =
    Array.from(album.artist + album.title).reduce(
      (n, c) => (n * 31 + c.charCodeAt(0)) >>> 0,
      0,
    ) % 6;
  useEffect(() => {
    const node = print.current;
    if (!node) return;
    let closed = false;
    const image = new window.Image();
    async function paint() {
      if (!node) return;
      for (const id of [album.cover, album.back]) {
        if (!id) continue;
        image.src = `/artwork/${id}?thumb`;
        try {
          await image.decode();
        } catch {
          if (closed) return;
          continue;
        }
        if (closed) return;
        const { base, ink, accent } = coverPalette(image);
        for (const [name, color] of Object.entries({ base, ink, accent })) {
          node.style.setProperty(
            `--print-${name}`,
            `rgb(${color.map(Math.round).join(" ")})`,
          );
        }
        node.style.setProperty("--art", `url("/artwork/${id}?thumb")`);
        return;
      }
    }
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (!entry.isIntersecting) return;
        observer.disconnect();
        void paint();
      },
      { root: node.closest("[data-spines]"), rootMargin: "120px" },
    );
    observer.observe(node);
    return () => {
      closed = true;
      observer.disconnect();
      image.removeAttribute("src");
    };
  }, [album.cover, album.back]);
  const code = album.catalogNumber || album.releaseYear || album.format;
  return (
    <span
      className={styles.binding}
      ref={print}
      data-design={design}
      data-long={album.artist.length + album.title.length > 33}
    >
      <span className={styles.print}>
        <span className={styles.art} />
        <span className={styles.artist}>{album.artist}</span>
        <span className={styles.title}>{album.title}</span>
        <span className={styles.code}>{code}</span>
      </span>
    </span>
  );
}

type Open = (event: { preventDefault(): void }, album: PublicAlbum) => void;

type Lift = {
  album: PublicAlbum;
  style: CSSProperties;
};

const duration = 560;

function useShelfOpen(
  row: React.RefObject<HTMLDivElement | null>,
  remember: (id: string) => void,
) {
  const router = useRouter();
  const [lift, setLift] = useState<Lift | null>(null);
  const open = useCallback<Open>(
    (event, album) => {
      const path = `/music/${album.id}`;
      const spine = row.current?.querySelector<HTMLElement>(
        `a[href="${path}"] > span`,
      );
      remember(album.id);
      const scan = album.cover || album.back;
      if (scan)
        preload(
          textureUrl({ id: scan, role: album.cover ? "Front" : "Back" }),
          { as: "image", fetchPriority: "high" },
        );
      void import("@/components/player/scene").catch(() => {
        // The viewer handles unavailable 3D with its static cover.
      });
      if (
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
      const size = stage * 0.7;
      setLift({
        album,
        style: {
          "--size": `${size}px`,
          "--x": `${rect.left + rect.width / 2 - innerWidth / 2}px`,
          "--center": `${center}px`,
          "--y": `${rect.top - center - size / 2}px`,
          "--scale": rect.width / size,
          "--depth": `${(rect.height * size) / rect.width}px`,
          "--color": getComputedStyle(spine).getPropertyValue("--print-base"),
          "--ink": getComputedStyle(spine).getPropertyValue("--print-ink"),
          "--duration": `${duration}ms`,
        } as CSSProperties,
      });
    },
    [remember, row, router],
  );

  useEffect(() => {
    if (!lift) return;
    // Keep the cover visible until Next commits the prefetched route.
    const timer = window.setTimeout(() => {
      startTransition(() => {
        router.push(`/music/${lift.album.id}`);
        setLift(null);
      });
    }, duration);
    const cancel = () => setLift(null);
    function key(event: KeyboardEvent) {
      if (event.key === "Escape") cancel();
    }
    window.addEventListener("popstate", cancel);
    window.addEventListener("keydown", key);
    return () => {
      clearTimeout(timer);
      window.removeEventListener("popstate", cancel);
      window.removeEventListener("keydown", key);
    };
  }, [lift, router]);
  return { open, lift };
}

function CaseLift({ album, style }: Lift) {
  const scan = album.cover || album.back;
  return createPortal(
    <div className={styles.lift} style={style} aria-hidden="true">
      <div className={styles.case} data-jewel={dimensions(album).jewel}>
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
          <strong>{album.artist}</strong> {album.title}
        </div>
      </div>
    </div>,
    document.body,
  );
}

const Spine = memo(function Spine({
  item,
  active,
  select,
  open,
}: {
  item: ReturnType<typeof dimensions>;
  active: boolean;
  select: (id: string) => void;
  open: Open;
}) {
  const { album, jewel, thickness } = item;
  return (
    <Link
      href={`/music/${album.id}`}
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
      onPointerMove={(event) => {
        if (event.pointerType === "mouse" && !event.buttons && !active)
          select(album.id);
      }}
      onFocus={(event) => {
        if (event.currentTarget.matches(":focus-visible")) select(album.id);
      }}
      onKeyDown={(event) => {
        const link = event.currentTarget;
        const stack = link.parentElement;
        const row = stack?.parentElement;
        if (!stack || !row) return;
        const level = Array.from(stack.children).indexOf(link); // Count from the bottom.
        const adjacent = (other: Element | null) =>
          other?.children[level] ?? other?.lastElementChild;
        const target = {
          ArrowUp:
            link.nextElementSibling ??
            stack.nextElementSibling?.firstElementChild,
          ArrowDown:
            link.previousElementSibling ??
            stack.previousElementSibling?.lastElementChild,
          ArrowRight: adjacent(stack.nextElementSibling),
          ArrowLeft: adjacent(stack.previousElementSibling),
          Home: row.firstElementChild?.firstElementChild,
          End: row.lastElementChild?.lastElementChild,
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

export function Shelf({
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
  const index = Math.max(
    0,
    albums.findIndex((a) => a.id === selected),
  );
  const stacks = useMemo(() => stackCases(albums.map(dimensions)), [albums]);
  const current = albums[index];
  const path = `/music/${current.id}`;
  const count = albums.length;
  const row = useRef<HTMLDivElement>(null);
  const { open, lift } = useShelfOpen(row, remember);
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
    const column = stacks.findIndex((stack) =>
      stack.some((item) => item.album === current),
    );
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
  }, [stacks, current, select]);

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
      data-lifting={lift ? "" : undefined}
    >
      {lift && <CaseLift {...lift} />}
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
          {stacks.map((stack) => (
            <div className={styles.stack} key={stack[0].album.id}>
              {stack.map((item) => (
                <Spine
                  key={item.album.id}
                  item={item}
                  active={item.album === current}
                  select={select}
                  open={open}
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
      <div className={styles.caption}>
        <Link
          href={path}
          prefetch={false}
          className={styles.summary}
          aria-label={`Open album: ${current.title} by ${current.artist}`}
          onNavigate={(event) => open(event, current)}
        >
          {scan && (
            <span
              className={styles.thumb}
              style={{ backgroundImage: `url(/artwork/${scan}?thumb)` }}
            />
          )}
          <div className={styles.details} aria-live="polite" aria-atomic="true">
            <span>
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
}
