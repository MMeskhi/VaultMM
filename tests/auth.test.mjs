import assert from "node:assert/strict";
import test from "node:test";
import { PGlite } from "@electric-sql/pglite";
import { getMigrations } from "better-auth/db/migration";
import { createAuth } from "../src/db/auth.ts";

test("provisions one owner, blocks sign-up and revokes a session", async (t) => {
  process.env.BETTER_AUTH_URL = "http://localhost:3000";
  process.env.BETTER_AUTH_SECRET = crypto.randomUUID() + crypto.randomUUID();
  const db = new PGlite();
  t.after(() => db.close());
  function client(bootstrap) {
    const { auth, pool } = createAuth("postgres://localhost/fixture", {
      bootstrap,
    });
    // Run Better Auth's PostgreSQL queries against an isolated in-memory database.
    pool.connect = async () => ({
      release() {},
      async query(text, params) {
        const result = await db.query(text, params);
        return {
          ...result,
          command: text.split(" ")[0].toUpperCase(),
          rowCount: result.affectedRows,
        };
      },
    });
    return auth;
  }
  const setup = client(true);
  await (await getMigrations(setup.options)).runMigrations();
  const body = {
    email: "owner@example.com",
    name: "Owner",
    password: crypto.randomUUID(),
  };
  await setup.api.signUpEmail({ body });
  const auth = client(false);
  await assert.rejects(
    auth.api.signUpEmail({ body: { ...body, email: "extra@example.com" } }),
  );
  const response = await auth.api.signInEmail({ body, asResponse: true });
  assert.equal(response.status, 200);
  const headers = new Headers({
    cookie: response.headers.get("set-cookie").split(";")[0],
  });
  assert.equal((await auth.api.getSession({ headers })).user.email, body.email);
  await auth.api.signOut({ headers });
  assert.equal(await auth.api.getSession({ headers }), null);
});
