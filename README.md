# VaultMM

Personal, manually curated physical media archive. The homepage shows the owner's physical CD count. The music gallery counts published albums separately. See the [roadmap](ROADMAP.md).

Starting on a new computer or in a fresh Codex chat? Read [the project context](PROJECT_CONTEXT.md) for the latest milestone, design decisions, implementation map and local data setup.

## Local development

Use Node.js 24 and the pnpm version pinned in package.json. No API keys or hosted accounts are needed.

On Windows PowerShell with Corepack installed, run these commands from the repository root.

```powershell
corepack.cmd pnpm install --frozen-lockfile
corepack.cmd pnpm dev
```

Open [localhost:3000](http://localhost:3000) or the address printed by Next.js. If pnpm is already on PATH, use `pnpm` in place of `corepack.cmd pnpm`.

## Manage your collection

Open [Admin](http://127.0.0.1:3000/admin) and select **Add album**. Artist and title are required. Each album represents an owned copy. Set the packaging and disc count before picking images. Enter a title and optional duration for each numbered track. Press Enter or select **Add track** for the next row. To fill several rows, paste one track per line into an empty title field with an optional trailing duration such as `4:22`. Private fields stay in the editor.

New entries start as drafts. Check **Publish on /music** and save to include an album in [Music](http://127.0.0.1:3000/music). Clear it to unpublish. Changing the packaging preserves saved photos until you remove them. Uploaded images are rotated using their orientation metadata and converted to WebP up to 2400 pixels. Keep your originals.

Drizzle applies migrations from `drizzle/` on first access. The embedded PostgreSQL database (PGlite) stores entries and processed photos together in the ignored `vault-data/` folder. Stop the server before backing up the entire folder. Run only one server per data directory. Generate migrations after editing the schema with `corepack.cmd pnpm exec drizzle-kit generate`, then restart the server.

Without hosted credentials, editing is available only on the local development server. Keep it on loopback. For phone access, follow [the hosted setup](HOSTING.md) to configure Better Auth, PostgreSQL and a private R2 bucket. Setting hosted credentials switches to a separate database. Local entries stay on disk until you explicitly copy them.

## Handling an album

Choose a published release in [Music](http://127.0.0.1:3000/music). Tap the cover or pull its right edge to the left. Pick up a disc, drag its face to tilt it, tap to flip it or drag the rim to spin. Pinch or use the zoom buttons for a closer look. The focused viewer also accepts arrow keys to turn, F to flip, Enter to open or pick up, and Escape to return. Photos opens the scans and booklet pages.

In **Photos**, select a surface and use **Take photo** or **Choose file**. Keep the camera parallel to the print. Match the outline, including the disc rim and centre hole or the sleeve notch. Hold spines horizontally with the text reading left to right. Live camera guides require camera access on HTTPS or localhost. If that’s unavailable, use your device camera and frame the result afterwards.

Drag to position the image, pinch or use the zoom slider, and straighten the edges against the grid. Arrow keys nudge the image when a slider is not focused. **Use photo** keeps only the framed area. Booklet pages can use their original aspect ratio. **Adjust crop** reopens the original while the photo is staged. **Preview in 3D** shows the result before upload. Saving sends only the cropped files, so keep your originals.

| Packaging         | How it opens                                                                     |
| ----------------- | -------------------------------------------------------------------------------- |
| Jewel case        | Swing the clear lid to the left.                                                 |
| Double jewel case | Open the lid, then choose **Turn tray** or press T to reveal the back tray.      |
| Digipak           | Unfold both wings to expose the centre panel and moulded trays.                  |
| Digisleeve        | Open the gatefold and slide discs up from their paper pockets.                   |
| Cardboard sleeve  | Slide the disc sideways through the notched edge. Two discs exit opposite edges. |
| Box set           | Lift off the lid and set it beside the box.                                      |
| Other             | Open a cloth-bound folio with an elastic strap.                                  |

These are representative layouts. Two-disc copies have two physical positions. Releases with three or more discs use a selector to load each disc into a single position.

The viewer loads Three.js on demand on the album page and in the editor’s 3D preview. WebGL textures use the same-origin `/artwork/[id]?texture` route, which checks photo visibility before reading and resizing the image. The originals retain their existing delivery path. No public bucket or additional browser permissions are needed.

## Verification

| Command                       | Purpose                                             |
| ----------------------------- | --------------------------------------------------- |
| `corepack.cmd pnpm check`     | Check formatting, imports and lint rules with Biome |
| `corepack.cmd pnpm test`      | Test catalog, storage, access, framing and viewer   |
| `corepack.cmd pnpm format`    | Apply formatting                                    |
| `corepack.cmd pnpm typecheck` | Generate route types and run TypeScript             |
| `corepack.cmd pnpm build`     | Build the production site                           |
| `corepack.cmd pnpm start`     | Serve the production build                          |

The cover page lives in `src/app/(public)/page.tsx`. The [design system](DESIGN.md) describes the tokens in `src/app/globals.css` and shared controls in `src/components/ui/`. The interactive cover uses `src/components/volume.module.css`. Use `@/` for imports from `src/`.
