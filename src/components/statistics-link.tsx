import Link from "next/link";

export function StatisticsLink() {
  return (
    <Link
      href="/collection/statistics"
      prefetch={false}
      className="inline-flex min-h-11 items-center gap-2 font-medium hover:text-focus"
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
    </Link>
  );
}
