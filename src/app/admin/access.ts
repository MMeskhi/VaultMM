import { createClient } from "@supabase/supabase-js";
import { cookies, headers } from "next/headers";
import { notFound } from "next/navigation";
import { cache } from "react";

export const sessionCookie = "vault-session";
export const hosted = Boolean(
  process.env.DATABASE_URL || process.env.SUPABASE_URL || process.env.VERCEL,
);
export function authClient() {
  const {
    SUPABASE_URL: url,
    SUPABASE_PUBLISHABLE_KEY: key,
    VAULT_OWNER_ID: owner,
  } = process.env;
  if (!hosted || !url || !key || !owner) notFound();
  return createClient(url, key, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
    },
  }).auth;
}

export const isOwner = cache(async () => {
  if (!hosted) {
    const host = (await headers()).get("host");
    return (
      process.env.NODE_ENV === "development" &&
      Boolean(host && /^(localhost|127\.0\.0\.1)(:\d+)?$/.test(host))
    );
  }
  const token = (await cookies()).get(sessionCookie)?.value;
  if (!token) return false;
  const { data, error } = await authClient().getUser(token);
  return !error && !!data.user && data.user.id === process.env.VAULT_OWNER_ID;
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
