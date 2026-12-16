# Compare material test samples

| | |
| --- | --- |
| Status | Implemented and verified on local Web. Native desktop verification pending |
| Author | Codex |
| Created | 2026-12-16 |
| Target product | Beam Studio desktop and desktop Web, beamo 2D |
| Owner area | Editor / layer parameters |
| Related code | `packages/core/src/web/app/components/dialogs/MaterialTestGeneratorPanel/index.tsx`, its `samples/` directory, `packages/core/src/web/app/components/beambox/RightPanel/ConfigPanel/ConfigPanel.tsx` |

## Summary and current state

The 2D generator rebuilds layers on each preview in `MaterialTestGeneratorPanel/index.tsx`. It creates the blocks in reverse order and adds frame and label layers. The layer panel's `ConfigPanel/SaveConfigButton.tsx` saves the selection and tags it with the preset. A person holding a sample needs to identify a row and column, keep those settings and decide separately whether to update their design.

## Goals and non-goals

Keep one comparison per canvas while this file is open. Support the standard beamo laser, power, speed and pass count. Preserve the existing generator. Exclude rotary and diode setups, mobile entry, project metadata, camera or photo analysis, device actions, recommendations and automatic cleanup. The user checks the physical orientation and output area.

## Scenarios and acceptance criteria

1. In Layers, open Material Test Generator, change the preview twice, set three columns and two rows, then import. Compare samples appears below the generator. It shows the six final cells in canvas order with the same axis values. Cancel a second test and the first remains. Import another and only its comparison remains.
2. Select the bottom right cell by pointer or with arrows and Space. Review both axes, passes, DPI and additional settings. View canvas and return. Selection, undo and all layers remain intact. A changed block, missing label, local transform or different document invalidates the comparison. Moving the whole grid together is allowed.
3. Supply a unique name and save. Only the active library gains a preset. Cancel or finish here to leave the design untouched. Blank, duplicate or invalid names and storage errors keep the draft. Check the library again after conflicting writes.
4. Start with one editable layer of strokes for cutting or filled vectors for engraving. Change the current selection after importing. Save, verify the named layer and differences, then apply. Only the original layer changes. Undo and redo include its preset identity. The test grid and saved preset survive. A replaced, locked or changed original (including changes to nested shapes or text), a mixed layer, a multi-selection or a missing saved preset cannot receive settings.

## Must not change

- `MaterialTestGeneratorPanel/index.tsx` — `app/actions/dialog-caller.tsx` retains Cancel restoration, one import step, the close callback, all existing preview settings and the separate 3D generator.
- `ConfigPanel/ConfigPanel.tsx` — `RightPanel/LayerPanel.tsx` retains the generator link, picker, preset save, manual settings, focus return, tutorials and mobile behavior.
- `ConfigPanel/ConfigPanel.tsx` — `RightPanel/ObjectPanel.tsx` retains deferred writes and Cancel.
- `helpers/layer/check-cut-layer-fill.ts` — `doesLayerContainFill` and `getCutLayerWarnings` keep their existing classification. The comparison shares the same fill predicate so a filled shape that retains its outline counts once as an engraving.
- The additive `test_grid_reuse` locale keys leave existing callers and interpolations unchanged.

## Design and data contracts

Capture the original group before preview. Record direct node references by logical cell index and publish only on import. Validate document generation, root and active canvas, setup, group identity, geometry, labels and effective values again before save and apply. Skip non-drawing layer filters and titles, ignore cursor and pointer event changes and treat explicit 100% opacity like its default. Shortcut and native menu commands cannot edit the canvas while the comparison is open. Clear memory on document replacement. Use the existing `presets` or `materials` storage and reload subscriptions. Save one appended copy, verify it by reading storage and leave source layers untouched. Use `settings.fbm1` and the universal laser module in My Materials. Resolve the saved values against the original layer, commit one history batch after readback and roll back on mismatch. No new SVG attributes, network, backend or packaging requirements.

## Rollout, open decisions and risks

Deliver as a single reversible change. Removing the comparison leaves user presets readable. Cross-session comparisons and other models require separate design and validation. Other editors of the same library may not participate in browser locks. Verify revision and contents on every write. Large grids require keyboard and performance checks on target hardware.

## Test plan

Unit tests exercise mapping, grid and target invalidation, library writes and failure paths. The Web Cypress test exercises generation, selection, safe save, apply and history. Manual checks include 1×1 and 20×20, keyboard, long locales at 200%, tab changes, storage quota, reopened files and both library modes.
