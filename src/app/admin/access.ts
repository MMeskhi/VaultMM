import { headers } from "next/headers";
import { notFound } from "next/navigation";

export async function requireLocalAdmin() {
  const host = (await headers()).get("host");
  if (
    process.env.NODE_ENV !== "development" ||
    !host ||
    !/^(localhost|127\.0\.0\.1)(:\d+)?$/.test(host)
  )
    notFound();
  return host;
}
