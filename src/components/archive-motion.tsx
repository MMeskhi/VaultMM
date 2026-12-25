"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { type ComponentProps, useLayoutEffect, useRef } from "react";

// Keep the outgoing print visible until the next route commits. Bound the
// snapshot lifetime so a slow response never freezes the current page.
let release: (() => void) | undefined;
export function crossfadeRoute(navigate: () => void) {
  if (
    !document.startViewTransition ||
    matchMedia("(prefers-reduced-motion: reduce)").matches
  )
    return false;
  document.startViewTransition(
    () =>
      new Promise<void>((resolve) => {
        release?.();
        function finish() {
          clearTimeout(timeout);
          release = undefined;
          resolve();
        }
        const timeout = window.setTimeout(finish, 240);
        release = finish;
        navigate();
      }),
  );
  return true;
}

export function ArchiveLink({
  href,
  onNavigate,
  ...props
}: Omit<ComponentProps<typeof Link>, "href"> & { href: string }) {
  const router = useRouter();
  return (
    <Link
      {...props}
      href={href}
      onNavigate={
        onNavigate ??
        ((event) => {
          if (
            location.pathname !== href &&
            crossfadeRoute(() => router.push(href))
          )
            event.preventDefault();
        })
      }
    />
  );
}

// Follow committed routes, including Back and Forward. The flying case owns
// its own copy of the poster and never needs a second sweep behind it.
export function ArchiveMotion() {
  const path = usePathname();
  const previous = useRef(path);
  useLayoutEffect(() => {
    release?.();
    const from = previous.current;
    previous.current = path;
    if (
      path === from ||
      document.querySelector(".case-transfer") ||
      matchMedia("(prefers-reduced-motion: reduce)").matches
    )
      return;

    const isIndex = (name: string) =>
      name === "/collection" || name === "/collection/statistics";
    const motion =
      path === "/"
        ? "home"
        : from === "/"
          ? "away"
          : isIndex(from) && isIndex(path)
            ? path === "/collection"
              ? "previous"
              : "next"
            : null;
    if (!motion) return;
    const body = document.body;
    body.dataset.archiveMotion = motion;
    function clear() {
      delete body.dataset.archiveMotion;
      window.clearTimeout(timer);
      window.removeEventListener("pointerdown", clear);
      window.removeEventListener("keydown", clear);
    }
    const timer = window.setTimeout(clear, 1450);
    window.addEventListener("pointerdown", clear);
    window.addEventListener("keydown", clear);
    return clear;
  }, [path]);
  return null;
}
