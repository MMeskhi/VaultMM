import { and, asc, eq, inArray, isNotNull, isNull } from "drizzle-orm";
import type { database } from "./catalog";
import { albums, photos } from "./schema";

type Database = Awaited<ReturnType<typeof database>>;

export async function deleteAlbums(
  db: Database,
  copies: { id: string; updated: string }[],
) {
  const versions = new Map(copies.map(({ id, updated }) => [id, updated]));
  const ids = [...versions.keys()];
  if (!ids.length || ids.length !== copies.length) return false;
  return db.transaction(async (tx) => {
    // Lock in a consistent order. A changed or missing copy cancels the whole selection.
    const current = await tx
      .select({ id: albums.id, updated: albums.updated })
      .from(albums)
      .where(inArray(albums.id, ids))
      .orderBy(asc(albums.id))
      .for("update");
    if (
      current.length !== ids.length ||
      current.some((row) => versions.get(row.id) !== row.updated.toISOString())
    )
      return false;

    // Keep remote keys until R2 confirms removal. Local bytes cascade with the album.
    await tx
      .update(photos)
      .set({ albumId: null, role: "deleting", image: null })
      .where(and(inArray(photos.albumId, ids), isNotNull(photos.objectKey)));
    await tx.delete(albums).where(inArray(albums.id, ids));
    return true;
  });
}

const deleting = and(
  isNull(photos.albumId),
  eq(photos.role, "deleting"),
  isNotNull(photos.objectKey),
);

export async function pendingCleanup(db: Database) {
  return db.$count(photos, deleting);
}

export async function cleanDeletedPhotos(
  db: Database,
  remove: (key: string) => Promise<void>,
) {
  const batch = await db
    .select({ id: photos.id, key: photos.objectKey })
    .from(photos)
    .where(deleting)
    .orderBy(asc(photos.id))
    .limit(20);
  const done: string[] = [];
  for (let i = 0; i < batch.length; i += 4) {
    await Promise.all(
      batch.slice(i, i + 4).map(async ({ id, key }) => {
        if (!key) return;
        try {
          await remove(key);
          done.push(id);
        } catch {
          // Leave the key available for an owner retry.
        }
      }),
    );
  }
  if (done.length)
    await db.delete(photos).where(and(deleting, inArray(photos.id, done)));
  return {
    remaining: await pendingCleanup(db),
    failed: done.length !== batch.length,
  };
}
