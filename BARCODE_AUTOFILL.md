# Barcode autofill for CDs

**Status — Integrated in the owner editor.** See [Manage your collection](README.md#manage-your-collection). The earlier standalone phone prototype identified more than ten barcoded albums and one CD without a barcode on the owner’s iPhone 17. Some scans needed a close-up and rare MusicBrainz failures required a retry. The lab commands below run separate experiments with temporary data.

## Choosing an edition

**Match my copy** compares normalized barcodes, catalog numbers from all imprints, and known packaging. Ties remain unranked. The editor selects a matching label and catalog number when available. A generic gatefold designation cannot establish the exact packaging. Image counts include booklet scans. Coverage uses the archive labels and the model’s actual slots, with an estimate for unknown packages. An image may still be unsuitable after inspection. Only the selected edition supplies automatic images. Other editions are available for manual selection with a warning and separate provenance.

## Automatic artwork in the owner editor

After selecting one edition, confirm packaging and leave **Fill empty views with release artwork** enabled. The editor uses approved images from that release. It ranks plain covers ahead of versions with stickers or spines. Combined back and spine scans get a suggested crop. A single CD can use a unique Medium image. Multi-disc releases need unambiguous numbers. Matrix and standalone spine scans stay out of automatic selection.

For a two-panel interior, explicit labels take priority. With exactly two plausible unlabelled panels, the browser compares the joining edges in both directions. If the seam is inconclusive it offers archive order for review. A three-panel Digipak needs an identified center before assigning a remaining pair. **Swap sides** reverses the pair. Unmatched scans stay in **Browse release artwork**.

Booklet downloads start only on request. Unique page numbers determine order when all scans have them. Otherwise the archive sequence is preserved. New pages can be moved before saving. Check each scan, especially spreads, as one archive image can contain multiple printed pages.

## Standalone phone lab

- **Search without barcode** accepts a catalog number, artist, title or record label. Add a release year to narrow the search. Try the number on the spine, disc or back first. Live searches found one CD for `PTPS60CD` and two CDs for Geese and Getting Killed.
- **Browse artwork** requests [Cover Art Archive thumbnails](https://musicbrainz.org/doc/Cover_Art_Archive/API) for one specific edition. Confirm packaging before selecting scans. Choose a photo slot, rotate, zoom and drag to frame the original, then accept. Crop the back from combined back and spine scans. VaultMM generates the spine automatically. Booklet pages append in selection order.
- **Add my photo** accepts a local image even if the archive is empty or unavailable. Assign an occupied slot to replace it, tap a selected image to adjust it or remove it. Remove all choices to change packaging. The [crop dialog](scripts/barcode-lab/crop-dialog.mjs) uses the editor's frame geometry and crop exporter.
- **Retry tracklist** keeps the release summary and artwork available. **Retry artwork** leaves the tracklist alone. Switching between editions of one search preserves separate selections. A new lookup, clearing the session or reloading discards the temporary crops. The lab never saves or publishes an album.

The archive listed 25 images for Imaginal Disk, including 19 booklet images. The three This Is Happening CDs had 12, 8 and 4 images respectively. Getting Killed had eight, including a combined back and spine. These are counts of files, not verified matches for every physical surface.

### Try the lab reader

**On iPhone**, connect to the same trusted home network as the PC. Stop the previous scanner with Ctrl+C. In PowerShell at the project root, run `corepack.cmd pnpm barcode:phone`. Scan the new terminal QR code with Camera or type the printed URL in Safari. Keep the terminal open during testing, then press Ctrl+C. The temporary HTTP server exposes the scanner, lookup and artwork endpoints on the local subnet. The development server and database stay separate.

On **Identify album**, choose a photo or take a close-up. A failed full-image read automatically retries the four corners. A single valid code starts lookup unless **Look up scans on MusicBrainz** is unchecked. Alternatively type the printed digits and press **Look up**. The PC sends search terms or barcodes and release IDs to MusicBrainz. It fetches requested scans by release and image ID from the archive. Personal photos stay on the phone.

Try `810090095356` for one CD and `5099930990326` for three editions. Pick one to see tracks or select **Show common details** to compare them. The [lookup](src/catalog/musicbrainz.mjs) checks the first 100 results for CD and CD-R editions. Shared comparison is offered for up to ten matches when the search is complete. Requests are serialized, retried up to twice on transient errors and cached in memory for 30 minutes. **Retry** keeps the barcode. Stopping the server clears the cache.

### Offline scanner only

Run `corepack.cmd pnpm barcode:lab` after installing dependencies. Open `build/VaultMM-barcode.html` in a browser. The generated file includes the [ZXing WebAssembly reader](https://github.com/Sec-ant/zxing-wasm) and its worker. It can be copied to another device without starting a server. Some phone file previews disable scripts, so use a browser that can open local HTML.

1. Optionally enter the digits printed below the barcode. The reader compares them with the result after scanning. They never guide decoding.
2. Choose an original photo. Tap the barcode in the preview for a tighter crop or select **Scan all corners**. A crop uses the source pixels, even when the preview is small.
3. Choose **Take close-up** to compare a fresh still with the original. On desktop this may open a file picker. There is no live video in this prototype.
4. Record the phone, browser, match, miss or mismatch and elapsed time for each attempt. **Clear session** or reloading removes the in-memory log. Keep private photos out of Git.

### First offline results

Desktop Chrome at a 390 × 844 viewport, with networking disabled. These are public Cover Art Archive images. The chat photographs were unavailable as local files. Times reflect one run including image loading and the first worker startup.

| Sample                                                                                                                                                                                                                                | Result                                                                                                                            |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------- |
| This Is Happening, [large back](https://coverartarchive.org/release/7579e370-417b-3473-a6f0-c30fb19acad5/38178623174.jpg) and [second back](https://coverartarchive.org/release/7579e370-417b-3473-a6f0-c30fb19acad5/16878243675.jpg) | Both correct in 475 ms and 75 ms. The large image's tapped crop took 43 ms.                                                       |
| Getting Killed, [front sticker](https://coverartarchive.org/release/ec6ae29f-a4cd-4108-a470-1c0aea0698bf/46483889014.png)                                                                                                             | Correct in 33 ms. Two backs without codes produced no reads. Allow close-ups of stickers anywhere on a package.                   |
| Imaginal Disk, [600 × 595 back](https://coverartarchive.org/release/24e93d85-dc05-4cbd-8da4-753885218550/39915138510.jpg)                                                                                                             | Miss in 17 ms. The crop and corner retries also missed. Request a sharper close-up or manual digits when the source lacks detail. |

The [automated tests](tests/barcode.test.mjs) exercise both formats at four rotations, mild blur with tilt, small symbols, a blank image, check digits and leading zeros. They use generated symbols and require no external requests.

The owner should be able to photograph a CD once, review the release details and tracklist, then save the entry with their own artwork. Recognition must be free to use. Manual entry stays available without a network connection to MusicBrainz, a catalog account or an API key.

## Integrated editor

Start in **Add album**. The recognition worker loads on demand. Review the match, then choose **Use these details** for the album overview or **Save draft & scan next** to save privately and continue. Duplicate warnings compare release ID, equivalent UPC/EAN, artist and catalog number, or artist and title. Existing copies remain editable in another tab. The overview reports filled artwork slots, with booklet pages counted as one view.

Use **Release details → Find missing details** to enrich a manual entry. Check packaging before importing any images. **Artwork → Browse release artwork** offers edition-specific thumbnails. Choose a destination and crop, then replace or adjust photos in the same way as personal images. The private source map records release and image IDs by saved photo ID. Publishing imported artwork requires the owner’s permission confirmation.

| Action                      | What happens                                                                                                                       |
| --------------------------- | ---------------------------------------------------------------------------------------------------------------------------------- |
| Scan barcode                | Use the phone camera for a close-up. Stop the camera after a valid read or cancellation. A close-up stays out of the artwork.      |
| Upload back cover           | Scan the original locally. Keep it available for guided framing once the owner confirms packaging.                                 |
| Enter barcode               | Look up the digits in the existing Barcode field. Allow paste with spaces or hyphens.                                              |
| Add a Back photo in Artwork | Check the staged original and retry on the crop if needed. Show the result inline without switching steps or interrupting framing. |

Tell the owner that VaultMM sends the barcode to MusicBrainz. Keep photographs on the device during recognition. Only the usual save operation uploads the chosen artwork.

## Reviewing a match

**One matching CD.** Show artist, title, year, label, catalog number, release regions, disc count and track count where available. **Use these details** fills empty fields and empty tracklists. The owner can edit everything before saving.

**Several matching CDs.** Show the differences first. Offer **Use common details** so the owner can keep cataloging without identifying a pressing. Include a field only when every candidate supplies the same value. Compare disc boundaries and ordered titles before offering shared tracks. Leave disputed or missing durations blank. If some candidates could not be loaded, skip the comparison and offer retry or individual selection.

**No result.** Distinguish an unreadable barcode, a valid code with no matching CD and a temporarily unavailable service. Offer a closer scan, manual digits or retry as appropriate. Keep the photo, any valid code and all edits.

Warn if another entry already has the barcode. Multiple owned copies are valid. Never save, publish, replace typed values or discard tracks or photos as a side effect of recognition.

## Mapping MusicBrainz to VaultMM

| Editor fields                  | Rule                                                                                                                                                                  |
| ------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Artist, album title            | Preserve the release artist credit and title.                                                                                                                         |
| Original year, edition year    | Use the release group's first release date and the selected release's date respectively. Leave unknown years empty.                                                   |
| Barcode, label, catalog number | Preserve leading zeros. Keep label and catalog number pairs together for review when more than one is listed.                                                         |
| Country, genres                | Offer release markets and genre tags as suggestions. A manufacturing location does not establish the release market.                                                  |
| Packaging, disc count          | Confirm changes before altering photo slots or crop dimensions. A gatefold can have trays or pockets.                                                                 |
| Discs and tracks               | Preserve disc names, supported formats and track order. Round milliseconds to whole seconds and format as minutes and two-digit seconds. Leave unknown lengths empty. |

Keep edition notes, review, rating, private fields and publication under owner control. Validate suggestions against the [album limits](src/catalog/album.ts). Flag unsupported media and oversized tracklists instead of silently dropping content.

## Evidence from the owner's collection

The MusicBrainz API returned five CD records for three codes. All 35 tracks across the three albums had titles and durations. These results test catalog coverage only.

| Album                                                                                                             | Barcode         | Finding                                                                                                                 |
| ----------------------------------------------------------------------------------------------------------------- | --------------- | ----------------------------------------------------------------------------------------------------------------------- |
| [Getting Killed — Geese](https://musicbrainz.org/release/ec6ae29f-a4cd-4108-a470-1c0aea0698bf)                    | `5400863188009` | One CD, 11 tracks. The back has a vertical barcode and no tracklist. The code came from the catalog match for PTPS60CD. |
| [This Is Happening — LCD Soundsystem](https://musicbrainz.org/release-group/8898e5eb-48aa-4eea-8569-d3a2e9adaf02) | `5099930990326` | Three CDs with identical nine-track lists and durations. Packaging, markets and label details differ.                   |
| [Imaginal Disk — Magdalena Bay](https://musicbrainz.org/release/24e93d85-dc05-4cbd-8da4-753885218550)             | `810090095356`  | One CD, 15 tracks, catalog number MP770 and multiple release markets.                                                   |

The LCD Soundsystem and Magdalena Bay digits were read by eye. The Brand New photo showed only the front, so its edition remains unverified. Front-cover recognition, OCR and additional catalog providers are deferred.

## Implementation and checks

- [Lookup](src/app/admin/lookup/route.ts), [artwork](src/app/admin/archive/route.ts) and the [reader binary](src/app/admin/reader/route.ts) use the owner guard. Lookup also checks the request origin. MusicBrainz caching, retries and request spacing apply per server process. Multiple simultaneous hosted instances do not share this queue.
- [Editor tests](tests/editor.test.mjs) cover mapping, existing edits, unsupported lists, shared data and duplicate detection. Run the [project checks](README.md#verification).
- A local test catalog exercised barcode recognition, edition comparison, retry, manual entry, multi-disc editing, archive cropping, reopening backups, preview, private saves and visibility changes. The live Imaginal Disk lookup returned 15 tracks and 25 archive images.
- On the physical phone, check camera denial and cancellation, photo-library input, close-ups, a barcode-free copy, quick saves, recovering a cropped image after closing Safari, and mixing scans with personal photos. Use the authenticated site for the integrated editor. The lab QR code opens the standalone prototype.
