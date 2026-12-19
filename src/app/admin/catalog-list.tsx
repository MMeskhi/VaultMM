"use client";

import { useRouter } from "next/navigation";
import { useRef, useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import type { OwnedCopy } from "@/db/catalog";
import { editionLine } from "./duplicates";
import { forgetCopies } from "./recovery";
import { RecoveryLinks } from "./recovery-links";

function Copy({ album, selecting }: { album: OwnedCopy; selecting: boolean }) {
  return (
    <>
      <span className="min-w-0 flex-1 wrap-anywhere">
        <strong>{album.title}</strong>
        <br />
        {album.artist}
        <span className="block text-xs text-muted">{editionLine(album)}</span>
        {selecting && (
          <span className="block text-xs text-muted">
            Edited {album.updated.toLocaleString()} · #{album.id.slice(0, 6)}
          </span>
        )}
      </span>
      <span className="label">
        {album.published ? "Published" : "Draft"}
        {!selecting && " ↗"}
      </span>
    </>
  );
}

async function post(body: object) {
  const response = await fetch("/admin/delete", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  return response.json();
}

export function CatalogList({
  items,
  hosted,
  pending,
}: {
  items: OwnedCopy[];
  hosted: boolean;
  pending: number;
}) {
  const router = useRouter();
  const dialog = useRef<HTMLDialogElement>(null);
  const [selection, setSelection] = useState<OwnedCopy[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [refreshing, startTransition] = useTransition();
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [cleaning, setCleaning] = useState(false);
  const [retry, setRetry] = useState(false);
  const count = selection?.length ?? 0;
  const description = count === 1 ? "1 album" : `${count} albums`;

  async function cleanup() {
    setCleaning(true);
    try {
      let result: { remaining: number; failed: boolean };
      do {
        result = await post({ action: "cleanup" });
        if (!Number.isInteger(result.remaining) || result.failed) break;
      } while (result.remaining > 0);
      setRetry(result.remaining !== 0);
    } catch {
      setRetry(true);
    } finally {
      setCleaning(false);
      startTransition(() => router.refresh());
    }
  }

  async function confirmDelete() {
    if (!selection?.length || busy) return;
    setBusy(true);
    setError("");
    try {
      const copies = selection.map(({ id, updated }) => ({
        id,
        updated: updated.toISOString(),
      }));
      const result = await post({ action: "delete", copies });
      if (!result.deleted) {
        setError(
          result.error ||
            "Couldn’t confirm deletion. Reload the catalog to check.",
        );
        return;
      }
      const cleared = await forgetCopies(
        hosted,
        copies.map((c) => c.id),
      ).then(
        () => true,
        () => false,
      );
      setNotice(
        `Deleted ${description}.` +
          (cleared ? "" : " Couldn’t clear backups on this device."),
      );
      dialog.current?.close();
      setSelection(null);
      setRetry(result.failed);
      startTransition(() => router.refresh());
      if (result.remaining && !result.failed) void cleanup();
    } catch {
      setError("Couldn’t confirm deletion. Reload the catalog to check.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <p className="label mt-14 mb-5">
        {hosted ? "Catalog" : "Local catalog"} · {items.length}{" "}
        {items.length === 1 ? "entry" : "entries"}
      </p>
      <div className="flex flex-wrap items-center justify-between gap-4 pb-8">
        <h1 className="title">
          My <em>albums</em>
        </h1>
        {!selection && (
          <div className="flex items-center gap-5">
            {items.length > 0 && (
              <Button
                variant="text"
                disabled={refreshing || cleaning}
                onClick={() => {
                  setSelection([]);
                  setNotice("");
                }}
              >
                Select
              </Button>
            )}
            <a
              className="rounded-full bg-ink px-6 py-3 text-paper"
              href="/admin?edit=new"
            >
              + Add album
            </a>
          </div>
        )}
      </div>
      {notice && (
        <p role="status" className="mb-4 text-sm">
          {notice}
        </p>
      )}
      {(pending > 0 || retry || cleaning) && (
        <aside className="mb-5 flex flex-wrap items-center justify-between gap-2 border-l-2 border-signal bg-signal/8 px-4 py-3 text-sm">
          <p role="status">
            {cleaning
              ? "Removing stored photos…"
              : "Some photos from deleted albums still need to be removed from storage."}
          </p>
          <Button
            variant="text"
            className="underline"
            disabled={cleaning || refreshing || busy}
            onClick={cleanup}
          >
            Retry cleanup
          </Button>
        </aside>
      )}
      {selection ? (
        <div className="sticky top-0 z-10 flex items-center justify-between gap-3 bg-paper py-3">
          <Button variant="text" onClick={() => setSelection(null)}>
            Cancel
          </Button>
          <span className="text-sm text-muted" role="status">
            {count === 50 ? "50 selected (limit)" : `${count} selected`}
          </span>
          <Button
            variant="text"
            className="rounded-full border border-focus px-5 text-focus"
            disabled={!count}
            onClick={() => {
              setError("");
              dialog.current?.showModal();
            }}
          >
            Delete…
          </Button>
        </div>
      ) : (
        <RecoveryLinks hosted={hosted} />
      )}
      {items.length === 0 && (
        <p className="border-t border-rule py-8 text-muted">
          Start with one CD. You can save a draft with just the artist and
          title.
        </p>
      )}
      {items.map((album) => {
        const checked = selection?.some((copy) => copy.id === album.id);
        return selection ? (
          <label
            key={album.id}
            className="flex cursor-pointer items-center gap-4 border-t border-rule py-5 has-checked:bg-signal/8"
          >
            <input
              type="checkbox"
              className="mx-1 size-5 accent-focus"
              checked={checked}
              disabled={!checked && count >= 50}
              onChange={() =>
                setSelection(
                  checked
                    ? selection.filter((copy) => copy.id !== album.id)
                    : [...selection, album],
                )
              }
            />
            <Copy album={album} selecting />
          </label>
        ) : (
          <a
            href={`/admin?edit=${album.id}`}
            key={album.id}
            className="flex items-center gap-4 border-t border-rule py-5 hover:text-focus"
          >
            <Copy album={album} selecting={false} />
          </a>
        );
      })}
      <dialog
        ref={dialog}
        aria-labelledby="delete-title"
        aria-describedby="delete-warning"
        onCancel={(e) => {
          if (busy) e.preventDefault();
        }}
        className="w-[calc(100%-2rem)] max-w-lg rounded-2xl bg-paper p-6 sm:p-8"
      >
        <h2 id="delete-title" className="font-display text-3xl tracking-tight">
          Delete {description}?
        </h2>
        <p id="delete-warning" className="mt-3 text-sm">
          This permanently removes the selected copies, their photos, notes and
          unfinished edits on this device. Published albums will disappear from
          the public collection. <strong>This can’t be undone.</strong>
        </p>
        <ul className="my-5 max-h-[35dvh] overflow-y-auto border-y border-rule text-sm divide-y divide-rule">
          {selection?.map((album) => (
            <li key={album.id} className="flex items-center gap-3 py-3">
              <Copy album={album} selecting />
            </li>
          ))}
        </ul>
        {error && (
          <p role="alert" className="mb-3 text-sm text-focus">
            {error}{" "}
            <a className="underline" href="/admin">
              Reload
            </a>
          </p>
        )}
        <div className="flex flex-wrap justify-end gap-5">
          <Button
            variant="text"
            disabled={busy}
            onClick={() => dialog.current?.close()}
          >
            Cancel
          </Button>
          <Button
            variant="text"
            className="rounded-full bg-focus px-5 text-paper enabled:hover:text-paper enabled:hover:bg-ink"
            disabled={busy}
            onClick={confirmDelete}
          >
            {busy ? "Deleting…" : "Delete permanently"}
          </Button>
        </div>
      </dialog>
    </>
  );
}
