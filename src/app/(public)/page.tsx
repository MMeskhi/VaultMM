import { connection } from "next/server";
import { Colophon } from "@/components/archive-header";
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
        <Volume count={cdCount} />
        <Colophon index="VMM-CD-001" />
      </div>
    </div>
  );
}
