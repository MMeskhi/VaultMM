"use client";

import Image from "next/image";
import Link from "next/link";
import { useRef } from "react";
import cover from "@/assets/platform-1999.webp";
import { Dialog } from "./ui/dialog";
import styles from "./volume.module.css";

const sleeveSizes = "(max-width: 767px) 78vw, (max-width: 1600px) 38vw, 600px";

export function Volume({ count }: { count: number }) {
  const viewer = useRef<HTMLDialogElement>(null);
  const openCase = () => viewer.current?.showModal();

  return (
    <>
      <div className={styles.intro}>
        <p className="folio">
          <b>Vol. 01</b> Compact discs
        </p>
        <h1 aria-label="Analog Archive">
          Analog
          <br />
          <em>Archive</em>
          <span className="text-signal">.</span>
        </h1>
      </div>
      <div className={styles.actions}>
        <p>
          A personal collection of{" "}
          <strong>
            {count} {count === 1 ? "CD" : "CDs"}
          </strong>
          .
        </p>
        <div>
          <Link className="mechanism" href="/collection">
            Browse collection
            <svg
              aria-hidden="true"
              width="24"
              height="16"
              viewBox="0 0 24 16"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.5"
            >
              <path d="M0 8h22m-7-7 7 7-7 7" />
            </svg>
          </Link>
          <button type="button" onClick={openCase} aria-haspopup="dialog">
            <svg
              aria-hidden="true"
              width="20"
              height="20"
              viewBox="0 0 20 20"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.4"
            >
              <circle cx="10" cy="10" r="8.6" />
              <circle cx="10" cy="10" r="2.1" />
              <path d="m5 10a5 5 0 0 1 5-5" />
            </svg>
            Open case
          </button>
        </div>
      </div>
      <button
        type="button"
        onClick={openCase}
        aria-haspopup="dialog"
        aria-label="Open the Volume 01 jewel case"
        className={styles.cover}
      >
        <Image
          src={cover}
          alt="A lone figure facing a passing train at dusk"
          sizes={sleeveSizes}
          preload
        />
        <span className={styles.imprint} aria-hidden="true">
          Analog <em>Archive</em>
          <small>1999</small>
        </span>
        <span className={styles.obi} aria-hidden="true">
          <span className="mark" />
          <b>VaultMM</b>
          <span className={styles.vertical}>Compact Disc Archive</span>
          <strong>01</strong>
          <small>VMM-CD-001</small>
          <i className="barcode" />
        </span>
      </button>
      <Dialog
        ref={viewer}
        label="Volume 01 • Open jewel case"
        closeLabel="Close case"
      >
        <div className={styles.spread}>
          <div className={styles.booklet}>
            <Image
              src={cover}
              alt=""
              sizes={sleeveSizes}
              loading="eager"
              className={styles.inlay}
            />
            <span className="label">VMM-CD-001 / 1999</span>
            <span className={`font-display italic ${styles.inlayTitle}`}>
              Analog Archive
            </span>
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
