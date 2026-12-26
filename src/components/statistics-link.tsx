import { ArchiveLink } from "./archive-motion";

export function StatisticsLink({ current }: { current: boolean }) {
  return (
    <ArchiveLink
      href="/collection/statistics"
      prefetch={!current}
      aria-current={current ? "page" : undefined}
    >
      <svg
        aria-hidden="true"
        width="18"
        height="18"
        viewBox="0 0 18 18"
        fill="none"
        stroke="currentColor"
        strokeWidth="2.5"
      >
        <path d="M3 16V9m6 7V2m6 14V6" />
      </svg>
      Statistics
    </ArchiveLink>
  );
}
