import { and, eq, inArray, or } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import sharp from "sharp";
import { z } from "zod";
import { albumInput, slots } from "@/catalog/album";
import { database } from "@/db/catalog";
import { albums, photos } from "@/db/schema";
import { requireLocalAdmin } from "../access";

function fail(error: string, status = 400) {
  return Response.json({ error }, { status });
}

export async function POST(request: Request) {
  const host = await requireLocalAdmin();
  if (request.headers.get("origin") !== `http://${host}`)
    return fail("Local requests only.", 403);
  if (Number(request.headers.get("content-length")) > 40 * 1024 * 1024)
    return fail("Save up to 40 MB at a time.", 413);
  const form = await request.formData();
  const id = form.get("id");
  if (id && !z.uuid().safeParse(id).success) return fail("Invalid album.");
  let input: z.infer<typeof albumInput>;
  try {
    input = albumInput.parse(JSON.parse(String(form.get("album"))));
  } catch (e) {
    if (e instanceof z.ZodError)
      return fail(
        `Check ${e.issues[0].path.join(" / ")}. Use minutes:seconds for durations and four digits for years.`,
      );
    return fail("Invalid album data.");
  }
  const {
    artist,
    title,
    published,
    price,
    shop,
    notes,
    acquired,
    condition,
    ...details
  } = input;
  const values = {
    artist,
    title,
    published,
    personal: { price, shop, notes, acquired, condition },
    details,
    updated: new Date(),
  };
  const allowed = slots(details.packaging, details.discs.length);
  const uploads: { role: string; image: Uint8Array }[] = [];
  for (const [role, file] of form) {
    if (typeof file === "string" || !file.size) continue;
    if (
      role !== "Booklet" &&
      (!allowed.includes(role) || uploads.some((photo) => photo.role === role))
    )
      return fail("Invalid image slot.");
    if (file.size > 12 * 1024 * 1024 || uploads.length >= 40)
      return fail("Use up to 40 pictures, 12 MB each.");
    try {
      const photo = sharp(await file.arrayBuffer(), {
        limitInputPixels: 50000000,
      });
      if (!["jpeg", "png", "webp"].includes((await photo.metadata()).format))
        return fail("Choose JPEG, PNG or WebP files.");
      const image = await photo
        .rotate()
        .resize({
          width: 2400,
          height: 2400,
          fit: "inside",
          withoutEnlargement: true,
        })
        .webp({ quality: 90 })
        .toBuffer();
      uploads.push({ role, image });
    } catch {
      return fail(
        `Cannot read the ${role} photo. Choose a JPEG, PNG or WebP image under 50 megapixels.`,
      );
    }
  }
  const removal = z.array(z.uuid()).safeParse(form.getAll("remove"));
  if (!removal.success) return fail("Invalid image selection.");
  const remove = removal.data;
  const updated = new Date(String(form.get("updated")));
  if (id && !Number.isFinite(updated.getTime()))
    return fail("Missing edit timestamp.");
  const db = await database();
  const saved = await db.transaction(async (tx) => {
    const result =
      typeof id === "string" && id
        ? await tx
            .update(albums)
            .set(values)
            .where(and(eq(albums.id, id), eq(albums.updated, updated)))
            .returning({ id: albums.id })
        : await tx.insert(albums).values(values).returning({ id: albums.id });
    if (!result[0]) return;
    const albumId = result[0].id;
    const replacing = uploads
      .map((u) => u.role)
      .filter((role) => role !== "Booklet");
    await tx
      .delete(photos)
      .where(
        and(
          eq(photos.albumId, albumId),
          or(inArray(photos.id, remove), inArray(photos.role, replacing)),
        ),
      );
    const existing = await tx
      .select({ position: photos.position })
      .from(photos)
      .where(eq(photos.albumId, albumId));
    const last = Math.max(0, ...existing.map((p) => p.position));
    for (const [index, upload] of uploads.entries()) {
      await tx
        .insert(photos)
        .values({ ...upload, albumId, position: last + index + 1 });
    }
    return albumId;
  });
  if (!saved)
    return fail("This album has changed. Reload before editing.", 409);
  revalidatePath("/admin");
  revalidatePath("/music");
  revalidatePath(`/music/${saved}`);
  return Response.json({ id: saved });
}
