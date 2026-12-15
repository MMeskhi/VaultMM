# VaultMM

A personal digital archive, starting with 30 physical CDs. Music is the first collection. Movies come next, with room for books, games and other interests.

## Design direction

Pair minimalist editorial typography, generous margins and an understated paper palette with the tactile details of a physical collection. Let artwork drive the color. Use actual photos of the owner's copies alongside release art. Keep the site usable on a phone, with a keyboard and with reduced motion enabled.

The signature experience is an album page that picks up muted colors from its artwork. Open the jewel case, inspect the disc, flip to the back and leaf through booklet scans. Keep the review, tracklist and photography accessible without WebGL. Load the interactive viewer on demand.

## Phase 1 — Public collection

- [x] Set up Next.js App Router, React, TypeScript, pnpm, Tailwind CSS and Biome. Include a local cover page.
- [x] Define the [design system](DESIGN.md) with type, color, grid, focus states and reusable controls. Use native buttons and dialogs for the first interactions.
- [ ] Set up Supabase Postgres, Drizzle migrations and Zod validation. Test with a small sample of real CDs before entering all 30.
- [ ] Build /music with artwork grid, spine shelf and compact list views. Start with the grid.
- [ ] Build /music/[slug] with artwork, edition information, tracklist and durations, photos, personal review, favorite tracks, acquisition story and listening links to Spotify and Apple Music.
- [ ] Search by artist, title and track with Fuse.js. Use nuqs for shareable genre, decade, country, format, sort and view settings. Include acquisition date sorting and a random album picker.
- [ ] Check responsive layout, keyboard navigation, metadata, image performance and empty states. Deploy on Vercel when ready.

## Phase 2 — Private dashboard

- [ ] Set up Supabase Auth for the owner. Enforce authorization on every mutation and protected read. Configure row-level security and storage policies. Test anonymous and non-owner access.
- [ ] Build /admin, /admin/music, /admin/music/new, edit pages and /admin/settings. Support drafts, publishing, manual entry, ratings, notes and mobile editing.
- [ ] Search Discogs and MusicBrainz by barcode or title. Show candidates with label, catalog number, release year and country. Confirm the exact release manually before saving. Allow corrections.
- [ ] Add ZXing camera scanning with a typed barcode fallback.
- [ ] Import metadata and Cover Art Archive images where permitted. Track attribution and provider IDs, respect rate limits and keep credentials server-side. Avoid live provider calls on public page loads.
- [ ] Upload front, back, disc and booklet photography to Supabase Storage. Order images and add alt text.
- [ ] Refresh affected public pages on publish, edit and unpublish. Check that private notes and unpublished copies never reach search data or cached pages.

## Phase 3 — Physical interactions and statistics

- [ ] Extract a palette with Vibrant.js on import. Store the colors, soften backgrounds and check text contrast. Fall back to paper tones.
- [ ] Animate shelf browsing and case selection with Motion. Enhance navigation with the View Transitions API where supported.
- [ ] Prototype the hinged case and removable disc in React Three Fiber and Drei. Support touch, keyboard controls, reduced motion and a static photo gallery fallback.
- [ ] Use Recharts for artist, genre and decade breakdowns and collection growth. Show total albums, physical copies, track count, playing time and recent acquisitions. Provide text equivalents.

## Phase 4 — Expansion

- [ ] Add /movies and /admin/movies with TMDB metadata, cast, director, runtime, editions and formats such as DVD, Blu-ray, 4K UHD and VHS.
- [ ] Consider vinyl, cassettes, games via IGDB, books, a wishlist, personal essays and an About page.

## Architecture

Use Server Components for public reads, static generation for published detail pages with generateStaticParams and on-demand revalidation for changes. Keep browsing controls in small Client Components. Use Server Actions for dashboard writes and Route Handlers where an HTTP endpoint is needed. For 30 CDs a small public search index can live in the browser.

Organize public routes under src/app/(public) and dashboard routes under src/app/(private)/admin. Route groups organize code only. Enforce access on the server. Add src/components for shared UI, src/features for collection, music, movies and admin, src/db for Drizzle and src/integrations for provider clients as those features land.

### Proposed data model

One collection item represents one owned copy. Give it a stable ID and unique slug so two editions or duplicate copies can coexist. Keep media type separate from physical format. Distinguish the original album year from the edition year.

| Table                  | Main fields                                                                                                                                |
| ---------------------- | ------------------------------------------------------------------------------------------------------------------------------------------ |
| collection_items       | id, type, format, title, slug, cover, original year, edition year, acquired date, rating, public review, favorite, published, created date |
| private_notes          | item ID, owner notes and private acquisition details                                                                                       |
| music_details          | item ID, artist credits, label, edition, country, barcode as text, catalog number, Discogs release ID, MusicBrainz release ID              |
| tracks                 | item ID, disc number, position, title, duration in seconds, favorite                                                                       |
| item_images            | item ID, storage path, role, position, alt text, palette                                                                                   |
| genres and item_genres | shared genre names and item associations                                                                                                   |
| movie_details (later)  | item ID, director, runtime, edition, TMDB ID                                                                                               |

Install feature libraries when their milestones begin. The initial setup needs no API keys or external accounts.
