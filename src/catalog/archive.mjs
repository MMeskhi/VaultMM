// Construct every URL from archive IDs. Never proxy a URL supplied by a phone.
export function createArchive(request = fetch) {
  const lists = new Map();

  async function download(path, limit) {
    const signal = AbortSignal.timeout(25000);
    let url = new URL(`https://coverartarchive.org/release/${path}`);
    for (let i = 0; i < 6; i++) {
      const response = await request(url, { redirect: "manual", signal });
      if ([301, 302, 303, 307, 308].includes(response.status)) {
        await response.body?.cancel();
        url = new URL(response.headers.get("location"), url);
        if (
          !/^(?:coverartarchive\.org|(?:[a-z0-9-]+\.)*archive\.org)$/.test(
            url.hostname,
          ) ||
          url.port ||
          url.username ||
          url.password ||
          !["http:", "https:"].includes(url.protocol)
        ) {
          throw new Error("Unexpected archive redirect");
        }
        url.protocol = "https:";
        continue;
      }
      if (!response.ok) {
        await response.body?.cancel();
        if (response.status === 404) return null;
        throw new Error("Archive unavailable");
      }
      const chunks = [];
      let size = 0;
      for await (const chunk of response.body) {
        size += chunk.length;
        if (size > limit) throw new Error("Image too large");
        chunks.push(chunk);
      }
      return {
        body: Buffer.concat(chunks),
        type: response.headers.get("content-type")?.split(";")[0],
      };
    }
    throw new Error("Archive redirect limit");
  }

  async function list(id) {
    if (!lists.has(id)) {
      if (lists.size >= 100) lists.delete(lists.keys().next().value);
      const data = download(id, 2_000_000)
        .then((file) => {
          if (!file) return [];
          return JSON.parse(file.body)
            .images.filter(
              (image) =>
                image.approved &&
                /^\d{1,16}$/.test(image.id) &&
                !(image.types?.length === 1 && image.types[0] === "Spine"),
            )
            .map((image) => ({
              id: String(image.id),
              types: image.types,
              comment: image.comment ?? "",
            }));
        })
        .catch((error) => {
          lists.delete(id);
          throw error;
        });
      lists.set(id, data);
    }
    return lists.get(id);
  }

  return async function archive(id, imageId, size) {
    const images = await list(id);
    if (!imageId)
      return { body: JSON.stringify(images), type: "application/json" };
    if (!images.some((img) => img.id === imageId)) return null;
    const suffix = size === "thumb" ? "-250" : "";
    const file = await download(
      `${id}/${imageId}${suffix}`,
      suffix ? 2_000_000 : 24_000_000,
    );
    if (file && !["image/jpeg", "image/png", "image/webp"].includes(file.type))
      return null;
    return file;
  };
}
