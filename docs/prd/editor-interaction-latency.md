# Editor interaction latency

| Field | Value |
|---|---|
| Status | Implemented on simon-third-batch and verified in Chrome 159 |
| Author | Codex |
| Created | 2026-12-17 |
| Target product | Beam Studio Web and shared desktop editor |
| Owner area | SVG editing, image editing, local preview |
| Related code | `packages/core/src/web/app/svgedit/`, `packages/core/src/web/helpers/image-data.ts`, `packages/core/src/web/app/components/ImageEditPanel/`, `tools/svg-preprocessing/` |
| Companion PRD | [Local path ordering and progress](wasm-path-order.md) |
| External repos | Swiftray local SVG preprocessor, as pinned in `tools/svg-preprocessing/README.md` |

## Summary

Keep the existing workflow and output while reducing frame stalls in the six operations identified on 2026-12-16.

## Background and current state

The pre-change Web measurements were taken in Chrome 159 with Apple M4 Pro Metal. On 2,504 objects, undoing Duplicate took 1,482 ms. The history callback in `app/svgedit/svgcanvas.ts` enters `operations/pathActions.ts` for subcommands and the cleanup in `autoAlign/index.ts` queried the document 7,515 times. Editing a 95,980-node traced path took 1,737 ms to enter. Scaling the view called `pathActions.zoomChange` and took 1,447 ms. Full-size canvas serialization in `app/components/ImageEditPanel/index.tsx` and `helpers/image-data.ts` repeated work after a local eraser stroke. The winter village waited 2,444 ms for its first path preview with the default ordering enabled.

## Goals and non-goals

Reduce main-thread work and wait time for these cases. Keep SVG coordinates, editability, image pixels, user settings, authoring commands and machine output constraints. Do not disable path optimization, change the job, or substitute lower resolution artwork to improve a timing.

## Scenarios and acceptance criteria

1. Open the HEXA acrylic periodic table. Select all 2,504 objects, nudge right, duplicate, undo and redo, then delete both copies and undo. Expect 2,504, 5,008, 2,504, 5,008, zero and 5,008 objects at the respective stages, intact layer order, no stranded guides, the existing command order and reversible edits and bounded guide cleanup even for nested commands.
2. Enter node editing on the market and lace traces. Zoom from 60% to 90% in three steps. Select a point, drag by 12 × 9 screen pixels and finish. A nearby or previously hidden point must remain selectable at sufficient zoom. Preserve handles, selection, coordinate edits, original source paths on undo, undo and redo. Cover sparse and dense paths, rotation and disjoint rings.
3. Repeat the nudge and duplicate on the table and the 375-object winter village. Verify the existing offset, transformed artwork, temporary and cross-layer groups, copies with unique IDs and undo behavior. Avoid repeated synchronous layout reads when geometry can be reused safely.
4. Import the 4,000 × 3,000 JPEG. Invert, apply curves, sharpen at 2 with radius 1 and use the eraser. Check image size, display and editable pixels, aspect and position. Cancel or simulate unavailable worker processing and ensure the editor recovers. Preserve transparency and alpha processing.
5. Open the village, Monstera leaves, one rectangle and a 20 × 20 rectangle array. Switch to preview, paths, 3D and paths again. Exercise the default and disabled ordering separately. Retain layer constraints, full geometry, power, timing semantics, boundary rules and the warm-preview cache. Never silently skip optimization. Check actual progress during longer jobs.
6. Import the 3.96 MB market SVG and the smaller lace SVG. After the warning select no layer splitting and confirm. Disassemble the market drawing. Compare rendered and editable paths, viewBox, fills, object positioning, undo/redo and fallback with the original workflow. Preserve legacy import settings and warnings.

## Must not change

Paths below are relative to `packages/core/src/web` except for the scripts under `packages/core/public/js/lib/svgeditor` and tools at repository root.

| Shared change | Caller and required behavior |
|---|---|
| `app/svgedit/autoAlign/index.ts` | History in `app/svgedit/svgcanvas.ts` and `operations/pathActions.ts` must clear guides on exit and on replay of nested commands. |
| `autoAlign/index.ts` | Drag snapping, spacing labels and object center guides must clear only their own elements, including detached layers. |
| `pathseg.js`, `interfaces/ISVGPathElement.ts` | `app/svgedit/path/Path.ts` must update both handles of a curve when moving adjacent anchors in the same gesture. Older segment lists still support individual replacements. |
| `path/Path.ts`, `path/PathNodePoint.ts`, `interfaces/ISVGPath.d.ts` | `operations/pathActions.ts` must preserve point indices, link types, corner source, quadratic handle ownership and hit order during edits and history playback. |
| `operations/pathActions.ts`, `app/components/beambox/RightPanel/PathEditPanel.tsx` | The canvas and path panel must keep keyboard edits, touch input, box selection, Shift selection, coordinate fields and eligible corner settings available. |
| `app/svgedit/transform/recalculate.ts` | `operations/move.ts` must preserve rotation centers, offsets, change notifications and existing history entries. |
| `transform/recalculate.ts` | Clipboard, arrays, Smart Nest and temporary groups must retain original member order and transforms. |
| `transform/coords.ts` | `recalculateDimensions` must remap coordinates and preserve circle radii, fills and existing corner metadata. |
| `transform/coords.ts` | `remapTspanChildren` must preserve text positioning. |
| `transform/coords.ts` | Path transformations in `operations/pathActions.ts` must retain curve controls. |
| `app/components/ImageEditPanel/index.tsx` and `shapeMask/commit.ts` | Applying or cancelling a bitmap edit or mask must retain editable PNG data, dimensions, layer attributes and history. |
| `app/components/dialogs/image/useImageEdit.ts` | The Sharpen and Curves dialogs retain full-color, shading, threshold and preview state. |
| `helpers/swiftray-editor/client.ts`, `engine.ts`, `editor.worker.ts` | `helpers/image-edit-panel/encodeCanvas.ts` requests a grayscale PNG from a transferable bitmap. A missing worker returns control to the existing image conversion path. |
| `helpers/swiftray-editor/bitmap.ts` | `helpers/image-data.ts` callers still receive the existing original and display representations. |
| `helpers/swiftray-editor/sharpen.ts` | `dialogs/image/Sharpen.tsx` retains a single preview image, supports a paired result at commit time, honors cancellation and keeps external fallback. |
| `assets/assets/svg-preprocessing/swiftray-svg.mjs`, `swiftray-svg.wasm` | `worker.mjs` preserves the existing GA switch, direction and geometry rules and boundary behavior. |
| `assets/assets/svg-preprocessing/worker.mjs`, `helpers/svg-preprocessing/revision.ts` | Local preview, SVG division and diagnostics use the generated revision. Existing request and cancellation semantics must survive progress reporting. See the companion PRD for verification and rebuild instructions. |
| `operations/import/vectorImport/preparePaths.ts` | `importSvg` keeps layer choices, warnings, cancellation and a legacy fallback for general SVG syntax. |
| `app/svgedit/svgcanvas.ts` and `svgutils.js` | `copyElem` during disassembly and copy/paste must retain the WebKit workaround for unknown or modified paths. |
| `operations/disassembleUse.ts` | Disassembly preserves selection, progress, layer and undo semantics for individual drawings and groups. |
| `vertexCorners/model.ts`, `vertexCorners/utils/geometry.ts` | Corner controls on selected paths must re-evaluate eligibility after any change to the underlying path, including undo. |

## Design and data contracts

1. Track live guides by element reference. Empty history cleanup avoids scanning the document.
2. For 2,000 or more nodes, `path/DenseGrips.ts` groups visible handles by screen position. All anchors remain in the path model. Hit testing includes anchors without circles. Keep the active anchor, its neighbors and visible selected controls, including after pan and zoom. Batch segment writes per gesture and save quadratic ownership before history snapshots.
3. Only measure a non-group rotation center when rotation is present. Read the circle bounding box inside its own remapping branch. Leave the existing movement notification and undo sequence intact.
4. Encode full-size originals asynchronously while a worker processes a snapshot for display. Local sharpening can return both versions together. No new project fields or downsampling.
5. Rebuild the pinned Swiftray local preprocessor with the 2.7.2 patch. Keep the original optimization policy and report progress within layers. This changes the bundled local preview engine only.
6. For untransformed divider output of at least 65,536 characters, `utils/absolutePath.ts` and `utils/preparedPath.ts` accept only explicit M, L, C and close commands with at most six integer digits. Fall back on unsupported syntax, text paths or corner metadata. Preserve the existing five-place rounding. Track the exact source in a WeakMap and verify both sides of a copy before reusing it. Cache only eligible corner indices against the exact mapped source. Yield within long paths and between disassembly batches.

## Performance and packaging

Web development build, M4 Pro, Chrome 159, ANGLE Metal, no CPU throttling. Values are medians in milliseconds from the same test fixtures. Zoom measures the three consecutive steps from 60% to 90%. Each other row uses three executions. Use the repository sync tool for the generated loader, binary, worker and revision.

| Case | Wait before → after | Longest frame gap before → after |
|---|---:|---:|
| Table undo duplicate | 1482 → 232 | 1443 → 197 |
| Table redo duplicate | 1382 → 149 | 1326 → 87 |
| Market enter node edit | 1737 → 144 | 1504 → 118 |
| Market zoom one step | 1447 → 31 | 1424 → 26 |
| Market drag one anchor | 1446 → 103 | 559 → 46 |
| Table nudge | 515 → 248 | 486 → 208 |
| Table duplicate | 1031 → 667 | 888 → 517 |
| Eraser apply | 865 → 464 | 704 → 75 |
| Sharpen apply | 1031 → 796 | 367 → 70 |
| Village first Paths | 2444 → 516 | 35 → 20 |
| Village cached Paths | 30 → 30 | 20 → 24 |
| Grid first Paths | 1564 → 165 | 18 → 22 |
| Market import | 1197 → 838 | 490 → 112 |
| Market disassembly | 702 → 345 | 346 → 236 |

## Rollout

Review the six changes with their regression tests. Ship the shared Web and desktop assets together. Native device control and native exporter changes are outside this rollout.

## Open decisions and risks

1. Dense paths keep the live absolute coordinates on release. The edited anchors in both fixtures differed by at most 0.000003 SVG units from the previous rounded output. Applying the old serializer produced identical path strings. Undo was byte-identical.
2. The planner retains the wall-clock convergence check. Faster evaluation can yield different orders and sometimes longer searches on large random inputs. See [the stress cases](wasm-path-order.md).
3. Table duplication still blocks for about half a second. Smart Nest on the 11-part leaves increased from 313 to 444 ms in the first comparison. Four alternating runs per build produced 446, 463, 447, 463 ms before and 293, 447, 297, 298 ms after. This was not a consistent slowdown.
4. No Electron interaction or physical machine testing. One development machine cannot represent slower devices.

## Test plan and observed results

- Scenarios 1 and 3. Verify the same 16 canvas states, geometry, layer order, unique IDs and rounded screen transforms before and after. All matched. Instrumented undo and redo reduced full-document guide queries from 7,515 each to zero.
- Scenario 2. Check both trace fixtures at the same grip coordinates, finish, undo and redo. Six checks matched after the precision normalization above. Include hidden anchor selection, tangent ownership across subpath deletion and undo, viewport changes and control point visibility in `operations/pathActions.spec.ts`.
- Scenario 4. Compare decoded editable and display pixels and position at all five checkpoints. All matched. `tools/swiftray-editor/filters.mjs` exercises transparent originals and thresholds. Verify worker failure and replay in Chrome. The OpenCV fallback is mocked.
- Scenario 5. Hash complete local simulation records for all four fixtures. All matched. Exercise cancellation and retry, 104 order comparisons, 41 ABI checks and six workspace boundaries.
- Scenario 6. Compare 13 states across both SVG files including actual path data after disassembly and history replay. All matched. `utils/preparedPath.spec.ts` checks decimal boundaries, transformed inputs, stale caches and unsupported syntax.
- Integrated run on 2026-12-17 covered 139 Jest suites in band, 1,659 tests and 14 snapshots. TypeScript reported the same 413 Web diagnostics and 347 app diagnostics as the unchanged baseline, with no additions. Across 56 measured actions, 43 waits decreased, four were unchanged and nine increased.
