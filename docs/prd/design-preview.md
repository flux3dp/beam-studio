# Design and Preview

| Field | Value |
| --- | --- |
| Status | Implemented locally on simon. Canvas navigation and acrylic checked in Chrome and Cypress Electron on 2026-12-13. Zero-power layer filtering, welded glyph cuts and web textPath playback verified in Chrome and Cypress Electron on 2026-12-14. Imported SVG cuts and UV artwork verified in macOS Electron and Chrome on 2026-12-19. Physical validation pending |
| Author | Codex for Simon |
| Created | 2026-12-12 |
| Target product | Beam Studio desktop and web, non-phone editor |
| Owner area | Editor / Preview |
| Related code | `packages/core/src/web/app/components/beambox/{TopBar,PathPreview,SvgEditor}`, `packages/core/src/web/helpers/contour/detectContours.ts`, `packages/core/src/web/app/stores/cameraPreview.ts`, `packages/core/src/web/app/svgedit/canvases/{canvasManager,canvasLock}.ts`, `packages/core/src/web/app/svgedit/layer/layer.ts` |

## Summary

Offer a quick look at the finished object and a separate inspection of machine motion from the same document. A design preview should work before a machine is chosen. Show 3D as an approximation with explicit material and thickness. Keep execution exclusively on the existing job path.

## Background & current state

Before this change, `TopBar/TopBar.tsx` grouped a preview icon with framing and `TopBar/PathPreviewButton.tsx` required device discovery on web. Offline web sessions use the local planner for supported paths. When a task source is available, Paths prefers the complete job. Discovery while inspecting a local estimate offers an explicit upgrade. See [Path inspection and job output](path-session-output.md). `SvgEditor/SvgEditor.tsx` retains the design DOM while mounting preview in CanvasMode.PathPreview. `PathPreview/PathPreview.tsx` starts conversion on mount, manages its own camera and assumes fixed playback and sidebar dimensions. `helpers/contour/detectContours.ts` exposes local Swiftray ONNX detection when available.

## Goals & non-goals

Make the edit/inspect boundary visible. Reuse artwork coordinates and provide a quick path to timing, travel and job controls. Protect interactivity when generating a mesh. Do not simulate laser energy, exact kerf, engraving depth, burn chemistry, 3D inner engraving, tool safety, or predict the final color of stock. No machine protocol or document format change.

## Scenarios and acceptance criteria

1. Open a nonempty 2D design. At the right of the top bar find Design / Preview, document settings, machine, framing and start in order. Keep model-specific focus alongside framing and history beside start. Select Preview and return via Design, Escape or the back action. Design zoom, placement, artwork and history survive. An empty canvas stays in Design. Phones and unsupported WebGL retain their existing entry policy.
2. On web with no discovered machine, open Preview and inspect 3D. Paths uses a compatible local worker, or explains its machine requirement when unavailable. With a supported desktop backend select Paths. Inspect total time, seek, change speed, show travel and invert, then exit. Path export starts only on demand. Switching away during preparation must never cause late navigation, submission or stale output.
3. Draw a cut silhouette with a nested hole, a separate piece and an offset filled mark. Rotate and zoom. Pieces have sides, negative space stays open, and marks keep their design position. An open stroke alone must not create a solid. An image alone appears on a proportional flat surface, including its aspect ratio. Hidden art stays absent.
4. Choose a supported preset and inspect the suggested stock. Change the preview finish, thickness or layer-color view, then return to Design. No layer, material setting or output changes.
5. With a completed aligned camera photo and local recognition available, request the camera stock. A detected contour is positioned in bed coordinates and tinted by its interior mean photo color. No image is persisted, exported, or sent to a remote inference service. Failure, no photo, no usable contour or unsupported backend leaves a usable art-based preview.
6. Enter and exit repeatedly on a dense design. The interface remains operable during generation. A stale or failed task cannot replace a newer result. Unavailable geometry gives an understandable recovery, and Paths stays reachable.
7. In 3D inspect a filled mark, text and a grayscale raster inside a cut plaque. Toggle Engraving relief and orbit. The light-facing inner wall brightens, the opposite inner wall darkens and the unmarked field remains flat. Repeat on a bitmap without cuts, then change finish, thickness, layer colors and camera stock. Only the top face carries relief. The same artwork retains its location, the cut holes stay open, and white and transparent pixels do not carve. Cut-only and print-only documents need no relief switch. If mask creation fails, keep the original flat preview. Exiting during setup cancels work.

8. Open a multi-canvas drawing with different names, layer content and a blank canvas. Inside Preview, choose by name or step with the adjacent buttons. Keep the current preview mode, refresh the object or playback for the selected canvas, and cancel obsolete work. A blank canvas shows an empty state with navigation. Design resumes on the selected canvas without an undo step. Single-canvas and inner engraving workspaces keep their existing layout. Respect canvas locks during job preparation and transfer.
9. Choose Acrylic in 3D. Orbit to see glossy reflections. Select a black or colored sample, then vary transparency from 0 to 100%. At maximum, show untinted clear stock with visible edges, reflections and background transmission. Keep engraving frosted white on every acrylic color with or without relief. Layer colors can temporarily override marks. Preserve the choices per canvas within this preview session. Returning to Design does not modify layer output settings.
10. In Design, set a layer containing a large cut and a filled mark to 0% power. Enter 3D. With only this layer, show the existing empty canvas message. With a second powered layer, show only its material, dimensions, cuts, layers and relief. Text on that second layer must still follow the first layer’s path even after the guide is hidden. Return to Design, raise power above zero and reopen 3D to restore the original geometry. Assembly must omit zero-power parts and surface marks too.

11. Inside a cut rectangle place unfilled straight and curved O labels with a visible stroke. Enter 3D. Both labels with accessible fonts cut through the stock and retain counter islands. A filled label, a dedicated score layer, an engraving preset, a dashed stroke or print must not add letter cuts. A missing font must not block preview or introduce a guessed cut.

12. Open a saved design containing a scaled Raustila textPath with negative em spacing. Preview Paths on web with the font available and no device. Show a nonzero cutting distance. Compare the joined strokes in Paths and 3D against Weld Text. Text must stay editable when returning to Design. Preserve holes and leave single-line fonts open.

13. Open a Print and Cut design whose laser layer references a cached image of an imported SVG. Enter 3D. Resolve the original vector paths at the placed scale and position, including through holes. A visible UV Print layer can carry color even though this module uses zero repeats. Keep hidden artwork, ordinary zero-repeat layers, scores and engraving out of the cut geometry. Return to Design with the original references and layer settings intact.

- Pause Paths in the first segment or exactly at a boundary. Send the remainder from the interpolated point, skipping zero-duration records. Reject unresolved targets. During a delayed GCode conversion, repeated presses and canvas switches stay blocked through completion or failure.

## Must not change

- `canvasStore.ts` and `previewNavigation.ts` — Design, Escape, Back, 3D, Assembly and End Preview wait for native SVG cleanup. `GoButton/handleExportClick.ts` continues to prevent overlapping submissions.
- `export/ador-utils.ts` and `helpers/api/svg-laser-parser.ts` — preview settings reads can omit device connection progress. Preserve authentication, errors, and the normal export protocol.
- `export-funcs{,-swiftray}.ts`, `export/{withTaskScene,parserOperation}.ts`, `rotary/prepare.ts`, `symbolMaker.ts` and `splitFullColorLayer.ts` — only the Paths preparation request owns inline progress. Keep existing export, calibration, framing and send dialogs, font decisions, error alerts and canvas restoration.
- `helpers/svg-preprocessing/client.ts` and `assets/assets/svg-preprocessing/worker.mjs` — opt in to layer progress for Paths only. Preserve the existing raster handoff, FIFO queue and terminal replies for all worker clients.

- `app/components/beambox/PathPreview/localVectors.ts` → vectorSimulation — use live glyph positions on a detached job copy before kerf and dashes. Preserve legacy chart labels, active canvas filtering, references, print and cancellation.
- `app/svgedit/text/outlineGlyphs.ts` → Warp — keep its original unwelded conversion and unsupported layout checks.
- `app/svgedit/text/outlineGlyphs.ts` → ObjectPreview and Paths — weld each supported label independently. Preserve single-line strokes, counters and paint.
- `app/actions/beambox/export/withTaskScene.ts` → native FCode and GCode task preparation — keep the same welded outlines for playback and the corresponding task. Preserve framing, cancellation and restoration.
- `helpers/path/convertToPath.ts` → general export and manual conversion — preserve opt-in welding outside task preparation.
- `app/actions/beambox/font-funcs.ts` → Warp, generators, native tasks and the manual Weld Text action — keep the original path string and per-character API. Retain each glyph's compound outline for welding so that a neighbouring stroke can trim an inner counter.
- `helpers/path/weldPath.ts` → Weld Text — preserve compound contours and release temporary projects after a conversion.

- `app/svgedit/warp/outlineText.ts` → Warp scene capture — preserve strict plain-span eligibility and reject unsupported layouts before looking up a font.
- `ObjectPreview/snapshot.ts` → ObjectPreview — preserve visible layer and preset rules, open scores, camera bounds and cancellation. Leave the live file and history unchanged.

- `helpers/path-preview/draw-commands/GcodePreview.js` → `PathPreview.tsx` — keep machine coordinates and arrival vertices for both timeline display and remaining jobs. Preserve whole-job sends at zero.

Paths below are relative to `packages/core/src/web/app/components/beambox/` unless noted.

- `apps/app/webpack.config.js` renderer output — Electron main editor, auxiliary views, existing worker entries and lazy chunks keep the same filenames, public path and chunk namespace. Resolve the global object in both a renderer and a dedicated worker.
- `TopBar/TopBar.tsx` and its styles — the editor shell retains desktop tabs, web toolbar fitting, file name, drag regions and device discovery. Document, machine, focus, frame, start and job history keep their handlers and disabled reasons.
- `TopBar/StandardToolbar/useWebToolbarLayout.ts` — TopBar must continue to allocate space to machine labels independently from the leading mode switch.
- `TopBar/GoButton.tsx` — TopBar keeps its device, mode and busy checks, F2 behaviour and submission flow. Name the enclosing Preview workspace when disabled.
- `apps/web/cypress/support/{commands.ts,Icommand.d.ts,taskPath.ts}` — the path preview, DPI and auto-shrink suites keep their original toolpath assertions and wait for Paths to be ready. Existing commands retain their signatures.
- `TopBar/PathPreviewButton.tsx` and module stylesheet — TopBar retains the existing preview ID, WebGL and phone policy, and clears selection on valid entry only. Web device gating moves to Paths.
- `PathPreview/index.tsx` — SvgEditor retains the existing CanvasMode lifecycle, shortcut and left rail exit contract. Inner engraving keeps its existing path view.
- `PathPreview/PathPreview.tsx` and module stylesheet — preview shell preserves path conversion, indexed start placement, camera controls, timeline semantics and submission gating.
- `PathPreview/SidePanel.tsx` and module stylesheet — PathPreview preserves action IDs, disabled states, display units, estimates and exit.
- `PathPreview/PathPreview.tsx` task preparation — the viewer and Start Here retain original binary bytes, sparse events and stride-9 data for slicing. Only the execution context for parsing, timing and vertex generation changes.
- `PathPreview/sliceFcode.ts` FcodeTask type — PathPreview and sliceFcode callers retain record indexing, event order, exact original byte offsets and resume output when using transferred typed arrays.
- `app/lang/en.ts`, `app/lang/zh-tw.ts` and corresponding language types — existing consumers retain all existing keys and formatting.

- `PathPreview/ObjectPreview/{snapshot.ts,index.tsx,scene.ts,materials.ts,model.worker.ts,runModel.ts,types.ts}` — the 3D inspector keeps its SVG transforms and clipping, geometry worker, camera coordinates, flat color fallback, cancellation and disposal. Paths and job export never consume the relief data.
- `apps/web/cypress/e2e/top-bar/design-preview.spec.ts` — offline mode continues to exercise the existing Design and Paths controls with no dependency on a local device.

- `app/svgedit/canvases/canvasManager.ts` — the Design chooser, shortcuts, history and generators keep the draw-only switch and document edit guards. Only the Preview chooser can navigate in preview mode. Never switch during an active output lock.
- `PathPreview/Preview.module.scss` — keep 3D, Paths, Assembly Lab and each inspector reachable on narrow windows and when canvas names are long.
- `PathPreview/PathPreview.tsx` — the normal task loader and send flow hold the source canvas until asynchronous reads complete. Preserve local cancellation, machine availability checks, send state and variable-text handling.
- `ObjectPreview/ObjectPreview.module.scss` — regular stock and camera controls keep their layout and scrolling. Acrylic controls only change the local appearance.
- `ObjectPreview/relief.ts` and its worker — retain the existing normal map for varying coverage and skip relief for constant fields. Keep uniform coverage for flat acrylic engraving, including an entirely white image.
- `app/svgedit/layer/layer.ts`, `setPointerEventsInheritance` — `LayerManager.buildLayersFromDom` must retain inline typography, paint and visibility when rebuilding a document during canvas creation and resync. Descendants still inherit pointer events.
- `LayerManager.createLayer` and blank layer creation during load — new layers retain their title, selection behaviour and pointer event inheritance.
- `app/svgedit/canvases/canvasManager.spec.ts` and `PathPreview/index.spec.tsx` — preserve tests of editing guards, history, availability and workspace mode transitions.
- `PathPreview/PathPreview.spec.tsx` — the existing asynchronous preparation, stale response and send guard scenarios continue to exercise the class with simulated devices.
- `.agents/skills/path-preview/SKILL.md` — keep routing and playback details current with the preview shell.

- `PathPreview/index.tsx` — the editor keeps Paths eligibility, inner engraving and canvas navigation independent of the 3D power filter.
- `PathPreview/ObjectPreview/snapshot.ts` — ObjectPreview still respects image restrictions, hidden elements, duplication through local references and the active canvas. Neither text layout nor layer visibility in Design may change.
- `PathPreview/outlineReader.ts` — ObjectPreview and Assembly Lab read local SVG references with bounded traversal, independent placement transforms and no editor mutations.
- `PathPreview/AssemblyLab/sources.ts` — catalogFor keeps source identity, canvas scope and existing rules for hidden kit sheets.
- `PathPreview/AssemblyLab/recipeKit.ts` — collectSources still validates complete recipes and their geometry before using assembly poses.
- `PathPreview/{index.spec.tsx,AssemblyLab/recipeKit.spec.ts}` and `apps/web/cypress/e2e/top-bar/design-preview.spec.ts` — preserve playback, recipe integrity and material coverage.

- `app/actions/beambox/export/preparationScheduler.ts` → PathPreview, localVectors and withTaskScene — let the loading frame paint, release pending work on abort and leave non-preview export scheduling alone.
- `app/actions/beambox/export/generate-thumbnail.ts` → export-funcs and export-funcs-swiftray — reuse one SVG snapshot and a single PNG encode for the task and monitor. Preserve current-canvas pruning, definitions, crop dimensions, 3D fallback and error propagation.
- `helpers/image/originalColors.ts` → generate-thumbnail — preserve the MIME type and return the full PNG data URL from the encoded blob.

## Design

While Paths prepares, use the drawing surface for a diagonal wave of dots with a clear center. Keep the first paint independent of scene preparation. Let queued input and animation frames run between costly stages, and skip drawing the hidden WebGL grid while waiting. Keep the inspector and mode switch in place. Show the current step, real per-stage progress when available, and a keyboard-accessible Cancel action. Do not estimate a percentage from elapsed time. Replace the entire loading surface with the drawing and playback controls when ready. Respect reduced motion and stop drawing on exit.

Resolve eligible stroked text with the local fontkit layout used by text conversion. Measure live glyph positions and apply the full canvas-relative transform once. Send contours to the existing cut classifier in millimeters. Keep the texture for layer colors, omit closed outlines from the engraving mask and retain visible marks if font resolution fails. Check scenario 11 with compound glyphs, transformed guides, a zero-power guide layer and a missing font.

Read explicit numeric zero from `data-strength` before walking laser geometry, picking stock or allocating textures. Missing or blank legacy values keep existing behavior. Print and UV modules use ink controls and may carry an unused power value. Resolve local text paths into geometry-only definitions on the detached texture so a reference provides layout without generating a separate cut. Keep the original layer order when assigning assembly identifiers. An incomplete kit falls back to its remaining eligible outlines.

Use the existing ordered canvas registry and layer manager. Remount task and model work by stable canvas ID. Retain only small appearance values in the preview shell, never a previous canvas's GPU resources, camera result or job. Treat names as display text. Empty or muted canvases do not start an export. Use a separate preview navigation entry point while normal edit commands stay disabled. Fit the path view below the measured navigation height, including wrapped controls. On return to Design, keep the last displayed canvas.

Use physical light transmission for clear acrylic. A softly lit support plane gives the viewer a reference behind the stock. View-dependent highlights, a polished edge and the independent engraving mask keep the shape visible at 100% transparency. Optical settings update on demand, without new geometry or mask workers. Camera stock uses its measured color. Layer colors remain an explicit diagnostic override.

Keep the global mode switch in the dark top bar, and 3D / Paths inside the preview over the viewport. Use one visual hierarchy for the two inspectors. Group time, playback speed and seeking together in Paths. Use explicit view reset and material controls for 3D. Keep a local camera independent of the document transform. Switching views releases inactive work. React Activity retains the finished mesh and inspector values within one preview session. Returning to Design drops that cache. Above 1040 CSS pixels, the switch shows icons and text. Intermediate widths use labels, then icons with accessible names below 768 pixels.

## Data contracts

Read a session-only snapshot of visible SVG art. Keep geometry and texture in the same design units, using ten SVG units per millimeter. Closed unfilled outlines represent potential cuts. The worker normalizes transformed paths, approximates curves, nests rings with even-odd fill and extrudes a unit-depth mesh. Filled art, embedded images, dashed and open marks supply the surface. Unfilled outline fonts use the same welded glyphs as the Paths simulation. Group overlapping glyph bounds before union and retain each glyph’s counters. Missing font outlines use the surface fallback in 3D. Without cuts, the design bounds provide the stock size. Known preset keys in `app/constants/presetNames.ts` supply the initial finish and thickness, with a 3 mm wood fallback. The inspector offers wood, acrylic, cardboard, leather, metal and slate. Its 0.1–50 mm thickness range only changes the rendered mesh. Convert contours into mesh positions with bed-aligned texture coordinates. Treat photographic stock as optional input via the camera store and the local contour helper. Camera mode uses a local Swiftray model and a completed photo, maps image pixels to the model bed, favors overlapping contours, and averages nontransparent pixels within the selected mask. Camera mode shows the full blank with cut lines overlaid. Turn it off to isolate the cut pieces. The color artwork stays in the renderer. The optional camera photo and engraving mask cross the 3D worker boundary as transferable bitmaps. Geometry and a compact, transferable RGBA relief map return to the renderer. Vector coverage is independent of layer color. Images contribute alpha-weighted darkness. Use filled geometry, text, images and engraving strokes for the mask. Keep candidate cuts and printing flat. Use the same artwork UVs for camera stock and design stock.

Show one Paths action. Use the shared Swiftray vector and engraving planners for compatible web previews under the 2.0 preference. Separate active scan distance from contour distance on mixed jobs. See [measured parity](../analysis/wasm-path-parity.md). Keep the existing FCode/GCode pipeline authoritative for machine tasks. `PathPreview/prepareTask.worker.ts` parses an immutable Blob and computes timing, travel, legend and draw arrays. Transfer original FCode, offsets, double precision records and times, and float draw vertices. Keep sparse events intact for Start Here. Display Paths progress on the canvas during local simulation and native preparation, including variable text. Count completed layers or surface a reported stage percentage. Show the current step out of three while the work is uncounted. Restore any temporary scene changes before honoring the requested exit. Keep export and job submission progress separate. On exit terminate our workers and ignore late backend responses. A running external conversion or ONNX call may still finish in the backend.

## Performance and packaging

Lazy-load 3D, keep mesh construction, contour sampling and large pixel loops off the main thread, yield during DOM extraction, cap texture dimensions and geometry complexity, dispose workers, bitmaps, GPU materials, buffers and listeners on exit. Bound artwork to a 2048 px texture edge, 15,000 elements, 64 million markup characters and 60,000 sampled points. Yield between DOM reads after a 6 ms budget. Time out model workers after 30 seconds. Average the camera mask on an offscreen canvas up to 768 px. Cap rendering at 2× pixel density. Render on change. Keep supporting resources local. No additional backend requirement for art-only 3D.

The mask is capped at 1536 pixels on its long edge. Compute gradients once per model in the dedicated worker. On the GPU, rotate the resulting tangent slopes into view space before material lighting. A constant mask uses a scalar coverage in the range 0–1, without a slope texture or a relief switch. Relief needs no per-frame pixel loops, geometry subdivision or extra render pass. Transmissive acrylic uses Three.js's refraction pass with a procedural background. Opaque materials skip that pass. Update uniforms and redraw on demand. Relief starts enabled when a map is available and simulates appearance without claiming measured depth.

## Rollout

Land the mode shell and visual hierarchy together with the local preview, tests and copy. Verify the web and Electron builds separately. Complete remaining locale translations before PR.

## Open decisions

1. ~~Which view opens first?~~ 2026-12-12. Default to 3D for ordinary 2D artwork so disconnected users can inspect it.
2. ~~Should camera inference be automatic?~~ 2026-12-12. Use explicit opt-in to avoid unnecessary inference and ambiguous stock when several items are present.
3. ~~How should shallow engraving read in 3D?~~ 2026-12-12. Bake normal slopes from a height mask. Displacement would require interior vertices on otherwise flat caps. Keep true geometry for cuts. At grazing angles, shading cannot produce physical occlusion or sidewalls.
4. ~~How should Preview switching affect Design?~~ 2026-12-13. Resume Design on the displayed canvas, with that canvas's own layer selection. Store only appearance settings per canvas until leaving Preview.
5. ~~What does full transparency mean?~~ 2026-12-13. At 100% use clear untinted acrylic with visible polished surfaces and frosted engraving. Moving the slider back restores the previous tint. Choosing a tint from clear starts opaque. Changing tints at a partial setting preserves the percentage.

## Risks & follow-ups

Complex clipping paths, symbol instances and substituted fonts may differ from the exporter. Independent marks outside every cut outline are clipped to the previewed pieces. Open a real task in Paths to inspect them. Cut intent is inferred. A closed score can look like a cut. Mark this in the inspector. Model coverage and glare affect camera estimates. Retain a design-only fallback and avoid claims of actual cut quality. Evaluate additional stock finishes after physical comparisons.

## Test plan

On 2026-12-16, localhost Chrome on an M4 Pro measured click to the first animation frame plus a follow-up task as a proxy for first paint. A traced lace design went from a median 140 ms (4 samples) to 23 ms (3). A grid of 5,000 rectangles went from 174.5 to 31 ms (4 each). No pre-playback main-thread task exceeded 50 ms in those final samples. The first WebGL draw after playback became ready still incurred 202–513 ms in headless Chrome. A three-run comparison of the native thumbnail helper on the traced owl returned identical decoded 500 × 469 pixel buffers before and after. The progress animation is disabled with reduced motion.

Open Preview → Paths on a multilayer document. Check layer preparation, calculation and drawing. Time the first paint and frame gaps on a large compound trace and on thousands of individual objects. A delayed planner must leave 3D and Design reachable. Cancel or switch modes during each phase and verify that no late result reopens playback. Check light and dark surfaces, reduced motion and resizing. Repeat with native FCode and GCode, including retry and cancellation. Ordinary export and Send keep their progress dialogs.

On 2026-12-14 in Chrome 159 the saved script label produced the same welded SVG path in the 3D snapshot and the local simulation. Raustila at −0.05 em spacing yielded 14 contours and 2,622 mm of cut travel. Returning to Design preserved the original editable text. A straight label with the same font and spacing produced 17 contours through both the manual Weld Text command and preview, within 0.001 mm total length. Web playback used the bundled WASM engine with the required Raustila font available locally. No device was connected.

Scenario 12 uses the original Helloworld.beam locally and a self-contained equivalent for automated coverage. Check negative letter spacing, font resolution, a hidden local baseline, transformed placement, contact between adjacent glyphs, returning to Design, and the same text after save and reopen. Do not commit user files or downloaded font data.

For scenario 11 run `ObjectPreview/snapshot.spec.ts` and `apps/web/cypress/e2e/top-bar/design-preview.spec.ts`. The stock and two outlined Montserrat O labels produced three pieces in Electron. Filling the curved label left two pieces and a relief mask. Chrome 159 produced five pieces for four unfilled O labels inside one rectangle, with no engraving mask. A baseline-aligned label, a missing font and plain SVG text were checked separately. Missing font data retains the visible mark without guessing a contour.

For scenario 13 run `ObjectPreview/snapshot.spec.ts` and `AssemblyLab/sources.spec.ts`. The Print and Cut sample produced eight paths, four pieces and four through holes across 162.98 × 194.42 mm in Electron and Chrome. Enabling UV Print before loading allowed the original color overlay. Disabling it retained the four cut solids. In Chrome, placing two copies at half scale produced eight pieces. Returning to Design preserved the original SVG references, image and layer settings.

For scenario 10 exercise decimal zero, missing power, ink modules, a mixed canvas, a partial kit, hidden text guides and restoration at positive power in unit tests and the editor.

Exercise first, boundary and empty intervals in prepareTask and deferred conversion in PathPreview.

Scenarios 8–9 use canvas manager and shell tests, material tests, browser interaction tests and rendered WebGL comparisons. Verify black, clear, partial tint, relief off, a contrasting layer color, switching in both directions, empty content and single-canvas regressions.

Map scenarios 1–2 to top bar, mode shell and path panel tests plus a desktop and web smoke run. Map 3–5 to geometry, coordinate, texture, material and contour fixtures. Map 6 to dense input, cancellation and repeated mode changes. Verify screenshots at narrow and desktop widths. Do not start a physical job.

For scenario 7 use a synthetic height step, transparency and gradients in unit tests. Compare on/off captures at matching orbit and zoom in web and Electron. Check cancellation, return to Design and no switch for cut-only artwork.

## Zero-power verification

Chrome 159 verified an empty canvas at 0%, restoration at 0.1% and a mixed canvas. A powered text object referencing a 0% path retained identical bounds of 97.17 × 28.24 mm with the guide layer shown and hidden. Both texture passes retained 152,930 opaque pixels at 2048 × 596 and 23,051 at 778 × 226 in the mask (alpha above 127). The large reference rectangle was absent from both textures. The six Cypress Electron preview cases passed with local preview explicitly enabled or disabled after preference restoration. No job was sent.

## Verification on 2026-12-13

- 59 Jest suites passed with 487 tests and 33 snapshots. These include preserving styles and history, isolated canvas switching, output locks, failed preparation, pending uploads, material selection, relief, model geometry, workspace and toolbar behaviour.
- Five Cypress tests passed in headless Electron using the local web editor. Navigating between 40 mm and 20 mm squares kept Vector estimate open and updated the distance from 160 mm to 80 mm and back to 160 mm. Returning to Design selected the displayed canvas. The empty middle canvas showed navigation without an inspector.
- Chrome rendered a 135 × 91 mm plaque with a cut contour, two holes, an open stroke, text and filled art, and a separate 75 × 75 mm black acrylic tag. Verified 0%, 1%, 50% and 100% transparency, switching by name and arrows, and preserved typography and artwork on return. Changing tint, transparency and relief on the same canvas created no additional model worker. Verified the compact navigation at 920 × 680 and the full layout at 1380 × 880.
- A 160 × 100 mm grayscale bitmap was inspected on clear and black stock. White and transparent source pixels retained the stock, with increasing frosting for darker pixels. The uniform filled rectangle preview used flat coverage and no relief control. No physical stock was processed. Machine preparation and upload locks used simulated services.

## Verification on 2026-12-12

- 44 Jest suites covering TopBar and PathPreview passed, with 332 tests and 33 snapshots. They include hole nesting, coordinate transforms, mean color, typed-array transfer, cancellation and byte-identical resume slices.
- The two scenarios in `apps/web/cypress/e2e/top-bar/design-preview.spec.ts` passed in headless Electron with the web editor offline. Chrome checks included 601, 768 and 1380 px windows, a 120 × 60 mm bitmap, a 135 × 91 mm plaque and a second case with 960 holes. Switching views retained 7 mm thickness and layer colors. Escape restored the unmodified source layer.
- On web, a simulated discovery event let the editor request real task data from the installed FLUXGhost. Playback, seeking, inversion, travel display and return to the model were exercised. On macOS Electron, local Swiftray 1.5.0 converted the same test art. Estimates differ between engines. No machine received a job.
- A synthetic 1000 × 937 px photo in Electron exercised local ONNX, contour mapping and mask sampling. An approximately 178 × 122 mm blank returned 176.8 × 121.27 mm and its expected #cb925e color. Real camera accuracy remains unmeasured.
- Relief on web and macOS Electron was exercised with a cut plaque, a bitmap, layer colors, an ONNX-derived blank and re-entry from Paths. One worker served all toggles and camera orbit changes on the plaque. Chrome skipped relief on cut-only, print-only and white artwork. Simulated bitmap failure retained the flat preview, and rapid cancellation returned to Design.
- A 200 × 200 mm test bitmap with 625 circles produced a 1536 × 1536 relief map (9 MiB before GPU mipmaps). One Chrome worker round trip took 221 ms including model geometry and the transfer. This excludes SVG capture, browser image decoding, GPU upload and the first draw. It is a single local observation, not a frame time or benchmark target.
