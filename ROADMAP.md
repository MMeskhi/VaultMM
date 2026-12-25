# VaultMM

A personal archive curated by hand. The owner provides the artwork and reviews edition details and tracklists. Barcode suggestions are optional. Every album should work without third-party catalog accounts or automated imports.

## Next priorities

Follow this order across the feature areas below.

1. **Finish the photo workflow on the owner’s iPhone.** The first five-album trial went well overall. Recheck the persistent artwork browser, whole-image fit and perspective correction with several tilted covers and a low-contrast background.
   - [x] Compare cover thumbnails, tagged surfaces and possible edition matches. Allow manually borrowing individual scans from another edition.
   - [x] Guide the owner through missing views in one camera session, check quality, skip views and review accepted photos together.
   - [ ] Check edition comparisons and a full guided capture on iPhone, including early finish, retaking, camera denial and recovering after an interruption.
   - [x] Save a straightforward barcode match and scan the next CD.
   - [x] Compare multiple editions and select the one in hand.
   - [x] Catalog a CD without a barcode.
   - [x] Combine downloaded artwork with personal photographs on one album.
   - [x] Interrupt an edit, reopen the same browser and verify that automatic recovery restores unsaved details and staged photos.
2. **Verify the redesigned dashboard on iPhone.** Try resuming a draft, checking missing views and reviewing a bulk edit. Keep optional trash and restore separate from permanent deletion.
3. **Verify hosted backup and restore.** The local round trip passed. Check a ZIP download on iPhone and restore into a separate empty hosted test catalog, including draft isolation and private photo access.
4. **Check physical album handling on iPhone.** Try the packaging configurator, booklet reader, reversible cover pulls and disc handling on a multi-disc Digipak and an inward-opening Digisleeve. Check short pulls, flicks, pinch zoom and returning a flipped disc.
5. **Try the new opening spread and virtual CD shelf on iPhone.** Swipe between stacks, scrub the position slider, tap the preview and try lifting a thin sleeve from its spine. Try a cold load on mobile data, open the case immediately and check the disc and inside prints, then return to the same stack. Check the search field, reduced motion and custom arrangement. The local desktop and emulated touch checks passed.
6. **Check statistics on iPhone.** Verify album and artist counts, separate currency totals, acquisition history and filtered browsing. Check the owner average disappears after sign-out.

Defer AI recognition of front covers. Barcode testing was successful enough to prioritize the rest of the cataloging experience.

## 1. Foundation

- [x] Next.js App Router, strict TypeScript, Tailwind CSS, pnpm and Biome.
- [x] Separate packaging from form validation, defer photo and backup tools, share shelf visibility tracking and reuse public spine colors. Fetch the album manifest and dashboard in one query each.
- [x] [Analog Archive — 1999](DESIGN.md) across the responsive opening spread, collection, statistics, album viewer, reader and owner tools.

## 2. Local catalog

- [x] Drizzle schema, PostgreSQL migration and embedded PGlite database. One album row per owned copy, with ordered disc and track data, separate private details and associated artwork.
- [x] Local album list, creation, editing, drafts, publishing and unpublishing.
- [x] Manually enter identifiers, years, genres, formats, packaging, disc titles and tracklists.
- [x] Package-specific photo slots, individual disc faces and multiple booklet pages. Process uploaded photos with Sharp.
- [x] Public review and rating. Keep the exact acquisition date, shop, condition and notes private. Published prices contribute to public totals.
- [x] Published gallery and album detail pages with artwork and tracklists.
- [x] Generate a color-matched spine from cover artwork and edition details across all packaging types. Show an enlarged preview in the editor and on the public album page.
- [x] Guide camera capture and file cropping with packaging-specific frames. Preview staged photos and adjust crops before saving.
- [x] Build an [offline barcode prototype](BARCODE_AUTOFILL.md) and test public artwork, EAN-13 and UPC-A rotations, checksums and leading zeros.
- [x] Test barcode scanning on the owner's iPhone 17. Some copies required close-ups.
- [x] Add optional MusicBrainz lookup, manual barcode entry, edition comparison and shared tracklists to the phone prototype.
- [x] Test MusicBrainz identification and edition choices on the owner's phone with more than ten barcoded albums.
- [x] Add search by catalog number, artist, title, label and year to the prototype. Keep loaded details during retries.
- [x] Prototype edition-specific artwork selection, individual crops, multiple booklet pages and replacements with personal photos.
- [x] Identify a CD without a barcode and test Imaginal Disk artwork on the owner's iPhone.
- [x] Integrate reviewed barcode and text lookup, edition-specific artwork, duplicate warnings and the album overview.
- [x] Add private draft and scan next, recent session entries, separate publishing, optional sections and artwork progress.
- [x] Recover unsaved edits and staged photos in the same browser. Protect navigation and stale versions.
- [x] Record imported image sources privately and ask the owner to confirm permission before publishing.
- [x] Run the first integrated iPhone cataloging trial, including personal photos, archive scans and recovery.
- [x] Keep release artwork open between crops, mark used images and support whole-image fit and four-corner correction.
- [x] Fill empty views from edition artwork, compare panel edges, swap sides, import and reorder staged booklet pages and preserve manual corrections.
- [ ] Verify the updated cropper and automatic assignments on iPhone, including a large booklet, numbered discs and an incomplete archive. Check hosted storage separately.
- [x] Select and permanently delete drafts or published copies, including stored photos, with confirmation and a retry option for hosted file cleanup.
- [ ] Consider optional trash and restore while keeping permanent deletion available for storage cleanup.
- [ ] Reorder saved photos.
- [x] Model full-height Digisleeve panels with side-loading discs and retire the separate Pocket photo.
- [x] Configure black, white or clear trays, two to four Digipak panels, disc positions and Digipak booklet pockets, side or inner Digisleeve openings, optional thumb notches and a sliding outer slipcase. Preview the layout and adapt photo guides to the chosen surfaces.
- [ ] Allow independent choices of swing trays, separate pockets and box inserts within a package type.
- [x] Export ZIP, CSV and JSON, verify photo and metadata checksums and restore saved copies into an empty local catalog.

## 3. Hosted administration

- [x] Add Better Auth, owner checks, Neon Postgres connections, private R2 storage and one-at-a-time photo uploads.
- [x] Prepare the schema migration and an ID-preserving local copy command with image verification.
- [ ] Configure [hosted accounts](HOSTING.md), back up the local database and transfer existing entries.
- [ ] Verify owner login, draft isolation, publishing and sign-out on the deployed site from a phone.
- [x] Redesign My albums with thumbnails, draft and recent shortcuts, search, sorting, publication tabs, missing information filters and duplicate flags.
- [x] Review and edit genres, record label or country across selected albums.
- [ ] Add reusable artist and genre suggestions and further cover management tools.

## 4. Browsing

### Analog Ritual

- [x] Phase 1. Build the floating Volume 01 scene, responsive layout, self-settling idle motion, reduced motion and printed case fallback.
- [x] Phase 2. Assemble the disc and booklet in the hinged case. Hold for inspection, reverse on another activation or Escape, and close before navigating from Browse collection.
- [x] Refine the fixed-width obi, hinge clearance, sleeve textures and contact shadows through the full turn.
- [x] Phase 3. Browse collection lands Volume 01 on the first stack of the stationary shelf. Sweep the poster into paper and reverse the movement from Shelf when using Volume 01, the logo or browser Back. Use the same handoff for the homepage Collection link. Crossfade archive sections and views, sweep ink on all homepage transitions, and default to Shelf on every visit.
- [x] Extend the neo-Swiss poster typography across the archive and owner tools. Feature Browse collection and let the case itself handle opening and closing.
- [x] Phase 4. Load Volume 01 into a silent top-loading hi-fi deck. Keep the player grounded, press or turn the jog dial, open and close the smoked lid, eject the disc or continue to the shelf.

### Catalog and shelf

- [ ] Future interaction. On return from an album page, close the viewer case and guide it back to its original shelf position. Preserve the selected copy, scroll position, search and ordering.

- [x] Show published releases in a responsive artwork grid.
- [x] Browse published copies as generated spines, covers or a compact list. Stack horizontal cases bottom to top, then left to right inside the charcoal cabinet. Share one cover-colored, single-line spine across shelf, opening animation, 3D case and preview. Keep the spine on the left hinge as the case rotates clockwise from the stack into the viewer. Keep the saved capitalization in the left-aligned artist and title, separated by an en dash. Fit them around the right-aligned catalog number and show the label when space permits. Use side arrows on desktop or a tappable preview and slider on mobile. Prefetch on sustained hover, focus or touch. Hold the animated cover until the viewer has a prepared frame, with generated prints for slow or missing scans.
- [x] Share a search with `/collection?q=…` and sort by artist, year, date added or a custom order saved in the current browser.
- [ ] Expand artist, genre and decade filtering with more browsing controls and a random album picker.
- [x] Tint the album viewer with the cover color and respect reduced motion.
- [x] Show statistics for published albums and distinct artists, public spending by currency, owner-only averages, most collected artists, genres, decades, growth, recent acquisitions and top ratings. Use the published disc count on the homepage.

## 5. Physical viewer

- [x] Build the public Three.js viewer with a hinged cover, removable discs, reflective undersides, spin, tilt and zoom.
- [x] Follow cover pulls and disc drags, slide discs out of their pockets, return them by the center and slow rotation naturally after a flick.
- [x] Light the case, inserts and discs together with clear acrylic highlights, angle-dependent rainbow reflections, paper and cardboard grain and moving contact shadows.
- [x] Use the uploaded case and disc photos. Add a separate reader for artwork and booklet pages.
- [x] Inspect artwork directly on the 3D model with zoom, panning and numbered booklet pages in the reader. Keep Photos in the owner preview only.
- [x] Treat the inside of a jewel lid as the reverse of its removable booklet. Hide Digisleeve booklets inside the left panel and slide them out sideways.
- [x] Lift and return a booklet. Turn single pages or spreads, drag with touch or mouse, jump to a page and zoom into individual scans.
- [x] Preview, reorder, replace and remove saved and new booklet pages together, including draft recovery.
- [x] Import available booklet scans directly from the selected edition and split saved or new spreads at an adjustable fold.
- [x] Provide keyboard and touch controls, reduced motion, generated labels and a static photo fallback.
- [x] Give all seven packaging choices their own models and motions, including lift-off lids, sleeve pockets, folding wings and a swing tray.
- [x] Preview the public 3D model in the editor using staged photos.
- [x] Batch hover and crop updates, reuse geometry, load secondary artwork progressively and release resources when previews close.
- [x] Precompile viewer shaders, stagger texture uploads, skip hidden discs and unchanged shadows, and adapt the drawing resolution when motion slows.
- [ ] Check camera capture, cropping, repeated previews and disc handling on a physical phone.
- [x] Display three or four discs in separate positions on a configured Digipak.
- [ ] Add stacked physical trays for larger sets and layouts with more discs than panels.

## 6. Expansion

- [ ] Add manually managed movies, then consider vinyl, cassettes, games, books and a wishlist.
