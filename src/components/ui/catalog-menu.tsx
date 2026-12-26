"use client";
import { type ReactNode, useEffect, useRef, useState } from "react";
import styles from "./catalog-menu.module.css";
export function CatalogMenu({
  label,
  summary,
  children,
  alignStart = false,
  active = false,
}: {
  label: string;
  summary: ReactNode;
  children: ReactNode;
  alignStart?: boolean;
  active?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const panel = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!open) return;
    function dismiss(event: Event) {
      if (
        event.target instanceof Node &&
        !panel.current?.contains(event.target)
      )
        setOpen(false);
    }
    function closeOnEscape(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setOpen(false);
        trigger.current?.focus();
      }
    }
    document.addEventListener("pointerdown", dismiss);
    document.addEventListener("focusin", dismiss);
    document.addEventListener("keydown", closeOnEscape);
    return () => {
      document.removeEventListener("pointerdown", dismiss);
      document.removeEventListener("focusin", dismiss);
      document.removeEventListener("keydown", closeOnEscape);
    };
  }, [open]);
  return (
    <div ref={panel} className={styles.sort} data-start={alignStart}>
      <button
        type="button"
        ref={trigger}
        className={styles.trigger}
        aria-expanded={open}
        aria-label={label}
        data-active={active}
        onClick={() => setOpen(!open)}
      >
        {summary}
        <span aria-hidden="true" className={styles.chevron} />
      </button>
      {open && (
        <div className={styles.menu}>
          {children}
          <button
            className={styles.done}
            type="button"
            onClick={() => {
              setOpen(false);
              trigger.current?.focus();
            }}
          >
            Done
          </button>
        </div>
      )}
    </div>
  );
}
