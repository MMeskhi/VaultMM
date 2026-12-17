import assert from "node:assert/strict";
import test from "node:test";
import { labHandler } from "../scripts/barcode-lab/serve.mjs";
import { commonRelease } from "../src/catalog/compare-releases.mjs";
import {
  createMusicBrainz,
  releaseInfo,
  releaseQuery,
} from "../src/catalog/musicbrainz.mjs";

const barcode = "810090095356";
const release = {
  barcode: `0${barcode}`,
  title: "Double album",
  id: "00000000-0000-0000-0000-000000000001",
  "artist-credit": [{ name: "A", joinphrase: " & " }, { name: "B" }],
  date: "2023-08",
  "release-group": { "first-release-date": "1999" },
  "release-events": [
    { area: { name: "Canada" } },
    { area: { name: "Europe" } },
  ],
  "label-info": [{ label: { name: "Label" }, "catalog-number": "001" }],
  media: [
    {
      format: "CD",
      "track-count": 1,
      tracks: [{ title: "Intro", length: 59500 }],
    },
    {
      format: "CD-R",
      title: "Bonus",
      "track-count": 1,
      tracks: [{ title: "Live", length: null }],
    },
  ],
};

function mock(responses) {
  let clock = 0;
  const calls = [];
  const lookup = createMusicBrainz({
    now: () => clock,
    sleep: async (ms) => {
      clock += ms;
    },
    request: async (url, options) => {
      calls.push({ clock, url, options });
      const value = responses.shift();
      return value instanceof Response ? value : Response.json(value);
    },
  });
  return { calls, lookup };
}

test("barcode search keeps exact CD releases and shares concurrent and cached work", async () => {
  const { calls, lookup } = mock([
    {
      count: 3,
      releases: [
        release,
        { ...release, media: [{ format: "Digital Media" }] },
        { ...release, barcode: "5099930990326" },
      ],
    },
    release,
  ]);
  assert.equal(await lookup("123"), null);
  const [one, two] = await Promise.all([
    lookup(barcode),
    lookup(`0${barcode}`),
  ]);
  assert.deepEqual(one, two);
  assert.equal(one.releases.length, 1);
  assert.equal(await lookup(barcode, "unrelated"), null);
  assert.equal(calls.length, 1);
  assert.match(
    decodeURIComponent(calls[0].url),
    /barcode:810090095356 OR barcode:0810090095356/,
  );
  const data = await lookup(barcode, release.id);
  assert.equal(calls.length, 2);
  assert.ok(calls[1].clock >= 1000);
  assert.equal(data.artist, "A & B");
  assert.equal(data.editionYear, "2023");
  assert.equal(data.year, "1999");
  assert.deepEqual(data.labels, ["Label · 001"]);
  assert.deepEqual(data.markets, ["Canada", "Europe"]);
  assert.equal(data.discs[0].tracks[0].seconds, 60);
  assert.equal(data.discs[1].tracks[0].seconds, null);
});

test("text search handles a pressing with no barcode and limits details to returned IDs", async () => {
  const noCode = { ...release, barcode: null };
  const { calls, lookup } = mock([
    {
      count: 2,
      releases: [noCode, { ...release, media: [{ format: "Vinyl" }] }],
    },
    noCode,
  ]);
  const filters = { catalog: " PTPS60CD " };
  const search = await lookup(filters);
  assert.equal(search.releases.length, 1);
  assert.equal(search.releases[0].barcode, null);
  assert.equal(await lookup(filters, "another-id"), null);
  const details = await lookup(filters, release.id);
  assert.equal(details.barcode, null);
  assert.equal(details.discs[1].tracks[0].title, "Live");
  assert.equal(calls.length, 2);
  assert.match(decodeURIComponent(calls[0].url), /catno:"PTPS60CD"/);
});

test("search fields support quoted titles, label and year without raw query operators", () => {
  assert.equal(
    releaseQuery({
      artist: "A & B",
      title: 'Say "hello"',
      year: "2024",
      label: "Small Label",
    }),
    'artist:"A & B" AND release:"Say \\"hello\\"" AND label:"Small Label" AND date:2024 AND (format:CD OR format:"CD-R")',
  );
  for (const invalid of [
    {},
    { artist: "  " },
    { year: "2024" },
    { label: "A", year: "19" },
    { artist: "x".repeat(121) },
  ]) {
    assert.equal(releaseQuery(invalid), null);
  }
});

test("temporary failures respect Retry-After and failed lookups are not cached", async () => {
  const busy = () =>
    new Response(null, { status: 503, headers: { "Retry-After": "3" } });
  const { lookup, calls } = mock([
    busy(),
    busy(),
    busy(),
    { count: 0, releases: [] },
  ]);
  await assert.rejects(lookup(barcode), /unavailable/);
  assert.equal(calls.length, 3);
  assert.ok(calls[1].clock >= 3000);
  assert.deepEqual((await lookup(barcode)).releases, []);
});

test("incomplete and conflicting details never become a shared tracklist", async () => {
  const { lookup } = mock([
    { count: 1, releases: [release] },
    { ...release, media: [{ format: "CD", "track-count": 2, tracks: [] }] },
  ]);
  await assert.rejects(lookup(barcode, release.id), /Incomplete/);
  const first = releaseInfo(release);
  const second = structuredClone(first);
  second.markets = ["Europe"];
  second.discs[0].tracks[0].seconds = 62;
  const common = commonRelease([first, second]);
  assert.deepEqual(common.markets, ["Europe"]);
  assert.equal(common.discs[0].tracks[0].seconds, null);
  second.discs[1].tracks[0].title = "Different";
  assert.deepEqual(commonRelease([first, second]).discs, []);
  second.discs.pop();
  assert.deepEqual(commonRelease([first, second]).discs, []);
});

test("phone server restricts lookup and never accepts uploads or serves project files", async () => {
  let calls = 0;
  const handler = labHandler({
    local: { check: (ip) => ip === "local" },
    authority: "pc",
    path: "/key",
    html: "lab",
    archive: async (id) => ({ body: id, type: "application/json" }),
    lookup: async (code) => {
      calls++;
      if (code.title)
        return { releases: [{ id: release.id, title: code.title }] };
      return { code };
    },
  });
  const url = `/key/lookup/${barcode}`;
  async function send(overrides) {
    const req = {
      url,
      method: "GET",
      socket: { remoteAddress: "local" },
      headers: { host: "pc", "x-vaultmm": "barcode" },
      ...overrides,
    };
    const res = {
      setHeader() {},
      writeHead(status) {
        this.status = status;
        return this;
      },
      end(body) {
        this.body = body;
      },
    };
    await handler(req, res);
    return res;
  }
  for (const input of [
    { method: "POST" },
    { url: "/admin" },
    { url: "/key/../.env.local" },
    { url: `/other/lookup/${barcode}` },
    { headers: { host: "pc" } },
    { socket: { remoteAddress: "remote" } },
  ]) {
    assert.equal((await send(input)).status, 404);
  }
  assert.equal((await send({ url: "/key" })).body, "lab");
  assert.equal(JSON.parse((await send({})).body).code, barcode);
  assert.equal(calls, 1);
  const art = { url: `/key/art/${release.id}` };
  assert.equal((await send(art)).status, 404);
  const result = await send({ url: "/key/search?title=Double+album" });
  assert.equal(JSON.parse(result.body).releases[0].title, "Double album");
  assert.equal((await send(art)).body, release.id);
});
