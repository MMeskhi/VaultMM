import { connection } from "next/server";
import { ArchiveHeader, Colophon } from "@/components/archive-header";
import { Volume } from "@/components/volume";
import { publishedDiscCount } from "@/db/catalog";

export default async function Home() {
  await connection();
  const cdCount = await publishedDiscCount();
  return (
    <div className="poster">
      <div
        data-volume=""
        className="mx-auto flex min-h-svh max-w-page flex-col px-margin"
      >
        <ArchiveHeader />
        <div className="volume-body flex flex-1 flex-col">
          <Volume count={cdCount} />
          <Colophon index="VMM-CD-001" />
        </div>
      </div>
    </div>
  );
}
