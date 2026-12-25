import { eq } from "drizzle-orm";
import { notFound } from "next/navigation";
import sharp from "sharp";
import { z } from "zod";
import { isOwner } from "@/app/admin/access";
import { database } from "@/db/connection";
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
  const options = new URL(request.url).searchParams;
  const split = options.has("split") && row.role === "Booklet";
  if (!visible || split) {
    if (!options.has("preview")) notFound();
    if (!(await isOwner())) notFound();
  }
  // Both WebGL and the owner's split canvas need same-origin pixels.
  // Grid covers rarely exceed 256 CSS pixels. Reserve the full texture for 3D.
  const size = options.has("thumb")
    ? 192
    : options.has("cover")
      ? 512
      : options.has("texture")
        ? 1280
        : 0;
  if (split || size) {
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
    if (split)
      return new Response(new Uint8Array(bytes), {
        headers: {
          "Content-Type": "image/webp",
          "Cache-Control": "private, no-store",
        },
      });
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
