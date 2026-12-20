import { useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import type { DashboardCopy } from "@/db/catalog";

const fields = { genres: "Genres", label: "Record label", country: "Country" };
export function BulkEdit({
  selection,
  onSaved,
}: {
  selection: DashboardCopy[];
  onSaved: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const [field, setField] = useState<keyof typeof fields>("genres");
  const [value, setValue] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function save() {
    if (!value.trim() || busy) return;
    setBusy(true);
    try {
      const res = await fetch("/admin/bulk", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          copies: selection.map(({ id, updated }) => ({ id, updated })),
          field,
          value,
        }),
      });
      const result = await res.json();
      if (result.edited) {
        ref.current?.close();
        onSaved();
      } else setError(result.error);
    } catch {
      setError("Couldn’t confirm the change. Reload to check the catalog.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <Button
        variant="text"
        disabled={!selection.length}
        onClick={() => {
          setError("");
          setValue("");
          ref.current?.showModal();
        }}
      >
        Edit…
      </Button>
      <dialog
        ref={ref}
        aria-label="Edit selected albums"
        className="w-[calc(100%-2rem)] max-w-lg rounded-xl bg-paper p-6"
        onCancel={(e) => {
          if (busy) e.preventDefault();
        }}
      >
        <h2 className="font-display text-3xl">
          Edit {selection.length} {selection.length === 1 ? "album" : "albums"}
        </h2>
        <p className="my-3 text-sm">
          Replace one field on every selected copy. Published changes will be
          visible immediately.
        </p>
        <select
          aria-label="Field"
          value={field}
          disabled={busy}
          className="min-h-11 w-full border-b border-rule bg-paper"
          onChange={(e) => {
            setField(e.target.value as keyof typeof fields);
            setValue("");
          }}
        >
          {Object.entries(fields).map(([key, label]) => (
            <option key={key} value={key}>
              {label}
            </option>
          ))}
        </select>
        <input
          aria-label="New value"
          placeholder="New value"
          disabled={busy}
          className="my-3 min-h-11 w-full rounded-md border border-rule px-3"
          maxLength={300}
          value={value}
          onChange={(e) => setValue(e.target.value)}
        />
        <p className="label my-2">Current values</p>
        <ul className="max-h-[30dvh] divide-y divide-rule overflow-auto border-y border-rule text-sm">
          {selection.map((a) => (
            <li className="py-2 wrap-anywhere" key={a.id}>
              <strong>{a.title}</strong> · {a.artist} ·{" "}
              {a.published ? "Published" : "Draft"}
              <div className="text-muted">{a[field] || "Empty"}</div>
            </li>
          ))}
        </ul>
        {error && (
          <p role="alert" className="text-focus">
            {error}{" "}
            <a href="/admin" className="underline">
              Reload
            </a>
          </p>
        )}
        <div className="mt-4 flex justify-end gap-5">
          <Button
            variant="text"
            disabled={busy}
            onClick={() => ref.current?.close()}
          >
            Cancel
          </Button>
          <Button disabled={busy || !value.trim()} onClick={save}>
            {busy ? "Saving…" : "Apply changes"}
          </Button>
        </div>
      </dialog>
    </>
  );
}
