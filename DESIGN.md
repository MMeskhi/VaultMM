# VaultMM · Analog Archive — 1999

VaultMM is Mikheil Meskhi’s personal archive of physical media. The opening spread takes its cues from imported CD sleeves, Japanese record catalogs and late 1990s hi-fi controls. A train passing at dusk sets the mood. The rest of the archive gives each physical copy the foreground.

## Homepage poster

The opening spread uses a neo-Swiss poster composition. Stack ANALOG above italic ARCHIVE against ink, with a diagonal vermilion band fading into paper behind the physical edition. Keep the grain on the background only. Align the edition number to the upper right and the catalog details to the heading. As the case closes, sweep the ink and vermilion upward into the paper beneath. Fade the type early. Stretch the warm edge diagonally and continue the same sweep behind the flying case across the route change. Reverse it during the lift and unfolding on return. From the resting poster the full sweep lasts about 2.3 seconds each way.

Use locally hosted IBM Plex Sans 400 and 500 throughout the interface, with Exo 2 500 italic for highlights. Both use SIL Open Font License 1.1. Keep the [IBM Plex Sans license](src/assets/fonts/ibm-plex-sans-LICENSE.txt) and [Exo 2 license](src/assets/fonts/exo-2-LICENSE.txt) with their fonts. Preserve the original type on physical print textures. Use the full poster on the homepage, a shorter printed band for section headings and a thin spectrum rule around the viewer and editing tools. Keep detailed work on paper.

## Ink and stock

[Global styles](src/app/globals.css) define the semantic tokens. Aim for roughly 75% paper, 15% ink and primary, 7% secondary and 3% signal. Actual photographs and materials have their own colors.

| Token     | Value   | Use                                                    |
| --------- | ------- | ------------------------------------------------------ |
| paper     | #EEEDE3 | Warm stock, reversed text                              |
| ink       | #171916 | Body, headlines and print rules                        |
| primary   | #22231F | Hardware, primary controls and reversed labels         |
| secondary | #DFDED2 | Mounts, totals and grouping                            |
| signal    | #D6381E | Mark, large punctuation and small graphical indicators |
| muted     | #52594E | Secondary copy on paper or sage                        |
| focus     | #9B2916 | Interactive emphasis, errors and keyboard focus        |
| rule      | #A4A89A | Decorative dividers                                    |
| keyline   | #74796B | Control boundaries on paper                            |
| field     | #F5F4EC | Input stock                                            |

Use the darker focus token for small red text. Pair color with shape, position or wording. The small static [grain tile](src/assets/grain.svg) sits on the page background, behind all content. Never put a noise layer or color filter over scans, covers or the WebGL canvas. The [canvas palette](src/components/player/stock.ts) mirrors the four print colors for generated inserts and disc labels when scans are missing.

## Typesetting and identity

- The [masthead and colophon](src/components/archive-header.tsx) carry the folded vermilion V, tight Plex wordmark, current section and volume identifier. Keep navigation visible at phone widths. Use the registration cross and paired circles as footer marks.
- Set tight uppercase section titles and functional labels in Plex Medium. Use Plex Regular for reading text. Reserve italic Exo 2 for album titles, totals and short highlights. Preserve artist and release capitalization in the catalog and physical spine.
- The public column is centered at a maximum of 100rem with fluid margins. Use thin rules and open space between sections. Only the physical objects cast substantial shadows.

## Surfaces

- The [opening spread](src/components/volume.tsx) pairs the title with **Analog Ritual**. A jewel case with a printed obi floats in front of two sleeves, a silver CD and an open photo booklet. Use the [platform illustration](src/assets/platform-1999.webp) for the cover and inlay, and the four quadrants of the [companion print sheet](src/assets/ritual-prints.webp) for the sleeves and pages. These original AI-generated images belong to Volume 01. Keep them separate from catalog scans.
- On phones, stack the title above the scene. Give Browse collection a full-width ink block with a vermilion arrow. Keep the CSS case interactive during loading or when WebGL is unavailable. Let idle motion settle within five seconds and use a still composition for reduced motion.
- Keep the Volume 01 obi at a fixed width on the outside of the acrylic lid. Let the hinge turn the print away naturally. The jacket, booklet and silver label use separate finishes. The printed side of the disc has softer reflections than the playing side.
- Activate the case itself by pointer or keyboard to start assembly. Fold the booklet into the lid and turn the CD label up onto the hub. Hold the open spread until another activation or Escape. Browse collection continues from the current pose and closes the lid before navigation. The homepage Collection link triggers the same handoff. Hovering or focusing Browse collection reveals a small silver disc under its arrow tab. Activation spins the disc back into its sleeve. The [shelf handoff](src/components/ritual/handoff.ts) carries the live case above the route change. Turn the printed edge upright and land Volume 01 on the first stack. Match the tilt of the lid and use the same cream [spine print](src/components/ritual/archive-print.ts) on both surfaces. Keep the cabinet stationary as the case settles and the catalog controls fade in. Browse collection always enters the first shelf stack. Keep sort and custom order, and start every visit on Shelf. When returning home from Shelf via the logo, the spine or browser history, lift the cream spine from the stack, rotate the case face-up and reverse the assembly to release the disc and booklet. Use the ink sweep without the case between home and other views, including Statistics. Crossfade between sections and slide the selection marker between views. Skip transitions for reduced motion.
- The optional Volume 01 player uses a fixed top-loading chassis with a brushed aluminum faceplate, a hinged smoked acrylic lid, a turned jog dial and a recessed amber time display. The same disc lifts clear of its tray and settles onto the spindle. Ground the feet with contact shadows. Keep the deck still when the pointer moves. Press the dial to pause or resume and drag to seek. Let the lid open before ejecting the disc. Keep the controls reachable on touch screens and provide a separate Eject disc button alongside the physical switch.
- The [collection](src/app/collection/collection.tsx) uses a pressed selector over a charcoal-olive cabinet, indexed cover grid or ruled list. A skeleton uses the same case dimensions as a loaded spine. Keep the film of light subtle and the release scan unaltered.
- The [statistics spread](src/app/collection/statistics/page.tsx) leads with a fan of covers and a paper totals strip. Use ruled rows for linked breakdowns and vermilion for yearly additions.
- The [viewer](src/components/player/viewer.tsx) uses a lightly tinted work surface, corner marks, a vertical zoom bank and transport controls. On phones the zoom bank moves below the object. Catalog metadata and tracklists sit under the physical model. Preserve the shelf lift, canvas alignment and the first prepared frame.
- The owner’s catalog uses a recent-copies strip, compact publication tabs and labeled fields. The editor keeps the copy visible alongside form sections on larger screens and keeps save controls within reach on phones. Leave cropping guides and photo processing independent of the page texture.

## Interaction and checks

Use rectangular controls, a 44px primary target and a visible focus outline. Keep circles for physical discs, registration and direct manipulation. Dialogs have a visible close action, Escape dismissal and focus return. Respect reduced motion for the cover, shelf, arrival and viewer. Keep the shelf usable before scans have finished loading. On short screens tighten the poster spacing and keep landscape navigation beside the scene. The homepage caps ambient motion at 60 frames per second while gestures and transfers follow the display refresh rate.

Check the homepage, open case, collection views, search, statistics, album reader, editor and empty states at narrow phone, tablet and desktop widths. Verify keyboard navigation, long titles, missing art and draft privacy. Run the [project checks](README.md#verification) with a separate test catalog.
