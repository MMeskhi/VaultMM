import { Readable } from "node:stream";
import { and, inArray, isNull, like, lt } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import sharp from "sharp";
import { z } from "zod";
import { catalog, csv } from "@/catalog/backup";
import { archive, digest, restore, snapshot } from "@/db/backup";
import { database } from "@/db/connection";
import { cleanDeletedPhotos } from "@/db/delete-albums";
import { albums, photos } from "@/db/schema";
import { putPhoto, readPhoto, removePhoto } from "@/db/storage";
import { hosted, isOwner, sameOrigin } from "../../access";

const fail = (error: string, status = 400) =>
  Response.json({ error }, { status });
export async function GET(request: Request) {
  if (!(await isOwner())) return fail("Sign in to export.", 403);
  const format = new URL(request.url).searchParams.get("format");
  if (format !== "csv" && format !== "json" && format !== "zip")
    return fail("Unknown format.");
  const db = await database();
  const data = await snapshot(db);
  const headers = {
    "Cache-Control": "private, no-store",
    "X-Content-Type-Options": "nosniff",
    "Content-Disposition": `attachment; filename="VaultMM-${data.exported.slice(0, 10)}.${format}"`,
    "Content-Type":
      format === "csv" ? "text/csv; charset=utf-8" : `application/${format}`,
  };
  if (format !== "zip")
    return new Response(
      format === "csv" ? csv(data) : JSON.stringify(data, null, 2),
      { headers },
    );
  const chunks = archive(db, data, async (key) => {
    const res = await fetch(await readPhoto(key), {
      cache: "no-store",
      redirect: "error",
      signal: request.signal,
    });
    if (!res.ok) throw new Error("Photo unavailable.");
    return new Uint8Array(await res.arrayBuffer());
  });
  return new Response(
    Readable.toWeb(
      Readable.from(chunks, { objectMode: false }),
    ) as ReadableStream<Uint8Array>,
    { headers },
  );
}

const commit = z.strictObject({
  data: catalog,
  staged: z.array(
    z.strictObject({ id: z.uuid(), hash: z.string().regex(/^[0-9a-f]{64}$/) }),
  ),
});
export async function POST(request: Request) {
  if (!sameOrigin(request) || !(await isOwner()))
    return fail("Sign in to restore.", 403);
  const db = await database();
  const action = new URL(request.url).searchParams.get("action");
  if (action === "discard") {
    const ids = z
      .array(z.uuid())
      .max(10000)
      .safeParse(await request.json().catch(() => null));
    if (!ids.success) return fail("Invalid uploads.");
    const where = and(
      isNull(photos.albumId),
      like(photos.role, "restore:%"),
      ids.data.length
        ? inArray(photos.id, ids.data)
        : lt(photos.created, new Date(Date.now() - 86400000)),
    );
    if (hosted) {
      await db.update(photos).set({ role: "deleting" }).where(where);
      await cleanDeletedPhotos(db, removePhoto);
    } else await db.delete(photos).where(where);
    return Response.json({ discarded: true });
  }
  if (await db.$count(albums))
    return fail("Restore requires an empty catalog.", 409);
  if (action === "photo") {
    if (Number(request.headers.get("content-length")) > 12000000)
      return fail("Photo too large.");
    const image = new Uint8Array(await request.arrayBuffer());
    if (image.length > 12000000) return fail("Photo too large.");
    const info = await sharp(image, { limitInputPixels: 50000000 })
      .metadata()
      .catch(() => null);
    if (info?.format !== "webp") return fail("Invalid WebP image.");
    const hash = digest(image),
      id = crypto.randomUUID();
    const objectKey = hosted ? `photos/${id}.webp` : null;
    if (objectKey) await putPhoto(objectKey, image);
    try {
      await db.insert(photos).values({
        id,
        role: `restore:${hash}`,
        position: 0,
        objectKey,
        image: hosted ? null : image,
      });
    } catch (error) {
      if (objectKey) await removePhoto(objectKey);
      throw error;
    }
    return Response.json({ id, hash });
  }
  if (action !== "restore") return fail("Unknown action.");
  const parsed = commit.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return fail("Invalid catalog.");
  const { data, staged } = parsed.data;
  const saved = await restore(db, data, staged).catch(() => false);
  if (!saved)
    return fail(
      "Restore could not finish. Check the backup and confirm the catalog is empty.",
      409,
    );
  revalidatePath("/admin");
  revalidatePath("/admin/backup");
  revalidatePath("/collection");
  return Response.json({ restored: true });
}
