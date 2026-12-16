import { type BetterAuthPlugin, betterAuth } from "better-auth";
import { Pool } from "pg";

export function createAuth(
  connectionString: string | undefined,
  {
    bootstrap = false,
    plugins = [],
  }: { bootstrap?: boolean; plugins?: BetterAuthPlugin[] } = {},
) {
  const { BETTER_AUTH_SECRET: secret, BETTER_AUTH_URL: baseURL } = process.env;
  if (!connectionString || !baseURL || !secret || secret.length < 32)
    throw new Error(
      "Configure Neon and Better Auth in the server environment.",
    );
  const pool = new Pool({ connectionString, max: 2, ssl: true });
  const auth = betterAuth({
    database: pool,
    baseURL,
    secret,
    plugins,
    emailAndPassword: {
      enabled: true,
      disableSignUp: !bootstrap,
      minPasswordLength: 12,
      autoSignIn: false,
    },
  });
  return { auth, pool };
}
