# VaultMM

Personal media archive built with Next.js App Router, React, strict TypeScript and Tailwind CSS. The first page is a static cover for a collection of 30 CDs. The count is provisional until the catalog is connected. See the [roadmap](ROADMAP.md) for the planned collection, dashboard and interactive viewer.

## Local development

Use Node.js 24 and the pnpm version pinned in package.json. No API keys, database or environment files are needed for the starter.

On Windows PowerShell with Corepack installed, run these commands from the repository root.

```powershell
corepack.cmd pnpm install --frozen-lockfile
corepack.cmd pnpm dev
```

Open [localhost:3000](http://localhost:3000) or the address printed by Next.js. If pnpm is already on PATH, use `pnpm` in place of `corepack.cmd pnpm`.

## Verification

| Command                       | Purpose                                             |
| ----------------------------- | --------------------------------------------------- |
| `corepack.cmd pnpm check`     | Check formatting, imports and lint rules with Biome |
| `corepack.cmd pnpm format`    | Apply formatting                                    |
| `corepack.cmd pnpm typecheck` | Generate route types and run TypeScript             |
| `corepack.cmd pnpm build`     | Build the production site                           |
| `corepack.cmd pnpm start`     | Serve the production build                          |

The cover page lives in `src/app/(public)/page.tsx`. The [design system](DESIGN.md) describes the tokens in `src/app/globals.css` and shared controls in `src/components/ui/`. The interactive cover uses `src/components/volume.module.css`. Use `@/` for imports from `src/`.
