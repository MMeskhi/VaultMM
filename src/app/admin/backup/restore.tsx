"use client";

import { useRef, useState } from "react";
import type { inspect } from "@/catalog/check-backup";
import { Button } from "@/components/ui/button";
import type { Staged } from "@/db/backup";

async function send(action: string, body: BodyInit) {
  const res = await fetch(`/admin/backup/files?action=${action}`, {
    method: "POST",
    body,
  });
  if (!res.ok) throw new Error("Request failed");
  return res.json();
}

export function Restore({ empty }: { empty: boolean }) {
  const [backup, setBackup] = useState<Awaited<ReturnType<typeof inspect>>>();
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);
  async function check(file: File) {
    setBackup(undefined);
    setBusy(true);
    setMessage("Checking ZIP…");
    try {
      const { inspect } = await import("@/catalog/check-backup");
      const result = await inspect(file, setMessage);
      setBackup(result);
      setMessage("Backup verified. All file checksums match.");
    } catch {
      setMessage(
        "Couldn’t verify this backup. Choose the original VaultMM ZIP and check that the download finished.",
      );
    } finally {
      setBusy(false);
    }
  }

  async function restore() {
    if (!backup || busy) return;
    setBusy(true);
    dialog.current?.close();
    const { data, entries, hashes } = backup;
    const staged: Staged[] = [];
    try {
      setMessage("Preparing restore…");
      await send("discard", "[]");
      for (const p of data.photos) {
        const name = `photos/${p.id}.webp`;
        const image = entries.get(name);
        if (!image) throw new Error("Photo missing");
        setMessage(
          `Restoring photo ${staged.length + 1} of ${data.photos.length}…`,
        );
        const upload: Staged = await send("photo", image);
        staged.push(upload);
        if (upload.hash !== hashes[name]) throw new Error("Upload changed.");
      }
      setMessage("Saving the catalog…");
      await send("restore", JSON.stringify({ data, staged }));
      window.location.replace("/admin");
    } catch {
      if (staged.length)
        await send("discard", JSON.stringify(staged.map((p) => p.id))).catch(
          () => {},
        );
      setMessage(
        "Couldn’t confirm the restore. Check My albums and your connection before trying again.",
      );
      setBusy(false);
    }
  }
  const published = backup?.data.albums.filter((a) => a.published).length ?? 0;
  return (
    <>
      <input
        type="file"
        accept=".zip,application/zip"
        className="block w-full text-sm file:mr-3 file:rounded-full file:border file:border-rule file:px-4 file:py-3"
        aria-label="Choose VaultMM ZIP"
        disabled={busy}
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file) void check(file);
        }}
      />
      <p role="status" className="mt-4 text-sm">
        {message}
      </p>
      {backup && !busy && (
        <div className="mt-4">
          <p className="label mb-3">
            {backup.data.albums.length - published} drafts · {published}{" "}
            published · {backup.data.photos.length} photos
          </p>
          {empty ? (
            <Button onClick={() => dialog.current?.showModal()}>
              Restore collection…
            </Button>
          ) : (
            <p className="text-sm text-muted">
              This catalog already has albums. No changes were made.
            </p>
          )}
          <dialog
            ref={dialog}
            aria-label="Confirm restore"
            className="max-w-[min(90vw,28rem)] rounded-xl bg-paper p-6"
          >
            <h3 className="font-display text-3xl">
              Restore {backup.data.albums.length} copies?
            </h3>
            <p className="my-4">
              Only restore a backup you trust. {published} published copies will
              be visible in the public collection. Drafts stay private.
            </p>
            <div className="flex justify-end gap-5">
              <Button variant="text" onClick={() => dialog.current?.close()}>
                Cancel
              </Button>
              <Button onClick={restore}>Confirm restore</Button>
            </div>
          </dialog>
        </div>
      )}
    </>
  );
}
