# Project generator controls and preview

| Field | Value |
| --- | --- |
| Status | Implemented and verified locally in Chrome and Cypress Electron |
| Author | Beam Studio · Codex |
| Created | 2026-12-13 |
| Target product | Beam Studio web and desktop |
| Owner area | Editor · Generators |
| Related code | Under `packages/core/src/web/app/components/Generators/`, `Projects/Browser.tsx`, `Projects/ProjectDialog.tsx`, their SCSS modules and `ResetToDefaultButton.tsx` |
| Related PRD | [Generator projects](generator-projects.md) |

## Summary

Make the controls for G01–G52 identifiable in their resting state. Keep the finished work prominent, the preview mode legible, and the three footer commands distinct at a glance. Preserve the material colours and the meaning of cut and engraving marks.

## Background & current state

In `Projects/ProjectDialog.tsx` each generator uses the same workspace. In Chrome at 1280 × 800, G24 shows a 24 px mode switch and a detached Reset to default label. The label looks like a caption even when enabled. At phone widths the button becomes a lone undo arrow. In `ResetToDefaultButton.tsx` the first input under the modal body receives focus after confirmation. In G24 this is a preview radio, so a keyboard user needs to navigate back to the tubes field. The gallery in `Projects/Browser.module.scss` also applies two different tinted backgrounds to the layered tools and blue hover styling to artwork cards.

## Goals and non-goals

- Keep the gallery neutral around the artwork and show pointer, pressed and keyboard states.
- Separate the design, its dimensions and the construction tip. Give the current preview mode a clear selected state.
- Make the localized reset action discoverable in both states. Reserve the solid footer action for import.
- Retain project geometry, samples, text, settings, navigation, import, assembly behaviour and validation. Leave the other generator dialogs and global application theme alone.

## Scenarios and acceptance criteria

1. **Browse.** Open Generators → By project. Both layered tools have the same neutral surface. Hover a family, then use the keyboard to enter Play & learning and return. The active card has a visible outline, artwork retains its original colour and focus returns to the family. Long descriptions align in pairs.
2. **Adjust a project.** Enter G24 in search and press Enter. Switch between 3D, Material and Cut paths. The selection is clear and the readout shows pieces in 3D or physical dimensions on a flat plan. The tip is visually separate from the design. Enter 0 tubes. The range error stays under its field, the paired opening field remains aligned and import is unavailable.
3. **Restore.** With fresh G24 settings, a bordered arrow with the localized reset label is disabled. Change tubes to 5. The same control becomes actionable without moving. Cancel its confirmation to retain 5 and return focus to Reset. Confirm it to restore 3, disable Reset, rebuild and focus Tubes. Nothing is imported. A pending import blocks reset and repeated import. A remembered non-default draft starts with Reset enabled.
4. **Use a phone.** At 360 × 760 in Traditional Chinese open G37. Keep its first dimension pair above the footer at defaults. At 320 × 640 scroll the settings while Reset, Cancel and Import remain accessible. Reset uses a 44 px square icon button with the translated name. No horizontal scrolling. At desktop and phone sizes check text, count, choice and mm controls including a validation error.
5. **Finish.** Import a valid G40, verify placement and undo it in one action. Cancel a changed G24 and choose to continue editing. The draft remains intact.

## Must not change

Paths are relative to `packages/core/src/web/app/components/`. These are the callers of the shared `Generators/ResetToDefaultButton.tsx`.

- `Generators/Projects/ProjectDialog.tsx` — require confirmation, restore factory settings and keep reset independent of import.
- `Generators/LayeredCutting/index.tsx` — keep the existing label, confirmation and artwork reset callback.
- `Generators/ModelSlicer/index.tsx` — keep the existing label, confirmation and model reset callback.
- `boxgen/Boxgen.tsx` — keep box configuration reset and existing focus handling.
- `dialogs/CodeGenerator/index.tsx` — retain code content and option reset behaviour.
- `dialogs/KeyChainGenerator/KeyChainGenerator.tsx` — retain the existing keychain reset flow.
- `dialogs/PuzzleGenerator/index.tsx` — retain the existing puzzle reset flow.
- `dialogs/RecipeGenerator/RecipeGenerator.tsx` — retain the existing recipe-specific defaults and focus handling.

The project gallery and dialog keep their public props. `Generators/index.tsx` retains the desktop drawer, tool order and search. `Generators/mobile/MobileGenerators.tsx` retains the panel, navigation and restrictions. Both enter the same project dialog. No changes to shared layout, language files, generated plans or saved documents.

## Design

Keep reset in the lower left, separate from the actions that close the dialog. Pair a circular arrow with text on desktop and show a square icon button on phones. Give it a quiet border and background, a stronger hover and pressed state, a visible focus edge and a distinct disabled appearance. Align footer controls to the form heights of 36 px on desktop and at least 44 px on phones. Leave room for translated action labels to wrap. Use a dark primary import button, a separate Cancel and neutral card surfaces. Keep a keyboard focus indicator and semantic colours for invalid controls and drawing operations.

Use a consistent preview mode switch and tabular measurements. Keep contextual advice beneath the artwork. Keep a stable desktop workspace while the plan updates. Multiline projects get an extra 36 px of workspace where height permits. On phones prioritize the form and scroll the body between the title and actions. A five-row form without a text area can use a shorter preview so the final pair remains visible.

## Data contracts

`ResetToDefaultButton` accepts optional `outlined` and `settingsRef` props. Without either prop it keeps its current rendering and modal-body focus search. The project dialog passes the existing settings ref. Its reset still calls `update(defaults)`. Form comparison, remembered settings, build revision and importer contracts stay unchanged.

## Performance and packaging

Reuse the existing Ant icon, themed controls and imagery. Keep geometry and the 3D renderer lazy. No additional requests, fonts, image assets or storage.

## Rollout

Release the scoped styles and reset change with the project flow tests. Other generators can adopt the control independently.

## Open decisions

1. ~~Move Reset into the form?~~ Resolved 2026-12-13. Keep a single stable position in the footer so reset is reachable after scrolling a long form.

## Risks and follow-ups

Check small viewports, long translations, preview tabs in the keyboard focus order, remembered drafts and compact screens with the keyboard raised. Avoid a second focus stop for the icon. Preserve the existing confirmation dialog.

## Test plan

- Scenario 1 uses the browser component tests and the packaged gallery check in `apps/web/cypress/e2e/left-panel/generator-projects.spec.ts`.
- Scenarios 2–3 use project dialog tests for defaults, cancellation, focus, stale builds and import. Recheck focus after the real confirmation closes in Chrome.
- Scenario 4 uses desktop and phone measurements against the gallery, plus G37 at 360 × 760 and G24 at 320 × 640.
- Scenario 5 uses the existing import and undo test and an editor smoke test.

### Local verification on 2026-12-13

- Production web build in Chrome 159. All 52 defaults opened at 1120 × 740 in English and 360 × 760 in Traditional Chinese. All 251 single-line controls per viewport met the 36 px or 44 px target. No dialog overflowed horizontally. The footer stayed within both viewports in all 104 cases.
- Rechecked eight multiline projects and G52 at both sizes after adjusting the preview and workspace heights. The last field on desktop G08 went from 18 px below the footer edge to 18 px above it. Only G08 needed vertical scrolling on the phone. The last control was reachable with 16 px to spare above the footer.
- Confirmed cancellation, restore, disabled state and first-setting focus on G24. Checked narrow viewports of 320 × 640 and 320 × 420 with a scrollable body. The latter simulates less available height. A physical phone keyboard was not tested.
- Cypress Electron passed all five project cases including gallery artwork, phone reset focus and importing and undoing G40. Chrome retained the changed G24 draft after choosing to continue editing.
- Jest passed 565 tests across 29 generator suites in band with a 20 s timeout. The initial concurrent build and test run exceeded the default 5 s timeout in the model slicer sample test. The isolated suite also passed all three cases at the default timeout.
