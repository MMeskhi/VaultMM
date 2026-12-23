import Image from "next/image";
import Link from "next/link";
import { connection } from "next/server";
import { isOwner } from "@/app/admin/access";
import type { Group } from "@/catalog/groups";
import { collectionStatistics } from "@/db/catalog";
import styles from "./statistics.module.css";

export const metadata = { title: "Collection statistics · VaultMM" };

type Stats = Awaited<ReturnType<typeof collectionStatistics>>;
const number = new Intl.NumberFormat("en-US");
const amount = new Intl.NumberFormat("en-US", {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

function Cover({ id }: { id: string }) {
  return (
    <Image
      alt=""
      unoptimized
      width={160}
      height={160}
      className="size-full object-cover"
      src={`/artwork/${id}?thumb`}
    />
  );
}

function Figures({ stats, owner }: { stats: Stats; owner: boolean }) {
  const priced = stats.spending.reduce((total, item) => total + item.count, 0);
  return (
    <dl className={styles.figures}>
      <div>
        <dt className="label">Albums</dt>
        <dd>{number.format(stats.albums)}</dd>
      </div>
      <div>
        <dt className="label">Artists</dt>
        <dd>{number.format(stats.artists.length)}</dd>
      </div>
      <div>
        <dt className="label">Total spent</dt>
        <dd>
          {priced
            ? stats.spending.map(({ currency, cents, count }) => (
                <div key={currency}>
                  {amount.format(cents / 100)}{" "}
                  <span className="label">{currency || "Unmarked"}</span>
                  {owner && (
                    <p className="text-sm tracking-normal font-sans text-muted mb-2">
                      Owner only · Average {amount.format(cents / count / 100)}{" "}
                      {currency}
                    </p>
                  )}
                </div>
              ))
            : "—"}
          <p className="text-sm tracking-normal font-sans text-muted">
            {priced
              ? `Prices included for ${priced} of ${stats.albums} albums`
              : "No usable prices recorded"}
          </p>
        </dd>
      </div>
    </dl>
  );
}

function Distribution({
  title,
  group,
  rows,
}: {
  title: string;
  group: Group;
  rows: Stats["genres"];
}) {
  const max = rows.reduce((n, row) => Math.max(n, row.count), 1);
  const limit = group === "decade" ? rows.length : 5;
  function entries(items: typeof rows) {
    return items.map(({ name, count }) => (
      <Link
        key={name}
        prefetch={false}
        className={styles.row}
        href={`/collection?${group}=${encodeURIComponent(name)}`}
      >
        <span className="wrap-anywhere">{name}</span>
        <span className={styles.track} aria-hidden="true">
          <span style={{ width: `${(100 * count) / max}%` }} />
        </span>
        <span className="font-mono text-right">{count}</span>
        <span className="sr-only">{count === 1 ? "album" : "albums"}</span>
        <span aria-hidden="true">↗</span>
      </Link>
    ));
  }
  return (
    <section>
      <h2>{title}</h2>
      {rows.length ? (
        entries(rows.slice(0, limit))
      ) : (
        <p className="text-muted">
          No {group === "decade" ? "release years" : "genres"} recorded yet.
        </p>
      )}
      {rows.length > limit && (
        <details>
          <summary className="cursor-pointer py-3 text-sm font-medium hover:text-focus">
            More {group}s ({rows.length - limit})
          </summary>
          {entries(rows.slice(limit))}
        </details>
      )}
    </section>
  );
}

function Growth({ rows }: { rows: Stats["growth"] }) {
  const total = rows.at(-1)?.count;
  return (
    <section>
      <h2>Collection growth</h2>
      {total ? (
        <>
          <div className={styles.chart}>
            {rows.map(({ name, count, added }) => (
              <div key={name}>
                <span className="font-mono">{count}</span>
                <div
                  className={styles.bar}
                  style={{ height: `${(count / total) * 65}%` }}
                >
                  <span style={{ height: `${(added / count) * 100}%` }} />
                </div>
                <span className="label">{name}</span>
                <span className="sr-only">{added} acquired</span>
              </div>
            ))}
          </div>
          <p className="mt-4 text-sm text-muted">
            <span className="mr-2 inline-block size-2.5 bg-signal" />
            New that year · Running total for albums with acquisition dates
          </p>
        </>
      ) : (
        <p className="text-muted">No acquisition dates recorded yet.</p>
      )}
    </section>
  );
}

function Albums({
  title,
  rows,
  rated = false,
}: {
  title: string;
  rows: Stats["recent"];
  rated?: boolean;
}) {
  return (
    <section>
      <h2>{title}</h2>
      {rows.length ? (
        rows.map((copy) => (
          <Link
            key={copy.id}
            href={`/collection/${copy.id}`}
            prefetch={false}
            className="flex items-center gap-4 border-b border-rule/60 py-3 hover:text-focus"
          >
            <span className="grid size-14 shrink-0 place-items-center bg-ink/5">
              {copy.cover ? (
                <Cover id={copy.cover} />
              ) : (
                <span className="size-10 rounded-full border border-rule bg-paper" />
              )}
            </span>
            <div className="flex-1 min-w-0 wrap-anywhere">
              <p className="font-medium">{copy.title}</p>
              <p className="text-sm text-muted">{copy.artist}</p>
            </div>
            {rated && <span className="font-mono">{copy.rating} / 5</span>}
            <span aria-hidden="true">↗</span>
          </Link>
        ))
      ) : (
        <p className="text-muted">
          {rated ? "No ratings yet." : "No acquisition dates recorded yet."}
        </p>
      )}
    </section>
  );
}

export default async function Statistics() {
  await connection();
  const [stats, owner] = await Promise.all([collectionStatistics(), isOwner()]);
  return (
    <main className="mx-auto max-w-page px-margin pt-3 pb-16">
      <Link
        href="/collection"
        className="inline-flex min-h-11 items-center gap-2 font-medium hover:text-focus"
      >
        <span aria-hidden="true">←</span> Collection
      </Link>
      <header className={styles.masthead}>
        <div>
          <p className="label flex items-center gap-3 mb-5">
            <span className="h-0.5 w-8 bg-signal" />
            Vol. 01 / Collection
          </p>
          <h1>
            Statistics<span className="text-signal">.</span>
          </h1>
        </div>
        <div className={styles.covers} aria-hidden="true">
          {stats.covers.map((id) => (
            <span key={id}>
              <Cover id={id} />
            </span>
          ))}
        </div>
      </header>
      {stats.albums ? (
        <>
          <Figures stats={stats} owner={owner} />
          <div className={styles.spread}>
            <Distribution
              title="Most collected artists"
              group="artist"
              rows={stats.artists}
            />
            <Distribution title="Genres" group="genre" rows={stats.genres} />
            <Distribution
              title="Release decades"
              group="decade"
              rows={stats.decades}
            />
            <Growth rows={stats.growth} />
            <Albums title="Highest rated" rows={stats.highest} rated />
            <Albums title="Recently acquired" rows={stats.recent} />
          </div>
        </>
      ) : (
        <p className="border-t border-ink py-8">
          Statistics will appear when the first album is published.
        </p>
      )}
    </main>
  );
}
