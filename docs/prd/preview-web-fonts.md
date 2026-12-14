# Web fonts in 3D preview

| Field | Value |
| --- | --- |
| Status | Implemented locally and verified in Jest and offline Chrome on 2026-12-14 |
| Author | Codex for Simon |
| Created | 2026-12-14 |
| Target product | Beam Studio desktop and web |
| Owner area | Editor / Preview |
| Related code | `packages/core/src/web/app/components/beambox/PathPreview/ObjectPreview/{snapshot.ts,index.tsx}`, `packages/core/src/web/helpers/image/webFontFaceCss.ts`, `packages/core/src/web/app/actions/beambox/{font-funcs.ts,font-funcs.util.ts}` |

## Summary

Render filled and engraved web lettering with the selected face on both the material surface and its relief.

## Background & current state

Paths below are relative to `packages/core/src/web/`. In `app/components/beambox/PathPreview/ObjectPreview/snapshot.ts`, eligible cut labels become outlines. Other labels remain text in SVG blobs. The images decoded in `ObjectPreview/index.tsx` cannot inherit fonts from the editor document. The finished model is reused while the preview is open. `helpers/image/webFontFaceCss.ts` already embeds web fonts for other isolated SVG images.

## Goals & non-goals

Keep text editable and show the current web face after each trip from Design into Preview. Preserve cut geometry, machine output, installed-font resolution and existing font caches. Do not persist font data.

## Scenarios

Inspect the surface and relief, change fonts across preview sessions, and open a document with mixed font availability.

## Acceptance criteria

1. In Design put a filled web-font label and a curved copy on a powered engraving layer. Open Preview → 3D. The lettering, including bold or italic variants, matches Design with layer colors and relief on or off. A print-only label has color but no relief.
2. Return to Design, select a different web font and reopen 3D. Only the new lettering appears. While a face is loading, exiting preview must discard the pending snapshot. Reopening after the download completes uses the loaded face.
3. Open a document containing an unavailable face beside a working face. Keep the missing label visible using browser fallback without inventing a cut or substituting an unrelated web descriptor. The working face still renders. Hidden layers and labels already converted to cut outlines add no font requests.

## Must not change

The only shared file touched is `helpers/image/webFontFaceCss.ts`. Keep the root-scanning API, style markup and empty-result convention for all existing callers.

- `helpers/file/export/handlers/export.ts` — keep image export typography.
- `helpers/file/export/utils/beam.ts` — keep thumbnail generation and lazy import.
- `helpers/layer/layersToA4Base64.ts` — preserve A4 layer rasterization.
- `app/components/dialogs/CurveEngraving/getCanvasImage.ts` — preserve canvas artwork.
- `app/components/dialogs/PrintAndCut/utils/preparePrintArtwork.ts` — preserve print layout.
- `app/components/dialogs/autoFit/AlignModal/getArtworkCanvas.ts` — preserve alignment art.

## Design

Collect PostScript names only from text that survives filtering and outlining, including directly referenced SVG definitions. Resolve each distinct name once per snapshot using the same cached font loader as image export. Skip unrelated catalog fallbacks and XML-escape family names in the embedded stylesheet. Await the result before creating either image. Preserve computed italic style on detached labels. Keep the decoded image cache scoped to the existing preview session and check cancellation before publishing a snapshot.

## Data contracts

Use existing `font-postscript` attributes. Pass a set of names to the extracted font-face builder. Both SVGs embed the same style blob. No format or worker changes.

## Performance and packaging

Reuse the buffer and in-flight caches in `app/actions/beambox/font-funcs.ts` and `font-funcs.util.ts`. Share encoded bytes and include them in the existing artwork size limit. Reuse installed fonts without serializing local files.

## Rollout

Ship with the shared 3D preview. No settings or migration.

## Open decisions

None.

## Risks and follow-ups

A font unavailable to the loader or missing its PostScript name can still differ from Design. Cancellation must leave shared font loads intact for other consumers. A previously unavailable font can be retried on the next preview.

## Test plan

Exercise both serialized images and a print-only preview (1), delayed loading, cancellation and changing faces across snapshots (2), and exact matching, unavailable, installed, hidden and outlined faces (3) in `ObjectPreview/snapshot.spec.ts`. Verify isolated SVG rendering with a local font fixture.

On 2026-12-14, the four new regression cases failed before the change and passed afterwards. The related 12 Jest suites passed all 89 tests. Targeted ESLint, TypeScript diagnostics and whitespace checks passed.

An offline Chrome 158 fixture ran the snapshot and image decoder with local Lobster Regular and Montserrat Medium font bytes supplied by a stub loader. Each fixture contained straight and curved text. Both fonts matched independently embedded reference images with zero differing alpha pixels in the material and engraving passes. Removing the embedded face changed 300,448 and 24,262 pixels respectively for Lobster, and 272,007 and 22,352 pixels for Montserrat. The live font service and full application were outside this check.
