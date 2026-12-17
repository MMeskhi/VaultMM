import { setTimeout as wait } from "node:timers/promises";
import { canonicalBarcode } from "./barcode.mjs";

const userAgent = "VaultMM/0.1 (personal CD archive)";
const unique = (values) => [...new Set(values.filter(Boolean))];
const isCD = (release) =>
  release.media?.length > 0 &&
  release.media.every(({ format }) => ["CD", "CD-R"].includes(format));

const fields = {
  catalog: "catno",
  artist: "artist",
  title: "release",
  label: "label",
  year: "date",
};

// Phrase queries keep punctuation, spaces and operator words inside one field.
export function releaseQuery(input) {
  if (!input || typeof input !== "object") return null;
  const terms = [];
  for (const [key, field] of Object.entries(fields)) {
    const value = input[key]?.trim();
    if (!value) continue;
    if (value.length > 120 || /[\r\n]/.test(value)) return null;
    if (key === "year" && !/^\d{4}$/.test(value)) return null;
    const escaped = value.replaceAll("\\", "\\\\").replaceAll('"', '\\"');
    terms.push(key === "year" ? `date:${value}` : `${field}:"${escaped}"`);
  }
  if (!terms.length || (terms.length === 1 && input.year?.trim())) return null;
  return [...terms, '(format:CD OR format:"CD-R")'].join(" AND ");
}

export function releaseInfo(release) {
  const date = release.date ?? "";
  return {
    id: release.id,
    title: release.title,
    artist:
      release["artist-credit"]
        ?.map(
          (credit) =>
            (credit.name || credit.artist.name) + (credit.joinphrase || ""),
        )
        .join("") || "",
    barcode: canonicalBarcode(release.barcode ?? ""),
    date,
    editionYear: date.slice(0, 4),
    year: release["release-group"]?.["first-release-date"]?.slice(0, 4) || "",
    markets: unique(
      (release["release-events"] ?? []).map((event) => event.area?.name),
    ),
    labels: unique(
      (release["label-info"] ?? []).map((info) =>
        [info.label?.name, info["catalog-number"]].filter(Boolean).join(" · "),
      ),
    ),
    imprints: (release["label-info"] ?? [])
      .map((info) => ({
        label: info.label?.name ?? "",
        catalogNumber: info["catalog-number"] ?? "",
      }))
      .filter((pair) => pair.label || pair.catalogNumber),
    packaging: release.packaging || "",
    note: release.disambiguation || "",
    genres: unique(
      (release.genres ?? []).filter((g) => g.count > 0).map((g) => g.name),
    ),
    discs: release.media.map((disc) => ({
      name: disc.title || "",
      format: disc.format,
      count: disc["track-count"],
      tracks: disc.tracks?.map((track) => ({
        title: track.title,
        seconds: Number.isFinite(track.length)
          ? Math.round(track.length / 1000)
          : null,
      })),
    })),
  };
}

// Share one queue across every phone tab. Retry-After also applies to the next
// queued request, even when the current lookup has exhausted its retries.
export function createMusicBrainz({
  request = fetch,
  sleep = wait,
  now = Date.now,
} = {}) {
  const cache = new Map();
  const pending = new Map();
  let queue = Promise.resolve();
  let earliest = 0;

  async function load(path) {
    for (let attempt = 0; attempt < 3; attempt++) {
      const delay = earliest - now();
      if (delay > 10000) throw new Error("MusicBrainz cooldown");
      if (delay > 0) await sleep(delay);
      earliest = now() + 1100;
      const response = await request(
        `https://musicbrainz.org/ws/2/release/${path}&fmt=json`,
        {
          headers: { "User-Agent": userAgent, Accept: "application/json" },
          signal: AbortSignal.timeout(10000),
        },
      ).catch(() => null);
      if (response?.ok) return response.json();
      if (response && response.status !== 429 && response.status < 500) break;
      const retry = response?.headers.get("retry-after");
      const until =
        retry && !/^\d+$/.test(retry)
          ? Date.parse(retry)
          : now() + Number(retry || 0) * 1000;
      earliest = Math.max(earliest, until || 0, now() + 1100 * 2 ** attempt);
    }
    throw new Error("MusicBrainz unavailable");
  }

  function get(path, transform) {
    const hit = cache.get(path);
    if (hit?.expires > now()) return Promise.resolve(hit.value);
    if (pending.has(path)) return pending.get(path);
    if (pending.size >= 12) throw new Error("Lookup queue full");
    const result = queue
      .then(() => load(path))
      .then(transform)
      .then((value) => {
        if (cache.size >= 128) cache.delete(cache.keys().next().value);
        cache.set(path, { value, expires: now() + 30 * 60000 });
        return value;
      })
      .finally(() => pending.delete(path));
    queue = result.catch(() => {});
    pending.set(path, result);
    return result;
  }

  return async function lookup(input, releaseId) {
    const code = typeof input === "string" ? canonicalBarcode(input) : null;
    const query = code
      ? code.length === 12
        ? `barcode:${code} OR barcode:0${code}`
        : `barcode:${code}`
      : releaseQuery(input);
    if (!query) return null;
    const search = await get(
      `?query=${encodeURIComponent(query)}&limit=100`,
      (data) => ({
        truncated: data.count > data.releases.length,
        releases: data.releases
          .filter(
            (r) =>
              isCD(r) && (!code || canonicalBarcode(r.barcode ?? "") === code),
          )
          .map(releaseInfo),
      }),
    );
    if (!releaseId) return search;
    if (!search.releases.some((r) => r.id === releaseId)) return null;
    const release = await get(
      `${releaseId}?inc=recordings+artist-credits+labels+release-groups+genres`,
      (data) => {
        if (
          data.id !== releaseId ||
          !isCD(data) ||
          data.media.some(
            (d) => !d.tracks?.length || d.tracks.length !== d["track-count"],
          )
        ) {
          throw new Error("Incomplete release");
        }
        return releaseInfo(data);
      },
    );
    if (code && release.barcode !== code) throw new Error("Barcode changed");
    return release;
  };
}
