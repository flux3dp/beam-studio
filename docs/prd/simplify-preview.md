# Preview path simplification

| Field | Value |
| --- | --- |
| Status | Implemented, under review |
| Author | Codex |
| Created | 2026-12-16 |
| Target product | Beam Studio Web and Electron, desktop 2D editor |
| Owner area | Vector editing and Object panel |
| Related code | `packages/core/src/web/app/components/beambox/RightPanel/ActionsPanel.tsx`, `packages/core/src/web/app/components/dialogs/SimplifyPreview/`, `packages/core/src/web/helpers/path/simplifyPath.ts`, `packages/core/src/web/helpers/path/bezier-fit-curve.ts` |

## Summary

Offer **Preview simplification…** beside **Simplify** for one selected path. Compare the proposed geometry with the original, inspect details, choose a strength and apply the visible result in a single undo step.

## Background and current state

Paths below are relative to `packages/core/src/web/`. The single-path and all-path multi-selection actions in `app/components/beambox/RightPanel/ActionsPanel.tsx` call `svgCanvas.simplifyPath`. In `app/svgedit/svgcanvas.ts` that call replaces path data immediately and removes changed paths' corner metadata. The fitter in `helpers/path/simplifyPath.ts` operates on strings. `smoothByFitPath` in `app/svgedit/operations/pathActions.ts` writes to the supplied element.

## Goals and non-goals

Let the user decide whether a reduction in anchor count is worth the visible shape change. No claims about maximum deviation, topology, machine accuracy or time savings. No new multi-selection, mobile, 3D, import, tracing, export or machine workflows.

## Scenarios

1. A designer checks a detailed, rotated wave before reducing its node count.
2. A designer accepts one result, then undoes and redoes it.
3. A designer cancels, finds no useful reduction or changes documents.

## Acceptance criteria

1. Select one dense path and choose **Object → Optimizations → Preview simplification…** on the right. The initial overlay shows a dashed original and a solid result in the same orientation as the canvas. Switch between original, overlay and result. Change strength, zoom, pan and reset. Both node counts reflect the actual paths, excluding control handles, close commands and repeated closing points. No change reaches the document.
2. Apply a result with fewer nodes. The selected path keeps its identity, layer, transform and paint, and its path data matches the preview exactly. A warning precedes loss of editable corner metadata. One Undo restores original data and metadata. One Redo restores the result without shifting the pivot. Compound contours keep their order and open or closed state.
3. Cancel, close or press Escape after changing strength. The canvas and history remain untouched. With a simple line the dialog explains that there is no reduction. With an unsupported or excessively large path the dialog reports that preview is unavailable. If the selection, source, transform, layer or document changes while inspecting, Apply cannot write to the old or new target.

## Must not change

- `app/components/beambox/RightPanel/ActionsPanel.tsx` → `ObjectPanel.tsx` regular desktop branch — existing Simplify directly runs for one or multiple paths, and other selections keep their actions.
- `ActionsPanel.tsx` → `ObjectPanel.tsx` mobile and retained 3D branches — no additional preview action.
- `app/components/beambox/RightPanel/ActionsPanel.spec.tsx` and its snapshot — keep existing assertions for direct actions and unrelated selections.
- `helpers/path/simplifyPath.ts` → `app/svgedit/operations/pathActions.ts` — callers including direct Simplify and tracing keep the current rotation argument, fit parameters and in-place behavior.
- `helpers/path/bezier-fit-curve.ts` → `helpers/path/simplifyPath.ts` → `helpers/clipper/offset/buildSvgPathD.ts` — offset ring fitting and fallback stay unchanged.
- `helpers/path/bezier-fit-curve.ts` → `helpers/path/simplifyPath.ts` → `app/svgedit/operations/pathActions.ts` — omitted strength retains the exact default fit.
- `interfaces/ILang.ts` and `app/lang/*.ts` → `helpers/i18n.ts` and `helpers/useI18n.ts` — retain existing locale keys, labels and formatting.

## Design

A modal with a private SVG overlays two local path strings under the same captured transform. The preview uses the existing Bézier fitter at standard strength. Gentle and Strong multiply the run length and internal fit threshold by 0.5 and 3 respectively. These are relative settings, with no physical units. Normalize SVG shorthand before fitting and keep the element transform separate. Fit each consecutive straight run from its own starting point, keeping both endpoints and all existing cubic, quadratic and arc geometry at full precision. Leave contours with no reduction alone. Count anchors using `vertexList` in `app/svgedit/vertexCorners/utils/geometry.ts`.

Apply checks the selection and captured source again, then changes the original element in place and records one command. Include the original pivot explicitly for replay as in `app/svgedit/operations/pathActions.ts`'s `straightenSegment`. Removing stale node indices and corner metadata is part of the same edit. Closing discards local state.

## Data contracts

Local session state holds the original element, source data, transform, parent and history revision. A candidate contains its own final path string, original and proposed node counts and display bounds. No new persisted attributes, file format, service calls or preferences.

## Performance and packaging

Use the existing SVG parser and fitter. The synchronous preview accepts at most 500,000 path-data characters, 12,000 parsed commands and 1,000 contours. These bounds apply only to the preview. Only strength changes trigger a new fit. Panning, zooming and switching display modes reuse the result.

## Rollout

One Beam Studio change with the optional action, dialog, localized strings and regression tests. The original command remains available independently. Remove the preview entry to roll back the optional workflow.

## Open decisions

1. Should a later release support inspecting several paths together?

## Risks and follow-ups

Some paths have few consecutive straight segments and cannot lose nodes at a given strength. Small details can move. Inspect the overlay before committing. Consider asynchronous fitting if larger selections become important.

## Test plan

On 2026-12-16, nine targeted Jest suites passed in band, with 151 tests and 27 snapshots. These included the preview, Actions panel, editor path operations, vertex corners, image editing, offset, Bézier fitting and locale registration.

1. Exercise the panel branch, normalized and compound geometry, adjustable fitting, mixed line and curve boundaries, truthful counts, transformed overlay and keyboard inspection.
2. Compare committed path data with the preview, then replay real history with rotation, editable corners and node metadata.
3. Exercise cancel, Escape, unsupported data, size limits, no-op and stale selection, document or geometry. Verify the existing direct action and default fitter separately.
