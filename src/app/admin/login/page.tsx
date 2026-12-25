import { headers } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { connection } from "next/server";
import { Button } from "@/components/ui/button";
import { authClient, hosted, isOwner } from "../access";

async function login(form: FormData) {
  "use server";
  const email = String(form.get("email")).trim().toLowerCase();
  if (!hosted || email !== process.env.VAULT_OWNER_EMAIL?.trim().toLowerCase())
    redirect("/admin/login?failed=1");
  try {
    await authClient().api.signInEmail({
      headers: await headers(),
      body: { email, password: String(form.get("password")) },
    });
  } catch {
    redirect("/admin/login?failed=1");
  }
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
    <main className="workbench mx-auto max-w-md px-6 py-20">
      <p className="folio mb-10 border-b border-ink pb-5">
        <span className="mark text-xl" aria-hidden="true" /> VaultMM / Private
        catalog
      </p>
      <h1 className="title mb-8">Sign in</h1>
      <form action={login} className="grid gap-6">
        <label>
          Email
          <input
            className="mt-2 block w-full border border-keyline bg-field p-3"
            type="email"
            autoComplete="username"
            name="email"
            required
          />
        </label>
        <label>
          Password
          <input
            className="mt-2 block w-full border border-keyline bg-field p-3"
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
