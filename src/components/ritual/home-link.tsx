"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { type ComponentProps, useLayoutEffect } from "react";
import { crossfadeRoute } from "../archive-motion";
import { liftVolume } from "./return";

export function HomeLink({
  spine,
  ...props
}: Omit<ComponentProps<typeof Link>, "href"> & { spine?: boolean }) {
  const router = useRouter();
  useLayoutEffect(() => {
    if (!spine) return;
    // History can commit before a popstate listener runs. The layout cleanup
    // still has the outgoing shelf and never pushes another history entry.
    return () => {
      if (location.pathname === "/") liftVolume();
    };
  }, [spine]);
  return (
    <Link
      {...props}
      href="/"
      onNavigate={(event) => {
        if (location.pathname === "/") return;
        const home = () => router.push("/");
        if (!liftVolume(home) && !crossfadeRoute(home)) return;
        event.preventDefault();
        router.prefetch("/");
      }}
    />
  );
}
