# VaultMM project context

VaultMM is Mikheil Meskhi’s personal archive of physical media. Music is the first volume. Movies are next. The goal is to let a visitor handle a specific copy as they would at home, from pulling open its case to turning over the disc. The owner should be able to add that copy from a phone while holding it.

## Where we left off

**Booklet placement** follows the physical package. In a jewel case or swing-tray double case, the front and inside cover leave the lid together. Use the last booklet scan for the inside cover when that photo is missing. A standard two-disc case with two fixed trays retains the left tray scan. Digisleeve booklets always slide horizontally from behind the full left print, even when an older layout specified a different pocket. A left disc gets its own layer. Only Digipaks use the configurable booklet flap.

**Interactive booklets** use the existing Booklet photos in position order. The [scene](src/components/player/scene.ts) lifts a visible booklet out of the open case and returns it on close. Packages without a modeled booklet open the reader directly. The [reader](src/components/player/reader.tsx) defaults to a single page on phones and spreads for longer booklets on wide screens. [Page turns](src/components/player/booklet.tsx) follow the pointer during a drag, preload neighboring scans and respect reduced motion. The viewer waits for the booklet to return before folding the case. The regular Photos gallery still steps through all artwork.

**Artwork → Booklet** imports eligible tagged scans from the linked release or the edition selected in the open artwork browser. Downloads continue past a failed scan. Retrying appends missing scans without duplicating pages already in use. The [split preview](src/app/admin/split-booklet.tsx) lets the owner adjust the fold on saved or staged spreads. Both halves retain archive provenance. The left inherits the original page ID until save. Saved scans use an owner-only, same-origin full-size preview for the canvas.

The editor supports moving, replacing, removing and previewing saved and staged pages together. Recovery keeps the local page identities and order. The [save route](src/app/admin/save/route.ts) validates the [page sequence](src/catalog/booklet.ts) against this copy inside the existing transaction and reuses photo positions. No migration is required. Local Chrome checks covered import, retry, splitting, undo, page order, recovery and saving. Verify a large booklet on iPhone and hosted storage separately.

**Packaging → Customize packaging** opens a [diagram and controls](src/app/admin/configurator.tsx) for each copy. Optional `layout` in the album JSON travels through recovery, saves and backups without a migration. [layoutPlan](src/catalog/album.ts) maps disc numbers to positions counted from zero on the left of the open case. Keep the editor, capture guides, missing-photo counts, spine and public viewer in sync. Existing albums keep the default layout. Choosing a Digipak panel count explicitly enables a separate tray for each disc that fits. A free Digipak panel can hold a booklet pocket. The [slipcase](src/components/player/slipcase.ts) falls back to the cover photos. A phone-width Chrome trial covered saving and reopening a custom Digipak, an inner Digisleeve opening and reversed swing trays. A physical iPhone check remains open.

**My albums → Backups** offers owner-only [ZIP, JSON and CSV downloads](src/app/admin/backup/files/route.ts). The [browser check](src/catalog/check-backup.ts) verifies the original ZIP locally. Restore requires an empty catalog and explicit confirmation of publication status. Temporary photos use detached rows marked with a restore hash. The [transaction](src/db/backup.ts) preserves IDs, private details, positions and publication flags. Retry or hosted cleanup can remove abandoned uploads after 24 hours. No migration is needed. An isolated local browser trial restored 31 copies with 48 photos and compared the second export. Hosted storage and physical iPhone verification remain open.

The owner’s [My albums dashboard](src/app/admin/catalog-list.tsx) has cover thumbnails, a draft shortcut, recent copies, publication tabs, search, sorting, completeness checks and possible duplicate flags. [Bulk editing](src/app/admin/bulk/route.ts) replaces one field (genres, label or country) across up to 50 reviewed copies with transactional version checks. Creation dates are server-generated in private JSON on first save. Older copies stay undated. The [dashboard query](src/db/catalog.ts) returns counts and missing surfaces without sending private notes or tracklists. No migration required.

Album thumbnails, the static cover and the 3D viewer use the same [photo reader](src/components/player/reader.tsx). Open a specific scan by ID or a model surface by role. Swipe or use the arrows to change photos. Tap to zoom and drag to inspect details without leaving the album.

Follow the [next priorities and five-album checklist](ROADMAP.md#next-priorities). After the phone and hosted checks, tackle physical album improvements, the virtual shelf and statistics. Defer front-cover AI recognition.

The [album editor](src/app/admin/editor.tsx) combines the owner’s chosen overview (B) and quick cataloging (C). Add album starts with barcode, text search or manual entry. Review a result, then open the overview or save privately and scan the next CD. The owner verified the earlier [phone prototype](BARCODE_AUTOFILL.md) on more than ten barcoded releases and one CD without a barcode. The integrated flow has been checked in a local desktop browser at desktop and mobile widths with a separate PGlite catalog. The owner completed the integrated phone trial and flagged repeated artwork browsing and angled photos. The revised cropper still needs a physical phone check.

The edition list fetches nearby archive indexes and cover thumbnails. [Match my copy](src/catalog/edition.ts) compares barcode, catalog number and packaging. A unique match comes first. Artwork coverage never selects the edition. The owner can borrow one scan at a time from editions with the same title and artist. Keep the source release in private artwork provenance and the selected release on the album.

**Guided capture** queues empty model views for the current packaging and disc count. It shares a camera stream between steps, supports the file picker, reuses the cropper and gives advisory [quality checks](src/app/admin/capture.ts). Accepted photos use the normal recovery path. Booklets stay separate because the number of pages is open-ended. Test on a physical iPhone before considering the photo workflow complete. Future dashboard, backup, packaging, shelf and statistics ideas are recorded in the roadmap.

Automatic release artwork is on by default when applying a specific edition. The [matcher](src/catalog/artwork-match.ts) ranks tagged images and checks disc numbering, panel labels and adjoining edges. The [editor](src/app/admin/auto-artwork.tsx) stages editable crops, offers panel swaps and fetches booklet pages on request. A gatefold label alone cannot distinguish a Digipak from a Digisleeve, so the owner controls packaging. Quick save waits for imports unless skipped. Explicit removals are remembered in private album JSON. Swapping a saved pair updates the roles without replacing the files. No database migration or paid service is required. Check placement and memory use with a large booklet on the owner’s iPhone.

The [spine renderer](src/components/player/spine.ts) draws a package-sized strip in the browser for the 3D case and the flat, expandable previews in the editor and public album page. Colors come from the front cover, then the back, then a neutral fallback. The strip uses artist, title, format, disc count, label, catalog number and edition year or original year. Spine is no longer a photo slot. Existing spine files stay in storage and are excluded from the gallery and progress counts. No migration is needed.

**Permanent deletion** is available from [My albums](src/app/admin/catalog-list.tsx). The owner can select up to 50 drafts or published copies and confirm the list. The [delete route](src/app/admin/delete/route.ts) checks origin and owner. A [single transaction](src/db/delete-albums.ts) checks every edit timestamp, cascades local photo bytes and detaches hosted keys with role `deleting`. The app clears matching recovery data in the current browser and removes R2 files in batches. **Retry cleanup** handles interrupted file removal. Only `pending` uploads can be attached during save. No migration is needed.

[Browser recovery](src/app/admin/recovery.ts) uses IndexedDB for unsaved fields, tracks, scan photo, staged files, crops and removals. The catalog shows resume links. Server drafts use the existing save route. Publishing is explicit. The optional MusicBrainz release ID in details and archive source IDs in private JSON use the existing columns. No migration is required. Save and scan next records recent album IDs in session storage. The standalone barcode labs remain separate from the catalog.

The homepage and About dialog share a manually set count of **27 physical CDs** in `src/app/(public)/page.tsx`. The gallery counts **published album entries**. An entry represents one owned edition and may contain several discs. A partially cataloged shelf, drafts and multi-disc sets all affect these numbers differently.

For a fresh chat, read the current request, check `git status --short --branch` and `git log -3 --oneline`, then inspect the relevant files below. Later commits and explicit owner decisions take precedence over this snapshot.

## Working on another computer

Use Node.js 24 and the pnpm version pinned in [package.json](package.json). From the repository root in Windows PowerShell, run

```powershell
corepack.cmd pnpm install --frozen-lockfile
corepack.cmd pnpm dev
```

Open [the local site](http://127.0.0.1:3000) or [the editor](http://127.0.0.1:3000/admin). A fresh clone includes the application and these notes. Chat history, `.env.local`, local records in `vault-data/` and original photography stay outside Git.

- **Local development** uses embedded PGlite without hosted settings. An empty catalog on a new machine is expected. Local editing runs on loopback in development. Stop the server before copying or backing up the entire data directory.
- **Hosted editing** uses Vercel, Neon PostgreSQL, Better Auth and a private Cloudflare R2 bucket. The owner can sign in remotely. See [HOSTING.md](HOSTING.md) for configuration and [the environment template](.env.example) for variable names. A development server connected to the live database can change the real collection.
- **Changing machines** does not require provisioning another owner or rerunning `db:copy`. That command is a one-time transfer into an empty hosted catalog. There is no continuous local-to-hosted sync. Keep credentials, raw chat exports, personal notes and database backups out of the repository.

## Decisions to carry forward

- **The owner curates each copy.** Coverage varies by edition. Keep free MusicBrainz suggestions and archive artwork optional, with review before applying and the ability to use or replace any scan with the owner's photography. Keep manual entry available without a third-party account or lookup service.
- **Remote editing matters even after quiet periods.** The owner chose Neon and private R2 storage after considering Supabase and Convex. Concerns included inactivity pauses, surprise charges and reliable access from a phone. Keep those priorities in mind if hosting comes up again.
- **The design is a printed catalog with tactile objects.** Use warm paper, dark ink, fine rules, restrained orange, Newsreader and Geist. Give artwork room and keep reflections, shadows and plastic effects on physical objects. Follow [DESIGN.md](DESIGN.md) and [the theme](src/app/globals.css).
- **Make editing enjoyable on a phone.** Keep individual track rows, quick keyboard entry, paste support, guided framing and a preview before saving. Preserve visible controls for actions also available by hovering or dragging.
- **Protect interaction quality.** The owner is an experienced frontend developer who prefers incremental, testable changes. Preserve touch, mouse, keyboard, reduced motion and photo-only access when refining the 3D experience. Measure expensive interactions before adding more effects.

## Find the implementation

| Area           | Start here                                                                                                                                                                             | Important behavior                                                                                                                                                                                               |
| -------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Homepage       | [Volume](src/components/volume.tsx), [About](src/components/archive-info.tsx)                                                                                                          | The CSS volume illustration identifies the music section. Each album has its own artwork.                                                                                                                        |
| Public catalog | [Gallery](src/app/music/page.tsx), [catalog queries](src/db/catalog.ts), `src/app/music/[id]/page.tsx`                                                                                 | Public queries exclude drafts and private purchase information.                                                                                                                                                  |
| Admin          | [Editor](src/app/admin/editor.tsx), [tracks](src/app/admin/tracklist.tsx), [validation and photo slots](src/catalog/album.ts)                                                          | Overview, packaging, artwork, details, tracklist and notes. Controlled track rows support paste, recovery and reviewed autofill. Each copy has 1–20 discs and up to 150 tracks per disc.                         |
| Storage        | [Schema](src/db/schema.ts), [access](src/app/admin/access.ts), [save](src/app/admin/save/route.ts)                                                                                     | Drizzle separates public edition details from personal fields. Saving checks owner, origin and edit timestamp. Photos have a role and position.                                                                  |
| Artwork        | [Upload](src/app/admin/upload/route.ts), [storage](src/db/storage.ts), `src/app/artwork/[id]/route.ts`                                                                                 | Sharp produces WebP. Local photos live in Postgres. Hosted uploads create pending private objects one at a time, then saving links them to the album. The artwork route checks visibility before serving pixels. |
| Viewer         | [React controls](src/components/player/viewer.tsx), [scene](src/components/player/scene.ts), [gestures](src/components/player/gestures.ts), [reader](src/components/player/reader.tsx) | Public albums and admin previews share the same viewer. Three.js loads on demand. The reader displays scans and booklet pages, including when WebGL is unavailable.                                              |

## From a photograph to a physical surface

The selected packaging and disc count determine available photo slots. [Frame definitions](src/catalog/photo-frame.ts) describe each surface. [Photo Studio](src/app/admin/photo-studio.tsx) accepts camera or file input. The [guide](src/app/admin/photo-guide.tsx) and [exporter](src/app/admin/crop.ts) share the same outline, including spindle holes and sleeve notches. The [perspective tool](src/app/admin/perspective.ts) looks for rectangular artwork on the device and maps its corners to the selected print dimensions. Archive scans skip automatic correction. **Fit** preserves the full image with margins. **Fill** covers the slot. Staged originals retain normalized corner positions during recovery. The archive stays open and marks the scans in use. Saving sends the crop, so keep the originals separately.

When changing a package, check its slots, frame dimensions, printed mesh and opening motion together. The [frame tests](tests/photo-frame.test.mjs) cover the guide definitions and the [packaging tests](tests/packaging.test.mjs) compare them with the meshes. Geometry uses millimetres. [Structure](src/components/player/structure.ts) defines the shared contract.

| Packaging         | Model                                          | Physical interaction                                                                                     |
| ----------------- | ---------------------------------------------- | -------------------------------------------------------------------------------------------------------- |
| Jewel case        | [case.ts](src/components/player/case.ts)       | Swing the clear lid left.                                                                                |
| Double jewel case | [case.ts](src/components/player/case.ts)       | Turn the hinged tray to expose the lower disc.                                                           |
| Digipak           | [foldout.ts](src/components/player/foldout.ts) | Unfold two to four panels with selectable tray colors, disc positions and a booklet pocket.              |
| Digisleeve        | [sleeve.ts](src/components/player/sleeve.ts)   | Outer openings by default. One can face inward. Optional thumb notches. Legacy Pocket scans stay stored. |
| Cardboard sleeve  | [sleeve.ts](src/components/player/sleeve.ts)   | Slide discs sideways through notched openings.                                                           |
| Box set           | [box.ts](src/components/player/box.ts)         | Lift and turn over the lid.                                                                              |
| Other             | [foldout.ts](src/components/player/foldout.ts) | Slide the elastic and open the folio.                                                                    |

Two-disc copies have separate seats. Configured Digipaks can mount three or four discs on individual panels. Other larger sets use a selector and one seat. [Disc geometry](src/components/player/disc.ts) shares the reflective underside while each label stays independent. Visitors can lift, tilt, flip, spin, zoom and return the disc.

## Performance and verification

- [Model loading](src/components/player/model.ts) waits for the cover, samples it for the background tint and fills other visible surfaces asynchronously. Slow scans can briefly leave a surface blank. Failed scans use generated artwork. A disc change cancels superseded label requests and reuses the mesh.
- The viewer batches hover picking once per animation frame, uses a simple cylinder for disc picking and stops drawing when motion settles. Fixed parts share draw calls. The drawing buffer is capped at two million pixels. Closing a preview releases its WebGL resources.
- [Crop gestures](src/app/admin/use-photo-crop.ts) keep the latest crop ready for export and paint a transform once per frame. Capture, retake and cancellation should release camera tracks, including delayed requests.

At `b59ae95`, Biome, TypeScript, 35 tests and the production build passed. A local Chromium test moving the pointer 100 times over an unchanged, settled cover went from 530 WebGL draw calls to zero. Desktop and emulated mobile checks covered all seven designs. The camera was simulated. Frame rates on physical phones remain unmeasured.

Use the [verification commands](README.md#verification) after changes. For interaction work, exercise a two-disc swing tray, a sleeve pocket, a missing scan, a delayed disc switch and closing the reader inside a preview. Check that the case remains open after the reader closes and that the next preview opens cleanly.

## Open possibilities

See [ROADMAP.md](ROADMAP.md) for the backlog. Candidates include optional trash and restore, photo reordering, custom tray stacks, a spine shelf, search, collection statistics and movies. Page transitions were an exploratory idea. Direct Three.js and canvas color sampling already handle the viewer and tint.

When a milestone changes the architecture, workflow or open questions, refresh the relevant sections here and the roadmap in the same change. Keep this file short enough to read at the start of a new chat.
