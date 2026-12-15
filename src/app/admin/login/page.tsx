import { cookies } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { connection } from "next/server";
import { Button } from "@/components/ui/button";
import { authClient, hosted, isOwner, sessionCookie } from "../access";

async function login(form: FormData) {
  "use server";
  const auth = authClient();
  const { data, error } = await auth.signInWithPassword({
    email: String(form.get("email")).trim(),
    password: String(form.get("password")),
  });
  if (error || !data.session || data.user.id !== process.env.VAULT_OWNER_ID)
    redirect("/admin/login?failed=1");
  (await cookies()).set(sessionCookie, data.session.access_token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: data.session.expires_in,
  });
  redirect("/admin");
}

export const metadata = {
  title: "Owner sign-in · VaultMM",
  robots: { index: false },
};

export default async function Login({
  searchParams,
}: PageProps<"/admin/login">) {
  await connection();
  if (!hosted) notFound();
  if (await isOwner()) redirect("/admin");
  const { failed } = await searchParams;
  return (
    <main className="mx-auto max-w-md px-6 py-20">
      <p className="label mb-6">VaultMM / Private catalog</p>
      <h1 className="title mb-8">Sign in</h1>
      <form action={login} className="grid gap-6">
        <label>
          Email
          <input
            className="mt-2 block w-full border border-rule p-3"
            type="email"
            autoComplete="username"
            name="email"
            required
          />
        </label>
        <label>
          Password
          <input
            className="mt-2 block w-full border border-rule p-3"
            type="password"
            autoComplete="current-password"
            name="password"
            required
          />
        </label>
        {failed && (
          <p className="text-focus" role="alert">
            Couldn’t sign in. Check your owner account details.
          </p>
        )}
        <Button type="submit">Sign in</Button>
      </form>
    </main>
  );
}
