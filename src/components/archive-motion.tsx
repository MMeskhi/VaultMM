"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { type ComponentProps, useLayoutEffect, useRef } from "react";

// Start navigation inside the snapshot callback. Never wait for the 3D scene.
let release: (() => void) | undefined;
let pan: ViewTransition | undefined;
const reduced = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

function changePage(href: string, navigate: () => void, loadDisc = false) {
  if (!document.startViewTransition || reduced()) return false;
  const root = document.documentElement;
  const from = location.pathname;
  const to = new URL(href, location.href).pathname;
  const direction = from === "/" ? "down" : to === "/" ? "up" : null;
  pan?.skipTransition();
  root.toggleAttribute("data-load-disc", loadDisc);
  if (loadDisc) {
    // Capture the actual hover offset, including taps and mid-hover clicks.
    const arrow = document.querySelector("[data-browse-arrow]");
    const tab = arrow?.parentElement?.getBoundingClientRect();
    const body = document
      .querySelector(".volume-body")
      ?.getBoundingClientRect();
    if (arrow && tab && body) {
      root.style.setProperty(
        "--arrow-return",
        `${tab.left - arrow.getBoundingClientRect().left}px`,
      );
      root.style.setProperty("--button-clip", `${body.top - tab.top}px`);
    }
  }
  if (direction) root.dataset.cabinet = direction;
  else delete root.dataset.cabinet;
  const transition = document.startViewTransition(
    () =>
      new Promise<void>((resolve) => {
        release?.();
        function finish() {
          clearTimeout(timeout);
          release = undefined;
          resolve();
        }
        // A slow network must never pan two copies of the outgoing screen.
        const timeout = window.setTimeout(
          () => {
            transition.skipTransition();
            finish();
          },
          direction ? 750 : 240,
        );
        release = finish;
        navigate();
      }),
  );
  // Interrupting a snapshot rejects ready even though navigation succeeds.
  void transition.ready.catch(() => undefined);
  if (direction) {
    pan = transition;
    const skip = () => transition.skipTransition();
    window.addEventListener("popstate", skip);
    window.addEventListener("resize", skip);
    window.addEventListener("keydown", skip);
    window.addEventListener("wheel", skip, { passive: true });
    const clear = () => {
      window.removeEventListener("popstate", skip);
      window.removeEventListener("resize", skip);
      window.removeEventListener("keydown", skip);
      window.removeEventListener("wheel", skip);
      if (pan !== transition) return;
      pan = undefined;
      root.removeAttribute("data-load-disc");
      root.style.removeProperty("--arrow-return");
      root.style.removeProperty("--button-clip");
      delete root.dataset.cabinet;
    };
    void transition.finished.then(clear, clear);
  }
  return true;
}

export function ArchiveLink({
  href,
  onNavigate,
  loadDisc,
  ...props
}: Omit<ComponentProps<typeof Link>, "href"> & {
  href: string;
  loadDisc?: boolean;
}) {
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
            changePage(href, () => router.push(href), loadDisc)
          )
            event.preventDefault();
        })
      }
    />
  );
}

// Browser history can commit before capture. Use the gradient reveal for it.
export function ArchiveMotion() {
  const path = usePathname();
  const previous = useRef(path);
  useLayoutEffect(() => {
    release?.();
    const from = previous.current;
    previous.current = path;
    if (path === from || document.documentElement.dataset.cabinet || reduced())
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
