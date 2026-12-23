"use client";

import Image from "next/image";
import Link from "next/link";
import { useRef } from "react";
import cover from "@/assets/volume-01.png";
import { Button } from "./ui/button";
import { Dialog } from "./ui/dialog";
import styles from "./volume.module.css";

export function Volume({ count }: { count: number }) {
  const viewer = useRef<HTMLDialogElement>(null);
  const openCase = () => viewer.current?.showModal();

  return (
    <>
      <div className="col-span-full md:col-span-6">
        <p className="label flex items-center gap-3">
          <span className="h-0.5 w-8 bg-signal" />
          Vol. 01 <span className="text-muted">/</span> Collection
        </p>
        <h1 className="display mt-9 -ml-[0.035em] md:mt-12">
          Physical
          <br />
          <em>Media</em>
          <span className="text-signal">.</span>
        </h1>
        <p className="mt-4 text-lg tracking-tight text-muted md:text-xl">
          A personal collection of {count} {count === 1 ? "CD" : "CDs"}.
        </p>
        <div className="mt-7 flex flex-wrap items-center gap-5">
          <Button onClick={openCase} aria-haspopup="dialog">
            Open case
            <svg
              aria-hidden="true"
              width="22"
              height="18"
              viewBox="0 0 22 18"
              stroke="currentColor"
              strokeWidth="1.5"
              fill="none"
            >
              <path d="M1 9H20M13 2L20 9L13 16" />
            </svg>
          </Button>
          <Link
            href="/collection"
            className="text-sm font-medium underline underline-offset-4"
          >
            Browse albums
          </Link>
        </div>
      </div>
      <button
        type="button"
        onClick={openCase}
        aria-haspopup="dialog"
        aria-label="Open the Volume 01 jewel case"
        className={`${styles.cover} col-span-full md:col-span-6`}
      >
        <Image
          src={cover}
          alt="A vermilion sun over layered mountain ridges"
          sizes="(max-width: 767px) 80vw, (max-width: 1600px) 36vw, 580px"
          preload
        />
        <span className={styles.imprint}>
          VaultMM <span>VOL. 01</span>
        </span>
      </button>
      <Dialog
        ref={viewer}
        label="Volume 01 • Open jewel case"
        closeLabel="Close case"
      >
        <div className={styles.spread}>
          <div className={styles.booklet}>
            <span className="label">VaultMM / Vol. 01</span>
            <span className="font-display italic">Compact Discs</span>
            <span className="label">
              {count} {count === 1 ? "CD" : "CDs"}
            </span>
          </div>
          <div className={styles.tray}>
            <div className={styles.disc}>
              <span>VaultMM</span>
              <span>01</span>
            </div>
          </div>
        </div>
      </Dialog>
    </>
  );
}
