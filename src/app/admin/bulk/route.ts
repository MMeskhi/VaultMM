import { revalidatePath } from "next/cache";
import { z } from "zod";
import { albumInput } from "@/catalog/album";
import { database } from "@/db/connection";
import { editAlbums } from "@/db/delete-albums";
import { isOwner, sameOrigin } from "../access";

const input = z.strictObject({
  copies: z
    .array(z.strictObject({ id: z.uuid(), updated: z.iso.datetime() }))
    .min(1)
    .max(50),
  field: z.enum(["label", "genres", "country"]),
  value: albumInput.shape.label.min(1),
});

export async function POST(request: Request) {
  if (!sameOrigin(request) || !(await isOwner()))
    return Response.json(
      { error: "Sign in again to edit albums." },
      { status: 403 },
    );
  const parsed = input.safeParse(await request.json().catch(() => null));
  if (!parsed.success)
    return Response.json(
      { error: "Check the selection and new value." },
      { status: 400 },
    );
  const { copies, field, value } = parsed.data;
  if (!(await editAlbums(await database(), copies, field, value)))
    return Response.json(
      {
        error: "A copy changed. Reload the catalog and review your selection.",
      },
      { status: 409 },
    );
  revalidatePath("/admin");
  revalidatePath("/collection");
  for (const copy of copies) revalidatePath(`/collection/${copy.id}`);
  return Response.json({ edited: true });
}
