# Object and path thumbnails

| Field | Value |
| --- | --- |
| Status | Implemented and verified in isolated Chrome and Jest |
| Author | Codex for Simon |
| Created | 2026-12-16 |
| Target product | Beam Studio web and desktop |
| Owner area | Editor object list, text curves and image masks |
| Related code | `packages/core/src/web/app/components/{ObjectList/TreeRows.tsx,beambox/ObjectThumbnail,beambox/RightPanel/TextCurve/index.tsx,ImageEditPanel/components/Sider/ShapeSelect.tsx}` |
| Related PRDs | [Object list](object-list.md), [Text curve](text-curve.md), [Shape mask](shape-mask.md) |

## Summary

Help the operator distinguish similarly named objects by sight. Show the shape of the chosen guide before applying text or a mask. Show photographs in miniature.

## Background and current state

`ObjectList/TreeRows.tsx` previously used `TypeGlyph` for every object of the same type. It now keeps that glyph as a fallback. `ObjectList/ObjectTree.tsx` virtualizes rows. `beambox/RightPanel/TextCurve/index.tsx` uses the list projection and retains the path name, suffix and layer as a searchable string.

## Goals and non-goals

Make the shape, orientation or photograph recognizable without selecting anything. Preserve keyboard access and stable text labels. The pictures are for identification. They do not simulate processing or change file output.

## Scenarios and acceptance criteria

1. In Object List, expand a layer with two paths, a rotated rectangle, a horizontal line and a photo. Shapes fit the same column without distorting their proportions. Distinct curves have distinct outlines. Photos retain their colors. Unsupported or unavailable artwork retains its type icon.
2. In Curve Text choose Paths. Identify the selected guide in the field and compare it with the open choices. Search by path or layer. Preserve the original Apply, Cancel, positioning and source identity. Image masks can show the same artwork through the shared component.
3. Edit a path or replace a photo. Open or revisit its row. See the new artwork. An earlier decode must never replace the new one. Scrolling through many objects only requests thumbnails for mounted rows.
4. Check both appearances and a narrow window. A long name truncates without displacing the thumbnail, suffix, selection indicator or row actions. The artwork is decorative and does not change focus or accessible names.

## Must not change

- `ObjectList/ObjectTree.tsx` calling `TreeRows.tsx` and `ObjectList.module.scss` — retain the 32 px desktop and 44 px mobile row heights, stable keys, layer swatches, accessible names, selection, drag, protected rows and rename behavior.
- `ObjectList/ObjectListContent.tsx` using `ObjectList.module.scss` — keep the search field, match counts, hidden selections and empty states in the desktop and mobile panels.
- `ObjectList/ObjectListPanel.tsx` using `ObjectList.module.scss` — retain the compact floating drawer, close control and dimensions.
- `ObjectList/stack.tsx` using `ObjectList.module.scss` — keep the existing stack actions and explanations.
- `beambox/RightPanel/ObjectPanel.tsx` calling `TextCurve/index.tsx` and `TextCurve.module.scss` — keep the arc controls and existing eligible guides, string filtering, text attachment, placement and undo command.
- The shared renderer must never mutate the document, load remote artwork or write cache data to a saved design.

## Design

Reserve 24 px beside each list label and the selected text guide, 32 px in the open text path picker and 28 px for image mask choices. Use a consistent stroke width for contour recognition, subtle fill for solid figures and a light surface for photos. Keep the list type icon while the picture loads. Use the same cached picture for different sizes and appearances.

## Data contracts

`ObjectThumbnail` takes the source SVG element and optional size, class name and fallback. Identity belongs to the DOM element. A new document can reuse every saved id without inheriting any old picture. Each result is an 80 × 80 in-memory PNG. `render.ts` reads the original local photo for both standalone images and bitmap instances. It renders other artwork from a detached SVG copy. Vector silhouettes inherit the current display color at paint time.

## Performance and packaging

`ObjectThumbnail/cache.ts` schedules work for mounted rows with at most three concurrent renders. Consumers share in-flight work and completed pictures. Keep up to 96 pictures after rows unmount. Drop queued work for rows that leave the viewport, observe edits to the artwork and directly referenced symbols, and discard late completions after an edit. Transient path widening under the pointer and object renames reuse the picture.

## Rollout

Land the shared component with Object List and Curve Text. Mask selection consumes the same component. No storage migration or new network service.

## Open decisions

1. Whether the identification tile should later support a larger hover preview.

## Risks and follow-ups

Groups with more than 1,500 descendants, references requiring more than 64 copied definitions, remote images and unsupported imports can fall back to their type. Text in an isolated picture can use a substitute font. Layer settings and rendered cutting widths are outside this preview.

## Test plan

- On 2026-12-16, 118 tests across 12 suites passed with Jest in band. The suites cover object list behavior, thumbnail identity and invalidation, concurrent consumers, stale completions, eviction, transformations, photographs, text curves and color tokens.
- In isolated Chrome, check the list, searchable text path picker and selected item in English at 1,400 × 825 and Traditional Chinese in dark mode at 960 × 825. Each run rendered nine initial pictures, one more after replacing the original photo and one more after changing a path. Reopening the list and choosing a text guide reused all eleven. The image mask integration has its own [test plan](shape-mask.md).
- In a local 2,009-object drawing, 16 thumbnails rendered at the top. Jumping halfway through the list brought the total to 37. Returning to the top kept it at 37. Count PNG encodes for the 80 px thumbnail canvases to repeat the measurement.
