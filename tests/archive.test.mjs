import assert from "node:assert/strict";
import test from "node:test";
import { suggestedRole } from "../scripts/barcode-lab/artwork.mjs";
import { createArchive } from "../src/catalog/archive.mjs";

const id = "24e93d85-dc05-4cbd-8da4-753885218550";
const list = () =>
  Response.json({
    images: [
      {
        approved: true,
        id: 101,
        types: ["Back", "Spine"],
        image: "https://invalid.example",
      },
      { approved: false, id: 102, types: ["Other"] },
      { approved: true, id: 103, types: ["Spine"] },
    ],
  });

test("archive allows only approved images from the selected edition and caches the list", async () => {
  const calls = [];
  const archive = createArchive(async (url) => {
    calls.push(String(url));
    if (url.pathname.endsWith(id)) return list();
    if (url.hostname === "coverartarchive.org")
      return Response.redirect("https://archive.org/download/sample.jpg");
    return new Response("pixels", {
      headers: { "Content-Type": "image/jpeg" },
    });
  });
  const result = await archive(id);
  assert.deepEqual(JSON.parse(result.body), [
    { id: "101", types: ["Back", "Spine"], comment: "" },
  ]);
  assert.equal(await archive(id, "102", "full"), null);
  assert.equal(await archive(id, "103", "full"), null);
  assert.equal((await archive(id, "101", "thumb")).type, "image/jpeg");
  assert.equal(calls.length, 3);
  assert.equal(calls[1], `https://coverartarchive.org/release/${id}/101-250`);
});

test("archive rejects unrelated redirects and non-image content", async () => {
  const responses = [
    list(),
    Response.redirect("https://archive.org.example.com/"),
    new Response("html", { headers: { "Content-Type": "text/html" } }),
  ];
  const archive = createArchive(async () => responses.shift());
  await assert.rejects(
    archive(id, "101", "full"),
    /Unexpected archive redirect/,
  );
  assert.equal(await archive(id, "101", "full"), null);
});

test("archive outages can retry and an absent edition is an empty gallery", async () => {
  const responses = [
    new Response(null, { status: 503 }),
    new Response(null, { status: 404 }),
  ];
  const archive = createArchive(async () => responses.shift());
  await assert.rejects(archive(id), /unavailable/);
  assert.deepEqual(JSON.parse((await archive(id)).body), []);
});

test("suggestions fit the package and let combined scans serve multiple roles", () => {
  const roles = ["Front", "Back", "Disc 1", "Booklet"];
  assert.equal(suggestedRole(["Back", "Spine"], roles), "Back");
  assert.equal(suggestedRole(["Medium"], roles), "Disc 1");
  assert.equal(suggestedRole(["Tray"], roles), "");
  assert.equal(suggestedRole(["Booklet"], roles), "Booklet");
});
