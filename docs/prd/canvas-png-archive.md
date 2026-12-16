# Export selected canvases as PNG

| Field | Value |
| --- | --- |
| Status | Implemented and verified on localhost Web. Native desktop verification pending |
| Author | Codex |
| Created | 2026-12-16 |
| Target product | Beam Studio Web and Electron, desktop layout |
| Owner area | File export |
| Related code | app/actions/beambox/menuActions.ts, app/components/beambox/TopBar/useMenuData.ts, apps/app/src/node/menu/fileMenu.ts, app/components/dialogs/CanvasPngExport/, helpers/file/export/handlers/export.ts |

Paths are relative to `packages/core/src/web/` except for `apps/`.

## Summary

Offer a separate document-order checklist with the current canvas initially selected and a single ZIP download. Leave task generation and single-page formats alone.

## Background and current state

The PNG action exports the active page. Repeated switching makes extra or missing pages easy to overlook.

## Goals and non-goals

Keep the existing workflow available. The new control is optional. No changes to saved file formats, machine commands or global shortcuts.

## Scenarios and acceptance criteria

In File → Export → Multiple canvases as PNG, check two pages in a three-page project. Verify names, previews and count. Expect two numbered transparent PNGs in original order with the same pixels as separate exports. A third internal page must be absent. No selection disables save. Cancel preserves the active page and selection. Reject a changed document or any failed page before saving, with a useful error.

## Must not change

- useMenuData.ts — web menu retains existing file actions and keyboard bindings.
- apps/app/src/node/menu/fileMenu.ts — native menu dispatch remains unchanged for every existing command.
- menuActions.ts — Web and desktop callers retain single-file export behavior and cancel handling.
- export.ts — exportAsImage callers keep JPEG background, font embedding and file chooser behavior.
- app/lang and interfaces/ILang.ts — all locale consumers retain existing wording and interpolation parameters.

## Design and data contracts

Use the per-canvas SVG serializer on isolated edits, current workarea resolution and a sequential PNG encoder. Use JSZip STORE for already compressed pages. Names are cleaned and always prefixed with page numbers. Test pixel isolation, unusual names, progress, failure and cancel. Watch memory on large jobs.

## Rollout and risks

Ship as an additive control in the existing editor. Check small desktop panels, keyboard focus and localized text. No migration or new service required.

## Open decisions

1. Native desktop validation remains separate from local Web verification.

## Verification on 2026-12-16

Local Web exported pages one and two of three with pixel-identical RGBA hashes to the single PNG outputs at 3000 × 2100. A page with a DXF symbol, Montserrat and an embedded bitmap also matched. A forced second-page encoder failure named that page and wrote no ZIP. On supported machines live variable text requires the ordinary PNG action since resolving it clears the selection. Web exposes this action when there are multiple pages. The native menu has a static entry inside the enabled Export group.

## Test plan

Use focused Jest cases for the data and negative cases above. Reproduce the main scenario in the local Web editor and inspect the document or output before and after the action.
