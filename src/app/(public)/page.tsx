import { connection } from "next/server";
import { StatisticsLink } from "@/components/statistics-link";
import { Volume } from "@/components/volume";
import { publishedDiscCount } from "@/db/catalog";

export default async function Home() {
  await connection();
  const cdCount = await publishedDiscCount();

  return (
    <div className="mx-auto flex min-h-svh max-w-page flex-col px-margin">
      <header className="flex items-center justify-between border-b border-rule py-4 md:py-6">
        <span className="flex items-center gap-2.5 text-[1.65rem] font-semibold tracking-[-0.065em]">
          <span
            aria-hidden="true"
            className="grid size-8 place-items-center rounded-full bg-ink"
          >
            <span className="size-3 rounded-full border-4 border-signal bg-paper" />
          </span>
          VaultMM
        </span>
        <StatisticsLink />
      </header>
      <main className="archive-grid flex-1 items-center gap-y-12 py-12 md:py-20">
        <Volume count={cdCount} />
      </main>
      <footer className="label flex items-center justify-between border-t border-rule py-6 text-muted">
        <span>Mikheil Meskhi</span>
        <span className="flex items-center gap-4 max-[23rem]:[&>span]:hidden">
          VMM-CD-001
          <span
            aria-hidden="true"
            className="h-6 w-20 bg-[repeating-linear-gradient(90deg,currentColor_0_2px,transparent_2px_4px,currentColor_4px_5px,transparent_5px_6px,currentColor_6px_10px,transparent_10px_13px,currentColor_13px_14px,transparent_14px_17px)] text-ink"
          />
        </span>
      </footer>
    </div>
  );
}
