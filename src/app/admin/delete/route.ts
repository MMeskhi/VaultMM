import { revalidatePath } from "next/cache";
import { z } from "zod";
import { database } from "@/db/connection";
import { cleanDeletedPhotos, deleteAlbums } from "@/db/delete-albums";
import { removePhoto } from "@/db/storage";
import { hosted, isOwner, sameOrigin } from "../access";

const input = z.discriminatedUnion("action", [
  z.strictObject({ action: z.literal("cleanup") }),
  z.strictObject({
    action: z.literal("delete"),
    copies: z
      .array(z.strictObject({ id: z.uuid(), updated: z.iso.datetime() }))
      .min(1)
      .max(50),
  }),
]);

export async function POST(request: Request) {
  if (!sameOrigin(request) || !(await isOwner()))
    return Response.json(
      { error: "Sign in again to manage albums." },
      { status: 403 },
    );
  const parsed = input.safeParse(await request.json().catch(() => null));
  if (!parsed.success)
    return Response.json(
      { error: "Check your selection and try again." },
      { status: 400 },
    );

  const db = await database();
  if (parsed.data.action === "cleanup") {
    return Response.json(await cleanDeletedPhotos(db, removePhoto));
  }

  const { copies } = parsed.data;
  if (!(await deleteAlbums(db, copies)))
    return Response.json(
      {
        error: "The selection changed. Reload the catalog and review it again.",
      },
      { status: 409 },
    );

  revalidatePath("/admin");
  revalidatePath("/collection");
  for (const { id } of copies) revalidatePath(`/collection/${id}`);
  // Deletion has committed. A storage outage must never report the albums as unsaved.
  const cleanup = hosted
    ? await cleanDeletedPhotos(db, removePhoto).catch(() => ({
        remaining: null,
        failed: true,
      }))
    : { remaining: 0, failed: false };
  return Response.json({ deleted: true, ...cleanup });
}
