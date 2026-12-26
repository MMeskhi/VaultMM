# VaultMM

Personal, manually curated physical media archive. The homepage counts physical discs in published albums. The music gallery counts published albums separately. See the [roadmap](ROADMAP.md).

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

Open [Admin](http://127.0.0.1:3000/admin) and select **Add album**. Scan a barcode, choose a photo, type the digits, or use **Search without a barcode**. **Enter manually** works without a lookup. Review the match and choose **Use these details** to fill empty fields. An artist and title are enough to save a copy. A duplicate warning lets you compare another entry without preventing a second copy.

When there are several editions, compare the thumbnails and scan coverage. **Match my copy** accepts the number printed on the spine or disc and your packaging. A unique closest match appears first. A tick indicates likely coverage based on the image labels. Open **Browse release artwork** and use **Artwork from** or **Find other editions** to borrow an individual scan. Verify that it matches your copy before framing it. Borrowing keeps your chosen edition and tracklist.

For a specific edition, check **Case or sleeve** before applying the details. Leave **Fill empty views with release artwork** checked to prepare matching artwork in the background. Tap any thumbnail to crop, replace or discard it. Check the inside panels together and use **Swap sides** if needed. **Preview** shows the result on the 3D package. Saved photos and photos you added yourself take priority. You can still browse alternatives manually.

**Add booklet** imports the available pages in one batch. Check their order in **Booklet** and move new pages earlier or later before saving. Pages keep their original proportions. **Save draft & scan next** waits for pending artwork, or choose **Skip remaining & save** to keep what has loaded. If a download fails, use **Retry artwork** or save without it. Review imported scans and confirm permission before publishing.

The overview lets you edit sections in any order. Check **Packaging** before choosing artwork. Select **Tracklist** to edit individual tracks, press Enter to advance, or paste one track per line into an empty title. A trailing duration such as `4:22` is optional. **Review & notes** keeps private details separate from the public review.

In **My albums**, resume the latest draft or swipe through recent copies. Search by title, artist, barcode, catalog number, label or genre. Combine **Drafts** or **Published** with a filter to find missing photos, empty disc tracklists, missing details or possible duplicates. Photo counts cover package and disc surfaces, excluding optional booklet pages. Older albums without a known creation date sort last under **Recently added**.

To change multiple copies, filter the list, tap **Select**, check the copies and choose **Edit…**. Review their existing genres, record label or country before replacing one field. Changes to published copies are public immediately.

To remove test entries, open **My albums**, tap **Select**, choose up to 50 copies and tap **Delete…**. Check the edition, last edit and publication status before choosing **Delete permanently**. This removes each selected copy, its stored photos and notes, and its unfinished edits in this browser. You can’t undo it. If file removal is interrupted, choose **Retry cleanup** in **My albums**. Your original camera photos are unaffected.

**Album ratings and favorites** — Give an album 1 to 5 stars in half steps or leave it unrated. In Tracklist, tap a star next to a song to mark a public favorite. Use the collection sort menu to sort by rating or set a minimum score.

**Collection → Statistics** shows public totals by currency for published copies. Enter a price like `35 GEL` or `$12.50`. Amounts without a currency count as USD, including previously saved prices. Notes and ambiguous prices are skipped. A single price in a currency can be inferred from its total, as can a price from a change in totals. Only the owner sees the average. Acquisition dates determine the growth chart and the most recent purchases. The page omits exact dates and shops.

**Save draft** keeps an album private. **Save draft & scan next** starts another entry and lists recent saves in this tab. **Publish…** opens a separate confirmation. On a public entry, **Save changes** updates the public album and **Make private…** removes it from public view.

Unsaved edits and accepted photo crops are backed up in this browser when storage is available. Open the catalog on the same device and browser to resume. Saving or discarding clears the backup. Use a private draft for durable storage across devices. Keep your original photos separately. Changing packaging preserves saved photos until you remove them. Uploads are oriented and converted to WebP up to 2400 pixels.

Drizzle applies migrations from `drizzle/` on first access. The embedded PostgreSQL database (PGlite) stores entries and processed photos together in the ignored `vault-data/` folder. Stop the server before backing up the entire folder. Run only one server per data directory. Generate migrations after editing the schema with `corepack.cmd pnpm exec drizzle-kit generate`, then restart the server.

Without hosted credentials, editing is available only on the local development server. Keep it on loopback. For phone access, follow [the hosted setup](HOSTING.md) to configure Better Auth, PostgreSQL and a private R2 bucket. Setting hosted credentials switches to a separate database. Local entries stay on disk until you explicitly copy them.

## Back up and restore

Open **My albums → Backups → Download ZIP**. Save the file privately. It contains unencrypted drafts, notes, purchase history, tracklists, ratings, artwork references and saved WebP files. Save unfinished browser edits first and keep your original camera files separately. Account credentials and sign-in sessions are excluded.

Choose the downloaded ZIP under **Restore from ZIP** to verify its contents locally. Verify it before relying on the backup. Keep the original ZIP intact. The CSV is a spreadsheet summary and the JSON is a metadata export. Only the ZIP can restore photos.

To restore, open **Backups** in an empty catalog, select a trusted ZIP, review the counts and confirm. Published copies become public immediately. Stay on the page until My albums returns. A failed restore leaves the catalog unchanged. If the connection drops, check My albums before retrying. Never clear your only copy to test a backup.

The format uses standard ZIP without ZIP64. Keep archives below 4 GiB and 65,535 entries. Browser memory and hosting limits can be lower. Hosted restores send photos individually and catalog metadata in a single request. For large collections retain a separate database and object storage backup.

## Customize a copy

In **My albums**, add or edit an album. Open **Packaging**, choose the case and disc count, then expand **Customize packaging**. The diagram shows the open case. Moving a disc to an occupied position swaps the discs and keeps their tracklists and label photos together.

- Choose black, white or clear trays for jewel cases and Digipaks. A photo of a tray keeps its original color.
- Choose two, three or four Digipak panels. To display three discs in a standard three-panel case, select **Show all three discs together**.
- On a Digisleeve, the orange edges mark the openings. One pocket can open toward the spine. Digisleeves and cardboard sleeves can have thumb notches.
- Choose a booklet pocket on any free Digipak panel. Digisleeves always keep the booklet inside the left panel.
- Enable **Outer slipcase** to add a jacket that slides off when the case opens. It uses the covers until you add separate slipcase photos.

Use **Preview** to try the model. Return to the editor, tap **Done**, then save the album. **Reset layout** restores the standard arrangement for that case. Saved photos remain available in **Artwork**.

## Reading and arranging booklets

Open the case and choose **Take out booklet**. Tap the inside cover of a jewel case or the full left panel of a Digisleeve to take the booklet out directly. A Digisleeve booklet slides out through the left edge and returns to the same slot. You can also open a booklet thumbnail under release details.

For a jewel case with a booklet in its lid, **Front** and **Inside cover** are the first and last pages. Add the intervening pages in **Booklet**. If there is no separate inside-cover scan, the last booklet page faces the disc. A standard two-disc case with a disc on the lid still uses **Inside cover** for that tray.

Drag a page with your finger or mouse, or use the arrows. Release a short drag to let the page fall back. The slider jumps to a page. Tap a page to zoom, drag to read and tap again to fit. **Spread** shows the cover by itself, then pages 2 and 3 together, and so on. Choose **Single** for scans that already contain both halves of a spread. Close with **Return booklet** or Escape.

In **Artwork → Booklet**, choose **Import all booklet scans** to append the available scans tagged Booklet for your linked edition. To use another edition, open **Browse release artwork**, select it under **Artwork from** and import with the browser open. Existing pages stay in place. The importer skips images already in use or dismissed. Check the order after a retry because newly downloaded pages go at the end.

For a scan with two pages, choose **Split**. Drag the line to the fold or adjust the slider, then choose **Split into two**. The left and right pages take the scan’s place. **Undo split** reverses the last split before you rearrange or edit those pages. Use the arrows to move saved or new pages. **Replace** keeps the page in place. Check the result with **Read booklet** before saving. Saving makes removals and replacements permanent.

## Handling an album

Open [Collection](http://127.0.0.1:3000/collection) to browse published copies. Shelves fill from the bottom left, one stack at a time. Drag sideways or use the cabinet arrows on desktop. On mobile, swipe between stacks or use the slider and arrows to preview individual albums. With a spine focused, use ↑ and ↓ within a stack or ← and → to move between stacks. Click or tap a spine, press Enter on it or tap the mobile preview to open the viewer. The selected cover lifts out and stays visible while the 3D case prepares. Slow scans can appear first as generated prints. Reduced motion skips the animation.

Switch to **Grid** for covers or **List** for details. Search by artist, title, year, label, catalog number or packaging and share the resulting URL. Choose **Custom** in the sort menu, then **Arrange** to move albums up or down. Each visit starts on Shelf. This browser remembers your sort and custom order.

In the album viewer, tap the cover or pull its right edge left to open it. Pull the left edge right to close. A short, slow pull settles back. A flick can finish the movement. Drag the case to rotate and tap to stop it coasting.

Tap a disc or drag it upward to lift it. On a sleeve you can also pull the exposed disc toward the pocket opening. Drag the face to tilt, tap to flip, or flick the rim to spin. Tap to stop the spin. Pull the center down to return the disc to its own tray or pocket. The case returns to the angle and zoom you were using.

Pinch or use the zoom buttons for a closer look. The focused viewer also accepts arrow keys to turn, F to flip, Enter to open or pick up, and Escape to return. Inspect the printed surfaces on the model. Open the case to read an available booklet.

Tilt a jewel case to catch the light on its clear lid, or flip a disc and tilt it to move the rainbow reflections. The lid and disc cast shadows as you lift them. Paper grain and lighting appear only in the 3D viewer and editor preview. The photo reader shows the original scans.

**Guided capture** on the overview or in Artwork walks through empty views. Keep the corners visible, tap **Capture**, then check the crop and any blur, glare or framing hints. Use **Retake**, **Skip** or **Use & next**. The camera stays available between views. **Finish** keeps accepted shots and closes the camera. Review thumbnails together and tap one to replace it. Add booklet pages separately. If live camera access is unavailable, use **Choose file** or **Use device camera**.

In **Artwork**, select a surface and use **Take photo** or **Choose file**. For a cover or booklet page, leave all four corners visible against a contrasting surface. The editor looks for straight edges locally and corrects clear perspective distortion after capture. **Adjust corners** lets you refine the result, and **Undo correction** brings back the original. If the outline is missed, select **Fix perspective**, drag the dots onto the print or try **Find edges**, then **Apply corners**. Arrow keys move a focused dot.

**Fit** includes the whole image and may leave white margins. **Fill** covers the frame and can trim edges. Drag to position, pinch to zoom, or straighten against the grid. Align discs with the rim and center hole. Booklet pages can use their original aspect ratio. Live camera guides require camera access on HTTPS or localhost.

VaultMM generates the **spine** from the front cover’s colors and the album details. It uses the back cover if the front is missing and a neutral palette if neither is available. The shelf and 3D case share the same single-line print. The artist and title keep their original capitalization and scale to leave room for the catalog number on the right. Hover or focus a densely printed spine to read it at a larger width, or tap the strip in the editor or on the album page to enlarge it. Changing the cover or release details updates the design automatically.

**Browse release artwork** stays open between crops and marks images in use. Archive scans skip automatic perspective correction. **Use photo** stages a crop, **Adjust crop** reopens the original while staged, and **Preview** shows the result before upload. Saving sends only the cropped files, so keep the originals separately.

| Packaging         | How it opens                                                                |
| ----------------- | --------------------------------------------------------------------------- |
| Jewel case        | Swing the clear lid to the left.                                            |
| Double jewel case | Open the lid, then choose **Turn tray** or press T to reveal the back tray. |
| Digipak           | Unfold two to four panels to expose the trays and any booklet pocket.       |
| Digisleeve        | Open the gatefold and slide a disc out through its outer or inner edge.     |
| Cardboard sleeve  | Slide the disc sideways out of the sleeve. Two discs exit opposite edges.   |
| Box set           | Lift off the lid and set it beside the box.                                 |
| Other             | Open a cloth-bound folio with an elastic strap.                             |

Two-disc copies have two physical positions. A configured Digipak can show up to four discs together with one per panel. Other larger sets use a selector to load one disc at a time.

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
