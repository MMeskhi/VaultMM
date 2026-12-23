import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { StatisticsLink } from "@/components/statistics-link";
import { listAlbums } from "@/db/catalog";
import { Collection } from "./collection";
import styles from "./collection.module.css";

export const metadata = { title: "Collection · VaultMM" };

function ShelfSkeleton() {
  return (
    <div role="status">
      <div className={styles.header}>
        <div className={styles.heading}>
          <h1>Collection</h1>
          <span className="label">Loading albums…</span>
        </div>
        <div className={styles.pendingTools} aria-hidden="true" />
      </div>
      <div className={styles.shelf} aria-hidden="true">
        <div className={styles.cabinet}>
          <div className={styles.row} inert>
            {[1, 2, 3].map((stack) => (
              <div className={styles.stack} key={stack}>
                {[1, 2, 3, 4, 5, 6, 7, 8, 9].map((slot) => (
                  <span
                    className={styles.slot}
                    key={slot}
                    data-jewel={(slot + stack) % 3 !== 0}
                  >
                    <span className={styles.binding} data-loading="">
                      <span className={styles.topFace} />
                      <span className={styles.print} />
                    </span>
                  </span>
                ))}
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

async function Albums() {
  await connection();
  const albums = await listAlbums();
  return albums.length ? (
    <Collection albums={albums} />
  ) : (
    <>
      <h1 className="title my-10">Collection</h1>
      <p className="text-muted">The first albums are being cataloged.</p>
    </>
  );
}

export default function CollectionPage() {
  return (
    <main className="@container">
      <div className="mx-auto max-w-page px-margin pt-3 pb-8">
        <nav
          className="flex items-center justify-between font-medium"
          aria-label="Collection"
        >
          <Link
            href="/"
            className="inline-flex min-h-11 items-center gap-2 font-medium hover:text-focus"
          >
            <span aria-hidden="true">←</span> VaultMM
          </Link>
          <StatisticsLink />
        </nav>
        <Suspense fallback={<ShelfSkeleton />}>
          <Albums />
        </Suspense>
      </div>
    </main>
  );
}
