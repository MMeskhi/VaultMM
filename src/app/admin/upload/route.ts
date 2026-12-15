import { database } from "@/db/catalog";
import { photos } from "@/db/schema";
import { putPhoto, removePhoto } from "@/db/storage";
import { hosted, isOwner, sameOrigin } from "../access";
import { processPhoto } from "../image";

export async function POST(request: Request) {
  if (!hosted || !sameOrigin(request) || !(await isOwner()))
    return Response.json(
      { error: "Sign in again before uploading." },
      { status: 403 },
    );
  const file = (await request.formData()).get("photo");
  if (!(file instanceof File) || !file.size || file.size > 4_000_000)
    return Response.json({ error: "Choose a smaller image." }, { status: 400 });
  const image = await processPhoto(file).catch(() => null);
  if (!image)
    return Response.json(
      { error: "Choose a JPEG, PNG or WebP photo." },
      { status: 400 },
    );
  const id = crypto.randomUUID();
  const objectKey = `photos/${id}.webp`;
  const db = await database();
  try {
    await putPhoto(objectKey, image);
    try {
      await db
        .insert(photos)
        .values({ id, objectKey, role: "pending", position: 0 });
    } catch (error) {
      await removePhoto(objectKey);
      throw error;
    }
    return Response.json({ id });
  } catch {
    return Response.json(
      { error: "Couldn’t store the photo. Check storage settings." },
      { status: 502 },
    );
  }
}
