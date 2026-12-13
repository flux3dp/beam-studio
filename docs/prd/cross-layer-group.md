# PRD: Cross-layer groups

| | |
|---|---|
| **Status** | Implemented in PR #1085 (2026-12). Kept to one canvas when it met multi-canvas (2026-12-12, §7.9). Split-group edits isolated (2026-12-13, §7.9). Auto Fit batch placement revised (2026-12-13, §7.6). Rotated selection frame for a cross-layer group not built (§10.1); follow-ups in §11. |
| **Author** | Product with the software team |
| **Created** | 2026-12-03 |
| **Target product** | Beam Studio desktop (Electron) and web. All models. 2D canvas only. |
| **Owner area** | Canvas selection and grouping |
| **Related code** | Group / ungroup: `packages/core/src/web/app/svgedit/group/group.ts` (`groupSelectedElements`, `ungroupSelectedElement`, moved out of `svgcanvas.ts` by this feature), `app/svgedit/group/ungroup.ts`, `app/svgedit/group/crossLayerGroup.ts`; Selection: `app/svgedit/selection/SelectionManager.ts`, `app/svgedit/interaction/mouse/index.ts`; Panel state: `app/stores/selectedElementStore.ts`; Clipboard: `app/svgedit/operations/clipboard/actions/paste.ts`; Layer lookup: `helpers/layer/layer-helper.ts`; Canvas scope: `app/svgedit/canvases/scope.ts`, `app/svgedit/canvases/canvasManager.ts`; File load whitelist: `packages/core/public/js/lib/svgeditor/sanitize.js` |

---

## 1. Summary

Grouping objects that sit in different layers currently moves all of them into one layer, so a cut
outline and an engraved fill end up with the same laser parameters. This feature lets such a group
exist without moving anything: every member stays in its own layer and carries a shared group id in
an attribute. Selecting one member selects all of them through the existing multi-select
(temporary group) path, so move, scale, rotate, align, Array, Offset, To Image, Smart Nest and
Auto Fit work on the group with no new geometry code.

This is the small patch. The full separation of scene model, layers and groups stays a later
project and is not started here.

## 2. Background & current state

- **Layers are DOM parents.** An object's layer is its `g.layer` ancestor
  (`helpers/layer/layer-helper.ts:35`, `getObjectLayer`). A `<g>` group can only live in one layer.
- **Group merges layers.** `groupSelectedElements` (in `app/svgedit/svgcanvas.ts` before this
  feature, now `app/svgedit/group/group.ts`) creates the
  `<g>` in the topmost selected layer and moves every selected object into it. It records
  `data-original-layer` on each child, and `ungroupElement` (`app/svgedit/group/ungroup.ts:53`)
  sends children back to that layer, but while the group exists the members share one layer's
  parameters.
- **Multi-select is already a cross-layer group.** `tempGroupSelectedElements`
  (`app/svgedit/selection/SelectionManager.ts:161`) moves the selected objects into a temporary
  `<g data-tempgroup>` under `svgcontent`, recording `data-original-layer` and `data-next-sibling`
  on each. `ungroupTempGroup` (`SelectionManager.ts:349`) pushes the group transform down to the
  children and puts each back in its layer and position. `getObjectLayer` falls back to
  `data-original-layer`, so colour, lock checks and the layer panel already work for members of a
  temporary group.
- **The five required actions already exist for multi-select.** `renderMultiSelectActions` in
  `app/components/beambox/RightPanel/ActionsPanel.tsx` offers Offset, Array, Convert to Image,
  Smart Nest and Auto Fit.
- **There is no enter-group editing.** `dblClick` (`app/svgedit/interaction/mouse/index.ts:1464`)
  only handles text and text-on-path. For the user, nesting means one thing: ungroup peels one
  level.
- **Paste already restores layers.** `Clipboard.ts:57` records `data-origin-layer` on copy and
  `paste.ts:136` puts each copy back in that layer when more than one element is pasted.

Measured 2026-12-03 in the web editor (Chrome 158), native `getBBox()`:

| Case | Member bbox | Parent `<g>` bbox |
|---|---|---|
| Member inside a `display="none"` layer | real geometry | n/a |
| Member in a visible `<g>`, member has `display="none"` | all zero | excludes member |
| Member in a visible `<g>`, member has `visibility="hidden"` | real geometry | includes member |

## 3. Goals & non-goals

### Goals

- Group objects from different layers without changing any object's layer.
- A cross-layer group behaves as one object for selection, transform and the five actions above.
- Groups can nest; ungroup removes one level.
- Files stay loadable by older versions, which see the objects ungrouped in their correct layers.

### Non-goals

- No change to same-layer `<g>` groups.
- No change to task export, `svg-laser-parser.ts`, or any backend.
- No rotated selection frame. The angle of a cross-layer group is remembered as a number (§7.8),
  but after deselect and reselect the frame is axis-aligned, as for any multi-selection, and
  width and height are those of the upright frame.
- No change to stacking order rules. Members float to the top while selected, as multi-select does.
- No group across canvases ([multi-canvas.md](multi-canvas.md)). A group belongs to the canvas being edited (§7.9).
- Inner engraving (3D canvas) is out of scope; it does not use temporary groups.
- The scene-model rewrite.

## 4. Scenarios

- **S1 Group across layers.** Select objects in two or more layers, Group. Each stays in its layer.
- **S2 Select a group.** Click or rubber-band any member; all members are selected.
- **S3 Ungroup.** With exactly one cross-layer group selected, Ungroup removes the outer level.
- **S4 Nested groups.** Group a cross-layer group with other objects; ungroup returns the inner
  group intact.
- **S5 Locked and hidden layers.** Members in a locked or hidden layer come along with the group;
  those layers only keep their objects from being picked directly.
- **S6 Copies.** Paste, duplicate and Array produce independent groups.
- **S7 Group actions.** Offset, Array, Convert to Image, Smart Nest, Auto Fit.
- **S8 Save and reopen**, including in an older version.
- **S9 Several canvases.** Move one of the group's layers to another canvas, or duplicate the canvas.

## 5. Acceptance criteria

Setup for all: layer A (cut preset) with a rectangle, layer B (engrave preset) with an ellipse and
a text.

**S1.** Select the rectangle and the ellipse, press Group (Object panel, context menu, or
Cmd/Ctrl+G).
- The layer panel still shows the rectangle in A and the ellipse in B, each in its layer colour.
- Exported task uses A's parameters for the rectangle and B's for the ellipse.
- Undo restores two unrelated objects; redo groups them again.
- Edge: all selected objects in one layer and none already in a cross-layer group: a `<g>` is
  created as today.
- Edge: selection in one layer but containing a cross-layer group member: attribute group, no `<g>`.

**S2.** Deselect, then click the rectangle.
- Both objects are selected with one frame; the Object panel shows the combined x/y/w/h.
- Rubber-band over only the ellipse selects both.
- Select All In Layer on A selects the rectangle and the ellipse.
- Shift+click a member of the selected group removes the whole group from the selection.
- Shift+click an unselected group member adds the whole group.
- Edge: layer A holds a1, a2, a3 from bottom to top; a1 and a2 are grouped with b1 in layer B.
  Select the group plus another object, then Shift+click b1: the group leaves the selection and
  layer A is still a1, a2, a3. Changing a selection never changes the stacking order.

**S3.** With the group selected the Object panel and context menu offer Ungroup.
- After Ungroup both objects remain selected as a plain multi-selection; clicking one afterwards
  selects only that one.
- A selection of one whole group plus anything else offers Group, not Ungroup.

**S4.** Group {rectangle, ellipse}, then group that with the text.
- Clicking any of the three selects all three.
- Ungroup once: clicking the text selects only the text; clicking the rectangle selects rectangle
  and ellipse.
- A `<g>` group as a member of a cross-layer group is kept as a `<g>`.

**S5.** Group rectangle and ellipse, then lock layer B.
- Clicking the ellipse still selects nothing: a locked layer cannot be picked.
- Clicking the rectangle selects both; frame and x/y/w/h cover both, and the ellipse moves, scales
  and rotates with the rectangle.
- Ungroup or Group while B is locked updates the ellipse's group membership too.
- Hide layer B instead: clicking the rectangle selects both. The ellipse stays invisible, the frame
  and x/y/w/h include it, and it moves, scales and rotates with the rectangle. Showing B reveals it
  at the transformed position.

**S6.** Copy and paste the group, duplicate it (Alt+drag, Cmd/Ctrl+D), and run Array 2×2.
- Each copy is its own group: clicking a copy selects that copy's members only, never the
  original's.
- Each copied member is in the same layer as its source.
- Nested structure is preserved in each copy.
- Duplicate the layers of the group from the layer panel (all of them selected): the copies form
  a group of their own with the same nesting, and selecting a copy never selects an original.
- Edge: duplicate only some of the group's layers: the copies are grouped among themselves only.
  The copy of a single layer is in no group. The originals stay one group in every case.

**S7.** With the group selected, each of Offset, Array, Convert to Image, Smart Nest and Auto Fit
is available and completes. Results that replace or clone members keep them in their source
layers and keep each resulting copy grouped.
- Auto Fit a group containing a bitmap and a vector to three contours. Resize and turn the
  artwork, then apply twice in quick succession. Expect one set of placements. Reselect each
  group to check its angle, including a turn from 170° to −170°. Undo once to restore the
  originals and redo once to restore all placements, angles and shared pixels. The previous
  clipboard and its paste offset survive. A failed placement leaves no partial copies or
  history. Changing the selection, canvas or document invalidates the preview.
- Distribute: three objects in a row, the middle one a group with a member rotated by 90°. The
  group is spaced by the centre of the frame shown on the canvas, in both directions.
- Smart Nest on the whole canvas (open it, deselect, press Start) with a group that has a member
  in a hidden or locked layer: the group is placed as one object, that member moves with it and
  stays hidden and in its layer, and one undo puts every member back.

**S8.** Save as `.beam`, reopen: groups behave as before saving. Open the file in the previous
release: all objects are present in the correct layers and are not grouped.

**S9.** In a document with the canvases Front and Back, group a1 and a2 in layer A with b1 and b2 in
layer B, all on Front. Move layer B to Back (Layers panel, Move to Canvas).
- On Front, clicking a1 selects a1 and a2 only. On Back, clicking b1 selects b1 and b2 only. The
  frame, x/y/w/h and every group action cover the members on the shown canvas only.
- Deselecting puts every object back in its own layer; nothing changes canvas.
- Undo the move, or move layer B back to Front: clicking any of the four selects all four again.
- On Back group b1 and b2 with a new object, or rotate them 30°, then move B back. Selecting
  any member of the edited group selects the same set, excluding a1 and a2. Only the rotated
  pair shows 30°, in either selection order. Ungrouping a split group leaves any nested group
  local to its edited part. Undo the edit before returning to restore the original reunion.
- Edge: only one member is left on a canvas: it behaves as an ungrouped object there.
- Duplicate a canvas that holds a group: the copies form a group of their own with the same nesting,
  and stay apart from the originals even after a copied layer is moved to the source canvas.

## 6. Must not change

| Shared file / function | Callers and the behaviour that must stay |
|---|---|
| `group/group.ts` `groupSelectedElements` (was a method of `svgCanvas`; removed from `svgcanvas.ts` and `ISVGCanvas`) | `ObjectPanel.tsx`, `Workarea.tsx` context menu, `menuActions.ts` GROUP, `StandardToolbar/commands.ts`: same-layer selections still produce a `<g>` and select it. `postImportElement.ts:38`: imported elements are still wrapped in a `<g>`. `convertGroupToImage.ts:71` (`isSubCmd = true`): still returns `{ command, group }` when the images share a layer. For a cross-layer group `group` is the temporary group, so the return shape is unchanged. |
| `group/group.ts` `ungroupSelectedElement` (moved the same way) | `ObjectPanel.tsx`, `Workarea.tsx`, `menuActions.ts` UNGROUP, `StandardToolbar/commands.ts`: a selected `<g>` or `<use>` ungroups or disassembles as today. |
| `SelectionManager.multiSelect` | About 80 call sites in 36 files. For elements without a group id the selection is exactly the passed list. `autoFit/apply.ts:120` and `SvgNestButtons.tsx:209` reselect their results. |
| `SelectionManager.addToSelection`, `selectOnly` | Not changed. Programmatic single selection of a group member stays a single selection. |
| `SelectionManager.tempGroupSelectedElements`, `ungroupTempGroup`, `removeFromTempGroup` | Members without a group id and in visible layers go through unchanged. Inner engraving still skips the temporary group. Shift+click on an ungrouped object takes out that one object and leaves the stacking order of every layer alone; so does taking out a group. |
| `mouse/index.ts` mouseDown select, rubber-band select | Clicking or boxing ungrouped objects selects exactly those. Locked and hidden layers stay unclickable. Alt+drag clone and touch multi-select paths unchanged. |
| `selectedElementStore.ts` `getDerivedData` | `nodeType` stays `multi_select` for every temporary group, so `ActionsPanel`, `DimensionPanel`, `SelLayerBlock` render as today. `canUngroup` stays true for `<g>`. |
| `paste.ts` `pasteElements` | Elements without a group id paste unchanged. Keep `data-origin-layer` placement and 3D paste. Each array reuses one clipboard read and gives every copy independent group IDs. |
| `sanitize.js` | Only additions to attribute whitelists. |
| `svgcanvas.ts` `pushGroupProperties` | `ungroup.ts`, `textPathEdit.ts`, `image-edit.ts`, `rotation.ts`, `SelectionManager` (temporary group teardown and `pushTempGroupProperties`): children get the same transforms as before. Added: every cross-layer group that is whole inside a rotated temporary group (alone or next to other objects) also records the angle on its members, in the same command. A multi-selection without a cross-layer group gets no extra record. |
| `transform/recalculate.ts` `recalculateDimensions`, group scale path | Every caller that scales a `<g>` or a temporary group (`setSvgElemSize`, mouse resize): geometry is unchanged. Added: a child whose transform changed without a command coming back (a rotated rect, ellipse, image or text under a one-axis scale) now gets its transform change recorded, so the step can be undone. Found with rotated cross-layer groups; a plain multi-selection had the same gap. |
| `DimensionPanel.tsx` `handleRotationChange`, `svg-editor.ts` `updateContextPanel`, `mouse/index.ts` rotate move | For a single object, a `<g>` and a plain multi-selection the angle field shows and applies the same values as before (a multi-selection goes back to 0). Only a selected cross-layer group shows its remembered angle. |
| `distHori` / `distVert` (were methods of `svgCanvas`; now `distributeSelectedElements` in `app/svgedit/operations/distribute.ts`) and `svgcanvas.ts` `alignSelectedElements` | `ObjectPanel.tsx`, `StandardToolbar/commands.ts`, `svgeditor-function-wrapper.ts`, `readBitmapFile.ts`: for elements without a group id every element is its own object, so spacing and alignment are as before. Distribute now measures with rotation included, as align does: for a single element the centre is the same either way, so only groups are affected. |
| `SvgNestButtons.tsx` | Elements without a group id are nested one by one as before; one undo step restores them. With nothing selected, ungrouped objects in hidden or locked layers are still left out. |
| `helpers/layer/layer-helper.ts` `cloneLayers` | `LayerContextMenu.tsx` (Duplicate Layer): layers without group members are copied as before, in one undo step. `cloneLayer` itself is not changed, so `splitFullColorLayer.ts` still gets copies that carry the ids of the layer they replace. |
| `canvases/canvasManager.ts` `duplicateCanvas` | Duplicate Canvas: layers, names, parameters and the single undo step are as before. Added: the copies get fresh group ids. |
| `clipboard/class/Clipboard.ts` | Copy, Cut, Duplicate and Array retain their existing publication and reference handling. Auto Fit takes a private snapshot once, with no clipboard write. |
| `clipboard/actions/paste.ts` | Paste, Duplicate and Array retain their own history ownership. Auto Fit must be able to undo even an interrupted paste with its outer batch. |
| `autoFit/apply.ts` | A single element, or a selection within one layer, is cloned to the current layer at the same positions and angles as before. Changed: a multi-selection across layers now keeps each clone in its source layer (they all went to the current layer). |
| `helpers/layer/setLayerVisibility.ts` | Toggling the current layer still clears the selection. New: any multi-selection is cleared too, whichever layer is toggled. |
| `svgcanvas.ts` `convertToPath`, `helpers/path/convertToPath.ts` `convertTextToPath`, `disassembleUse.ts` | The new element only gains a copy of `data-group-ids`; nothing else changes. |
| `SelectionManager.ts` enter / leave temporary group | The code moved to `selection/originalLayer.ts` (`rememberLayerPosition`, `returnToLayer`) without a change in behaviour for visible layers. |

Not touched: `ungroup.ts`, `layerManager.ts`, `moveToLayer.ts`, export and
task code, `svg-laser-parser.ts`.

## 7. Design

### 7.1 Data

One attribute on each member: `data-group-ids`, a space-separated list of group ids from outermost
to innermost, for example `data-group-ids="xg_7 xg_3"`. Ids are unique in the document. There is no
other store; the DOM is the only source, so save, undo and copy carry the relation for free.

Rules that keep the data consistent:

1. The attribute only appears on direct children of a layer (or of the temporary group while
   selected). If a selection contains any element with the attribute, Group always takes the
   attribute path, even when everything is in one layer, so members are never wrapped in a `<g>`.
2. Membership writes ignore lock and visibility. Group and Ungroup write to every member of every
   group involved.
3. A group id held by fewer than two elements is treated as absent. No cleanup pass is needed after
   deleting a layer or a member.
4. Only holders on the active canvas count, for rule 3 as well (§7.9).

### 7.2 Helper

A small module `app/svgedit/group/crossLayerGroup.ts`:

- `getGroupIds(elem)`: the id list.
- `getGroupMembers(id)`: the elements matching `[data-group-ids~="id"]` that are direct children of a
  layer of the active canvas or of the temporary group. The `~=` token match finds every member of an
  outer group in one query because ids are unique.
- `expandToGroups(elems)`: adds all members of each element's outermost group, those in locked or
  hidden layers included.
- `remapGroupIds(elems)`: replaces every id in the given elements with a fresh one, same old id to
  same new id within one call.

### 7.3 Group and ungroup

`groupSelectedElements`: if the selected elements span more than one layer, or any carries
`data-group-ids`, expand to full membership (rule 2), prepend a new id to each member's list as
`ChangeElementCommand`s in one batch, and reselect through `multiSelect`. Otherwise the existing
`<g>` path runs.

`ungroupSelectedElement`: if the selection is exactly one outermost cross-layer group, remove the
first id from every member in one batch and reselect the members as a plain multi-selection.
Otherwise the existing path runs.

`selectedElementStore.getDerivedData`: for a temporary group whose children are exactly one
outermost group, `canUngroup` is true and `canGroup` is false. `nodeType` stays `multi_select`.

### 7.4 Selection

Expansion is applied at the user-driven entry points only, not inside `addToSelection`:

- mouseDown on an element (`mouse/index.ts:248`),
- rubber-band result (`mouse/index.ts:1107`),
- `SelectionManager.multiSelect` (covers Select All, Select All In Layer, results of operations).

After expansion the existing code builds the temporary group. Shift+click on a member of the
selected temporary group removes all members of its outermost group via `removeFromTempGroup`.
The members go back from the last child of the temporary group to the first, the order
`ungroupTempGroup` uses: `returnToLayer` puts a member in front of its remembered next sibling,
which has to be back in the layer by then when it is a member too.

Members in a locked layer are included like any other member. A locked layer only means its
objects cannot be picked directly (`mouse/index.ts` skips them on click and rubber-band, Select All
skips the layer); once a member is selected through its group it is transformed with the rest.

Members in a hidden layer are included. On entering the temporary group they would become visible
because they leave the hidden layer's `<g>`, so the member gets `visibility="hidden"` while in the
temporary group and loses it when returned to its layer. `display="none"` is not used: it zeroes
the member's own bbox (table in §2), and `pushGroupProperties` uses the child bbox centre when it
applies a rotation (`svgcanvas.ts:2772`).

### 7.5 Copies

`pasteElements` calls `remapGroupIds` on the elements of each paste call. Array pastes once per
cell, so each cell becomes its own group.

`cloneLayers` (Duplicate Layer) copies with `drawing.copyElem`, not through paste, so it calls
`remapGroupIds` itself, once for the copies of all the layers of the call. An id that ends up on
a single copy, because the other layers of the group were not duplicated, counts as absent by
the fewer-than-two rule (§7.1).

`duplicateCanvas` clones layer by layer with `cloneLayer`, so it also calls `remapGroupIds` itself,
once for the copies of all the layers.

### 7.6 A group as one object

Operations that walk the selection element by element use `splitIntoUnits` (members of one
outermost group together, everything else alone):

- Align (`svgcanvas.ts`) and distribute (`operations/distribute.ts`) take the union bbox of a unit, rotation included (`ignoreRotation: false`), and move its
  members by the same amount.
- Smart Nest moves and rotates elements by id from the nesting library, so
  `wrapGroupsAsUnits` (`app/svgedit/group/groupUnits.ts`) puts each group into a transient `<g>`
  for the run and unwraps it when nesting stops, before the undo commands are built. It expands
  its input to whole groups first: nesting the whole canvas collects only the objects of visible,
  unlocked layers, and a group has to move with all of its members (§7.4).
- Auto Fit places the whole selection rigidly per contour. It clones the selection in one call per
  contour (it used to clone element by element), so paste keeps each copy in its source layer and
  gives the copies of a contour one new group (§7.5). Each member turns around the same pivot
  and each outer group records that turn once. The original move, bitmap swaps, insertions
  and rotations share one undo step.
- Convert to Image merges the selection into one image in the topmost layer, as it does for any
  multi-selection (`groupSelectedElements(true, { intoOneLayer: true })`).

Operations that replace an element (shape or text to path, disassemble) copy `data-group-ids` to
the new element with `copyGroupIds`.

### 7.7 Persistence

`data-group-ids` is added to the whitelist of every tag that can be a direct layer child in
`sanitize.js` (the same tags that list `data-original-layer`). A version without the whitelist
entry strips the attribute on load and shows ungrouped objects in their correct layers.

### 7.8 Remembered rotation angle

A cross-layer group is rotated as a temporary group, which pushes the rotation down to the members
at once and goes back to 0 (`app/svgedit/transform/rotation.ts:78`, mouse-up of a rotate drag).
Without a record of it, an arbitrary angle cannot be typed back to 0 short of ungrouping.

Each member keeps `data-group-angles`, a list parallel to `data-group-ids`: how far that group has
been rotated since it was made. It is only a number for the angle field. The geometry stays as
today, applied to the members right away, and the selection frame stays upright.

- Written through `rotateWholeGroups` / `rotateGroup` (`crossLayerGroup.ts`) in two places.
  `pushGroupProperties` (`svgcanvas.ts`), when it pushes a rotated temporary group: every
  cross-layer group that is in the selection whole records the angle, alone or next to other
  objects. The attribute change joins the command of the rotation, so undo restores both.
  And the unwrap of `wrapGroupsAsUnits`, for the angle Smart Nest gave the group; the Smart Nest
  undo record keeps the attribute with the transform (`SvgNestButtons.tsx`).
- Shown by `updateContextPanel` and during a rotate drag as remembered angle plus the temporary
  group's own angle.
- Typed angle X turns the group by X minus the remembered angle (`handleRotationChange`).
- Grouping a group starts the new outer group at 0. Ungrouping hands the outer angle to the group
  one level in, as a `<g>` inside an ungrouped `<g>` takes over its rotation.
- Copies carry the attribute along and so remember the same angle.
- Acceptance: group two objects across layers, add an ungrouped object to the selection, type
  30° and deselect. Selecting the group alone shows 30°, and typing 0 brings it back upright.
  The same after Smart Nest turned the group. One undo restores geometry and angle together.

### 7.9 Several canvases

All canvases of a document share one `#svgcontent`; a layer names its canvas in `data-canvas-id`, and
one without it is on the first canvas ([multi-canvas.md](multi-canvas.md)). A lookup over the whole document would therefore reach objects
the user cannot see: picking a group would pull in members of another canvas, and deselecting would
drop them on the current layer, because `returnToLayer` finds layers of the active canvas only.

`getGroupMembers` adds `getCanvasLayerSelector()` (`canvases/scope.ts`) to its layer selector. Every
group operation finds its members through it, so this one place scopes them all. The selector is
empty for a single-canvas document, which behaves as before.

Moving a layer to another canvas does not rewrite the ids. Each canvas treats its part as a group,
and the parts are one group again once their layers share a canvas, by undo or by moving back.
Group, Ungroup and rotating a whole group commit a split on the edited side only. For each id
also held by a direct layer child on an inactive canvas, assign one fresh id to all edited members
that retain it, including nested groups and singletons. Leave angle slots aligned. The same history
step restores both attributes. This keeps the other canvases unchanged and prevents an object
from joining two overlapping outer groups when layers return. A pure move still preserves ids.

## 8. Data contracts

| Attribute | On | Value | Persisted |
|---|---|---|---|
| `data-group-ids` | direct children of `g.layer` | space-separated ids, outermost first | yes, `.beam` and SVG block |
| `data-group-angles` | same elements | space-separated degrees in (-180, 180], one per id in the same order; absent when all are 0, a missing entry is 0 | yes, `.beam` and SVG block |
| `visibility="hidden"` | hidden-layer member while in the temporary group | fixed | no, removed on deselect |

Nothing is sent to fluxghost, Swiftray or fluxclient.

## 9. Rollout (PR plan)

One PR for the whole feature, built as commits in this order:

1. PRD, `sanitize.js` whitelist, `crossLayerGroup.ts` helper with specs.
2. Move `groupSelectedElements` / `ungroupSelectedElement` out of `svgcanvas.ts` into
   `app/svgedit/group/group.ts` (no behaviour change), then the cross-layer branches and
   `selectedElementStore`.
3. Selection expansion, shift+click, locked and hidden members.
4. Paste remap; verify and fix Array, Offset, Convert to Image, Smart Nest, Auto Fit.
5. Group as one unit for Smart Nest, Auto Fit, align and distribute (§11).

6. Remembered rotation angle (§7.8).

## 10. Open decisions

1. ~~Rotation of a cross-layer group.~~ Decided 2026-12-07: the angle is remembered as a number
   on each member (§7.8), one per nesting level, so the angle field can be typed back to 0. The
   rotated frame is not rebuilt on select: that needs the temporary group to hold a rotation,
   which the teardown would record as an undo step on every deselect. A registry of groups was
   considered and left for when groups get more data of their own (a name, an object list).
2. **Frame includes hidden members.** Accepted as a first try on 2026-12-03; revisit after use.
   Excluding them needs separate bbox code for the frame and the Object panel.
3. ~~Nesting.~~ Decided 2026-12-03: supported, as an id list in one attribute.
4. ~~Locked members.~~ Decided 2026-12-03: left out of selection and transform. Reversed
   2026-12-04 after a team discussion: a locked layer only blocks direct picking, so locked
   members are selected and transformed with their group, like hidden ones.
5. ~~Shift+click on a member.~~ Decided 2026-12-03: removes the whole group from the selection.
6. ~~Use attribute groups for same-layer groups too.~~ Decided 2026-12-03: no, same-layer groups
   stay `<g>`. Going all-attribute means digesting every `<g>` created by import and disassemble,
   converting old files on load, pushing group fill and stroke down to members (a TODO in
   `pushGroupProperties`), reviewing about 38 `<g>` checks in 23 files, and paying the
   temporary-group cost on every click of a large group. This feature is needed first
   either way, so this can be reopened afterwards with real performance numbers.
7. ~~Groups across canvases.~~ Decided 2026-12-12: no, a group is kept to the canvas being edited.
   Moving a member's layer to another canvas splits the group in effect; the ids stay, so undo or
   moving the layer back joins unedited parts again (§7.9).

## 11. Risks & follow-ups

- **Operations that replace an element.** Shape to path, text to path and disassemble carry the
  group ids over. Boolean operations, trace and image edit produce a new object that is not in
  the group.
- **Firefox and Safari** may answer `getBBox()` differently for elements under a `display="none"`
  ancestor. Measured on Chromium only.
- **Saving or exporting while a group is selected** relies on the existing temporary-group
  teardown to remove `visibility="hidden"`. Verify that every serialisation path ungroups first.
- **Stale `visibility` after a crash** in autosave data, if the above is not airtight.
- **Remembered angle after a flip.** Flipping a group does not negate its remembered angle, so
  typing 0 afterwards does not give the pre-flip orientation.
- Files that already contain overlapping groups from earlier releases have no record of which
  side was edited. This change prevents new conflicts and does not reconstruct old edits.
- The rotation centre argument against `display="none"` comes from reading the code, not from a
  run in the app.

## 12. Test plan

- S7 Auto Fit uses the real selection, paste and history code in `autoFit/apply.spec.ts`. Exercise failed insertion, repeated application and angle wraparound as well as undo and redo.

- Unit: `crossLayerGroup.ts` (id list parsing, `~=` membership, expansion into locked and hidden
  layers, remap consistency, the fewer-than-two rule).
- Unit: `getDerivedData` for a temporary group that is one group, one group plus extras, and a
  plain multi-selection.
- Unit: `sanitize.js` keeps `data-group-ids`.
- Unit: group angles (accumulate and wrap, new outer group at 0, ungroup hands the angle inward,
  read only for a whole group).
- Unit, from the review of PR #1085: `cloneLayers` (all, some and one of a group's layers),
  distribute with a rotated member against the real bbox code (both axes), stacking order after
  `removeFromTempGroup`, `wrapGroupsAsUnits` given part of a group.
- Unit, several canvases: `crossLayerGroup.spec.ts` (members per canvas, a member left alone, the parts
  joining again, regrouping, ungrouping and rotating a split group) and `canvasManager.spec.ts` (a duplicated canvas gets its own group).
- Manual for §7.8: rotate by drag, reselect, type 0; type two angles in a row; undo and redo;
  nest and ungroup; copy; save and reopen; a plain multi-selection still goes back to 0.
- Manual, mapped to S1–S9 in §5, on desktop and web. S8's older-version check uses the last
  released build.
- Regression from §6: same-layer group and ungroup, SVG import grouping, plain multi-select,
  shift+click on ungrouped objects, copy and paste of ungrouped objects, Array of a single object.
