import Image from "next/image";
import { useEffect, useEffectEvent, useRef, useState } from "react";
import { type AlbumInput, packages } from "@/catalog/album";
import { type Art, artworkCoverage } from "@/catalog/artwork-match";
import { canonicalBarcode } from "@/catalog/barcode.mjs";
import { commonRelease } from "@/catalog/compare-releases.mjs";
import {
  closestEdition,
  knownPackage,
  matchingImprint,
  sameAlbum,
} from "@/catalog/edition";
import {
  duration,
  type Query,
  type Release,
  suggestion,
} from "@/catalog/editor";
import { slots } from "@/catalog/packaging";
import { Button } from "@/components/ui/button";
import type { OwnedCopy } from "@/db/catalog";
import { Duplicates } from "./duplicates";
import styles from "./editor.module.css";
import { scan } from "./scan";

type Search = { releases: Release[]; truncated: boolean };
async function lookup<T>(
  signal: AbortSignal,
  input: Query,
  releaseId?: string,
): Promise<T> {
  const response = await fetch("/admin/lookup", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ input, releaseId }),
    signal,
  });
  if (response.status === 403) throw new Error("Sign in again to search.");
  if (response.status === 400)
    throw new Error("Check your search and try again.");
  if (!response.ok) throw new Error("MusicBrainz is temporarily unavailable.");
  return response.json();
}

type Props = {
  album: AlbumInput;
  copies: OwnedCopy[];
  file?: File;
  setFile: (file: File) => void;
  apply: (
    album: AlbumInput,
    quick: boolean,
    auto: boolean,
    alternatives: Release[],
  ) => void;
  canChoosePackage: boolean;
  manual: (patch: Partial<AlbumInput>) => void;
  quick: boolean;
  another: boolean;
  code?: string;
};
function description(r: Release) {
  return [
    r.date,
    r.markets.join(", "),
    r.packaging,
    r.discs.length ? `${r.discs.length} × CD` : "",
    r.discs.length
      ? `${r.discs.reduce((n, d) => n + (d.count ?? d.tracks?.length ?? 0), 0)} tracks`
      : "",
    r.note,
  ]
    .filter(Boolean)
    .join(" · ");
}

type ArtworkCount = Art[];

function Edition({
  release,
  counts,
  match,
  layout,
  choose,
}: {
  release: Release;
  counts: Map<string, ArtworkCount>;
  match?: string[];
  layout: AlbumInput["packaging"] | "";
  choose: () => void;
}) {
  const { id } = release;
  const row = useRef<HTMLDivElement>(null);
  const [count, setCount] = useState<ArtworkCount | null | undefined>(() =>
    id ? counts.get(id) : undefined,
  );
  useEffect(() => {
    const element = row.current;
    if (!element || !id || count !== undefined) return;
    const controller = new AbortController();
    const { signal } = controller;
    // A broad text search can return 100 CDs. Only read the archive index
    // for nearby rows, and keep completed counts when returning to the list.
    async function load(key: string) {
      try {
        const response = await fetch(`/admin/archive?release=${key}`, {
          signal,
        });
        if (!response.ok) throw Error("Artwork unavailable");
        const images: Art[] = await response.json();
        if (!Array.isArray(images)) throw Error("Invalid artwork list");
        if (signal.aborted) return;
        counts.set(key, images);
        setCount(images);
      } catch {
        if (!signal.aborted) setCount(null);
      }
    }
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          observer.disconnect();
          void load(id);
        }
      },
      { rootMargin: "300px 0px" },
    );
    observer.observe(element);
    return () => {
      observer.disconnect();
      controller.abort();
    };
  }, [id, count, counts]);
  const gatefold = release.packaging.toLowerCase() === "gatefold cover";
  const pack =
    knownPackage(release.packaging) ||
    (!gatefold || layout === "Digipak" || layout === "Digisleeve"
      ? layout
      : "");
  const info =
    count &&
    artworkCoverage(
      count,
      slots(pack || "Digisleeve", release.discs.length || 1),
    );
  const [failedCover, setFailedCover] = useState(false);
  return (
    <div ref={row} className="border-t border-rule">
      <button
        type="button"
        className="block w-full py-4 text-left hover:text-focus"
        onClick={choose}
      >
        {match && (
          <span className="mb-2 block text-sm font-medium text-focus">
            Closest match · {match.join(", ")}
          </span>
        )}
        <span className="flex items-start gap-3">
          <span className="grid size-16 shrink-0 place-items-center overflow-hidden border border-rule bg-ink/5 text-xs text-muted">
            {info?.cover && !failedCover ? (
              <Image
                unoptimized
                width={64}
                height={64}
                alt=""
                className="size-full object-contain"
                onError={() => setFailedCover(true)}
                src={`/admin/archive?release=${id}&image=${info.cover}&thumb`}
              />
            ) : (
              <span aria-hidden="true">CD</span>
            )}
          </span>
          <span className="min-w-0 wrap-anywhere">
            <strong>
              {release.title} — {release.artist} →
            </strong>
            <span className="my-1 block text-sm">
              {release.labels.join(" / ")}
            </span>
            <span className="block text-sm text-muted">
              {description(release)}
            </span>
          </span>
        </span>
        {id && (
          <span className="mt-3 block text-sm tabular-nums">
            {info && count ? (
              <>
                <span className="font-medium">
                  {count.length} {count.length === 1 ? "image" : "images"}
                </span>
                {info.booklet > 0 && (
                  <span className="text-muted">
                    {" "}
                    · {info.booklet} in booklet
                  </span>
                )}
                {info.complete && pack && (
                  <span className="ml-2 text-xs font-medium text-primary">
                    All views listed
                  </span>
                )}
                <span className="mt-2 flex flex-wrap gap-1.5 text-xs">
                  {info.groups.map(({ label, total, count: n }) => (
                    <span
                      key={label}
                      className={`rounded px-2 py-1 ${n === total ? "bg-secondary text-primary" : "bg-ink/5 text-muted"}`}
                    >
                      {n === total ? "✓" : "–"} {label}
                      {total > 1 && pack ? ` ${n}/${total}` : ""}
                    </span>
                  ))}
                </span>
              </>
            ) : (
              <span className="text-muted">
                {count === null
                  ? "Image count unavailable"
                  : "Checking artwork…"}
              </span>
            )}
          </span>
        )}
      </button>
      {count === null && (
        <button
          type="button"
          className="-mt-3 mb-1 min-h-11 text-sm text-focus underline"
          onClick={() => setCount(undefined)}
        >
          Retry image count
        </button>
      )}
    </div>
  );
}

export function Identify({
  album,
  copies,
  file,
  setFile,
  apply,
  manual,
  quick,
  another,
  canChoosePackage,
  code,
}: Props) {
  const [auto, setAuto] = useState(true);
  const [packaging, setPackaging] = useState(album.packaging);
  const [matchPack, setMatchPack] = useState<AlbumInput["packaging"] | "">(
    canChoosePackage ? "" : album.packaging,
  );
  const [matchNumber, setMatchNumber] = useState(album.catalogNumber);
  const [digits, setDigits] = useState(code ?? album.barcode);
  const [query, setQuery] = useState<Query>("");
  const [counts] = useState(() => new Map<string, ArtworkCount>());
  const [search, setSearch] = useState<Search>();
  const [release, setRelease] = useState<Release>();
  const [codes, setCodes] = useState<string[]>([]);
  const [status, setStatus] = useState("");
  const [failure, setFailure] = useState("");
  const [retry, setRetry] = useState<() => void>();
  const controller = useRef<AbortController | null>(null);
  const camera = useRef<HTMLInputElement>(null);
  const library = useRef<HTMLInputElement>(null);
  const results = useRef<HTMLDivElement>(null);
  const [mode, setMode] = useState<"scan" | "text">("scan");
  const [terms, setTerms] = useState({
    artist: album.artist,
    title: album.title,
    catalog: album.catalogNumber,
    label: "",
    year: "",
  });
  const [imprint, setImprint] = useState(0);
  const findBack = useEffectEvent((digits: string) => find(digits));
  useEffect(() => {
    if (code) findBack(code);
  }, [code]);
  useEffect(() => () => controller.current?.abort(), []);
  function reset() {
    controller.current?.abort();
    setStatus("");
    setSearch(undefined);
    setRelease(undefined);
    setCodes([]);
    setFailure("");
    setRetry(undefined);
    setQuery("");
  }
  async function run(message: string, task: (s: AbortSignal) => Promise<void>) {
    controller.current?.abort();
    const current = new AbortController();
    controller.current = current;
    setStatus(message);
    setFailure("");
    setRetry(undefined);
    setImprint(0);
    try {
      await task(current.signal);
    } catch (error) {
      if (current.signal.aborted) return;
      setFailure(
        error instanceof Error && !(error instanceof TypeError)
          ? error.message
          : "Check your connection and try again.",
      );
      setRetry(() => () => run(message, task));
    } finally {
      if (!current.signal.aborted) setStatus("");
    }
  }
  function show(r: Release) {
    setRelease(r);
    requestAnimationFrame(() =>
      results.current?.scrollIntoView({ block: "start" }),
    );
  }
  function choose(input: Query, summary: Release, number = matchNumber) {
    setRelease(summary);
    void run("Loading tracklist…", async (signal) => {
      setImprint(Math.max(0, matchingImprint(summary, number)));
      const detail = await lookup<Release>(signal, input, summary.id);
      if (!signal.aborted) {
        setImprint(Math.max(0, matchingImprint(detail, number)));
        show(detail);
      }
    });
  }
  function find(input: Query) {
    reset();
    if (typeof input === "string") {
      const code = canonicalBarcode(input);
      if (!code) {
        setFailure("Check the 12 or 13 barcode digits.");
        return;
      }
      input = code;
      setDigits(code);
    } else if (
      ![input.artist, input.title, input.catalog, input.label].some((v) =>
        v?.trim(),
      )
    ) {
      setFailure("Enter a catalog number, artist, title or label.");
      return;
    }
    const number =
      typeof input === "string"
        ? album.catalogNumber
        : input.catalog || album.catalogNumber;
    setMatchNumber(number);
    setQuery(input);
    void run("Looking for CDs…", async (signal) => {
      const data = await lookup<Search>(signal, input);
      if (signal.aborted) return;
      setSearch(data);
      if (data.releases.length === 1 && !data.truncated)
        choose(input, data.releases[0], number);
      else
        requestAnimationFrame(() =>
          results.current?.scrollIntoView({ block: "start" }),
        );
    });
  }
  function read(photo: File) {
    reset();
    setFile(photo);
    setDigits("");
    void run("Reading barcode…", async (signal) => {
      let found: string[];
      try {
        found = await scan(photo, signal);
      } catch {
        throw new Error(
          "Couldn’t read this photo. Try a JPEG or enter the digits.",
        );
      }
      if (signal.aborted) return;
      if (found.length === 1) find(found[0]);
      else if (found.length) setCodes(found);
      else
        setFailure(
          "No barcode found. Take a sharper close-up or type the digits below.",
        );
    });
  }
  function compare() {
    if (!search) return;
    void run("Checking all editions…", async (signal) => {
      const all = await Promise.all(
        search.releases.map((r) => lookup<Release>(signal, query, r.id)),
      );
      if (signal.aborted) return;
      const common = commonRelease(all) as Release | null;
      if (common) show(common);
    });
  }
  const best =
    search &&
    closestEdition(
      search.releases,
      typeof query === "string" ? query : album.barcode,
      matchNumber,
      matchPack,
    );
  const editions = search?.releases ?? [];
  const ranked = best
    ? [...editions].sort(
        (a, b) => Number(b.id === best.id) - Number(a.id === best.id),
      )
    : editions;
  const alternatives =
    search?.releases.filter(
      (r) =>
        release?.id && r.id && r.id !== release.id && sameAlbum(release, r),
    ) ?? [];
  const proposal = release && suggestion(album, release, imprint);
  const busy = Boolean(status);
  const selected = release
    ? {
        ...release,
        releaseId: release.id,
        catalogNumber: release.imprints[imprint]?.catalogNumber,
      }
    : { barcode: typeof query === "string" ? query : undefined };
  function changeMode(next: typeof mode) {
    reset();
    setMode(next);
  }
  return (
    <div className={styles.identify}>
      {!search && (
        <>
          <p className="folio mb-6">
            <b>CD</b> Identification
          </p>
          <h1 className="title mb-3">
            {another ? "Next" : "Add an"} <em>album</em>
            {another ? "?" : ""}
          </h1>
          <p className="mb-6 text-muted">
            Start with the back of the CD or search by name.
          </p>
          <div className="mb-4 flex gap-0 border border-keyline p-0.5">
            <button
              className={styles.tab}
              type="button"
              aria-pressed={mode === "scan"}
              onClick={() => changeMode("scan")}
            >
              Barcode
            </button>
            <button
              className={styles.tab}
              type="button"
              aria-pressed={mode === "text"}
              onClick={() => changeMode("text")}
            >
              Search by name
            </button>
          </div>
          {mode === "scan" ? (
            <>
              <div className={styles.scan}>
                <span aria-hidden="true" className={styles.bars} />
                <Button onClick={() => camera.current?.click()}>
                  Scan barcode
                </Button>
                <Button variant="text" onClick={() => library.current?.click()}>
                  Choose a photo
                </Button>
                {[camera, library].map((ref, i) => (
                  <input
                    key={i === 0 ? "camera" : "file"}
                    ref={ref}
                    hidden
                    type="file"
                    accept="image/*"
                    capture={i === 0 ? "environment" : undefined}
                    onChange={(e) => {
                      const image = e.target.files?.[0];
                      if (image) read(image);
                      e.target.value = "";
                    }}
                  />
                ))}
              </div>
              {file && (
                <Button variant="text" onClick={() => read(file)}>
                  Scan this photo again
                </Button>
              )}
              {codes.length > 0 && (
                <div>
                  Choose a barcode{" "}
                  {codes.map((code) => (
                    <Button
                      key={code}
                      variant="text"
                      className="mr-4 underline"
                      onClick={() => find(code)}
                    >
                      {code}
                    </Button>
                  ))}
                </div>
              )}
              <form
                className="mt-5 flex items-end gap-2"
                onSubmit={(e) => {
                  e.preventDefault();
                  find(digits);
                }}
              >
                <label className="min-w-0 grow text-sm">
                  Or enter the barcode
                  <input
                    className={styles.input}
                    inputMode="numeric"
                    value={digits}
                    placeholder="12 or 13 digits"
                    maxLength={32}
                    onChange={(e) => {
                      reset();
                      setDigits(e.target.value);
                    }}
                  />
                </label>
                <Button
                  type="submit"
                  className="shrink-0 whitespace-nowrap"
                  disabled={busy}
                >
                  Look up
                </Button>
              </form>
            </>
          ) : (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                find(terms);
              }}
            >
              <p className="mb-4 text-sm text-muted">
                Try the catalog number on the spine, or an artist and album
                title.
              </p>
              <div className="grid gap-4 sm:grid-cols-2">
                {(["catalog", "artist", "title", "label", "year"] as const).map(
                  (name, i) => (
                    <label
                      className={`text-sm ${i === 0 ? "sm:col-span-2" : ""}`}
                      key={name}
                    >
                      {
                        [
                          "Catalog number",
                          "Artist",
                          "Album title",
                          "Label",
                          "Edition year",
                        ][i]
                      }
                      <input
                        className={styles.input}
                        maxLength={name === "year" ? 4 : 120}
                        pattern={name === "year" ? "[0-9]{4}" : undefined}
                        value={terms[name]}
                        onChange={(e) => {
                          reset();
                          setTerms({ ...terms, [name]: e.target.value });
                        }}
                      />
                    </label>
                  ),
                )}
              </div>
              <Button className="mt-5 w-full" type="submit" disabled={busy}>
                Search CDs
              </Button>
            </form>
          )}
          <p className="mt-4 text-xs text-muted">
            Only the barcode or search terms go to MusicBrainz. Your photo stays
            here until you choose to save it as artwork.
          </p>
        </>
      )}
      <div ref={results} className="scroll-mt-6">
        {search && (
          <Button variant="text" onClick={reset}>
            ← New search
          </Button>
        )}
        <Duplicates copies={copies} album={selected} />
        {busy && (
          <p className="py-4 text-focus" role="status">
            {status}
          </p>
        )}
        {failure && (
          <div className="mt-3 text-focus" role="alert">
            {failure}{" "}
            {retry && (
              <Button variant="text" className="underline" onClick={retry}>
                Retry
              </Button>
            )}
          </div>
        )}
        {search && !release && (
          <>
            <h2 className="mt-3 font-display text-4xl">
              {search.releases.length
                ? "Choose your edition"
                : "No matching CD"}
            </h2>
            {!search.releases.length && (
              <p className="my-3">
                Try another search or enter the album yourself.
              </p>
            )}
            {search.truncated && (
              <p className="my-3">
                Partial results. Narrow your search with a label or year.
              </p>
            )}
            {search.releases.length > 1 && (
              <details className="mt-4 border-y border-rule py-3">
                <summary className="cursor-pointer text-sm font-medium">
                  Match my copy
                  {matchPack || matchNumber
                    ? " · " +
                      [matchNumber, matchPack].filter(Boolean).join(" · ")
                    : ""}
                </summary>
                <div className="mt-3 grid gap-3 text-sm sm:grid-cols-2">
                  <label>
                    Catalog number
                    <input
                      className={styles.input}
                      value={matchNumber}
                      maxLength={120}
                      onChange={(e) => setMatchNumber(e.target.value)}
                    />
                  </label>
                  <label>
                    Packaging
                    <select
                      className={styles.input}
                      value={matchPack}
                      onChange={(e) => {
                        const next = e.target.value as typeof matchPack;
                        setMatchPack(next);
                        if (canChoosePackage)
                          setPackaging(next || album.packaging);
                      }}
                    >
                      <option value="">Not sure</option>
                      {packages.map((p) => (
                        <option key={p}>{p}</option>
                      ))}
                    </select>
                  </label>
                </div>
                <p role="status" className="mt-2 text-xs text-muted">
                  {best
                    ? "Closest match listed first."
                    : "No single match yet. Check the catalog number on the spine or disc."}
                </p>
              </details>
            )}
            {search.releases.length > 0 && (
              <p className="mt-3 text-xs text-muted">
                ✓ Available · – Missing or uncertain. Check the artwork against
                your copy.
              </p>
            )}
            {!search.truncated &&
              typeof query === "string" &&
              search.releases.length > 1 &&
              search.releases.length <= 10 && (
                <Button className="my-4" disabled={busy} onClick={compare}>
                  Compare shared details
                </Button>
              )}
            {ranked.map((r) => (
              <Edition
                key={r.id}
                release={r}
                counts={counts}
                match={best?.id === r.id ? best?.reasons : undefined}
                layout={matchPack}
                choose={() => choose(query, r)}
              />
            ))}
          </>
        )}
        {release && proposal && (
          <>
            {search && search.releases.length > 1 && (
              <Button
                variant="text"
                className="ml-5"
                onClick={() => {
                  controller.current?.abort();
                  setRelease(undefined);
                  setFailure("");
                  setRetry(undefined);
                  setStatus("");
                }}
              >
                All editions
              </Button>
            )}
            <p className="label mt-4 mb-3 text-focus">
              {release.id ? "MusicBrainz · CD" : "Shared across all editions"}
            </p>
            <h1 className="title wrap-anywhere">
              {release.title || "Various titles"}
            </h1>
            <p className="mb-4 text-xl">{release.artist}</p>
            <p>{description(release)}</p>
            <p className="my-2 text-sm text-muted">
              {[release.barcode, ...release.genres].filter(Boolean).join(" · ")}
            </p>
            {release.imprints.length > 1 ? (
              <label className="mt-4 block text-sm">
                Label and catalog number
                <select
                  className={styles.input}
                  value={imprint}
                  onChange={(e) => setImprint(Number(e.target.value))}
                >
                  {release.imprints.map((p, i) => (
                    <option key={p.label + p.catalogNumber} value={i}>
                      {[p.label, p.catalogNumber].filter(Boolean).join(" · ")}
                    </option>
                  ))}
                </select>
              </label>
            ) : (
              <p>{release.labels.join(" · ")}</p>
            )}
            {release.discs[0]?.tracks && (
              <details className="my-5 border-y border-rule py-4">
                <summary className="cursor-pointer">Check tracklist</summary>
                {release.discs.map((d, i) => (
                  // biome-ignore lint/suspicious/noArrayIndexKey: Disc positions identify this read-only tracklist.
                  <div key={i}>
                    <p className="label mt-4 mb-2">
                      Disc {i + 1} {d.name}
                    </p>
                    {d.tracks?.map((t, j) => (
                      <p
                        // biome-ignore lint/suspicious/noArrayIndexKey: Tracks cannot move within the read-only release.
                        key={j}
                        className="flex gap-3 py-1 text-sm"
                      >
                        <span>{j + 1}.</span>
                        <span className="grow">{t.title}</span>
                        {duration(t.seconds)}
                      </p>
                    ))}
                  </div>
                ))}
              </details>
            )}
            {!release.id && !release.discs.length && (
              <p className="my-4">
                Tracklists differ. Pick an edition to import tracks and browse
                its artwork.
              </p>
            )}
            {!busy && (
              <>
                {proposal.skipped.length > 0 && (
                  <p className="my-3 text-focus">
                    Left out · {proposal.skipped.join(", ")}
                  </p>
                )}
                <p className="my-4 text-sm text-muted">
                  Fills empty fields and tracklists. Keeps your edits.{" "}
                  {proposal.album.discs.length !== album.discs.length &&
                    "Updates the layout to " +
                      proposal.album.discs.length +
                      " discs."}
                </p>
                <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
                  {release.id && (
                    <div className="basis-full space-y-3 pb-2 text-sm">
                      {canChoosePackage && (
                        <label className="block">
                          Case or sleeve
                          <select
                            value={packaging}
                            className={styles.input}
                            onChange={(e) =>
                              setPackaging(
                                e.target.value as AlbumInput["packaging"],
                              )
                            }
                          >
                            {packages.map((name) => (
                              <option key={name}>{name}</option>
                            ))}
                          </select>
                        </label>
                      )}
                      <label className="flex items-center gap-2">
                        <input
                          type="checkbox"
                          className="size-5"
                          checked={auto}
                          onChange={(e) => setAuto(e.target.checked)}
                        />
                        Fill empty views with release artwork
                      </label>
                    </div>
                  )}
                  <Button
                    onClick={() =>
                      apply(
                        { ...proposal.album, packaging },
                        false,
                        Boolean(release.id && auto),
                        alternatives,
                      )
                    }
                  >
                    Use {release.id ? "these" : "shared"} details →
                  </Button>
                  {quick && proposal.album.artist && proposal.album.title && (
                    <Button
                      variant="text"
                      className="underline"
                      onClick={() =>
                        apply(
                          { ...proposal.album, packaging },
                          true,
                          Boolean(release.id && auto),
                          alternatives,
                        )
                      }
                    >
                      Save draft & scan next
                    </Button>
                  )}
                </div>
              </>
            )}
          </>
        )}
        <Button
          variant="text"
          className="mt-4 text-muted"
          onClick={() =>
            manual(
              mode === "scan"
                ? {
                    barcode: album.barcode || canonicalBarcode(digits) || "",
                  }
                : {
                    artist: album.artist || terms.artist.trim(),
                    title: album.title || terms.title.trim(),
                    label: album.label || terms.label.trim(),
                    catalogNumber: album.catalogNumber || terms.catalog.trim(),
                    editionYear: album.editionYear || terms.year.trim(),
                  },
            )
          }
        >
          Enter manually →
        </Button>
      </div>
    </div>
  );
}
