import type { ComponentProps } from "react";
import { ArchiveLink } from "./archive-motion";
import { HomeLink } from "./ritual/home-link";
import { StatisticsLink } from "./statistics-link";

export const shelfEntry = "/collection?view=shelf";

export function ArchiveHeader({
  page,
  onBrowse,
}: {
  page?: "collection" | "statistics";
  onBrowse?: ComponentProps<typeof ArchiveLink>["onNavigate"];
}) {
  return (
    <header className="mast">
      <HomeLink className="wordmark" aria-label="VaultMM home">
        <span className="mark" aria-hidden="true" />
        VaultMM
      </HomeLink>
      <nav aria-label="Archive">
        <ArchiveLink
          href={onBrowse ? shelfEntry : "/collection"}
          onNavigate={onBrowse}
          aria-current={page === "collection" ? "page" : undefined}
        >
          <svg
            aria-hidden="true"
            width="17"
            height="16"
            viewBox="0 0 17 16"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.6"
          >
            <path d="M2 1v14M6 1v14M10 1v14M13 1l3 14" />
          </svg>
          Collection
        </ArchiveLink>
        <StatisticsLink current={page === "statistics"} />
      </nav>
    </header>
  );
}

export function Colophon({ index }: { index: string }) {
  return (
    <footer className="colophon label">
      <span className="flex items-center gap-3">
        <i className="register" aria-hidden="true" />
        Mikheil Meskhi
      </span>
      <span className="hidden sm:inline">
        Analog Archive <span className="text-focus">/</span> 1999
      </span>
      <span className="flex items-center gap-4">
        {index}
        <i className="barcode hidden sm:inline-block" aria-hidden="true" />
      </span>
    </footer>
  );
}
