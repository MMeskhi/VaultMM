import Image from "next/image";
import { memo, useMemo } from "react";
import { CatalogMenu } from "@/components/ui/catalog-menu";
import type { DashboardCopy } from "@/db/catalog";
import { defaults, filters, type Options, sorts, statuses } from "./dashboard";

export function Cover({
  album,
  large = false,
}: {
  album: DashboardCopy;
  large?: boolean;
}) {
  const size = large ? "size-20 sm:size-24" : "size-14 sm:size-16";
  return album.cover ? (
    <Image
      unoptimized
      width={96}
      height={96}
      alt=""
      src={`/artwork/${album.cover}?thumb&preview`}
      className={`${size} shrink-0 object-contain bg-ink/5`}
    />
  ) : (
    <span
      aria-hidden="true"
      className={`${size} grid shrink-0 place-items-center bg-secondary text-muted`}
    >
      <svg
        aria-hidden="true"
        viewBox="0 0 64 64"
        width="80%"
        height="80%"
        stroke="currentColor"
        fill="none"
        strokeWidth="1"
      >
        <circle cx="32" cy="32" r="26" />
        <circle cx="32" cy="32" r="7" />
        <circle cx="32" cy="32" r="3" />
        <path d="M11 32a21 21 0 0 1 21-21m0 42a21 21 0 0 0 21-21" />
      </svg>
    </span>
  );
}

export const Recent = memo(function Recent({
  items,
}: {
  items: DashboardCopy[];
}) {
  const recent = [...items].sort(
    (a, b) => b.updated.getTime() - a.updated.getTime(),
  );
  const draft = recent.find((a) => !a.published);
  const added = recent
    .filter((a) => a.addedAt && a !== draft)
    .sort((a, b) => (b.addedAt ?? "").localeCompare(a.addedAt ?? ""));
  const first = [...(draft ? [draft] : []), ...added.slice(0, 3)];
  const cards = [...first, ...recent.filter((a) => !first.includes(a))].slice(
    0,
    3,
  );
  return (
    <section
      aria-label="Recent albums"
      className="mb-7 flex snap-x gap-4 overflow-x-auto bg-secondary/55 border-y border-rule px-4 py-4 sm:gap-6"
    >
      {cards.map((a) => (
        <a
          key={a.id}
          href={`/admin?edit=${a.id}`}
          className="group flex w-[78%] max-w-[22rem] shrink-0 snap-start items-center gap-4 focus-visible:outline-offset-[-2px] sm:w-[44%] lg:min-w-0 lg:flex-1"
        >
          <Cover album={a} large />
          <div className="min-w-0">
            <p
              className={`label mb-2 ${a === draft ? "text-focus" : "text-muted"}`}
            >
              {a === draft
                ? "Continue draft"
                : a.addedAt
                  ? "Recently added"
                  : "Recently edited"}
            </p>
            <p className="truncate font-display text-2xl leading-tight tracking-tight group-hover:text-focus">
              {a.title}
            </p>
            <p className="truncate text-sm text-muted">{a.artist}</p>
          </div>
        </a>
      ))}
    </section>
  );
});

export function Tools({
  items,
  options,
  change,
  total,
  select,
  disabled,
}: {
  items: DashboardCopy[];
  options: Options;
  change: (v: Options) => void;
  total: number;
  select: () => void;
  disabled: boolean;
}) {
  const published = useMemo(
    () => items.filter((a) => a.published).length,
    [items],
  );
  const counts = [items.length, items.length - published, published];
  return (
    <>
      <div className="flex items-center justify-between border-t-2 border-primary border-b border-b-rule">
        <div className="flex gap-2 sm:gap-8">
          {statuses.map((s, i) => (
            <button
              key={s}
              type="button"
              aria-pressed={options.status === s}
              className="border-b-2 border-transparent py-4 font-technical text-sm uppercase sm:tracking-wide text-muted aria-pressed:border-focus aria-pressed:text-ink sm:text-base"
              onClick={() => change({ ...options, status: s })}
            >
              {s} <span className="font-mono text-xs">{counts[i]}</span>
            </button>
          ))}
        </div>
        <button
          type="button"
          disabled={disabled}
          className="min-h-11 text-sm font-medium hover:text-focus"
          onClick={select}
        >
          Select
        </button>
      </div>
      <div className="grid grid-cols-2 gap-2 pt-5 sm:flex sm:gap-3">
        <label className="col-span-2 flex min-h-12 min-w-0 items-center gap-3 border border-keyline px-4 bg-field focus-within:outline-2 focus-within:outline-focus sm:flex-1">
          <svg
            aria-hidden="true"
            width="20"
            height="20"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.7"
          >
            <circle cx="10" cy="10" r="7" />
            <path d="M15 15l6 6" />
          </svg>
          <input
            type="search"
            aria-label="Search albums"
            placeholder="Album, artist, barcode or catalog no."
            value={options.query}
            onChange={(e) => change({ ...options, query: e.target.value })}
            className="min-w-0 flex-1 bg-transparent outline-none placeholder:text-muted"
          />
        </label>
        {(["filter", "sort"] as const).map((field) => {
          const title = field === "filter" ? "Filter albums" : "Sort albums";
          const choices: Record<string, string> =
            field === "filter" ? filters : sorts;
          const selected = options[field];
          return (
            <CatalogMenu
              key={field}
              active={selected !== defaults[field]}
              alignStart={field === "filter"}
              label={`${title}, ${choices[selected]}`}
              summary={
                <span className="truncate text-sm">{choices[selected]}</span>
              }
            >
              <fieldset>
                <legend className="label">{title}</legend>
                {Object.entries(choices).map(([key, label]) => (
                  <label key={key}>
                    <input
                      type="radio"
                      name={field}
                      checked={selected === key}
                      onChange={() => change({ ...options, [field]: key })}
                    />
                    {label}
                  </label>
                ))}
              </fieldset>
            </CatalogMenu>
          );
        })}
      </div>
      <div className="flex min-h-12 items-center justify-between gap-2 text-sm text-muted">
        <span role="status">
          {total} {total === 1 ? "album" : "albums"}
          {options.filter === "details"
            ? " · Missing year, label or genre"
            : options.filter === "tracks"
              ? " · At least one empty disc"
              : options.filter === "duplicates"
                ? " · Check editions before removing copies"
                : options.sort === "added"
                  ? " · Undated copies appear last"
                  : ""}
        </span>
        {options !== defaults && (
          <button
            type="button"
            className="min-h-11 shrink-0 underline"
            onClick={() => change(defaults)}
          >
            Reset
          </button>
        )}
      </div>
    </>
  );
}
