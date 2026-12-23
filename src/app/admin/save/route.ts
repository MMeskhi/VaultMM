import { and, eq, inArray, isNull, or, sql } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { albumInput } from "@/catalog/album";
import { bookletPositions } from "@/catalog/booklet";
import { slots } from "@/catalog/packaging";
import { database } from "@/db/connection";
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
  const ignored = z
    .array(z.string().max(64))
    .max(500)
    .safeParse(form.getAll("dismissed"));
  if (!ignored.success) return fail("Invalid artwork preferences.");
  const allowed = slots(
    details.packaging,
    details.discs.length,
    details.layout,
  );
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
  const sources = z
    .array(
      z
        .object({
          release: z.uuid(),
          image: z.string().regex(/^\d{1,16}$/),
        })
        .nullable(),
    )
    .safeParse(
      form.getAll("source").map((value) => {
        try {
          return JSON.parse(String(value));
        } catch {
          return false;
        }
      }),
    );
  if (
    !sources.success ||
    (sources.data.length && sources.data.length !== uploads.length)
  )
    return fail("Check the image sources.");
  if (
    published &&
    sources.data.some(Boolean) &&
    form.get("artworkPermission") !== "yes"
  )
    return fail("Confirm permission to publish the imported artwork.");
  const updated = new Date(String(form.get("updated")));
  if (id && !Number.isFinite(updated.getTime()))
    return fail("Missing edit timestamp.");
  const db = await database();
  // The update below checks the same version atomically before replacing it.
  const [prior] =
    typeof id === "string" && id
      ? await db
          .select({ personal: albums.personal, published: albums.published })
          .from(albums)
          .where(eq(albums.id, id))
      : [];
  if (published && !prior?.published && form.get("intent") !== "publish")
    return fail("Confirm publishing this album.");
  const artworkSources = { ...prior?.personal.artworkSources };
  const values = {
    artist,
    title,
    published,
    personal: {
      addedAt: id ? prior?.personal.addedAt : new Date().toISOString(),
      price,
      shop,
      notes,
      acquired,
      condition,
      dismissedArtwork: ignored.data,
    },
    details,
    updated: new Date(),
  };
  const savePersonal = { ...values.personal, artworkSources };
  const replacing = uploads
    .map((u) => u.role)
    .filter((role) => role !== "Booklet");
  if (
    published &&
    !prior?.published &&
    Object.keys(artworkSources).length &&
    form.get("artworkPermission") !== "yes"
  ) {
    const existing = await db
      .select({ id: photos.id, role: photos.role })
      .from(photos)
      .where(eq(photos.albumId, String(id)));
    if (
      existing.some(
        (p) =>
          p.role !== "Spine" &&
          p.role !== "Pocket" &&
          artworkSources[p.id] &&
          !remove.includes(p.id) &&
          !replacing.includes(p.role),
      )
    )
      return fail("Confirm permission to publish the imported artwork.");
  }
  const order = z
    .array(z.union([z.uuid(), z.string().regex(/^new:\d{1,2}$/)]))
    .safeParse(form.getAll("page"));
  if (!order.success) return fail("Invalid booklet order.");
  const invalidOrder = new Error(
    "Booklet pages changed. Reload and check the page order.",
  );
  const saved = await db
    .transaction(async (tx) => {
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
      // Exchange the role names atomically before applying any replacements.
      // Artwork source IDs, permissions and the original files stay intact.
      if (form.get("swapSides") === "yes" && id) {
        await tx
          .update(photos)
          .set({
            role: sql`case when ${photos.role} = 'Inside left' then 'Inside right' else 'Inside left' end`,
          })
          .where(
            and(
              eq(photos.albumId, albumId),
              inArray(photos.role, ["Inside left", "Inside right"]),
            ),
          );
      }
      const removed = await tx
        .delete(photos)
        .where(
          and(
            eq(photos.albumId, albumId),
            or(inArray(photos.id, remove), inArray(photos.role, replacing)),
          ),
        )
        .returning({ id: photos.id, key: photos.objectKey });
      for (const photo of removed) delete artworkSources[photo.id];
      const existing = await tx
        .select({ id: photos.id, role: photos.role, position: photos.position })
        .from(photos)
        .where(eq(photos.albumId, albumId));
      const last = Math.max(0, ...existing.map((p) => p.position));
      const positions = order.data.length
        ? bookletPositions(order.data, existing, uploads, last)
        : undefined;
      if (positions === null) throw invalidOrder;
      if (positions) {
        const changed = existing.filter(
          (p) => positions.has(p.id) && positions.get(p.id) !== p.position,
        );
        if (changed.length) {
          const cases = changed.map(
            (p) => sql`when ${p.id}::uuid then ${positions.get(p.id)}::integer`,
          );
          await tx
            .update(photos)
            .set({
              position: sql`case ${photos.id} ${sql.join(cases, sql.raw(" "))} else ${photos.position} end`,
            })
            .where(
              and(eq(photos.albumId, albumId), eq(photos.role, "Booklet")),
            );
        }
      }
      for (const [index, upload] of uploads.entries()) {
        const position = positions?.get(`new:${index}`) ?? last + index + 1;
        const source = sources.data[index];
        if ("pending" in upload) {
          const attached = await tx
            .update(photos)
            .set({ albumId, role: upload.role, position })
            .where(
              and(
                eq(photos.id, upload.pending),
                eq(photos.role, "pending"),
                isNull(photos.albumId),
              ),
            )
            .returning({ id: photos.id });
          if (!attached.length)
            throw new Error("Photo has already been used or expired.");
          if (source) artworkSources[attached[0].id] = source;
          continue;
        }
        const [created] = await tx
          .insert(photos)
          .values({ ...upload, albumId, position })
          .returning({ id: photos.id });
        if (source) artworkSources[created.id] = source;
      }
      if (Object.keys(artworkSources).length)
        await tx
          .update(albums)
          .set({ personal: savePersonal })
          .where(eq(albums.id, albumId));
      return { albumId, removed };
    })
    .catch((error) => {
      if (error === invalidOrder) return null;
      throw error;
    });
  if (saved === null) return fail(invalidOrder.message, 409);
  if (!saved)
    return fail("This album has changed. Reload before editing.", 409);
  for (const { key } of saved.removed)
    if (key)
      await removePhoto(key).catch(() =>
        console.warn("Unused photo could not be removed", key),
      );
  revalidatePath("/admin");
  revalidatePath("/collection");
  revalidatePath(`/collection/${saved.albumId}`);
  return Response.json({ id: saved.albumId });
}
