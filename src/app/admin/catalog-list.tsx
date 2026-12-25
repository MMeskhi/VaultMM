"use client";

import { useRouter } from "next/navigation";
import { memo, useMemo, useRef, useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import type { DashboardCopy } from "@/db/catalog";
import { BulkEdit } from "./bulk-edit";
import { defaults, duplicates, results } from "./dashboard";
import { Cover, Recent, Tools } from "./dashboard-controls";
import { editionLine } from "./duplicates";
import { forgetCopies } from "./recovery";
import { RecoveryLinks } from "./recovery-links";

const Copy = memo(function Copy({
  album,
  selecting,
  reason,
  filter,
  compact = false,
}: {
  album: DashboardCopy;
  selecting: boolean;
  reason?: string;
  filter?: typeof defaults.filter;
  compact?: boolean;
}) {
  const gaps =
    filter === "missing"
      ? album.missing
      : filter === "details"
        ? [
            !album.year && "year",
            !album.genres && "genres",
            !album.label && "label",
          ].filter(Boolean)
        : [];
  const photos = album.total - album.missing.length;
  return (
    <>
      {!compact && <Cover album={album} />}
      <span className="min-w-0 flex-1 wrap-anywhere">
        <strong className="block font-medium leading-tight sm:text-lg">
          {album.title}
        </strong>
        <span className="text-sm">{album.artist}</span>
        <span className="block text-xs text-muted">
          {editionLine(album) ||
            [album.year, album.packaging].filter(Boolean).join(" · ")}
        </span>
        {gaps.length > 0 && (
          <span className="mt-1 block text-xs text-focus">
            Missing {gaps.join(", ")}
          </span>
        )}
        {reason && <span className="block text-xs text-focus">{reason}</span>}
        {selecting && (
          <span className="block text-xs text-muted">
            Edited {album.updated.toLocaleString()} · #{album.id.slice(0, 6)}
          </span>
        )}
      </span>
      {!compact && (
        <span className="hidden w-1/4 text-sm lg:block">
          {album.packaging}
          <span className="block truncate text-xs text-muted">
            {[album.label, album.year].filter(Boolean).join(" · ")}
          </span>
        </span>
      )}
      <span className="flex shrink-0 flex-col-reverse items-end gap-1 text-right sm:flex-row sm:items-center sm:gap-8">
        {!compact && (
          <span className="text-xs text-muted sm:w-32">
            <span className="block" title={album.missing.join(", ")}>
              {photos}/{album.total} photos
            </span>
            <span className={album.missingTracks ? "text-focus" : ""}>
              {album.missingTracks
                ? "Missing tracks"
                : `${album.tracks} ${album.tracks === 1 ? "track" : "tracks"}`}
            </span>
          </span>
        )}
        <span
          className={`label sm:w-24 ${album.published ? "" : "text-focus"}`}
        >
          {album.published ? "Published" : "Draft"}
        </span>
      </span>
    </>
  );
});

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
  items: DashboardCopy[];
  hosted: boolean;
  pending: number;
}) {
  const router = useRouter();
  const dialog = useRef<HTMLDialogElement>(null);
  const [selection, setSelection] = useState<DashboardCopy[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [refreshing, startTransition] = useTransition();
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [cleaning, setCleaning] = useState(false);
  const [retry, setRetry] = useState(false);
  const [options, setOptions] = useState(defaults);
  const matches = useMemo(() => duplicates(items), [items]);
  const visible = useMemo(
    () => results(items, matches, options),
    [items, matches, options],
  );
  const selectedIds = useMemo(
    () => new Set(selection?.map((copy) => copy.id)),
    [selection],
  );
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
      <div className="print-band mb-6">
        <p className="folio mb-5">
          <b>{hosted ? "Catalog" : "Local catalog"}</b> {items.length}{" "}
          {items.length === 1 ? "copy" : "copies"}
        </p>
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="title">
              My <em>albums</em>
            </h1>
          </div>
          {!selection && (
            <a
              href="/admin?edit=new"
              className="mechanism shrink-0 bg-paper px-3 py-3 min-h-11 font-medium text-base text-ink hover:bg-ink hover:text-paper sm:px-6 sm:text-base"
            >
              + Add album
            </a>
          )}
        </div>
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
        <div className="sticky top-0 z-10 flex flex-wrap items-center justify-between gap-2 bg-paper py-3">
          <Button variant="text" onClick={() => setSelection(null)}>
            Cancel
          </Button>
          <span className="text-sm text-muted" role="status">
            {count === 50 ? "50 selected (limit)" : `${count} selected`}
          </span>
          <BulkEdit
            selection={selection}
            onSaved={() => {
              setNotice(`Updated ${description}.`);
              setSelection(null);
              startTransition(() => router.refresh());
            }}
          />
          <Button
            variant="text"
            className="border border-focus px-3 text-focus"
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
        <>
          <RecoveryLinks hosted={hosted} />
          {items.length > 0 && (
            <>
              <Recent items={items} />
              <Tools
                items={items}
                change={setOptions}
                options={options}
                total={visible.length}
                disabled={refreshing || cleaning || !visible.length}
                select={() => {
                  setSelection([]);
                  setNotice("");
                }}
              />
            </>
          )}
        </>
      )}
      {items.length === 0 && (
        <p className="border-t border-rule py-8 text-muted">
          Start with one CD. You can save a draft with just the artist and
          title.
        </p>
      )}
      {items.length > 0 && visible.length === 0 && (
        <p className="border-t border-rule py-10 text-center text-muted">
          No albums match this view.
        </p>
      )}
      {visible.map((album) => {
        const checked = selectedIds.has(album.id);
        return selection ? (
          <label
            key={album.id}
            className="flex cursor-pointer items-center gap-2 sm:gap-4 border-t border-rule py-5 has-checked:bg-signal/8"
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
            <Copy
              album={album}
              selecting={false}
              filter={options.filter}
              reason={matches.get(album.id)}
            />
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
        className="w-[calc(100%-2rem)] max-w-lg bg-paper p-6 sm:p-8"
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
              <Copy album={album} selecting compact />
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
            className="bg-focus px-5 text-paper enabled:hover:text-paper enabled:hover:bg-ink"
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
