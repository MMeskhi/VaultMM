export default function Home() {
  return (
    <div className="mx-auto flex min-h-svh max-w-[110rem] flex-col px-[6vw]">
      <header className="flex items-center justify-between border-b py-6">
        <span className="text-3xl font-bold tracking-[-0.08em]">VaultMM</span>
        <span className="caption">Personal archive</span>
      </header>
      <main className="grid flex-1 items-center gap-12 py-12 md:grid-cols-2">
        <div>
          <p className="caption flex items-center gap-3">
            <span className="size-2.5 rounded-full bg-[#da4425]" />
            Vol. 01 &nbsp; / &nbsp; Music
          </p>
          <h1 className="my-8 text-[clamp(4rem,18vw,18rem)] leading-[0.86] tracking-[-0.075em] md:text-[min(11vw,12rem)]">
            Compact
            <br />
            Discs
          </h1>
          <p className="caption">30 CDs in the collection</p>
        </div>
        <div aria-hidden="true" className="jewel-case">
          <div className="disc" />
        </div>
      </main>
      <footer className="caption flex justify-between border-t py-6">
        <span>Mikheil Meskhi</span>
        <span>MM — 001</span>
      </footer>
    </div>
  );
}
