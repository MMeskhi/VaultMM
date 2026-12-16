import { nextCookies } from "better-auth/next-js";
import { headers } from "next/headers";
import { cache } from "react";
import { createAuth } from "@/db/auth";

export const hosted = Boolean(
  process.env.DATABASE_URL || process.env.BETTER_AUTH_URL || process.env.VERCEL,
);
let instance: ReturnType<typeof createAuth> | undefined;
export function authClient() {
  instance ??= createAuth(process.env.DATABASE_URL, {
    plugins: [nextCookies()],
  });
  return instance.auth;
}

export const isOwner = cache(async () => {
  if (!hosted) {
    const host = (await headers()).get("host");
    return (
      process.env.NODE_ENV === "development" &&
      Boolean(host && /^(localhost|127\.0\.0\.1)(:\d+)?$/.test(host))
    );
  }

  const owner = process.env.VAULT_OWNER_EMAIL?.trim().toLowerCase();
  if (!owner) return false;
  const session = await authClient().api.getSession({
    headers: await headers(),
  });
  return session?.user.email.toLowerCase() === owner;
});

export function sameOrigin(request: Request) {
  const origin = request.headers.get("origin");
  const host = request.headers.get("host");
  if (!host || !origin) return false;
  return (
    origin === `https://${host}` ||
    (process.env.NODE_ENV === "development" &&
      origin === `http://${host}` &&
      /^(localhost|127\.0\.0\.1)(:\d+)?$/.test(host))
  );
}
