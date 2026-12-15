import { eq } from "drizzle-orm";
import { notFound } from "next/navigation";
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
    })
    .from(photos)
    .innerJoin(albums, eq(photos.albumId, albums.id))
    .where(eq(photos.id, id));
  if (!row) notFound();
  if (!row.published) {
    if (!new URL(request.url).searchParams.has("preview")) notFound();
    if (!(await isOwner())) notFound();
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
