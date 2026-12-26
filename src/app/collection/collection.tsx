"use client";

import Image from "next/image";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  memo,
  useCallback,
  useDeferredValue,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { flushSync } from "react-dom";
import { groupKeys, groups } from "@/catalog/groups";
import {
  browse,
  moveAlbum,
  type Preferences,
  preferences,
  sorts,
  views,
} from "@/catalog/shelf";
import { CatalogMenu } from "@/components/ui/catalog-menu";
import type { PublicAlbum } from "@/db/catalog";
import styles from "./collection.module.css";
import { Shelf } from "./shelf";

const key = "vaultmm.music.v1";

const Cards = memo(function Cards({
  albums,
  grid,
  move,
  remember,
}: {
  albums: PublicAlbum[];
  grid: boolean;
  move?: (from: number, to: number) => void;
  remember: (id: string) => void;
}) {
  return (
    <ol
      className={
        grid
          ? "grid grid-cols-2 gap-gutter gap-y-10 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5"
          : ""
      }
    >
      {albums.map((album, index) => {
        const scan = album.cover || album.back;
        return (
          <li
            key={album.id}
            className={
              grid
                ? "min-w-0"
                : "flex items-center gap-3 border-b border-rule/70 py-3 hover:bg-secondary/50"
            }
          >
            <Link
              href={`/collection/${album.id}`}
              prefetch={false}
              onNavigate={() => remember(album.id)}
              className={`group wrap-anywhere ${grid ? "block" : "flex min-w-0 flex-1 items-center gap-4"}`}
            >
              {!grid && (
                <span className="label hidden w-10 text-muted sm:block">
                  {String(index + 1).padStart(3, "0")}
                </span>
              )}
              <div
                className={`relative grid aspect-square shrink-0 place-items-center bg-secondary/70 ${grid ? "mb-5 motion-safe:transition-transform motion-safe:duration-300 motion-safe:group-hover:-translate-y-1 motion-safe:group-hover:-rotate-2" : "size-13"}`}
              >
                {scan ? (
                  <Image
                    unoptimized
                    src={`/artwork/${scan}?${grid ? "cover" : "thumb"}`}
                    width={grid ? 512 : 52}
                    height={grid ? 512 : 52}
                    className="aspect-square w-full object-contain"
                    alt=""
                  />
                ) : (
                  <span className="size-3/4 rounded-full border border-rule bg-paper ring-1 ring-inset ring-ink/10" />
                )}
                {grid && (
                  <span
                    aria-hidden="true"
                    className="absolute bottom-3 bg-primary px-3 py-2 text-xs text-paper opacity-0 motion-safe:transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100"
                  >
                    Open album ↗
                  </span>
                )}
              </div>
              <div className="min-w-0 flex-1">
                {grid && (
                  <p className="label mb-3 flex justify-between border-t border-rule pt-2 text-muted">
                    <span>
                      {String(index + 1).padStart(3, "0")} / {album.format}
                    </span>
                    {album.year || album.releaseYear}
                  </p>
                )}
                <h2
                  className={
                    grid
                      ? "font-medium text-[clamp(1.25rem,1.85vw,2rem)] leading-none tracking-tight group-hover:text-focus"
                      : "font-medium group-hover:text-focus"
                  }
                >
                  {album.title}
                </h2>
                <p
                  className={
                    grid
                      ? "mt-1 font-display text-sm text-muted"
                      : "text-sm text-muted"
                  }
                >
                  {album.artist}
                </p>
                {album.rating && (
                  <span
                    className={styles.score}
                    role="img"
                    aria-label={`Rating ${album.rating} out of 5`}
                  >
                    ★ {album.rating} / 5
                  </span>
                )}
              </div>
              {!grid && (
                <>
                  <span className="hidden w-44 text-base font-technical text-muted md:block">
                    {album.packaging} · {album.count}×{album.format}
                  </span>
                  <span className="label text-muted">
                    {album.year || album.releaseYear}
                  </span>
                  {!move && (
                    <span aria-hidden="true" className="px-2">
                      ↗
                    </span>
                  )}
                </>
              )}
            </Link>
            {move && (
              <div className="flex">
                {[-1, 1].map((step) => (
                  <button
                    key={step}
                    type="button"
                    className="size-11 rounded-full enabled:hover:bg-ink/10"
                    aria-label={`Move ${album.title} ${step < 0 ? "up" : "down"}`}
                    disabled={!albums[index + step]}
                    onClick={() => move(index, index + step)}
                  >
                    {step < 0 ? "↑" : "↓"}
                  </button>
                ))}
              </div>
            )}
          </li>
        );
      })}
    </ol>
  );
});

function SortTools({
  sort,
  minimum,
  onSort,
  onMinimum,
}: {
  sort: Preferences["sort"];
  minimum: number;
  onSort: (name: Preferences["sort"]) => void;
  onMinimum: (value: number) => void;
}) {
  return (
    <CatalogMenu
      active={!!minimum}
      label={`Sort and filter, sorted by ${sort}${minimum ? `, rated ${minimum} or higher` : ""}`}
      summary={
        <>
          <svg
            width="18"
            height="18"
            viewBox="0 0 20 20"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.6"
            aria-hidden="true"
          >
            <path d="M1 6h5m4 0h9M1 14h10m4 0h4" />
            <circle cx="8" cy="6" r="2" />
            <circle cx="13" cy="14" r="2" />
          </svg>
          {sort}
        </>
      }
    >
      <fieldset>
        <legend className="label">Sort by</legend>
        {sorts.map((name) => (
          <label key={name}>
            <input
              type="radio"
              name="sort"
              checked={sort === name}
              onChange={() => onSort(name)}
            />
            {name}
            <small>
              {
                {
                  Artist: "A–Z",
                  Year: "Oldest first",
                  Rating: "Highest first",
                  "Date added": "Newest first",
                  Custom: "My order",
                }[name]
              }
            </small>
          </label>
        ))}
      </fieldset>
      <fieldset data-minimum="">
        <legend className="label">Minimum rating</legend>
        {[0, 1, 1.5, 2, 2.5, 3, 3.5, 4, 4.5, 5].map((value) => (
          <label key={value}>
            <input
              type="radio"
              name="minimum"
              checked={minimum === value}
              onChange={() => onMinimum(value)}
            />
            {value || "All"}
          </label>
        ))}
      </fieldset>
    </CatalogMenu>
  );
}

export function Collection({ albums }: { albums: PublicAlbum[] }) {
  const [minimum, setMinimum] = useState(0);
  const [restored, setRestored] = useState(false);
  const [settings, setSettings] = useState(() => preferences());
  const [arranging, setArranging] = useState(false);
  const [selected, select] = useState("");
  const [temporary, setTemporary] = useState(false);
  const params = useSearchParams();
  // Start the cabinet reveal at the first stack, preserving the saved order.
  const [fromVolume] = useState(() => params.get("view") === "shelf");
  const [query, setQuery] = useState(params.get("q") || "");
  const { view, sort, order } = settings;
  const deferredQuery = useDeferredValue(query);
  const [searchOpen, setSearchOpen] = useState(Boolean(query));
  const searchInput = useRef<HTMLInputElement>(null);
  const resultsPanel = useRef<HTMLDivElement>(null);
  function switchView(name: Preferences["view"]) {
    if (name === view) return;
    const panel = resultsPanel.current;
    const direction = views.indexOf(name) > views.indexOf(view) ? 1 : -1;
    const apply = () => change({ view: name });
    if (!panel || matchMedia("(prefers-reduced-motion: reduce)").matches)
      return apply();
    if (document.startViewTransition) {
      document.startViewTransition(() => flushSync(apply));
      return;
    }
    apply();
    panel.animate(
      [
        { opacity: 0, transform: `translateX(${direction * 18}px)` },
        { opacity: 1, transform: "translateX(0)" },
      ],
      { duration: 330, easing: "cubic-bezier(.2,.7,.25,1)" },
    );
  }
  const searchToggle = useRef<HTMLButtonElement>(null);
  function toggleSearch() {
    if (searchOpen) {
      search("");
      searchToggle.current?.focus();
    } else requestAnimationFrame(() => searchInput.current?.focus());
    setSearchOpen(!searchOpen);
  }

  useEffect(() => {
    try {
      const saved = localStorage.getItem(key);
      setSettings(preferences(saved ? JSON.parse(saved) : null));
      if (!fromVolume) select(sessionStorage.getItem(key) || "");
    } catch {
      setTemporary(true);
    }
    if (fromVolume) {
      const url = new URL(window.location.href);
      url.searchParams.delete("view");
      window.history.replaceState(null, "", url);
    }
    setRestored(true);
  }, [fromVolume]);
  function change(update: Partial<Preferences>) {
    const next = { ...settings, ...update };
    setSettings(next);
    if (!update.sort && !update.order) return;
    remember("");
    try {
      localStorage.setItem(
        key,
        JSON.stringify({ sort: next.sort, order: next.order }),
      );
    } catch {
      setTemporary(true);
    }
  }
  const remember = useCallback((id: string) => {
    select(id);
    try {
      sessionStorage.setItem(key, id);
    } catch {
      setTemporary(true);
    }
  }, []);
  function search(value: string) {
    setQuery(value);
    remember("");
    const url = new URL(window.location.href);
    if (value) url.searchParams.set("q", value);
    else url.searchParams.delete("q");
    window.history.replaceState(null, "", url);
  }
  const group = groupKeys.find((key) => params.has(key));
  const filter = group && params.get(group);
  const subset = useMemo(
    () =>
      group && filter
        ? albums.filter((copy) =>
            groups(copy, group).some(
              (name) => name.toLowerCase() === filter.toLowerCase(),
            ),
          )
        : albums,
    [albums, group, filter],
  );
  const results = useMemo(
    () =>
      browse(
        arranging
          ? albums
          : minimum
            ? subset.filter((a) => Number(a.rating) >= minimum)
            : subset,
        { sort, order },
        arranging ? "" : deferredQuery,
      ),
    [albums, subset, sort, order, deferredQuery, arranging, minimum],
  );
  return (
    <>
      <div
        className={styles.header}
        data-collection-view={restored ? view : undefined}
      >
        <div className={styles.heading}>
          <span className="label" aria-live="polite">
            {results.length !== albums.length && `${results.length} of `}
            {albums.length} {albums.length === 1 ? "album" : "albums"}
          </span>
          {sort === "Custom" && !filter && !arranging && (
            <button
              type="button"
              className="min-h-11 underline underline-offset-4"
              onClick={() => setArranging(true)}
            >
              Arrange
            </button>
          )}
        </div>
        {arranging ? (
          <button
            type="button"
            className="min-h-11 font-medium"
            onClick={() => setArranging(false)}
          >
            Done
          </button>
        ) : (
          <>
            <div className={styles.views}>
              {views.map((name) => (
                <button
                  key={name}
                  type="button"
                  aria-pressed={view === name}
                  onClick={() => switchView(name)}
                >
                  {name}
                </button>
              ))}
            </div>
            <div className={styles.tools}>
              <button
                type="button"
                aria-label={searchOpen ? "Close search" : "Search albums"}
                ref={searchToggle}
                aria-expanded={searchOpen}
                onClick={toggleSearch}
              >
                <svg
                  aria-hidden="true"
                  width="22"
                  height="22"
                  viewBox="0 0 24 24"
                  stroke="currentColor"
                  strokeWidth="1.65"
                  fill="none"
                >
                  {searchOpen ? (
                    <path d="m5 5 14 14M19 5 5 19" />
                  ) : (
                    <>
                      <circle cx="10" cy="10" r="7.5" />
                      <path d="m15 15 6 6" />
                    </>
                  )}
                </svg>
              </button>
              <SortTools
                sort={sort}
                minimum={minimum}
                onSort={(sort) => change({ sort })}
                onMinimum={(value) => {
                  setMinimum(value);
                  remember("");
                }}
              />
            </div>
          </>
        )}
      </div>
      {!!minimum && !arranging && (
        <button
          type="button"
          className={styles.chip}
          onClick={() => setMinimum(0)}
          aria-label="Clear rating filter"
        >
          ★ {minimum} and up ×
        </button>
      )}
      {filter && !arranging && (
        <Link
          href={
            query ? `/collection?q=${encodeURIComponent(query)}` : "/collection"
          }
          className={styles.chip}
          aria-label={`Clear ${group} filter ${filter}`}
        >
          <span className="label text-muted">{group}</span>
          {filter} <span aria-hidden="true">×</span>
        </Link>
      )}
      {arranging ? (
        <p className="mb-4 text-muted">
          Move albums up or down.{" "}
          {temporary
            ? "Changes last until you leave."
            : "Order is saved in this browser."}
        </p>
      ) : (
        <div className={styles.filters}>
          {searchOpen && (
            <input
              ref={searchInput}
              type="search"
              aria-label="Search albums"
              placeholder="Search artist, album, year or label"
              value={query}
              onChange={(e) => search(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Escape") {
                  e.preventDefault();
                  toggleSearch();
                }
              }}
            />
          )}
        </div>
      )}
      <div ref={resultsPanel}>
        {!results.length ? (
          <div className="border-y border-rule bg-secondary/50 py-16 text-center">
            <h2 className="font-display text-3xl">No matching albums</h2>
            {minimum ? (
              <button
                type="button"
                className="underline"
                onClick={() => setMinimum(0)}
              >
                Clear rating filter
              </button>
            ) : filter && !query ? (
              <Link href="/collection" className="underline underline-offset-4">
                Show all albums
              </Link>
            ) : (
              <button
                type="button"
                className="min-h-11 underline underline-offset-4"
                onClick={() => search("")}
              >
                Clear search
              </button>
            )}
          </div>
        ) : view === "Shelf" && !arranging ? (
          <Shelf
            albums={results}
            selected={selected}
            select={select}
            remember={remember}
          />
        ) : (
          <Cards
            albums={results}
            grid={view === "Grid" && !arranging}
            remember={remember}
            move={
              arranging
                ? (from, to) => change({ order: moveAlbum(results, from, to) })
                : undefined
            }
          />
        )}
      </div>
    </>
  );
}
