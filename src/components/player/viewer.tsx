"use client";
import Image from "next/image";
import Link from "next/link";
import {
  type CSSProperties,
  useContext,
  useEffect,
  useRef,
  useState,
} from "react";
import { bookletPages } from "@/catalog/booklet";
import { layoutPlan } from "@/catalog/packaging";
import { Button } from "@/components/ui/button";
import { ViewerReady } from "./arrival";
import { textureUrl } from "./artwork";
import { warmGraphics } from "./graphics";
import type { Copy } from "./model";
import { Reader, type ReaderHandle } from "./reader";
import type { Mode, Player } from "./scene";
import { actions } from "./structure";
import styles from "./viewer.module.css";

const paths = {
  zoomIn: "M5 12h14M12 5v14",
  zoomOut: "M5 12h14",
  reset: "M4 10a8 8 0 1 1 1 7 M4 4v6h6",
  flip: "M5 14c-2-1-3-2-3-3 0-3 5-5 10-5s10 2 10 5-5 5-10 5H8m4-4-4 4 4 4",
  photos: "M5 4h16v14H5z M2 8v13h15 M5 15l5-5 4 4 2-2 5 5",
  disc: "M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0 M14 12a2 2 0 1 1-4 0 2 2 0 1 1 4 0 M6 12a6 6 0 0 1 6-6",
  open: "M12 7 3 4v14l9 3 9-3V4l-9 3v14",
};
function Icon({ name }: { name: keyof typeof paths }) {
  return (
    <svg
      aria-hidden="true"
      width="20"
      height="20"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinejoin="round"
      strokeLinecap="round"
    >
      <path d={paths[name]} />
    </svg>
  );
}

export function Viewer({
  copy,
  closePreview,
}: {
  copy: Copy;
  closePreview?: () => void;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const tooltip = useRef<HTMLSpanElement>(null);
  const player = useRef<Player | null>(null);
  const reader = useRef<ReaderHandle>(null);
  const [status, setStatus] = useState<"loading" | "ready" | "static">(
    "loading",
  );
  const [mode, setMode] = useState<Mode>("closed");
  const [physicalBook, setPhysicalBook] = useState(false);
  const [tint, setTint] = useState<string>();
  const [disc, setDisc] = useState(1);
  const [backTray, setBackTray] = useState(false);
  const { title, artist, packaging, discNames, artwork } = copy;
  const count = discNames.length;
  const cover = artwork.find((p) => p.role === "Front") ?? artwork[0];
  const ready = status === "ready";
  const onReady = useContext(ViewerReady);
  useEffect(() => {
    if (closePreview || !onReady || status === "loading") return;
    // Let React expose the rendered canvas (or static fallback) before
    // the shelf cover fades. Measure the actual stage for wrapped titles.
    const frame = requestAnimationFrame(() => {
      const stage = canvas.current?.parentElement;
      if (stage) onReady(stage.getBoundingClientRect());
    });
    return () => cancelAnimationFrame(frame);
  }, [closePreview, onReady, status]);
  const held = mode === "held";
  const open = mode === "open";
  const pair = count === 2;
  const plan = layoutPlan(packaging, count, copy.layout);
  const multiple = plan.places.length > 1;
  const hasBook = bookletPages(artwork, plan.jewelInsert).length > 0;
  const numbers = Array.from({ length: count }, (_, i) => i + 1);
  const swing = packaging === "Double jewel case";
  const [unpack, pack] = actions[packaging];
  const action = held
    ? "Put disc back"
    : open
      ? swing && pair
        ? `Pick up disc ${disc}`
        : "Pick up disc"
      : copy.layout?.slipcase
        ? "Slide out & open"
        : unpack;
  function advance() {
    player.current?.go(open ? "held" : "open");
  }

  useEffect(() => {
    const element = canvas.current;
    if (!element) return;
    const tip = tooltip.current;
    function hint(text: string, x: number, y: number) {
      if (!tip) return;
      if (tip.textContent !== text) tip.textContent = text;
      if (text)
        tip.style.transform = `translate3d(${x}px, ${y + 18}px, 0) translateX(-50%)`;
    }
    const controller = new AbortController();
    const { signal } = controller;
    function fallback() {
      if (signal.aborted) return;
      controller.abort();
      player.current = null;
      hint("", 0, 0);
      setStatus("static");
    }
    element.addEventListener("webglcontextlost", fallback, { signal });
    Promise.all([import("./scene"), warmGraphics()])
      .then(async ([{ createScene }]) => {
        if (signal.aborted) return;
        const scene = await createScene(
          element,
          copy,
          {
            mode: setMode,
            select: setDisc,
            turn: setBackTray,
            hint,
            read: (role, origin) => reader.current?.open(role, origin),
          },
          signal,
        );
        if (signal.aborted) return;
        player.current = scene;
        setPhysicalBook(scene.hasBooklet);
        setTint(scene.tint);
        setStatus("ready");
      })
      .catch(fallback);
    return () => {
      controller.abort();
      player.current = null;
      hint("", 0, 0);
    };
  }, [copy]);

  return (
    <section
      aria-label="Album viewer"
      className={styles.table}
      style={tint ? ({ "--art": tint } as CSSProperties) : undefined}
    >
      <header className={styles.index}>
        {closePreview ? (
          <Button variant="text" onClick={closePreview}>
            ← Back to editor
          </Button>
        ) : (
          <Link
            href="/collection"
            className="inline-flex min-h-11 items-center gap-2 font-medium hover:text-focus"
          >
            <span aria-hidden="true">←</span> Collection
          </Link>
        )}
        <p className="label text-right">
          <span className="hidden sm:inline">
            {copy.catalogNumber && <>{copy.catalogNumber} / </>}
          </span>
          {packaging}
          {packaging === "Digipak" && copy.layout?.panels
            ? ` · ${copy.layout.panels} panels`
            : ""}{" "}
          · {count} {count === 1 ? "disc" : "discs"}
        </p>
      </header>
      <div className={styles.credit}>
        <p>{artist}</p>
        <h1 className="font-display text-[clamp(2.35rem,5.1vw,5rem)] leading-[.98] tracking-[-.055em]">
          {title}
        </h1>
      </div>
      <div className={styles.stage} data-public={closePreview ? undefined : ""}>
        {!ready &&
          (cover ? (
            <button
              type="button"
              aria-haspopup="dialog"
              className={styles.preview}
              onClick={() => reader.current?.open(cover.role)}
            >
              <Image
                unoptimized
                loading="eager"
                fetchPriority="high"
                width={600}
                height={600}
                className="size-full object-contain"
                src={textureUrl(cover)}
                alt={`${title} · ${cover.role}`}
              />
            </button>
          ) : (
            <div className={styles.placeholder}>
              <Icon name="disc" />
            </div>
          ))}
        <canvas
          ref={canvas}
          className={styles.canvas}
          style={{ visibility: ready ? "visible" : "hidden" }}
          aria-label={`${title}, 3D ${held ? "disc" : "case"}. Arrow keys rotate, F flips, Enter to ${action.toLowerCase()}, Escape to return.`}
          tabIndex={ready ? 0 : -1}
          onKeyDown={(e) => {
            const scene = player.current;
            if (!scene || e.metaKey || e.ctrlKey || e.altKey) return;
            switch (e.key) {
              case "ArrowLeft":
                scene.rotate(-0.22, 0);
                break;
              case "ArrowRight":
                scene.rotate(0.22, 0);
                break;
              case "ArrowUp":
                scene.rotate(0, -0.22);
                break;
              case "ArrowDown":
                scene.rotate(0, 0.22);
                break;
              case "f":
              case "F":
                scene.flip();
                break;
              case "t":
              case "T":
                if (open && swing) scene.turnTray();
                break;
              case "Escape":
                scene.go(held ? "open" : "closed");
                break;
              case "Enter":
              case " ":
                advance();
                break;
              default:
                return;
            }
            e.preventDefault();
          }}
        />
        <span ref={tooltip} className={styles.hint} aria-hidden="true" />
        {ready && (
          <div className={styles.tools}>
            <button
              type="button"
              aria-label="Zoom in"
              title="Zoom in"
              onClick={() => player.current?.zoom(1.22)}
            >
              <Icon name="zoomIn" />
            </button>
            <button
              type="button"
              aria-label="Zoom out"
              title="Zoom out"
              onClick={() => player.current?.zoom(1 / 1.22)}
            >
              <Icon name="zoomOut" />
            </button>
            <button
              type="button"
              aria-label="Reset view"
              title="Reset view"
              onClick={() => player.current?.reset()}
            >
              <Icon name="reset" />
            </button>
          </div>
        )}
      </div>
      <div className="px-4 pb-6 text-center sm:pb-9">
        {ready && (
          <p className="mb-3 text-sm text-muted">
            {held
              ? "Spin the rim · Pull the center down to return"
              : open
                ? packaging === "Digisleeve" || packaging === "Cardboard sleeve"
                  ? "Slide a disc out or drag it upward"
                  : "Lift a disc upward · Drag the case to turn"
                : "Tap the cover or pull its right edge left"}
          </p>
        )}
        {status === "loading" && (
          <p role="status" className="mb-3 text-sm text-muted">
            Preparing the case…
          </p>
        )}
        {status === "static" && (
          <p className="mb-3 text-sm text-muted">
            3D viewing is unavailable in this browser.
          </p>
        )}
        <div className={styles.transport}>
          {ready && (
            <>
              {open && count > 2 && !multiple && (
                <select
                  aria-label="Choose disc"
                  value={disc}
                  className="min-h-11 max-w-48 border-b border-rule text-base"
                  onChange={(e) => {
                    player.current?.changeDisc(Number(e.target.value));
                  }}
                >
                  {numbers.map((n) => (
                    <option key={n} value={n}>
                      Disc {n} {discNames[n - 1]}
                    </option>
                  ))}
                </select>
              )}
              {open && multiple && !swing ? (
                <div className="flex flex-wrap justify-center gap-2">
                  {numbers.map((n) => (
                    <Button
                      key={n}
                      aria-label={`Pick up disc ${n}`}
                      className="gap-2! px-4!"
                      onClick={() => player.current?.pickUp(n)}
                    >
                      <Icon name="disc" /> Disc {n}
                    </Button>
                  ))}
                </div>
              ) : (
                <Button onClick={advance} className="gap-3!">
                  <Icon name={mode === "closed" ? "open" : "disc"} />
                  {action}
                </Button>
              )}
              {open && swing && (
                <Button
                  variant="text"
                  onClick={() => player.current?.turnTray()}
                >
                  <Icon name="flip" />
                  {backTray ? "Return tray" : "Turn tray"}
                </Button>
              )}
              {open ? (
                <Button
                  variant="text"
                  onClick={() => player.current?.go("closed")}
                >
                  {pack}
                </Button>
              ) : (
                <Button variant="text" onClick={() => player.current?.flip()}>
                  <Icon name="flip" />
                  {held ? "Flip disc" : "Turn over"}
                </Button>
              )}
              {held && (
                <Button variant="text" onClick={() => player.current?.spin()}>
                  Spin
                </Button>
              )}
              {open && hasBook && (
                <Button
                  aria-haspopup="dialog"
                  variant="text"
                  onClick={() => player.current?.takeBook()}
                >
                  <Icon name="open" />{" "}
                  {physicalBook ? "Take out booklet" : "Read booklet"}
                </Button>
              )}
            </>
          )}
          {status === "static" && hasBook && (
            <Button
              variant="text"
              onClick={() => reader.current?.open("Booklet")}
            >
              Read booklet
            </Button>
          )}
          {closePreview && artwork.length > 0 && (
            <Button
              aria-haspopup="dialog"
              variant="text"
              onClick={() =>
                reader.current?.open(held ? `Disc ${disc}` : undefined)
              }
            >
              <Icon name="photos" />
              Photos ({artwork.length})
            </Button>
          )}
        </div>
      </div>
      <Reader
        jewelInsert={plan.jewelInsert}
        returnBook={
          ready && open && physicalBook
            ? () => player.current?.returnBook()
            : undefined
        }
        artist={artist}
        ref={reader}
        title={title}
        artwork={artwork}
      />
    </section>
  );
}
