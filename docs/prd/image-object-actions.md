# Commands in the Objects panel

| Field | Value |
| --- | --- |
| Status | Implemented and tested in Chromium |
| Author | Codex |
| Created | 2026-12-16 |
| Target product | Beam Studio web and Electron, desktop layout |
| Owner area | Objects panel and desktop command groups |
| Related code | `packages/core/src/web/app/components/beambox/RightPanel/{ActionsPanel.tsx,ActionsPanelStl.tsx,ActionsPanel.module.scss,ObjectPanel.tsx,ObjectPanel.module.scss,OutlineOptions.tsx}`, `packages/core/src/web/app/icons/action-panel/` |
| Companion PRDs | [Bitmap actions](selected-bitmap-actions.md), [Trace with Preview](trace-preview.md) |

## Summary

Give every desktop selection the same command layout as images. Keep every command visible in its original section and preserve the one-click targets.

## Background and current state

Paths below are relative to `packages/core/src/web/app/`. Before this change, `renderImageActions` in `components/beambox/RightPanel/ActionsPanel.tsx` mixed Ant Design expansion, download and eye icons with Beam artwork. At 260 px the largest glyphs occupied 22–23 px beside 14–17 px artwork. Centering the icon and label together moved both along each row. The other object types also used individually centred buttons. The light ink settings in `constants/antd-config.ts#textButtonTheme` also placed dark grey labels on dark buttons when the development appearance switch is on.

## Goals and non-goals

Align icons and text, make the Outline menu a distinct target and reduce scrolling while keeping readable names. Preserve translation strings, artwork processing, tool availability, selection and history. Keep the upper inspector readable in development dark mode as the selection changes. Preserve phone layout and global appearance settings.

## Scenarios and acceptance criteria

1. Import a transparent PNG in English or Traditional Chinese. In Objects, find Actions, Conversions and Optimizations in order. Icons and labels share start edges in each column. Replace With, Replace and fit and Save processed PNG remain separate buttons. The preview eye and file actions match the visual weight of Crop.
2. Switch Gradient on. Trace is disabled with the reason on hover. Outline still runs directly. Tab to the adjacent arrow, activate it and open the transparency preview. The ordinary preview remains independent. The active target and keyboard focus are obvious in light and development dark modes. Read the object name, layer, X, Y, width, height, rotation, units and options in both modes. Toggle Gradient off to reveal the threshold field and slider.
3. Use a short window and a narrow dock, then expand it. In German, a long label must get enough room to stay readable. No action overlaps a border, clips a word or adds horizontal scrolling. Every last-row command can be reached in the existing scrolling panel.
4. Switch among a path, text, rectangle, polygon, group and multiple selected objects. Each translated heading starts at the same inset. Each section has a matching accessible name. Offset, Array and conversion commands share their icon and label positions across types. Focus an enabled command with Tab, press Escape to close its hint and check that unavailable commands stay out of the tab order. Filled objects explain why Tabs is unavailable. In dark mode, verify dimension units, corner radius, text spacing, dropdown arrows and hints remain readable.
5. Choose a bitmap instance, a symbol, text on a path and a 3D object. The bitmap retains image commands, the symbol keeps its definition commands, and text on a path retains Edit Path and Decompose Text on Path. 3D placement and source actions keep their original availability. Switch to mobile and check that the horizontal tool strip retains its order and icons.

## Must not change

- `ActionsPanel.tsx` → `ObjectPanel.tsx` — preserve the dispatch for every type, 3D guards, mobile order, disabled reasons, command IDs, shortcuts, previews and AI sign-in handling.
- `ActionsPanel.module.scss` → `ActionsPanel.tsx` — preserve tooltip placement, tab order and the translated titles of each group.
- `ActionsPanel.module.scss` → `ActionsPanelStl.tsx` — keep all 3D actions full width with their original availability.
- `ActionsPanel.module.scss` → `OutlineOptions.tsx` — preserve menu placement, accessible name, unavailable state and alpha preparation on demand.
- `icons/action-panel/replace.svg` and `icons/action-panel/image/` → `ActionsPanel.tsx` — preserve command names and mobile dimensions. Icons shared with other tools keep their original artwork there.
- `ObjectPanel.module.scss` → `ObjectPanel.tsx` — keep the palette change local to the desktop inspector and preserve active tool colours.
- `ObjectPanel.tsx` → `widgets/dockable/constants.tsx` — preserve dock visibility, scrolling and panel measurements.
- `ObjectPanel.tsx` → `RightPanel.tsx` — keep the mobile strip intact.
- `ObjectLayerRow.module.scss` → `ObjectNameRow.tsx` — preserve input validation and name editing.
- `ObjectLayerRow.module.scss` → `ObjectLayerRow.tsx` — preserve both layer row variants and swatch colour.
- `DimensionPanel/DimensionPanel.module.scss` → `DimensionPanel.tsx` — preserve grid widths and the narrow dock layout.
- Same styles → `PositionInput.tsx` — preserve label placement, precision and units.
- Same styles → `Rotation.tsx` — the angle field and rotation mark keep their current sizes.
- Same styles → `SizeInput.tsx` — preserve width, height and disabled input behaviour.
- Same styles → `FlipButtons.tsx` — keep both controls in their grid positions.
- Same styles → `ShapeTransform/index.tsx` — preserve menu and trigger placement.
- `OptionsPanel.module.scss` → `OptionsPanel.tsx` — preserve the section hierarchy and space for both vertex corner fields.
- Same styles → `OptionsBlocks/TextOptions/components/StartOffsetBlock.tsx` — preserve the text path offset.
- Same styles → `OptionsBlocks/TextOptions/components/VerticalAlignBlock.tsx` — preserve text alignment controls.
- `OptionsBlocks/ImageOptions/ImageOptions.module.scss` → `index.tsx` — keep the desktop image controls separate from mobile.
- Same styles → `GradientBlock.tsx` — preserve the Gradient switch and help.
- Same styles → `ThresholdBlock.tsx` — retain the number field and slider.
- Same styles → `DepthBlock.tsx` — preserve depth options and units.
- Same styles → `PwmBlock.tsx` — preserve the help link and switch.
- Same styles → `SettingHelp.tsx` — keep help popovers and keyboard activation.
- `ActionsPanelStl.tsx` → `ObjectPanel.tsx` — preserve placing a whole selection and converting a flat photo independently of the engravable area.
- `DimensionPanel/DimensionPanelStl.module.scss` → `DimensionPanelStl.tsx` — retain axis colours and transform controls.
- Same styles → `DimensionPanelStlMulti.tsx` — preserve group transforms.
- `MoreArrange/MoreArrange.module.scss` → `index.tsx` — keep expansion and keyboard focus.
- Same styles → `Controls.tsx` — preserve alignment grid and margin inputs.
- `ColorPanel.module.scss` → `ColorPanel.tsx` — retain colour editing controls.
- `OptionsBlocks/DashOptions.module.scss` → `DashOptions.tsx` — keep all pattern settings.
- `OptionsBlocks/MultiColorOptions.module.scss` → `MultiColorOptions.tsx` — retain scrollable swatches.
- `OptionsBlocks/ThreeDOptions.module.scss` → `ThreeDOptions.tsx` — preserve controls and hints.
- Same styles → `PhotoTo3dOptions.tsx` — preserve photo settings.
- `OptionsBlocks/VariableTextBlock.module.scss` → `VariableTextBlock.tsx` — preserve offset editing.
- Same styles → `SymbolVtOffsetBlock.tsx` — retain per-instance offset.
- `_mixins.scss` → `OptionsBlocks/OptionsInput.module.scss` — keep the unit aligned after the numeric field.
- Same mixins → `DimensionPanel/DimensionPanel.module.scss` — preserve the dimension grid.
- Same mixins → `OptionsBlocks/RectOptions.module.scss` — keep the radius icon aligned.
- Same mixins → `OptionsBlocks/PolygonOptions.module.scss` — keep the side count icon aligned.
- Same mixins → `OptionsBlocks/TextOptions/components/SpacingBlock.module.scss` — retain the spacing controls.
- Same mixins → `OptionsBlocks/TextOptions/components/SingleLineFontBlock.module.scss` — keep the switch usable.
- Same mixins → `OptionsBlocks/InFillBlock.module.scss` — retain the selected fill state.
- Same mixins → `OptionsBlocks/ThreeDOptions.module.scss` — keep option labels legible.
- Same mixins → `OptionsBlocks/VariableTextBlock.module.scss` — retain the label beside the control.
- Same mixins → `OptionsBlocks/ImageOptions/ImageOptions.module.scss` — preserve the label layout.
- Same mixins → `OptionsPanel.module.scss` — retain the text path controls.

## Design and data contracts

Only show groups that contain commands. Name each group with its visible heading. Share an 8 px outer inset across sections. Use the same disabled reason for the tooltip and accessible description when the object itself prevents a command. Pair short actions and start-align a 24 px icon column. The new image glyphs use rounded 1.5 px strokes and follow the button colour. The trim and photo-to-3D glyphs use 20 px within the 24 px column to match the visible size of the padded Beam icons. Buttons are at least 32 px high. Separate the Outline arrow with a divider and keep its own focus ring. It occupies 28 px normally and 24 px when the dock has less than 260 px of usable width. Keep the existing DOM order, event handlers, SVG data and file formats.

## Performance and rollout

Use local vectors and CSS intrinsic sizing. No layout observers, extra requests or dependencies. Ship the styles, icons, and interaction coverage together.

## Open decisions

None.

## Risks and follow-ups

Platform fonts and persistent scrollbars can reduce the space available for two commands. Check the split control on narrow panels and keep the disabled Trace explanation accessible.

## Test plan

On 2026-12-16, the initial bitmap pass covered 161 tests and 62 snapshots across 10 panel suites in Jest, run in band.

- Scenarios 1–2 and 5 — `ActionsPanel.spec.tsx` checks named command groups for ordinary and instanced images, separate entry points, disabled reasons and existing mobile and 3D actions. `ObjectPanel.spec.tsx` also checks the shared desktop palette and phone boundary.
- Scenarios 1–3 — imported a transparent 640 × 420 PNG in local Chromium at 1× and 2×. In a 260 px panel with Gradient enabled the image actions now take 598 px, down from 688 px. The same commands remain visible. One-click Outline preserved the image and added a path. Tab and Enter opened the arrow menu, and its transparency preview reported one contour with 20 segments. Checked the dark inspector with Gradient both on and off.
- Scenario 3 — inspected English, Traditional Chinese, German and French. Measured all 23 sets of action labels in the same browser at 240, 243, 260, 320 and 520 px for clipping and overlapping targets. The four-character Traditional Chinese Outline label fit on one line at 240 px. Native Windows and Electron typography remain release checks.
- Scenarios 3–4 — inspected light and dark desktop objects at 1× and 2× in Chromium. Measured all 23 translations at 240, 243, 260, 320 and 520 px on eleven selections (path, rectangle, polygon, text, group, two shapes, mixed text and shape, three intersecting paths, a symbol, an imported SVG instance and text on a path). Across 1,265 layouts every command had at least 32 px of height and no label overflowed. At 260 px in English, the path command groups took 374 px and text took 310 px. Checked Tab focus and the Decompose tooltip.
- Scenarios 4–5 — `ActionsPanel.spec.tsx` checks group names and order, disabled reasons and callbacks. `ActionsPanelStl.spec.tsx` checks 3D placement, conversion and the accessible section name.
