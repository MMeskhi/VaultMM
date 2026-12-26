import { ArchiveLink } from "./archive-motion";
import { StatisticsLink } from "./statistics-link";

export const shelfEntry = "/collection?view=shelf";

export function ArchiveHeader({
  page,
}: {
  page?: "collection" | "statistics";
}) {
  return (
    <header className="mast">
      <ArchiveLink
        href="/"
        prefetch={page ? true : undefined}
        className="wordmark"
        aria-label="VaultMM home"
      >
        <span className="mark" aria-hidden="true" />
        VaultMM
      </ArchiveLink>
      <nav aria-label="Archive">
        <ArchiveLink
          href={page ? "/collection" : shelfEntry}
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
        Analog Archive <span className="text-focus">/</span>{" "}
        {new Date().getFullYear()}
      </span>
      <span className="flex items-center gap-4">
        {index}
        <svg
          className="hidden sm:block"
          aria-hidden="true"
          width="84"
          height="28"
          viewBox="0 0 84 28"
          fill="none"
        >
          <path
            d="M0 14h43M6 9h32M17 4h24M6 19h32M17 24h24"
            stroke="currentColor"
            strokeWidth="2"
          />
          <circle cx="54" cy="14" r="13" fill="var(--color-signal)" />
          <circle cx="54" cy="14" r="4" fill="var(--color-paper)" />
          <path
            d="M54 1a13 13 0 0 1 0 26M61 1a13 13 0 0 1 0 26M68 1a13 13 0 0 1 0 26"
            stroke="currentColor"
            strokeWidth="1.5"
          />
        </svg>
      </span>
    </footer>
  );
}
