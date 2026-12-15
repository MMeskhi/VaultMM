import { and, eq, inArray, isNull, or } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { albumInput, slots } from "@/catalog/album";
import { database } from "@/db/catalog";
import { albums, photos } from "@/db/schema";
import { removePhoto } from "@/db/storage";
import { hosted, isOwner, sameOrigin } from "../access";
import { processPhoto } from "../image";

function fail(error: string, status = 400) {
  return Response.json({ error }, { status });
}

export async function POST(request: Request) {
  if (!sameOrigin(request) || !(await isOwner()))
    return fail("Sign in again before saving.", 403);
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
  const uploads: (
    | { role: string; image: Uint8Array }
    | { role: string; pending: string }
  )[] = [];
  for (const [role, file] of form) {
    if (typeof file === "string" && !role.startsWith("photo:")) continue;
    const slot = typeof file === "string" ? role.slice(6) : role;
    if (typeof file !== "string" && !file.size) continue;
    if (
      slot !== "Booklet" &&
      (!allowed.includes(slot) || uploads.some((photo) => photo.role === slot))
    )
      return fail("Invalid image slot.");
    if (uploads.length >= 40) return fail("Use up to 40 pictures at a time.");
    if (typeof file === "string") {
      if (!hosted || !z.uuid().safeParse(file).success)
        return fail("Invalid photo.");
      uploads.push({ role: slot, pending: file });
      continue;
    }
    if (hosted) return fail("Upload photos separately.");
    if (file.size > 12 * 1024 * 1024)
      return fail("Use up to 40 pictures, 12 MB each.");
    try {
      const image = await processPhoto(file);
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
    const removed = await tx
      .delete(photos)
      .where(
        and(
          eq(photos.albumId, albumId),
          or(inArray(photos.id, remove), inArray(photos.role, replacing)),
        ),
      )
      .returning({ key: photos.objectKey });
    const existing = await tx
      .select({ position: photos.position })
      .from(photos)
      .where(eq(photos.albumId, albumId));
    const last = Math.max(0, ...existing.map((p) => p.position));
    for (const [index, upload] of uploads.entries()) {
      if ("pending" in upload) {
        const attached = await tx
          .update(photos)
          .set({ albumId, role: upload.role, position: last + index + 1 })
          .where(and(eq(photos.id, upload.pending), isNull(photos.albumId)))
          .returning({ id: photos.id });
        if (!attached.length)
          throw new Error("Photo has already been used or expired.");
        continue;
      }
      await tx
        .insert(photos)
        .values({ ...upload, albumId, position: last + index + 1 });
    }
    return { albumId, removed };
  });
  if (!saved)
    return fail("This album has changed. Reload before editing.", 409);
  for (const { key } of saved.removed)
    if (key)
      await removePhoto(key).catch(() =>
        console.warn("Unused photo could not be removed", key),
      );
  revalidatePath("/admin");
  revalidatePath("/music");
  revalidatePath(`/music/${saved.albumId}`);
  return Response.json({ id: saved.albumId });
}
