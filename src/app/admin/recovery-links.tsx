"use client";

import { useEffect, useState } from "react";
import { unfinished } from "./recovery";

export function RecoveryLinks({ hosted }: { hosted: boolean }) {
  const [entries, setEntries] = useState<
    Awaited<ReturnType<typeof unfinished>>
  >([]);
  useEffect(() => {
    function refresh() {
      unfinished(hosted)
        .then(setEntries)
        .catch(() => {});
    }
    refresh();
    window.addEventListener("pageshow", refresh);
    return () => window.removeEventListener("pageshow", refresh);
  }, [hosted]);
  if (!entries.length) return null;
  return (
    <aside className="mb-5 border-l-2 border-signal bg-signal/8 px-4 py-3">
      <p className="label mb-1 text-focus">Unfinished on this device</p>
      {entries.map(({ id, title }) => (
        <a
          className="block py-2 text-sm underline wrap-anywhere"
          key={id}
          href={`/admin?edit=${encodeURIComponent(id)}`}
        >
          Resume {title} →
        </a>
      ))}
    </aside>
  );
}
