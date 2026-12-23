import { database } from "@/db/connection";
import { photos } from "@/db/schema";
import { putPhoto, removePhoto, StorageError } from "@/db/storage";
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
  } catch (error) {
    const message =
      error instanceof StorageError
        ? error.message
        : "Couldn’t reach R2. Check the storage connection.";
    console.error("Photo upload", id, message);
    return Response.json({ error: message }, { status: 502 });
  }
  try {
    await db
      .insert(photos)
      .values({ id, objectKey, role: "pending", position: 0 });
    return Response.json({ id });
  } catch (error) {
    const cause = error instanceof Error ? error.cause : null;
    console.error(
      "Photo record failed",
      id,
      cause && typeof cause === "object" && "code" in cause
        ? cause.code
        : "unknown",
    );
    await removePhoto(objectKey).catch(() =>
      console.error("Photo cleanup failed", id),
    );
    return Response.json(
      {
        error:
          "R2 accepted the photo but Neon couldn’t save its record. Check the database migrations.",
      },
      { status: 502 },
    );
  }
}
