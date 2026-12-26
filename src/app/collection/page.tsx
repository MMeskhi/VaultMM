import { connection } from "next/server";
import { Suspense } from "react";
import { casesPerStack } from "@/catalog/shelf";
import { ArchiveHeader, Colophon } from "@/components/archive-header";
import { listAlbums } from "@/db/catalog";
import { Collection } from "./collection";
import styles from "./collection.module.css";

export const metadata = { title: "Collection · VaultMM" };

function ShelfSkeleton() {
  return (
    <div role="status">
      <div className={styles.header}>
        <div className={styles.heading}>
          <span className="label">Loading albums…</span>
        </div>
        <div className={styles.pendingTools} aria-hidden="true" />
      </div>
      <div className={styles.shelf} aria-hidden="true">
        <div className={styles.cabinet}>
          <div className={styles.row} inert>
            {[1, 2, 3].map((stack) => (
              <div className={styles.stack} key={stack}>
                {Array.from({ length: casesPerStack }, (_, i) => i + 1).map(
                  (slot) => (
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
                  ),
                )}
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
    <p
      data-collection-view="Empty"
      className="mt-6 bg-secondary border-l-4 border-primary px-6 py-12"
    >
      The first albums are being cataloged.
    </p>
  );
}

export default function CollectionPage() {
  return (
    <main className="@container" data-catalog="">
      <div className="mx-auto max-w-page px-margin">
        <ArchiveHeader page="collection" />
        <header className="print-band">
          <p className="folio mb-5">
            <b>Vol. 01</b> Compact discs
          </p>
          <h1>Collection</h1>
        </header>
        <Suspense fallback={<ShelfSkeleton />}>
          <Albums />
        </Suspense>
        <div className="mt-12">
          <Colophon index="VMM-CD-001" />
        </div>
      </div>
    </main>
  );
}
