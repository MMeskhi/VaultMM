import { eq } from "drizzle-orm";
import { notFound } from "next/navigation";
import sharp from "sharp";
import { z } from "zod";
import { isOwner } from "@/app/admin/access";
import { database } from "@/db/catalog";
import { albums, photos } from "@/db/schema";
import { readPhoto } from "@/db/storage";

export async function GET(
  request: Request,
  { params }: RouteContext<"/artwork/[id]">,
) {
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) notFound();
  const db = await database();
  const [row] = await db
    .select({
      image: photos.image,
      objectKey: photos.objectKey,
      published: albums.published,
      role: photos.role,
    })
    .from(photos)
    .innerJoin(albums, eq(photos.albumId, albums.id))
    .where(eq(photos.id, id));
  if (!row) notFound();
  const visible =
    row.published && row.role !== "Spine" && row.role !== "Pocket";
  if (!visible) {
    if (!new URL(request.url).searchParams.has("preview")) notFound();
    if (!(await isOwner())) notFound();
  }
  // WebGL needs same-origin pixels. Keep signed redirects for the originals.
  const options = new URL(request.url).searchParams;
  if (options.has("texture") || options.has("thumb")) {
    const size = options.has("thumb") ? 192 : 1280;
    let bytes = row.image;
    if (row.objectKey) {
      const photo = await fetch(await readPhoto(row.objectKey), {
        redirect: "error",
        cache: "no-store",
        signal: request.signal,
      });
      if (!photo.ok) return new Response(null, { status: 502 });
      bytes = new Uint8Array(await photo.arrayBuffer());
    }
    if (!bytes) notFound();
    const texture = await sharp(bytes)
      .resize(size, size, { fit: "inside", withoutEnlargement: true })
      .webp({ quality: 88 })
      .toBuffer();
    return new Response(new Uint8Array(texture), {
      headers: {
        "Content-Type": "image/webp",
        "Cache-Control": visible ? "private, max-age=300" : "private, no-store",
      },
    });
  }
  if (row.objectKey)
    return new Response(null, {
      status: 307,
      headers: {
        Location: await readPhoto(row.objectKey),
        "Cache-Control": "private, no-store",
      },
    });
  if (!row.image) notFound();
  return new Response(new Uint8Array(row.image), {
    headers: {
      "Content-Type": "image/webp",
      "Cache-Control": "private, no-store",
    },
  });
}
