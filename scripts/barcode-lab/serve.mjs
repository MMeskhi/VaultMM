import { createArchive } from "../../src/catalog/archive.mjs";

export function labHandler({
  local,
  authority,
  path,
  html,
  lookup,
  archive = createArchive(),
}) {
  const known = new Set();
  return async (req, res) => {
    res.setHeader("Cache-Control", "no-store");
    res.setHeader("Referrer-Policy", "no-referrer");
    res.setHeader("X-Frame-Options", "DENY");
    res.setHeader("X-Content-Type-Options", "nosniff");
    if (
      !local.check(req.socket.remoteAddress) ||
      req.headers.host !== authority
    ) {
      return res.writeHead(404).end();
    }
    if (req.url === path && ["GET", "HEAD"].includes(req.method)) {
      return res
        .writeHead(200, { "Content-Type": "text/html; charset=utf-8" })
        .end(html);
    }
    if (req.method !== "GET" || !req.url.startsWith(`${path}/`)) {
      return res.writeHead(404).end();
    }
    const [route, query] = req.url.slice(path.length + 1).split("?");
    const art = /^art\/([a-f0-9-]{36})(?:\/(\d{1,16})\/(thumb|full))?$/.exec(
      route,
    );
    const barcode = /^lookup\/(\d{12,13})(?:\/([a-f0-9-]{36}))?$/.exec(route);
    const search = /^search(?:\/([a-f0-9-]{36}))?$/.exec(route);
    try {
      if (art && known.has(art[1])) {
        const file = await archive(art[1], art[2], art[3]);
        if (!file) return res.writeHead(404).end();
        if (art[2]) res.setHeader("Cache-Control", "private, max-age=1800");
        return res.writeHead(200, { "Content-Type": file.type }).end(file.body);
      }
      if ((!barcode && !search) || req.headers["x-vaultmm"] !== "barcode") {
        return res.writeHead(404).end();
      }
      const data = barcode
        ? await lookup(barcode[1], barcode[2])
        : await lookup(
            Object.fromEntries(new URLSearchParams(query)),
            search[1],
          );
      if (!data) return res.writeHead(400).end();
      for (const release of data.releases ?? []) {
        if (known.size >= 500) known.delete(known.values().next().value);
        known.add(release.id);
      }
      res
        .writeHead(200, { "Content-Type": "application/json" })
        .end(JSON.stringify(data));
    } catch {
      res.writeHead(503).end();
    }
  };
}
