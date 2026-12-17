# VaultMM

A personal archive curated by hand. The owner provides the artwork and reviews edition details and tracklists. Barcode suggestions are optional. Every album should work without third-party catalog accounts or automated imports.

## 1. Foundation

- [x] Next.js App Router, strict TypeScript, Tailwind CSS, pnpm and Biome.
- [x] [Visual identity](DESIGN.md), responsive homepage and interactive CSS case preview.

## 2. Local catalog

- [x] Drizzle schema, PostgreSQL migration and embedded PGlite database. One album row per owned copy, with ordered disc and track data, separate private details and associated artwork.
- [x] Local album list, creation, editing, drafts, publishing and unpublishing.
- [x] Manually enter identifiers, years, genres, formats, packaging, disc titles and tracklists.
- [x] Package-specific photo slots, individual disc faces and multiple booklet pages. Process uploaded photos with Sharp.
- [x] Public review and rating, private acquisition date, shop, price, condition and notes.
- [x] Published gallery and album detail pages with artwork and tracklists.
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
- [ ] Check the integrated editor on iPhone and hosted storage, including mixing personal photos with archive scans and restoring an interrupted session.
- [ ] Add album deletion with recovery and photo reordering.
- [ ] Support custom panel counts, tray positions, pockets and additional photography.
- [ ] Add portable export and restore for metadata and original artwork references.

## 3. Hosted administration

- [x] Add Better Auth, owner checks, Neon Postgres connections, private R2 storage and one-at-a-time photo uploads.
- [x] Prepare the schema migration and an ID-preserving local copy command with image verification.
- [ ] Configure [hosted accounts](HOSTING.md), back up the local database and transfer existing entries.
- [ ] Verify owner login, draft isolation, publishing and sign-out on the deployed site from a phone.
- [ ] Improve the dashboard for mobile editing, reusable artists and genres, and cover management.

## 4. Browsing

- [x] Show published releases in a responsive artwork grid.
- [ ] Add compact list and spine shelf views, shareable search, filters, sorting and a random album picker.
- [x] Tint the album viewer with the cover color and respect reduced motion.
- [ ] Add statistics for owned copies, physical discs, track counts, playing time, collection growth and artists. Keep physical totals separate from published entries.

## 5. Physical viewer

- [x] Build the public Three.js viewer with a hinged cover, removable discs, reflective undersides, spin, tilt and zoom.
- [x] Use the uploaded case and disc photos. Add a separate reader for artwork and booklet pages.
- [x] Provide keyboard and touch controls, reduced motion, generated labels and a static photo fallback.
- [x] Give all seven packaging choices their own models and motions, including lift-off lids, sleeve pockets, folding wings and a swing tray.
- [x] Preview the public 3D model in the editor using staged photos.
- [x] Batch hover and crop updates, reuse geometry, load secondary artwork progressively and release resources when previews close.
- [ ] Check camera capture, cropping, repeated previews and disc handling on a physical phone.
- [ ] Allow custom layouts and physical tray stacks for releases with three or more discs.

## 6. Expansion

- [ ] Add manually managed movies, then consider vinyl, cassettes, games, books and a wishlist.
