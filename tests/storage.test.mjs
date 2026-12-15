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
  await putPhoto(file, new Uint8Array([10, 20]));
  await removePhoto(file);
  assert.deepEqual(
    requests.map((req) => req.method),
    ["PUT", "DELETE"],
  );
  for (const request of requests)
    assert.match(request.headers.get("authorization"), /^AWS4-HMAC-SHA256 /);
});
