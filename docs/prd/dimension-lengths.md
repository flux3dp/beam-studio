# Length expressions in the 2D Objects panel

| Field | Value |
| --- | --- |
| Status | Implemented and tested in Chrome |
| Author | Codex |
| Created | 2026-12-16 |
| Target product | Beam Studio desktop and web, 2D desktop layout |
| Owner area | Objects panel |
| Related code | `packages/core/src/web/helpers/evaluateExpression.ts`, `packages/core/src/web/app/widgets/UnitInput.tsx`, `packages/core/src/web/app/components/beambox/RightPanel/DimensionPanel/{DimensionPanel,LengthInput,PositionInput,SizeInput}.tsx` |

## Summary

Enter dimensions from an inch or metric drawing directly into X, Y, W and H, including ellipse centres and diameters and both endpoints of a line. Review the result in the current display unit before applying it.

## Background and current state

`UnitInput.tsx` accepts a number followed by a suffix when arithmetic fails. In a millimetre document this can turn `2in` into 2 mm. The 2D panel already takes millimetres and applies its own coordinates, ratio lock and history in `DimensionPanel.tsx`.

## Goals and non-goals

Support mm, cm, in and the inch double quote, including mixed arithmetic. Keep the document unit, scalar arithmetic and existing geometry code. Exclude fraction shorthand, area, functions, mobile controls, STL and unrelated numeric fields.

## Scenarios and acceptance criteria

1. In a millimetre document select a 40 × 30 mm rectangle. Unlock the ratio. In Objects → W, type `2in`, press Enter, then type `2in+3mm`. Preview 53.80 mm while the text stays editable. Tab applies it. H stays 30 mm. Undo once restores W to 50.80 mm.
2. In inch display, enter `25.4mm` and then `1in/2` in X. Verify 1.0000 in then 0.5000 in, stored as 25.4 and 12.7 mm. Y accepts negative positions and zero.
3. Lock the original rectangle's ratio and enter `2in` then `50+3` in W. Check 50.8 × 38.1 mm then 53 × 39.75 mm. Enter followed by blur creates one change.
4. Enter `5inm`, `1cm*2cm`, `2in/0`, `0mm` and negative sizes in W or H. Show an error, keep the original dimensions and create no history. Invalid Enter leaves the draft editable. Tab restores the previous display. Escape cancels even a valid draft. Changing selection or units cannot apply a draft to a new target.
5. Select an ellipse. Set centre X to `1in+3mm` and Y to `2cm`. Verify 28.40 and 20.00 mm. With the ratio unlocked, enter `2in` in W and `1cm+2mm` in H. The displayed diameters are 50.80 and 12.00 mm. The saved radii are 25.4 and 6 mm. With a locked 40 × 30 mm ellipse, setting W to `2in` also sets H to 38.10 mm.
6. Select a line. Each of X₁, Y₁, X₂ and Y₂ accepts explicit units and arithmetic independently. Zero and negative positions remain valid. Invalid suffixes on any coordinate or diameter cannot change geometry.

## Must not change

Shared paths start at `packages/core/src/web/`. The dimension controls are in `app/components/beambox/RightPanel/DimensionPanel/`.

- `helpers/evaluateExpression.ts` → `app/widgets/UnitInput.tsx` — existing scalar arithmetic, comma decimal separator, precedence and invalid results remain available.
- `DimensionPanel/PositionInput.tsx` → `DimensionPanel.tsx` — line endpoints and ellipse centres use the same length rules as X and Y. Mobile input retains its existing behaviour.
- `DimensionPanel/SizeInput.tsx` → `DimensionPanel.tsx` — ellipse diameters still update radii, mobile input and symbol refresh on blur stay intact.
- `LengthInput.tsx` → `PositionInput.tsx` and `SizeInput.tsx` — geometry, ratio lock, undo and disabled fit-text axes retain their handlers.
- `interfaces/ILang.ts` and `app/lang/*.ts` → `helpers/useI18n.ts` — add length hints only, preserving existing range messages.

### Other UnitInput callers under `app/components/`

- `RotaryObject/TiltControl.tsx` — retain range feedback and commit behaviour.
- `RotaryObject/index.tsx` — retain range feedback and commit behaviour.
- `StampMakerPanel/components/Sider/Content.tsx` — retain existing parsing, units and limits.
- `TabPanel/Sider/index.tsx` — retain existing parsing, units and limits.
- `beambox/RightPanel/ConfigPanel/ConfigValueDisplay.tsx` — retain range feedback and commit behaviour.
- `beambox/RightPanel/ConfigPanel/Input.tsx` — retain range feedback and commit behaviour.
- `beambox/RightPanel/DimensionPanel/DimensionPanelStl.tsx` — retain existing parsing, units and limits.
- `beambox/RightPanel/DimensionPanel/DimensionPanelStlMulti.tsx` — retain existing parsing, units and limits.
- `beambox/RightPanel/DimensionPanel/Rotation.tsx` — retain scalar arithmetic, preview and commit behaviour.
- `beambox/RightPanel/OptionsBlocks/OptionsInput.tsx` — retain existing parsing, units and limits.
- `beambox/RightPanel/OptionsBlocks/SymbolVtOffsetBlock.tsx` — retain existing parsing, units and limits.
- `beambox/RightPanel/OptionsBlocks/VariableTextBlock.tsx` — retain existing parsing, units and limits.
- `dialogs/AddColorConfigModal.tsx` — retain existing parsing, units and limits.
- `dialogs/ArrayModal.tsx` — retain existing parsing, units and limits.
- `dialogs/CodeGenerator/BarcodeGenerator.tsx` — retain existing parsing, units and limits.
- `dialogs/CodeGenerator/QRCodeGenerator.tsx` — retain existing parsing, units and limits.
- `dialogs/CodeGenerator/index.tsx` — retain existing parsing, units and limits.
- `dialogs/DiodeCalibration/Component.tsx` — retain existing parsing, units and limits.
- `dialogs/DocumentSettings/ModuleSettings4C.tsx` — retain existing parsing, units and limits.
- `dialogs/DocumentSettings/PassthroughSettings.tsx` — retain existing parsing, units and limits.
- `dialogs/InnerEngravingSettings.tsx` — retain existing parsing, units and limits.
- `dialogs/KeyChainGenerator/components/OptionsPanel/Controls/NumberControl.tsx` — retain existing parsing, units and limits.
- `dialogs/MaterialTestGeneratorPanel/BlockSettingForm.tsx` — retain existing parsing, units and limits.
- `dialogs/MaterialTestGeneratorPanel/InnerEngraving/ForceTransformForm.tsx` — retain existing parsing, units and limits.
- `dialogs/MaterialTestGeneratorPanel/TableSettingForm.tsx` — retain existing parsing, units and limits.
- `dialogs/MaterialTestGeneratorPanel/TextSettingForm.tsx` — retain existing parsing, units and limits.
- `dialogs/OffsetModal.tsx` — retain existing parsing, units and limits.
- `dialogs/PresetsManagementPanel/LaserInputs.tsx` — retain existing parsing, units and limits.
- `dialogs/PresetsManagementPanel/PrintingInputs.tsx` — retain existing parsing, units and limits.
- `dialogs/PresetsManagementPanel/PromarkInputs.tsx` — retain existing parsing, units and limits.
- `dialogs/PreviewHeight.tsx` — retain existing parsing, units and limits.
- `dialogs/PrintAndCut/calibration/PrintAndCutCalibration.tsx` — retain existing parsing, units and limits.
- `dialogs/PuzzleGenerator/components/PropertyRenderer/SliderProperty.tsx` — retain existing parsing, units and limits.
- `dialogs/RotarySettings.tsx` — retain existing parsing, units and limits.
- `dialogs/SvgNestButtons.tsx` — retain existing parsing, units and limits.
- `dialogs/autoFit/AlignModal/Controls.tsx` — retain existing parsing, units and limits.
- `dialogs/camera/ManualConfiguration/NumberField.tsx` — retain existing parsing, units and limits.
- `dialogs/camera/ModuleCalibration/OffsetSettings.tsx` — retain existing parsing, units and limits.
- `dialogs/image/RotaryWarped.tsx` — retain existing parsing, units and limits.
- `dialogs/promark/DevControlBlock.tsx` — retain existing parsing, units and limits.
- `dialogs/promark/FieldBlock.tsx` — retain existing parsing, units and limits.
- `dialogs/promark/LensBlock.tsx` — retain existing parsing, units and limits.
- `dialogs/promark/ParametersBlock.tsx` — retain existing parsing, units and limits.
- `dialogs/promark/RedDotBlock.tsx` — retain existing parsing, units and limits.
- `dialogs/promark/ZAxisAdjustment.tsx` — retain existing parsing, units and limits.
- `pass-through/Controls.tsx` — retain existing parsing, units and limits.
- `settings/shared/components/SettingUnitInput.tsx` — retain range feedback and commit behaviour.

## Design and data contracts

The parser carries either a scalar or a length in millimetres. Addition and subtraction promote an unmarked addend to the display unit. Products allow at most one length. A divisor must be a non-zero scalar. Only the final scalar becomes a length in the display unit. Reject unconsumed text, excessive nesting and non-finite or out-of-range values. Round for display only. Ellipse W and H are full diameters. `SizeInput.tsx` divides the committed millimetres by two once, and `utils.ts` doubles each radius for display. Coordinates including centres and endpoints have no diameter conversion.

The field keeps drafts local and compares the current selection and unit at commit. The existing change callback receives a number in millimetres once. The saved document gains no new attributes.

## Rollout

Opt in from the desktop 2D dimension controls only. Reverting that opt-in restores the previous input path.

## Open decisions

1. ~~Support mixed fractions such as 1 1/2 in?~~ Deferred on 2026-12-16. Use decimal inches or divide a length by a scalar.

## Risks and follow-ups

The selected element store blurs the active field during selection changes. Test this path even for objects with identical dimensions. A future usability study can check discoverability of the available units.

## Test plan

Cover mixed arithmetic, invalid syntax and bounds at the parser level. Exercise scenarios 1–6 in Jest with real UnitInput and Ant Design inputs, including focus changes. Keep the existing dimension and UnitInput regression suites. Local Chrome checks on 2026-12-16 verified the 53.80 mm preview and committed result for `2in+3mm`, editable invalid suffix on Enter, Tab restoration, Escape cancellation and locked ratio. In inch display, `25.4mm` and `1in/2` produced 1.0000 and 0.5000 in with SVG X coordinates 254 and 127. The four invalid W entries in scenario 4 left the undo stack at five entries. Chrome also verified scenario 5 with the ratio unlocked. The SVG radii were 254 and 60, with a centre at (284, 200) in tenths of a millimetre. Entering `1in`, `1cm/2`, `0mm` and `1in+2mm` on the line endpoints wrote (254, 50) and (0, 274). Keep a desktop check for undo and unit switching.
