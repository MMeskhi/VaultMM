import { matchReason } from "@/catalog/editor";
import type { OwnedCopy } from "@/db/catalog";

export function editionLine(copy: OwnedCopy) {
  return [copy.editionYear, copy.catalogNumber, copy.country]
    .filter(Boolean)
    .join(" · ");
}

export function Duplicates({
  copies,
  album,
}: {
  copies: OwnedCopy[];
  album: Parameters<typeof matchReason>[0];
}) {
  const matches = copies.flatMap((copy) => {
    const reason = matchReason(album, copy);
    return reason ? [{ copy, reason }] : [];
  });
  if (!matches.length) return null;
  return (
    <aside
      role="status"
      className="my-4 border-l-2 border-signal bg-signal/8 px-4 py-3 text-sm"
    >
      <strong>Already in your collection?</strong>
      {matches.map(({ copy, reason }) => (
        <p className="my-1 wrap-anywhere" key={copy.id}>
          {reason} ·{" "}
          <a
            className="underline"
            href={`/admin?edit=${copy.id}`}
            target="_blank"
            rel="noreferrer"
          >
            {copy.title} — {copy.artist} ·{" "}
            {copy.published ? "Published" : "Draft"} ↗
          </a>
          <span className="block text-xs text-muted">{editionLine(copy)}</span>
        </p>
      ))}
      <span className="text-muted">You can still save a separate copy.</span>
    </aside>
  );
}
