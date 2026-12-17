# Rotary alignment in Document Settings

| | |
| --- | --- |
| Status | Implemented locally. Verified in 72 focused Jest tests and an offline browser at 1390 and 375 px. |
| Author | Beam Studio engineering (Codex) |
| Created | 2026-12-14 |
| Target product | Beam Studio desktop and web |
| Owner area | Document Settings and rotary canvas |
| Related code | `packages/core/src/web/app/components/dialogs/DocumentSettings/JobOriginBlock.tsx`, `packages/core/src/web/app/actions/canvas/rotary-axis.ts`, `packages/core/src/web/helpers/job-origin.ts`, `packages/core/src/web/helpers/api/svg-laser-parser.ts` |

## Summary

Show the result of the current Start From choice while editing a rotary document. Explain how to bring back the blue line or use a selected artwork point.

## Background & current state

In `app/actions/canvas/rotary-axis.ts` the canvas hides both rotary lines when a supported model uses Job Origin. The control in `DocumentSettings/JobOriginBlock.tsx` explains only the laser position. `helpers/job-origin.ts` maps 1–9 to the artwork bounds in row-major order. `helpers/api/svg-laser-parser.ts` passes the chosen Y coordinate to the rotary calculation on supporting firmware.

## Goals & non-goals

Make the missing line predictable. Preserve every setting and export decision. No rotary multiplier advice, firmware probe, settings migration or new confirmation.

## Scenarios

1. A rotary user wants a draggable alignment line.
2. A user moves the head to an alignment point, chooses Current Position, then changes the artwork reference.
3. A user explores settings, changes model or leaves without saving.

## Acceptance criteria

1. Open Document Settings on beamo. Enable Rotary with Start From set to Origin. A line illustration and text explain how to drag it vertically. Save and verify that both the line and its drag target are visible.
2. Choose Current Position. The note says the blue line is hidden. Each of the nine points changes the named reference and the illustration. The selected artwork point aligns to the head on supporting firmware. Save and verify both lines disappear. Switching back to Origin restores them.
3. Turning off Rotary removes the note and restores normal Current Position help. A model without Job Origin has no new panel. Cancel leaves stored coordinates and visible lines as before. An unrecognized point has no invented location.

## Must not change

- `DocumentSettings/index.tsx` opened by `dialog-caller` — only Save applies document changes. Model-specific controls keep their existing guards.
- `DocumentSettings/JobOriginBlock.tsx` called by `DocumentSettings/index.tsx` — select and radios retain their labels, sequence and values. Flat documents keep their existing help.
- `app/actions/canvas/rotary-axis.ts` called by `app/svgedit/svgcanvas.ts` — create and initialize both lines with the same display rules.
- `rotary-axis.ts` called by `app/svgedit/operations/import/importBvg.ts` — imported settings still determine visibility.
- `rotary-axis.ts` called by `app/components/dialogs/RotarySettings.tsx` — retain boundary and display updates.
- `rotary-axis.ts` called by `DocumentSettings/index.tsx` and canvas events — update both lines on save and canvas changes.
- `rotary-axis.ts` called by `app/svgedit/interaction/mouse/index.ts` — keep the drag and undo behavior.
- `rotary-axis.ts` called by `helpers/addOn/rotary.ts` — keep position and units intact.
- `app/lang/*.ts` and `interfaces/ILang.ts` read by `useI18n` — additive keys only. Other surfaces and translations are unchanged.

## Design

Use a pure reference selector with draft inputs for the note and saved inputs for the canvas. One compact, live, text-first explanation follows the existing controls. Link it to the select and radio group. Decorative artwork reflects the selection. Reuse translated point names.

## Data contracts

The selector returns axis, job-origin or null. No new state, persisted fields, events or changes to the wire format.

## Performance and packaging

Constant-time selection and a small inline SVG. No new requests, assets or dependencies.

## Rollout

Ship with the settings panel and locale updates in one local change.

## Open decisions

1. ~~Include multiplier recommendations?~~ Excluded on 2026-12-14 because hardware revisions vary.

## Risks and follow-ups

A disconnected document cannot verify firmware support. Describe alignment as a setting, avoid claiming the machine is ready. Retain existing checks at send time.

## Test plan

1. Exercise both modes in the settings tests and verify both SVG display attributes in the local app.
2. Cycle all nine choices and run job-origin coordinate tests.
3. Check draft isolation, off state, regular help, model switches, long text wrapping and the existing settings snapshots.
