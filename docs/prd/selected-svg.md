# Export selected vectors as SVG

| Field | Value |
| --- | --- |
| Status | Implemented and verified on local Web. Native desktop verification pending |
| Author | Codex |
| Created | 2026-12-16 |
| Target product | Beam Studio, desktop-width editor |
| Owner area | SVG editor and export |
| Related code | `packages/core/src/web/app/components/beambox/SvgEditor/Workarea.tsx`, `packages/core/src/web/app/components/beambox/SvgEditor/SelectedSvg/`, `packages/core/src/web/helpers/file/export/handlers/export.ts` |

## Summary

Right-click a selected vector to preview and export just the selected artwork. Size the SVG to its painted bounds in millimetres.

## Background and current state

`helpers/file/export/handlers/export.ts` clears selection and serializes the active canvas for File → Export → SVG. That path suits page delivery. A logo handed off separately needs its own page without neighbouring artwork or private document metadata.

## Goals and non-goals

Support one or more simple visible vectors from one editable layer of the active planar canvas. Keep the original file, selection, layer, history and save state intact. Exclude complex effects, licensed artwork, conversions, batch naming and machine operations.

## Scenarios and acceptance criteria

1. Place two filled rectangles on one layer. Give the first x=700, y=600, width=600 and height=800. Give the second x=1420, y=650, width=height=700 and rx=350. Select the second, right-click it, then choose Export Selection as SVG. Check one selected, one excluded, a 70 × 70 mm preview and `selection.svg`. Download once. Parse the SVG and verify a zero-based 700 × 700 viewBox and just the round piece. Exclude document attributes, names, identifiers, hidden content, definitions, event handlers and references.
2. Select both in reverse order. Expect a 142 × 80 mm page, the original stacking order and the round piece 72 mm from the left and 5 mm from the top. Cancel or press Escape. Verify both objects are still selected at the same coordinates. Right-click empty space or an unselected neighbour and verify this command is absent. With the workarea focused, Shift+F10 or the context menu key opens the same command on the selected vector.
3. Try a rotated rectangle, horizontal line with round caps, and an even-odd path with a hole. Include the actual stroke and preserve transparency and holes. Show a warning when the selection extends off the canvas and include the full shape. Never clip to the workspace.
4. Include a locked, hidden, restricted, clipped, dashed, unsupported or cross-layer object. Prevent the entire download and explain the restriction. Try replacing or editing a shape after preview. Require a new preview before writing. An unsuccessful save can be retried without touching the document.
5. Use File → Export → SVG with a single selection. Expect the original page dimensions, other shapes and existing license handling.

## Must not change

Paths below are relative to `packages/core/src/web/`.

- `app/components/beambox/SvgEditor/Workarea.tsx` — `SvgEditor.tsx` keeps the canvas landmark, keyboard focus guard, paste and all edit commands, their availability, shortcuts and order. Inactive and mobile surfaces retain their menus.
- `app/components/beambox/SvgEditor/Workarea.spec.tsx` — Jest retains the existing landmark, command order, shortcut, enabled state and mobile tests.
- `helpers/menubar/AbstractMenu.ts` — the desktop menu listener still dispatches commands outside the modal. While the preview is open it ignores native accelerators that bypass the keyboard scope.
- `interfaces/ILang.ts` and `app/lang/*.ts` — existing callers of `useI18n` and `i18n.lang` retain their keys and meanings. Only the new group `export_selected_svg` is consumed here.

## Design

Use the existing workarea context menu. The command is scoped to the current selection. Resolve temporary groups using the logical layer names and sibling links from `app/svgedit/selection/originalLayer.ts`, without ungrouping. Rebuild from whitelisted geometry and solid presentation values. Apply the local affine matrix, calculate stroke-aware page bounds, and translate each copy into page coordinates. Fail closed when a dependency, pending edit, license or unsupported geometry would make the result uncertain. Preview the serialized file as an image. Revalidate element identities and content in the save callback, including after the native file picker.

The editor's temporary multi-selection highlights outlines in blue with an overriding CSS rule in `apps/web/src/assets/scss/layout/_beambox-studio.scss` and `apps/app/public/sass/layout/_beambox-studio.scss`. Read the member's own stroke instead and reject ambiguous layer paint. A fixed-width screen hairline becomes an ordinary stroke at its physical file width (one CSS pixel is 25.4/96 mm). Exclude unsupported arc joins, nonuniform transformed pens without an exact projected radius, and unresolved or compound layer effects.

## Data contracts

An independent SVG contains only geometry with inline presentation and transforms. Ten canvas units equal one millimetre. The page starts at zero and uses width and height in mm. No document schema changes. Use `dialog.writeFileDialog` with the SVG filter and neutral default name. Web reports only that download was requested.

## Performance and packaging

Use existing geometry libraries, no network or backend. Read the active layer list and selected shapes at invocation. Allow up to 1,000 shapes, 10,000 commands per shape, 250,000 characters per path and one million total path and point-list characters. Avoid cloning the scene.

## Rollout

One isolated context menu command. The full-page action is independent.

## Open decisions

1. Additional effects and artwork classes require their own bounds and portability tests.

## Risks and follow-ups

Browsers cannot confirm disk writes. Keep preview generation and save failure visible. Check very large selections and keyboard use at 200% zoom during interactive review.

## Test plan

Jest covers geometry, bounds, ordering, privacy, restricted and invalid elements, stale selections and save errors (1–4). Web Cypress parses the download and exercises the selected and whole-page menu paths (1–5). No machine is needed.
