# VaultMM design system

Use the structure of a printed catalog. Give the object room, set its name in large type and let the artwork provide most of the color. Reserve plastic, foil, reflections and cast shadows for physical objects.

## Color

The Tailwind theme in [globals.css](src/app/globals.css) is the source of truth.

| Token  | Value   | Use                                          |
| ------ | ------- | -------------------------------------------- |
| paper  | #F7F5EE | Page, inserts and light surfaces             |
| ink    | #1B1B19 | Titles, body text and primary controls       |
| muted  | #595954 | Secondary copy and catalog metadata          |
| rule   | #B7B6AD | Decorative dividers                          |
| signal | #F34B23 | Disc hub, section mark and punctuation       |
| focus  | #AD3213 | Keyboard outline and hover emphasis on paper |

Keep small text in ink or muted on paper. Preserve readable text and a visible outline when adding artwork-based backgrounds. Use a label or shape alongside a color to convey state.

## Type

Newsreader and Geist are bundled locally through Fontsource. Use the system monospace stack for catalog identifiers.

| Class              | Size                                                               | Role                                               |
| ------------------ | ------------------------------------------------------------------ | -------------------------------------------------- |
| display            | 21vw up to 8rem on phones, 10.7vw up to 10.75rem on larger screens | Short volume titles, optionally italicize one word |
| title              | 2.5–5rem                                                           | Section headings and dialog titles                 |
| text-base          | 1rem                                                               | Geist reading text                                 |
| text-lg md:text-xl | 1.125–1.25rem                                                      | Short introductions                                |
| label              | 0.75rem                                                            | Uppercase numbers, formats and metadata            |

## Layout and spacing

Use `mx-auto max-w-page px-margin` for a centered page up to 100rem. The margin grows from 1.25rem to 6rem. Inside `archive-grid`, span four columns on phones and twelve from 48rem. Gutters grow from 1rem to 2rem. A two-part spread uses `col-span-full md:col-span-6` per side.

Use Tailwind's 4px spacing increments. Start with 8px between an icon and text, 16px between related items, 24px around controls, and 48–80px between sections.

## Interaction

- [Button](src/components/ui/button.tsx) uses primary for the main action, text for secondary actions and light on dark surfaces. Keep a 44px minimum height and use descriptive text.
- [Dialog](src/components/ui/dialog.tsx) wraps a native modal. Supply a label and ref, call `showModal()` from a button with `aria-haspopup="dialog"`, and keep a visible close action. Test Escape and focus restoration for each trigger.
- Keep the 3px focus outline clear of clipped edges. Use paper on dark backdrops.
- The [volume cover](src/components/volume.tsx) and Open case button share a dialog. Below 40rem, show the disc alone to keep it legible. Skip the tilt and hinge animation when reduced motion is requested.

## Artwork

The generated mountain sleeve in `src/assets/volume-01.png` identifies the archive's music volume. Keep it separate from individual release covers. The homepage uses a CSS illustration. The [album viewer](src/components/player/viewer.tsx) uses Three.js with each copy's photos and a paper background tinted by the front cover. A missing scan gets a VaultMM insert or label. Keep the reflective underside consistent across discs.
