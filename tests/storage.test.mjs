import assert from "node:assert/strict";
import test from "node:test";
import { putPhoto, readPhoto, removePhoto } from "../src/db/storage.ts";

test("R2 uses private object URLs and short-lived, signed requests", async (t) => {
  const settings = {
    R2_ACCOUNT_ID: "a".repeat(32),
    R2_BUCKET: "vault-test",
    R2_ACCESS_KEY_ID: "example",
    R2_SECRET_ACCESS_KEY: "private-test-key",
  };
  for (const [key, value] of Object.entries(settings)) {
    const before = process.env[key];
    t.after(() => {
      if (before === undefined) delete process.env[key];
      else process.env[key] = before;
    });
    process.env[key] = value;
  }
  const file = `photos/${crypto.randomUUID()}.webp`;
  const url = new URL(await readPhoto(file));
  process.env.R2_BUCKET = ' "vault-test" ';
  assert.equal(new URL(await readPhoto(file)).pathname, url.pathname);
  process.env.R2_BUCKET = "R2_BUCKET=vault-test";
  await assert.rejects(readPhoto(file), /Check R2_BUCKET/);
  process.env.R2_BUCKET = settings.R2_BUCKET;
  assert.equal(url.pathname, `/vault-test/${file}`);
  assert.equal(url.searchParams.get("X-Amz-Expires"), "120");
  assert.ok(url.searchParams.has("X-Amz-Signature"));
  assert.ok(!url.href.includes(settings.R2_SECRET_ACCESS_KEY));
  await assert.rejects(readPhoto("../other-bucket/file.webp"));
  const requests = [];
  t.mock.method(globalThis, "fetch", async (request) => {
    requests.push(request);
    return new Response(null, { status: 200 });
  });
  const image = new Uint8Array([0, 10, 20, 0]).subarray(1, 3);
  await putPhoto(file, image);
  assert.equal(requests[0].headers.get("content-length"), "2");
  assert.deepEqual(new Uint8Array(await requests[0].arrayBuffer()), image);
  await removePhoto(file);
  assert.deepEqual(
    requests.map((req) => req.method),
    ["PUT", "DELETE"],
  );
  for (const request of requests)
    assert.match(request.headers.get("authorization"), /^AWS4-HMAC-SHA256 /);
});
