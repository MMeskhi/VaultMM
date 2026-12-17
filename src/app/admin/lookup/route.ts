import { z } from "zod";
import { createMusicBrainz } from "@/catalog/musicbrainz.mjs";
import { isOwner, sameOrigin } from "../access";

const lookup = createMusicBrainz();
const term = z.string().trim().max(120).optional();
const query = z.object({
  input: z.union([
    z.string().max(32),
    z.object({
      artist: term,
      title: term,
      catalog: term,
      label: term,
      year: term,
    }),
  ]),
  releaseId: z.uuid().optional(),
});

export async function POST(request: Request) {
  if (!sameOrigin(request) || !(await isOwner()))
    return new Response(null, { status: 403 });
  const parsed = query.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return new Response(null, { status: 400 });
  try {
    const result = await lookup(parsed.data.input, parsed.data.releaseId);
    return result ? Response.json(result) : new Response(null, { status: 400 });
  } catch {
    return new Response(null, { status: 503 });
  }
}
