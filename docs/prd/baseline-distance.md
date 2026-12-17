# Convert baseline distance to line spacing

| Field | Value |
| --- | --- |
| Status | Implemented and verified on localhost Web. Native desktop verification pending |
| Author | Codex |
| Created | 2026-12-16 |
| Target product | Beam Studio Web and Electron, desktop layout |
| Owner area | Text inspector |
| Related code | app/components/beambox/RightPanel/OptionsBlocks/TextOptions/components/LineSpacingBlock.tsx, app/svgedit/text/textedit/renderText.ts |

Paths are relative to `packages/core/src/web/` except for `apps/`.

## Summary

Support a millimetre conversion for one unscaled plain horizontal multiline text. Exclude vertical, path, fit, label, multi-size and multi-selection cases.

## Background and current state

The spacing control stores a multiplier. Horizontal baseline pitch is font size multiplied by this value.

## Goals and non-goals

Keep the existing workflow available. The new control is optional. No changes to saved file formats, machine commands or global shortcuts.

## Scenarios and acceptance criteria

Select two lines at 23 mm. Open Convert from mm next to line spacing. Enter 32.30 mm and see 1.40× and actual 32.20 mm before applying. Enter 34.50 for 1.50×. At 20 mm the latter becomes 30 mm. Cancel and invalid values must not write. Undo restores the earlier ratio.

## Must not change

- LineSpacingBlock.tsx — TextOptions keeps direct multiplier input, mixed values, mobile input and onSizeChange. Existing setters and renderText keep their original storage and undo semantics.
- SpacingBlock.module.scss — LetterSpacingBlock keeps the same shared row and input sizing.
- app/lang and interfaces/ILang.ts — all locale consumers retain existing wording and interpolation parameters.

## Design and data contracts

Convert to the existing two-decimal ratio with a minimum of 0.80. Re-read selection and font size before applying through the current spacing handler. Test rounding, invalid input, switching targets and actual tspan positions.

## Rollout and risks

Ship as an additive control in the existing editor. Check small desktop panels, keyboard focus and localized text. No migration or new service required.

## Open decisions

1. Native desktop validation remains separate from local Web verification.

## Verification on 2026-12-16

Local Web previewed 32.20 mm at 1.40× for 32.30 mm requested. Escape kept the original ratio. Applying 34.50 mm at 23 mm produced 1.50× and then 30 mm at 20 mm. Use the line spacing icon on the left of the multiplier.

## Test plan

Use focused Jest cases for the data and negative cases above. Reproduce the main scenario in the local Web editor and inspect the document or output before and after the action.
