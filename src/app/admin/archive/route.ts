import { z } from "zod";
import { createArchive } from "@/catalog/archive.mjs";
import { isOwner } from "../access";
import { processPhoto } from "../image";

const archive = createArchive();

export async function GET(request: Request) {
  if (!(await isOwner())) return new Response(null, { status: 403 });
  const params = new URL(request.url).searchParams;
  const id = params.get("release");
  const image = params.get("image");
  const thumb = params.has("thumb");
  if (
    !z.uuid().safeParse(id).success ||
    (image !== null && !/^\d{1,16}$/.test(image))
  )
    return new Response(null, { status: 400 });
  try {
    const asset = await archive(id, image, thumb ? "thumb" : "full");
    if (!asset) return new Response(null, { status: 404 });
    const headers = {
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    };
    if (!image)
      return new Response(asset.body, {
        headers: { ...headers, "Content-Type": "application/json" },
      });
    if (typeof asset.body === "string" || !asset.type)
      return new Response(null, { status: 502 });
    const data = new Uint8Array(asset.body);
    if (thumb)
      return new Response(data, {
        headers: { ...headers, "Content-Type": asset.type },
      });
    const resized = await processPhoto(
      new File([data], "scan", { type: asset.type }),
    );
    return new Response(new Uint8Array(resized), {
      headers: { ...headers, "Content-Type": "image/webp" },
    });
  } catch {
    return new Response(null, { status: 503 });
  }
}
