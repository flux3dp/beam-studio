# Illustrated layer parameters

| | |
|---|---|
| Status | Implemented and verified locally on 2026-12-14 |
| Author | Codex |
| Created | 2026-12-14 |
| Target product | Beam Studio desktop and web |
| Owner area | Layer parameters |
| Related code | `packages/core/src/web/app/components/beambox/RightPanel/ConfigPanel/{AdvancedBlock,AdvancedSettingModal,guide/GuideLabel}.tsx` |

## Summary

Make advanced controls identifiable by task and show the effect of each adjustment in a small illustration.

## Background and current state

`ConfigPanel.tsx` selects `AdvancedBlock.tsx` for Beam and Ador and opens `AdvancedSettingModal.tsx` through `AdvancedSettingButton.tsx` for Promark. Previously the former had a flat list and the latter mixed question icons with rows without help. Print adjustments also live in `ColorRatioModal.tsx` and `WhiteInkSettingsModal.tsx`.

## Goals and non-goals

Group controls by purpose. Pair each illustrated tip with translated text that can stand alone. Include regular user settings and their conditional children. Keep existing development gates for reverse direction and white ink. Leave internal calibration panels, machine parameters and export paths alone.

## Scenarios and acceptance criteria

1. Expand Advanced on a laser layer, then change module, enable detailed engraving on a compatible machine or enable texture. Only relevant groups and child controls appear. On mixed selections the existing restrictions still apply.
2. Open Promark Advanced, change repeat, UV source or inner engraving mode between visits. Fill and wobble are absent for inner engraving. Stepwise focus requires repeats. Save commits changes together and Cancel discards the draft.
3. Select a printing module. Inspect colour, dot and nozzle settings where supported. A split layer still disables single colour. Each visible help control opens without changing a value.
4. Hover a title, tab to or tap its small circled question mark. The diagram and explanation fit the viewport, keyboard focus reveals equivalent information, Escape closes help first. Switch locale and check that the headings, descriptions and accessible names follow the locale.
5. Open the standalone Traditional Chinese reference offline. Select each machine and find its controls and conditions. Print or read on a narrow screen without lost text.

## Must not change

The optional label and illustration in `settings/shared/components/SettingHelp.tsx` and `SettingHelp.module.scss` share a single help popover with existing callers.

- `SettingFormItem.tsx` — Preferences rows retain text, external links, focus handling and pinning.
- `ConfigPanel/ParameterHelp.tsx` — basic controls retain the previous text-only layout.
- `ImageOptions/GradientBlock.tsx` — opening help leaves the image mode unchanged.
- `ImageOptions/ThresholdBlock.tsx` — help keeps the existing button and threshold controls.
- `ConfigPanel/guide/GuideLabel.tsx` — the help button stays separate from the control label.
- `packages/core/src/__mocks__/@core/app/components/beambox/RightPanel/ConfigPanel/NumberBlock.tsx` — the mock reports the optional guide topic. AutoFocus, FrequencyBlock, PulseWidthBlock and DottingTimeBlock snapshots retain their input properties. RepeatBlock and TextureBlock tests retain their existing behaviour.
- `app/lang/*.ts` and `interfaces/ILang.ts` — existing translation consumers retain their keys and interpolation arguments.
- Within ConfigPanel, preserve conditional rendering, preset selection, units, limits, selection semantics, undo and the draft/save boundary. Keep control IDs stable.

## Design

Use compact section headings and grayscale line icons. Place a 12 px circled question mark after each label. Its independent target measures 28 × 28 px on desktop and 32 × 32 px with a coarse pointer. Hovering anywhere across the icon, name or question mark opens a colour illustration. Anchor it to the whole label to keep the text visible. Clicking the question mark pins the diagram. Keep subcontrols beside their parent and keep visible labels. Use the same artwork and Traditional Chinese strings for the offline guide.

## Data contracts

Illustrations and translations share stable parameter keys. No new document attributes or backend messages.

## Performance and packaging

Inline SVG needs no network access. Mount diagrams inside the popover, keep the closed panel lightweight.

## Rollout

Deliver the shared help rendering, groups, diagrams, locale data and tests together. Deliver the offline HTML separately.

## Open decisions

1. ~~Separate illustration set for the manual~~ Reuse the product diagrams, 2026-12-14.

## Risks and follow-ups

Long words and narrow panel widths can crowd switches. Verify wrapping and modal scrolling. Explanations show relationships and do not prescribe material settings.

## Test plan

| Scenario | Verification on 2026-12-14 |
| --- | --- |
| 1–3 | ConfigPanel component tests including the object dialog draft and Promark save and cancel. Browser checks covered beamo II, Ador printing, four-colour printing and Promark. |
| 4 | GuideLabel and SettingHelp interaction tests plus existing Preferences and image consumers. Checked 3,151 nonempty values across 23 locales, including all 57 descriptions. Reviewed Traditional Chinese and German in the panel. |
| 5 | Offline Chromium checks covered 12 machine variants and 24 mode combinations, search, development filters, print and seven viewport widths from 320 to 1280 px. The reference contains 57 icons and 57 diagrams. |

The targeted Jest run passed 325 tests in 53 suites and all 60 snapshots. Browser checks confirmed the 12 px glyph, pointer hits near the edge of the 28 px button, a 32 px touch target, pinning without switch changes and Escape dismissal. The offline example follows the first visible parameter. Lint passed for the changed help components and styles. Workspace lint reported errors in unrelated rotary files and core type checking reported errors outside the modified files. No machinery was operated.
