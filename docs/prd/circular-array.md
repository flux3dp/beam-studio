# PRD: Circular Array in the Array dialog

| | |
|---|---|
| **Status** | Implemented on `r5/int` (round 5, finding 90-8), not yet released; unit-tested and checked in the web build (see §12) |
| **Author** | Front-end (agent, lane A of UI/UX round 5) |
| **Created** | 2026-12-10 |
| **Target product** | Beam Studio (desktop, web, mobile web) |
| **Owner area** | Canvas editing tools — Array dialog |
| **Related code** | Dialog: `packages/core/src/web/app/components/dialogs/ArrayModal.tsx` (+ `.module.scss`, `.spec.tsx`); circular geometry: `packages/core/src/web/app/svgedit/operations/clipboard/utils/circularArray.ts`; circular generator: `packages/core/src/web/app/svgedit/operations/clipboard/actions/circularArray.ts`; canvas point picking: `packages/core/src/web/helpers/hooks/useCanvasPointPicker.ts`; rectangular generator: `packages/core/src/web/app/svgedit/operations/clipboard/actions/array.ts`; rotation: `packages/core/src/web/app/svgedit/transform/rotation.ts`; preview hook: `packages/core/src/web/helpers/hooks/usePreviewModal.ts`; i18n: `beambox.tool_panels` in `packages/core/src/web/app/lang/en.ts` |
| **Reference** | LightBurn "Circular Array" (docs.lightburnsoftware.com/1.7/Reference/CircularArray/, 2.1 same page) |

## 1. Summary

The Array dialog (Edit › Array, the Array button in the object panel's Actions) only makes a rectangular
grid. Users coming from LightBurn expect a **circular array**: copies of the selection placed evenly around
a centre point, optionally turned to face the centre. This PRD adds that as a second mode of the same
dialog, behind a `Rectangular | Circular` switch, reusing everything the rectangular array already
guarantees (live preview, size line, work-area warning, large-array guard, one undo step).

## 2. Background & current state

Line numbers in this section are those before this change (`r5/int` at 1baeb3795).

- `ArrayModal.tsx` renders one form: Columns / Rows (`renderField` calls at lines 355–359), X / Y spacing
  (365–366), the status block with the total size and the out-of-work-area warning (367–376), and a footer
  with Preview / Cancel / Create (324–340). The dialog is a `DraggableModal` with a transparent mask
  (`mask`, `styles.mask.background: transparent`, lines 341–345), so the canvas is not dimmed but cannot
  be clicked while the dialog is open.
- Values are remembered for the session in the module variable `sessionConfig` (line 55), reset by
  reload; nothing else is remembered.
- The selection is measured once on open (`measureSelection`, lines 74–89, union bbox with rotation).
- Preview and commit go through `usePreviewModal` (`usePreviewModal.ts`): every change unapplies the
  previous preview `BatchCommand` and generates a new one (lines 83–151, queued, not timed); Cancel
  unapplies and restores the selection (153–162); Create keeps the preview command and selects original +
  inserted elements (`selectionMode: 'all'`, 169–204).
- The rectangular generator `generateSelectedElementArray` (`array.ts` lines 19–105) copies the
  selection, pastes it in place once per grid cell (`pasteElements({ type: 'inPlace' })`, which keeps each
  copy on its original's layer), shifts `data-vt-offset` for variable text (56–69), moves it with
  `moveElements` (75–81) and syncs 3D projections (`syncStlTransformsFromRects`, 84).
- Large arrays: above 500 new objects the preview pauses and Create asks first; above 10,000 Create is
  disabled (`PREVIEW_LIMIT` / `COPY_LIMIT`, ArrayModal lines 48–51, 147–150, 207–266).
- Rotation: the object panel's angle field calls `setRotationAngle(elem, deg)` (`DimensionPanel.tsx`
  lines 138–162, normalising to (−180, 180]). `setRotationAngle` (`rotation.ts` lines 39–96) puts one
  `rotate(a cx cy)` at index 0 of the transform list about the element's own bbox centre, and records the
  change as an undoable `transform` change when given a `parentCmd`. SVG `rotate` with positive angles
  turns clockwise on screen (y axis points down), so the angle field's positive direction is clockwise.

## 3. Goals & non-goals

Goals
- A Circular mode in the existing dialog with LightBurn's core options: count, centre X / Y, start and end
  angle, rotate copies.
- A way to set the centre by clicking the canvas.
- Same guarantees as the rectangular mode (preview, size line, warning, undo, selection, layers, progress).

Non-goals
- LightBurn's "Use last selected object position as center": Beam Studio has no reliable "last selected"
  object (a multi-selection becomes a temporary group), so it is replaced by Pick on Canvas.
- LightBurn's separate "Step" field, "Auto-Increment variable text" option (variable-text offsets are
  shifted per copy exactly as the rectangular array does), "Group Results" and "Select Results" (the
  result is selected, ungrouped, like the rectangular array).
- Remembering the circular values or the chosen mode between openings.

## 4. Scenarios

1. A user makes eight petals around a point: draws one petal, opens Array, picks Circular, keeps 8 and
   360°, sets the centre, presses Create.
2. A user places five holes on a half circle without turning them: Count 5, Start 0, End 180, Rotate
   Copies off.
3. A user arrays text or an imported SVG around the middle of the work area.
4. A user arrays a multi-selection that spans two layers; each copy stays on its original's layer.

## 5. Acceptance criteria

Entry: select one or more objects, open Edit › Array (or the Array button in the object panel).

- **A1 Mode switch.** The dialog opens with a full-width `Rectangular | Circular` switch above the form;
  Both labels and their click targets fill exactly half of the inner track, including in English and
  Traditional Chinese. Rectangular is selected. Tab reaches the switch, arrow keys change it.
  Click either stepper on Columns and Rows and press the up/down keys. Each action changes only that
  field by one, with a minimum of one. Starting at 3 × 3, incrementing Columns then Rows previews
  12 then 16 objects, including the original. Decrementing both returns to 9.
  Switching to Circular shows, in order: Count, Center X, Center Y with a "Pick on Canvas" text button,
  Start Angle, End Angle, a "Rotate Copies" checkbox (checked). Every opening starts in Rectangular.
- **A2 Defaults.** Count 8, Center X / Y = centre of the work area in the current unit, Start 0, End 360.
- **A3 Placement.** The original stays where it is and is object 1. Objects 2..N are the selection rotated
  about the centre by k × step, k = 1..N−1. If |End − Start| is a whole number of turns the step is
  (End − Start) / N (no copy on top of the original); otherwise (End − Start) / (N − 1) so the last copy
  is at End. The Start angle is where the original is, so only End − Start matters; End < Start turns the
  other way. Positive angles turn clockwise on screen, like the object panel's angle field.
  - Example: a rectangle, N 8, 0–360 → copies at 45°, 90°, … 315°.
  - Example: N 5, 0–180 → copies at 45°, 90°, 135°, 180°.
- **A4 Rotate Copies.** On: each copy is also turned by its angle about its own centre; selecting one copy
  shows original angle + k × step (normalised to −180..180) in the object panel's angle field. Off: every
  copy keeps the original's angle; the selection's centre is what moves around the circle.
  - Select a cross-layer group at 30° and create a four-object full circle. Reselect the first
    copy. Its angle reads 120° with Rotate Copies enabled and 30° with it disabled. With rotation
    enabled, entering 135° turns that copy by 15°. Undo and Redo restore the corresponding angles
    without changing the original or the other copies.
- **A5 Validation.** Count must be a whole number 2–360, otherwise an error under the field and Create is
  disabled. Start = End (range 0) shows an error and disables Create. Angles accept decimals and
  negatives.
- **A6 Pick on Canvas.** Pressing the button turns the cursor into a crosshair over the canvas and shows a
  hint; the next click on the canvas sets Center X / Y to that point (document coordinates, current unit)
  and ends picking; Esc ends picking without closing the dialog and without changing the centre. Clicking
  inside the dialog while picking does not set the centre.
- **A7 Preview & status.** The canvas shows the result while typing (same queueing as Rectangular); the
  "Total size" line and the red out-of-work-area warning are the union of every copy's own rotated box
  (the box `getBBox` with rotation reports for it), computed from the objects measured on open, so they
  are the same with the preview on, off or paused.
  In a valid Circular preview, a blue dot marks the centre. Editing the coordinates and picking on the
  canvas move it to the same point the copies orbit. It stays the same screen size during zoom, ignores
  pointer input, and disappears on preview off, invalid or paused preview, mode change, Cancel or Create.
- **A8 Commit / cancel.** Create adds exactly one undo step (one Undo removes every copy, Redo brings them
  back) and selects original + copies. Cancel (button, ×, Esc) removes the preview and restores the
  selection. Large arrays behave as in Rectangular (pause above 500 new objects, question, stepping
  progress; Create disabled above 10,000).
- **A9 Mobile.** At 375×760 the switch, all fields and the footer fit without horizontal scrolling.

## 6. Must not change

Shared files touched (outside the new files):

- `packages/core/src/web/app/components/dialogs/ArrayModal.tsx` — callers:
  - `ActionsPanel.tsx:201` (Array button) — opens the dialog in Rectangular mode with today's defaults.
  - `menuActions.ts:122` (Edit › Array) — same.
  - Rectangular mode — same fields, defaults, session memory, size line, warnings, limits, undo, selection.
- `packages/core/src/web/app/components/dialogs/ArrayModal.module.scss` — only the Array dialog uses it.
- `packages/core/src/web/app/lang/en.ts`, `zh-tw.ts`, `packages/core/src/web/interfaces/ILang.ts` — new keys
  under `beambox.tool_panels` only; no key renamed or removed.

- `actions/array.ts`, `actions/copy.ts` and `actions/paste.ts` — ArrayModal keeps the same preview,
  progress and commit behaviour for both modes. Each array keeps its original clipboard destination.
  Each preview and commit uses one local snapshot of the selection, including its symbol and mesh references.
  See [multi-canvas A2.5–7](multi-canvas.md) for cancellation and denied clipboard writes.

- `actions/index.ts` keeps the public Copy and Copy Selection actions available to the editor. The dialog imports the new generator by path.
- `helpers/hooks/usePreviewModal.ts` — ArrayModal selects the originals and placed copies. OffsetModal selects its newly inserted artwork. Keep symbol definitions in history and out of either selection.

Not touched: `rotation.ts`, `move.ts`, `getBBox.ts`,
`DraggableModal.tsx`, the mouse handlers in `svgedit/interaction/mouse/`. Everything else is new files.

## 7. Design

- **Geometry (pure):** `packages/core/src/web/app/svgedit/operations/clipboard/utils/circularArray.ts` —
  `getCircularArrayAngles({ count, startAngle, endAngle })` returns the N − 1 rotation offsets;
  `rotatePoint`, `normalizeAngle`, `getRectCorners`, `getCircularArrayBounds` (union of every copy's
  rotated box from the selected objects' transformed corners).
- **Generator:** `packages/core/src/web/app/svgedit/operations/clipboard/actions/circularArray.ts` —
  `generateSelectedElementCircularArray`, same structure as `generateSelectedElementArray`: copy once,
  paste in place per copy, shift `data-vt-offset`, then
  - Rotate Copies on: for each pasted element, `setRotationAngle(elem, normalizeAngle(old + θ),
    { parentCmd })` (the object panel's path), then `moveElements` by `rotatePoint(pivot) − pivot`, where
    pivot is the element's rotation centre (centre of `getBBox(elem)` with rotation ignored). This is a
    rigid rotation of the whole selection about the array centre. Record the same delta once on
    every whole cross-layer group in the copy using `group/crossLayerGroup.ts`'s `rotateWholeGroups`.
    Include the old angles and IDs in the array history command for preview undo and redo.
  - Off: `moveElements` every pasted element by `rotatePoint(S) − S`, S = the selection's centre.
  - then `syncStlTransformsFromRects`. One `BatchCommand` holds everything.
- **Controls and centre (2026-12-16).** Stretch the two segment labels across equal grid tracks.
  Show the count steppers at rest and use one set of Ant Design controls for mouse and keyboard.
  Render the centre with the editor selection colour and a white rim in `#selectorParentGroup` using
  the same document point as the generator and the editor zoom. It stays outside the drawing,
  history and output. No changes to the shared number widget or canvas event handling.
- **Dialog:** `ArrayModal.tsx` keeps its rectangular code; a `mode` state and a `Segmented` switch choose
  the form, the preview generator, the volume (`selection.count × (N − 1)`) and the size line. On open,
  `measureSelection` also keeps, per selected object, the four corners of its own box after its whole
  transform; the circular size line rotates (or translates) those corners for every copy. Measuring the
  preview itself was tried first and dropped: right after the copies are rotated, `getBBox` with transforms
  and `getBoundingClientRect` returned the copies' pre-move geometry on the first preview after a page load
  (seen in the web build: 622.92 × 670.24 mm reported for a 308.31 × 308.31 mm array).
- **Pick on Canvas:** `useCanvasPointPicker` (new hook), no change to the canvas mouse handlers. While
  picking, the modal's wrapper (which already covers the canvas, `.ant-modal-wrap` 1280 × 768 at 0,0)
  gets a crosshair cursor (`wrapClassName`), a capture-phase `pointerdown` listener on `window` converts a
  primary click inside `#workarea` and outside any `.ant-modal-content` to document coordinates with
  `#svgcontent`'s `getScreenCTM().inverse()` and calls `preventDefault` (no compatibility mouse events
  reach the canvas), and a capture-phase `keydown` listener ends picking on Esc and stops it there, so the
  dialog and the canvas shortcuts never see it.

## 8. Data contracts

No file format change, no new `data-*` attribute. Copies are ordinary elements with a `rotate()` in
`transform` (Rotate Copies on), exactly as if the user had rotated them in the object panel.

## 9. Rollout

One PR on the round-5 branch: PRD; geometry + generator + tests; dialog + strings + tests.
Other 21 languages are translated later (new keys fall back to English).

## 10. Open decisions

1. ~~Meaning of Start Angle (LightBurn's documentation, 1.7 and 2.1 "Circular Array" pages, does not say
   where the original sits or give the Step formula).~~ Decided 2026-12-10: Start is the original's
   position; only End − Start matters. Keeps "the original stays".
2. ~~Range 0 (Start = End).~~ Decided 2026-12-10: invalid, Create disabled, error shown.
3. Whether to add LightBurn's "Step" field later (derived from Count and the range). Not in this round.

## 11. Risks & follow-ups

- Rotate Copies on a non-symmetric multi-selection: each element turns about its own centre and its
  centre moves on the circle, which is the rigid rotation of the whole selection.
- 3D projection rects (`stl`) are translated through `syncStlTransformsFromRects`; whether their rotation
  reaches the 3D object was not verified.
- `use` elements (imported SVG, library elements) and images were not checked in the browser: importing
  needs the backend, which the web dev build here does not have. They go through the same
  `setRotationAngle` path as groups and text, which were checked.
- Pick on Canvas on mobile: the centred dialog covers part of the canvas; points under it cannot be
  picked (type them instead).

## 12. Test plan

- Unit: `utils/circularArray.spec.ts` (count, range, direction, full circle vs arc, rotate on/off
  bounds); `actions/circularArray.spec.ts` (paste count, rotation call, move deltas, progress);
  `ArrayModal.spec.tsx` (switch, defaults, validation, generator arguments, rectangular unchanged).
- A1/A7 in Chrome: compare segment hit widths, exercise both step directions and the keyboard,
  then check the dot against the picked point and ensure closing leaves no marker.
- Verified A1/A7 in Chrome on 2026-12-16 (zh-TW). Each segment measured 134 px at 1280×880
  and 114 px at 375×760. Stepping columns and rows up and down changed the preview count from 9 to
  12, 16, 12 and 9. On desktop the dot stayed centred on the picked point after a 1.35× zoom.
  Turning Preview off, cancelling and creating the array each removed the dot.
- Browser (web build, 1280×768 and 375×760): A1–A9 with a rectangle, 8 / 360 / rotate on; 5 / 0–180 /
  rotate off; a text; a two-layer multi-selection; undo / redo; cancel; read positions and `transform`
  of the copies from the DOM.
- Done 2026-12-10 (zh-TW, 1280×768, centre 200 / 187.5 mm, a 53.15 × 35.43 mm rectangle centred at
  103.52 / 110.26 mm): 8 / 360 / on → copies at 45°…315° (measured 45, 90, …, 315), all at radius
  123.59 mm, `rotate(45 …)` … `rotate(-45 …)`, size line 308.31 × 308.31 = rendered union; 5 / 0–180 / off
  → 45, 90, 135, 180°, no `transform`, 272.46 × 235.52 = rendered union; text (4 copies), a group, a 30°
  rotated rectangle (copies 90, 150, −150, −90, −30; angle field 90 and −150), a rectangle + ellipse on
  two layers (copies stay on their layers; rigid rotation checked to 0.01 mm); one Undo removes all
  copies, Redo restores them; Cancel leaves only the original. 375×760: dialog 280 px wide (48–328),
  no horizontal overflow, 158–602 px tall.

## Additional readout · third batch

Show the signed first offset and the start angle plus the final offset from `getCircularArrayAngles`. Counts include the original. Round only for display. Omit the readout on invalid input. See `ArrayModal.spec.tsx` for arc, negative and full-circle cases. No changes to the stored parameters, picker or generated transforms.
