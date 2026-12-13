# SVG preprocessing engine 2.0

| Field | Value |
| --- | --- |
| Status | 2.7.0 tested in Chrome and 2.6.0 in Cypress Electron on 2026-12-14. Signed installers and physical devices remain untested. |
| Author | Codex |
| Created | 2026-12-12 |
| Target product | Beam Studio Web and Electron |
| Owner area | Import and Path Preview |
| Related code | `packages/core/src/web/app/svgedit/operations/import/`, `packages/core/src/web/helpers/svg-preprocessing/`, `packages/core/src/web/app/components/beambox/PathPreview/`, `apps/web/webpack.prod.js` |
| Companion PRDs | [SVG sizing, decorations and partial paths](svg-import-geometry.md), [Preference and migration](svg-preprocessing-preference.md), [corpus](svg-preprocessing-corpus.md), Swiftray `docs/prd/svg-preprocessing-v2.md` |
| External repos | Swiftray 2.7.0 based on [7430d139446d](https://github.com/flux3dp/swiftray/commit/7430d139446dcd47746283cfeff98498b0a2c365) on `codex/svg-preprocessing-v2`, FLUXGhost and FluxSVG unchanged |

## Summary

See [the 2.7.0 compatibility changes](svg-import-geometry.md), [the 2.6.0 compatibility inventory](../analysis/svg-wasm-2.6-compatibility.md), [template and printing verification](../analysis/wasm-template-verification.md), [measurements and compatibility](../analysis/svg-preprocessing-comparison.md) and [test and packaging tools](../../tools/svg-preprocessing/README.md).

Provide local SVG division and a cut, engraving and flat print preview using Swiftray WebAssembly. Keep the editable paths, physical placement, bitmap offsets and grouping choices of the existing editor. Enable local preprocessing by default on both platforms and preserve explicit preferences. Compare results and latency to the deployed divider.

## Background and current state

The existing web connection gate lives in `handleImportFile.ts`. After preflight, `importSvg/index.tsx` and `importStl/importSvgFile.ts` use `uploadAndDivideSvg` for the two different division commands. The [Cairo behavior inventory](../analysis/fluxsvg-browser-feasibility.md) describes CSS, units, fills, strokes, effects, layers, images and dashes. Current `PathPreview/index.tsx` selects the local 3D view or an actual task. `PathPreview.tsx` uses the existing F-code and G-code parsers and WebGL playback. Swiftray `src/toolpath_exporter/toolpath-utils.cpp` calls the GA or greedy routines in `ga-path-solver.cpp`.

## Goals and non-goals

- Locally process supported artwork with the switch enabled. Skip unavailable linked images with a warning. Never accept an incomplete worker response. Route unsupported artwork as a whole through the established converter, with its existing connection and file consent rules.
- Expose local path calculations through the preview pipeline, honoring visible layer boundaries, transforms, direction, repeat, speed and order preference. Do not turn a simulated path into a sendable task.
- Leave the daemon, firmware, machine output, text tool, Print and Cut, and the PDF to SVG first step intact.

## Scenarios and acceptance criteria

1. Start a fresh profile, then a profile created before 2.0. Verify both start enabled without an invitation. Disable in settings and relaunch. A disabled import must not fetch the new engine. Verify tab behavior as specified in the companion.
2. Load the editor with a clean cache, import a CSS-styled drawing with two named groups and three colors, and repeat using color, source and single layer. Expect three, two and one vector layers, with both blue shapes on the same color layer. Verify 40 × 20 mm source viewport, edited geometry, undo and redo. A supported SVG works without machine discovery. An unsupported document on a disconnected browser shows the connection prompt and leaves no partial layers.
3. Import dashed outlines with nonuniform transforms, text and text paths, clipping, masks, gradient IDs, references, embedded images and real templates. Compare the two divider results using the companion corpus. Text with unavailable outlines, unknown resources or unsupported effects must use the original file for compatibility. Record disagreements and reasons explicitly. Malformed XML still stops in preflight.
4. On a disconnected browser enable the engine, open a flat vector drawing, choose Preview → Paths. Show one Paths action and local playback with a clear estimate notice. Switching views or disabling the preference stops it. Mixed cut and fill jobs play together. An unsupported drawing must never silently lose an operation. On desktop or with a machine, keep the authoritative job when it carries more information. Discovery must never interrupt playback. With the option off and no machine, explain the disabled action.
5. Interrupt the WASM download, try importing and then import again. The failed load must not poison a later request. Record cold and warm runs separately from any legacy recovery. No eager WASM download on the production homepage.

6. Import the two empty template sources and the four text cases from the [comparison](../analysis/svg-preprocessing-comparison.md) in both modes. Handle verified blank drawings locally with an empty-artwork explanation and no canvas changes. For locally outlined text, disclose any traced glyphs. Reject an unverified or incomplete result atomically. Track empty results separately from imported drawings.
7. Open About from Help on web and macOS. Compare the displayed Swiftray WASM version and copied system information to the packaged binary and asset fingerprint, including when preprocessing is disabled. Opening About must not load the engine. Checking a mismatched release bundle must fail.
8. Prepare the same rectangle, concentric outlines, transformed curve, repeated layers and open strokes with desktop Swiftray and the packaged worker. Compare directed XY moves, speed, return travel, time and task presence separately. Preserve offline 3D, multi-canvas navigation, Assembly Lab, and the machine-only Start Here flow.

9. In a web profile with preprocessing enabled, open the Ador single-ink, Ador full-color and beamo II printing examples. Preview each drawing offline. The single-ink example must use magenta only. Both full-color jobs and both color charts must display CMYK. The mixed beamo II file must retain its cutting moves. Unsupported operations must never produce a partial simulation. See [print acceptance and limits](svg-preprocessing-corpus.md).

- Open Paths with measured curve data or document pass-through enabled. Require full machine preparation or the existing offline unsupported state. Clearing both permits local flat estimation.

10. Paste two SVG files together, cancel either one or accept both, then switch canvases. Only one layer dialog may be active. Disconnect Ghost during upload or division, or leave a stage unanswered for two minutes. The import must fail once, unlock the canvas and let the next file use a fresh connection. Text with underline or strike-through from a presentation attribute or CSS must use whole-file compatibility mode. The same applies to unsupported baseline shifts and small caps.

11. Generate the stress corpus with `tools/svg-preprocessing/generate-stress.mjs`. Open the 200,000 and 250,000 command spirals and the embedded 8190 × 5460 JPEG in single-layer mode without a connection. Preserve every command and place the image at its document dimensions. An additional command, more than 52 × 1,048,576 decoded pixels, more than 16 × 1,048,576 output pixels or an input above 32 MiB must still trigger whole-file fallback. A subsequent supported file must open normally.

12. Open the mixed atlas and the same file with plain SVG 2 image links. Both should retain the image and vectors offline. Limit the normalized import XML to 32 MiB including Base64. Track expanded image data separately from geometry. Keep simulation limits unchanged.
13. Check the W3C SVG 1.1 Second Edition corpus in single-layer mode. Record original-document routing separately from visual checks. Compare static nested clip, use, symbol and stylesheet examples against a browser rendering. Reject unsupported dynamic rules, broken references and cycles without partial insertion.

14. Import the static frame of a scripted or animated file with no FLUXGhost. Keep authored base attributes. Do not run handlers, follow links or animate the imported drawing. A pending WASM initialization must complete before deciding to use compatibility processing.
15. Import a drawing with a reachable linked image and an unreachable one. Embed successes, warn once about omissions and keep other geometry. Verify desktop files relative to their source directory, browser network images with anonymous CORS and the no-base case. Do not silently request local paths from a web upload.
16. Import text alone or with vectors into single, color and source layers. Select the native text, edit the string, move it, undo and redo. Check placement, line spacing, font, color and the absence of duplicate outlines. Retain outline processing for layout outside the editable model and for STL extrusion.

17. Import a local textPath, a label with styled spans and ordinary shapes offline. Inspect the live guide and start offset, edit the text and undo the import. The guide stays unpainted. Keep original visible paths separate. Confirm output preparation uses the existing font conversion and reverts it.
18. Import a patterned shape, filtered graphic and independent outline. Compare the image to the original in Chrome. A local bitmap covers only the effects, the independent outline remains vector and Undo removes both. Unsupported or oversized compositions must leave the document unchanged before fallback.
19. Import a missing image and an external use alongside a local use. Inspect the omitted paths and embedding guidance. No external use target is requested. Check inline CSS, selectors, variables and inherited styles in both division modes.

## Must not change

- `vectorImport/prepareSvg.ts` — `performSvgPreChecks` preserves namespace, viewport, path budget, declaration and layer preflight. Compatibility receives the same static document.
- `importSvg/utils/uploadAndDivideSvg.ts` — `importSvg/index.tsx` preserves consent, original file identity, explicit legacy preference and rollback. `importStl/importSvgFile.ts` continues to consume vector parts and a separate bitmap.
- `app/svgedit/operations/import/appendUseElement.ts` — `importSvgString.ts` retains layer naming, module matching, colors, laser parameters, wireframe and undo. Reuse layer selection for text.
- `app/svgedit/operations/import/importSvgString.ts` — existing callers still receive use elements. Share the per-import requested-layer map with native text insertions.
- `importSvg/utils/processOutputData.ts` — `importSvg/index.tsx` stages all placements in one batch. STL keeps its SVG cleanup helper.
- `importSvg/index.tsx` — `handleImportFile.ts` and `ai-extension.ts` retain mixed artwork placement and dirty state. STL prechecks keep their return shape.
- `interfaces/IFileSystem.d.ts` and `apps/app/src/implementations/fileSystem.ts` — existing callers keep file APIs. The optional desktop sidecar reader only accepts bounded files under the original SVG directory.
- `helpers/svg-preprocessing/{preprocess,client,text}.ts` and `assets/assets/svg-preprocessing/worker.mjs` — existing vector callers retain outlining by default. No local editable payload enters simulation. Retain legacy compatibility when the worker fails.
- `interfaces/ILang.ts` and `app/lang/*.ts` — preserve existing alert keys. Missing images get a localized count without URLs.
- `tools/svg-preprocessing/harness.ts` — existing outline benchmarks remain available. The W3C run also checks the native text route.
- Swiftray `src/svg_preprocessor/{abi.cpp,divider.cpp,divider.h,test.mjs,VERSION}` — existing callers keep flags 0 and 1. Add opt-in text placement per part.

- `app/svgedit/operations/import/vectorImport/svgReferences.ts` — `prepareSvg` keeps a single complete XLink image payload for both import engines and preserves local references and paint IDs.
- `helpers/svg-preprocessing/styles.ts` — `preprocess.ts` keeps inert CSS parsing, bounded matching, source order, inline and important priority. Delegate unsupported selectors and values before generating paths.
- `helpers/svg-preprocessing/preprocess.ts` — `uploadAndDivideSvg` retains the original file for fallback. Preserve blank-document handling and atomic output.
- Swiftray `src/svg_preprocessor/{abi.cpp,divider.h,divider.cpp,definitions.cpp}` — keep import and preview signatures, output grouping, bounded reference expansion and rejection of active content.

- `tools/svg-preprocessing/generate-stress.mjs` — the vector import benchmark retains the first eleven filenames, units, geometry and raster data.
- Swiftray `src/svg_preprocessor/{geometry.cpp,image.cpp,VERSION,test.mjs}` — see companion PRD for division and planning contracts. `tools/svg-preprocessing/sync.mjs` still validates and versions the packaged pair.
- `assets/assets/svg-preprocessing/swiftray-svg.{mjs,wasm}` — `worker.mjs` keeps the existing ABI for division, previews and cancellation. Keep a matching loader and binary.

- `app/actions/beambox/svg-editor.ts` — document paste keeps clipboard order and the existing HTML, DXF, and object paste paths.
- `app/contexts/AlertProgressContext.tsx` — progress-caller and alert-caller each receive every open callback once after the stack update, including batched opens.
- `helpers/api/svg-laser-parser.ts` — `uploadAndDivideSvg.ts` keeps layer commands and image path handling. `font-funcs.ts` keeps scale and its 15-second division timeout. Other parser operations retain their socket lifecycle.
- `helpers/svg-preprocessing/text.ts` — `preprocess.ts` preserves plain glyph placement and never submits partial outlines.
- `importDxfFromClipboard.ts` — native and document paste keep the duplicate guard, unit dialog and cancellation behavior for mixed-case DXF too.

- `localPathOptions.ts` → `prepareLocalPaths` — keep flat settings and existing unsupported-job routing.

Paths relative to `packages/core/src/web/` unless otherwise specified. Preference, language and migration changes are inventoried in the companion spec.

- `app/svgedit/operations/import/handleImportFile.ts` — open, drag/drop, paste and File → Import retain file gating, active canvas locking, cancel, undo, filename and dirty-state behavior. Only the SVG connection check moves for opted-in profiles.
- `importSvg/utils/uploadAndDivideSvg.ts` — `importSvg/index.tsx` keeps name, selected module, type, normalized layer XML, bitmap and error contract.
- `importSvg/utils/uploadAndDivideSvg.ts` — `importStl/importSvgFile.ts` keeps single-layer vectors and separate photo-plane placement.
- `app/components/beambox/PathPreview/index.tsx` — the editor keeps 3D as initial view for flat work, with machine availability checks on Paths and task-only inner engraving.
- `PathPreview/PathPreview.tsx` — the mode switch keeps machine job origin, G-code/F-code, playback, cancellation and resume intact. A simulation never populates a cached F-code or G-code job.
- `PathPreview/SidePanel.tsx` — actual task previews keep existing send hints and gating. Local simulation is marked and has no send control.
- `PathPreview/prepareTask.ts` — `prepareTask.worker.ts` and `runTask.ts` retain transferable arrays and task metadata for the two original input types.
- `PathPreview/index.spec.tsx` and `prepareTask.spec.ts` — preserve discovery, inner engraving and transferable task assertions.
- `apps/web/webpack.prod.js` — the web production service worker retains existing asset exclusions, precaching and template behavior. Preload only in the enabled web editor.
- `.agents/skills/path-preview/SKILL.md` — document the new record producer without changing existing machine record semantics.

- `helpers/svg-preprocessing/preprocess.ts` and `client.ts` — the import adapter receives valid parts or whole-file recovery. A verified empty result stays local. The standalone comparison records that outcome separately.
- `helpers/svg-preprocessing/client.ts` and `assets/assets/svg-preprocessing/worker.mjs` — `PathPreview/localVectors.ts` cancels stale work and never transfers partial layers. Ordering and clipping run in the shared Swiftray source.
- `helpers/svg-preprocessing/revision.ts` — the client still keys the loader, binary and worker together. No WebAssembly instance may be created by About.
- `app/components/dialogs/AboutBeamStudio.tsx` — `dialog-caller.showAboutBeamStudio` retains build date or application version, platform, localized credits, keyboard dismissal, clipboard fallback and privacy.
- `app/lang/{en,zh-tw}.ts`, `interfaces/ILang.ts` — Preview, SVG import and non-primary locales retain their existing keys and English fallback.
- `tools/svg-preprocessing/{sync,verify-worker,browser,run,summarize}.mjs` — keep the release sync, failure recovery, raw source comparisons and per-file reporting reproducible. Asset sync validates the compiled version before publishing.
- `apps/web/cypress/e2e/{top-bar/design-preview,right-panel/svg-engine-local}.spec.ts` — keep discovery, offline import, history, playback and canvas replacement assertions.

- `PathPreview/localPathOptions.ts` — read model limits and job settings without device queries. Per-layer resolution follows the same table as `annotateLayerDpmm`.
- `.github/workflows/global.ci.yml` and `.gitattributes` — keep CI tests and builds, enforce consistent asset bytes and validate the packaged revision regardless of local checkout.
- Swiftray `tests/` — native tests retain the original target, add path planning coverage. See companion for exporter callers.

- `app/components/settings/shared/components/AboutInfo.tsx` — General settings retains desktop build, architecture and update toggles. About and General consume the same generated identifier.

- `.github/workflows/{app.cd.mac,app.cd.x64,app.cd.linux,web.ready-for-deployment}.yml` — tag builds verify the same engine and version before packaging, preserving native backend dependencies, artifact names and destinations.
- `tools/svg-preprocessing/reference.mjs` — preserve existing reference checks and include default and CJK font cases.

- `helpers/svg-preprocessing/styles.ts` — keep the cascade, selector limits, inert parsing and rejection of unresolved CSS. The editable importer may resolve additional static rules.
- `helpers/svg-preprocessing/editableText.ts` and `importSvg/utils/insertText.ts` — retain multiline geometry and normal font selection. Path labels reuse the existing text-on-path structure. Existing export and task preparation must still be able to temporarily outline text. For the bundled Lobster Regular and Montserrat Medium faces, register the packaged CSS and prime the existing PostScript-keyed font cache before measuring. Keep the family list and the font-conversion preference unchanged for all other artwork.
- `vectorImport/linkedImages.ts` — preserve image byte limits, real-path containment and anonymous network access. Keep omission details out of logs and omit external instances before either divider runs.
- `tools/svg-preprocessing/check-w3c.mjs` — retain per-input diagnostics, independent static comparisons and explicit failure cases.

## Design

The default local branch runs after existing SVG validation and normalization. Only detached XML is processed. Resolve the CSS cascade, keep ordinary 2D text editable and use the local outline path for more complex text. Decline unsupported references. A same-origin module Worker calls the versioned Swiftray binary and returns the complete set of named SVG parts and optional PNG. Timeout or abort stops a stuck worker. A later operation can recreate it. Only the compatibility branch contacts the old divider. Keep the existing 2D and 3D ingestion and dash normalization.

Resolve author rules with the browser CSSOM on detached XML. Supported selectors include simple attributes and static structural pseudo-classes. Count each as one class for specificity, ignoring punctuation inside values. Preserve the selector work budget. Ignore interaction state, CSS animation rules and downloadable font declarations. Retain font family names for local rendering. Variables, unsupported dynamic selectors and imported styles require compatibility processing. Text positions can use em or percentages with a known viewBox. Omit foreign descriptive nodes from the drawing tree while retaining whole-file active content and size checks. Apply local clip intersections to direct shape references and map nested viewport bounds into child coordinates. Defer unresolved conditional content and unsupported clip compositions.

For local playback take an isolated snapshot, expand dashes on a copy, resolve referenced artwork and preserve per-layer settings. Use Swiftray geometry and endpoint order calculations in the worker. Feed its results into the preview's stride-nine renderer input. Keep actual machine jobs on their original path. Use one Paths tab. Use WASM first on web for supported vector drawings even when a machine is available. Generate the full file on explicit request before selecting a resume point. Desktop already has the shared native planner. Unsupported content or engine failure on connected web goes directly to normal task generation. Freeze the route for a playback session and reselect on entry or a change of canvas. Never dispatch an estimate as machine code. The version shown in About is generated at asset sync from the module, with a digest for support. Verify the manifest offline during release.

Resolve `data-origin-symbol` on the detached copy before expanding dashes. Canvas display caches can contain images of vector symbols. Resolve real bitmap placements, supported glyph outlines, rectangular clips, filled shapes and embedded PNG/JPEG images locally. Handle Ador and beamo II print layers in their original position in the job. Defer unresolvable text, UV, unsupported masks or clips, unresolved references and unsupported effects as a whole. Selecting 3D, closing Preview or disabling the preference in another tab cancels the simulation. It cannot be sent or resumed.

### Static artwork and editable text

Remove active markup before CSS and local processing. Resolve linked bitmaps outside the worker with a resource budget. A failed image must not prevent insertion of other artwork. Replace missing image instances and their local use chains with inert groups. Keep any valid object that shares a failed image ID. Honor relative xml:base. Read desktop files only under the real directory of the selected SVG, including subdirectories. A browser File alone provides no sibling file access. Use anonymous CORS requests with no credentials, redirects or referrer. Limit concurrent loads to two, network time to ten seconds, each file to 24 MiB and the expanded import XML to 32 MiB. Validate decodability before placing an image. A normalized document remains available if a separate unsupported feature needs compatibility. The isolated style resolver handles the static cascade. For 2D imports, send supported text to the same WASM traversal as the geometry so viewports, layer allocation, transforms and use instances agree. Construct native text and tspan elements from typed placement records, never by inserting untrusted markup. Keep the history batch and clipboard behavior.

### Static import extensions in 2.6.0

Preserve simple local text paths as native guide groups. Resolve richer runs using browser glyph positions from a newly constructed, restricted layout tree. Never attach the supplied document to the page. Keep unsuited text on the local outline path before choosing compatibility. In 2D only, rasterize pattern paint and supported effects in a detached SVG image at document scale, bounded by import pixel and byte limits. Retain separate vector siblings and avoid flattening the page as a recovery strategy. Treat external use references as unavailable. Report paths in the UI as plain text and drop credentials and URL queries.

## Data contracts

UTF-8 encoded input, integer byte length and division flags. Bit zero selects source layers. Bit one enables a per-part texts array with plain strings, baselines, font and paint data, line spacing and a six-number affine map. For a local path label, the optional guide field has validated canvas-space path data d, a finite offset and a boolean percent flag. At most 4,096 records may be returned. The default flags remain compatible with outline and simulation callers. The C++ ABI returns owned JSON with an explicit success flag or a reason. Each part has a unique name and complete SVG. Geometry is in 0.1 mm units, source SVG pixels use 72 dpi. A single transparent PNG can carry a fractional offset. Returned allocations are freed after copying. Local simulation uses arrays of XY pairs, per-layer speeds and repeat counts. Never pool inputs across tabs.

For flat print layers the worker requests one detached raster at a time. A transferred ImageBitmap is read through OffscreenCanvas and released after use. The `_planPrint` ABI consumes RGBA at 10 pixels/mm and produces document-space swaths. Use 300 dpi for Ador and 600 dpi for beamo II. Share the desktop curves, ink adjustment, halftone helpers and slice layout. Display tags 7–11 represent CMYKW. Ink overlays add no laser distance or time. RGB separation and visible dots are approximate. Prespray, servicing, nozzle offsets, color calibration and executable F-code remain native.

## Bundle integrity

Production Webpack rewrote the two copied JavaScript modules after the source revision was calculated. A Web build reduced the 124,645-byte loader to 72,144 bytes and the 8,062-byte worker to 4,151 bytes. Preserve the exact source files in both targets. Keep minification of ordinary bundles, existing copy destinations, Workbox caching and the Electron global object unchanged.

- `apps/{app,web}/webpack.config.js` — development and production asset copying should mark only the prebuilt SVG runtime as already minimized.
- `tools/svg-preprocessing/sync.mjs` — preserve installation and source checks. When a build directory is supplied with `--check`, compare all three output files byte for byte against the verified inputs.
- `.github/workflows/web.e2e.yml` — run the additional comparison before uploading the web app without changing the test matrix.
- `.github/workflows/app.cd.{linux,mac,x64}.yml` — check the renderer's copied files before signing. Preserve native imports, signing and release steps.

Build both production targets and pass their runtime directories to the check. A missing or altered loader, worker or binary must fail, including a build with the correct version string and modified bytes.

On 2026-12-13 the check rejected the previously minified Web loader. After preserving the copied files, Web and Electron production bundles matched all three verified inputs byte for byte. The production Web worker also passed the 12,288-subpath test and recovered after an interrupted download in Chrome. The merged branch passed 807 tests in 81 Jest suites, including the localhost connection guard.

## Performance and packaging

Since 2.4.0, accept 32 MiB of UTF-8 import XML, including embedded Base64. SVG 2 image links are normalized to one XLink payload unless an author rule can select the original href. The early string-length check is a lower bound. The worker and ABI enforce the exact encoded limit. Count expanded image links separately up to 32 MiB, including repeated instances. Keep 12 MiB of expanded geometry, 250,000 commands per imported path, 52 × 1,048,576 decoded image pixels in total and 16 × 1,048,576 composited output pixels. Retain the independent 12 MiB simulation XML limit and the 512 MiB heap cap. A large decode can retain hundreds of MiB after its buffers are freed. Dispose a worker whose heap exceeds 256 MiB after returning the completed division. The next operation starts a fresh instance.

The checked-in engine is built separately from Swiftray with a pinned Emscripten and Qt kit, copied by both existing assets pipelines. Exclude it from Workbox precaching and cache on first use. Bound input, geometry expansion, time and idle memory. Compare the actual local baseline with the new worker, separately reporting first-use transfer, warm latency and compatibility fallback.

Version 2.7.0, revision `f607636226c7aa99d3b1`, uses Qt 6.12.1 single-thread and Emscripten 5.0.5. Binary size is 11,086,703 bytes. Binary and loader total 3,351,453 bytes after gzip level 9, excluding worker and fonts. The enabled Web editor preloads the worker in the background. Electron loads it on demand. It serializes requests, times out after 30 seconds per request and releases its heap after 60 seconds idle. Web delivery requires JavaScript MIME for .mjs and application/wasm for .wasm. Electron reads local binary data. Shared XML preflight and bounded CSS, font and scene preparation still use the renderer. Geometry conversion, PNG composition, ordering and playback preparation run off the renderer thread.

The simulation uses the user's genetic or greedy ordering preference through 512 subpaths per layer, then greedy through 12,288. A larger layer, a flat path above 65,536 segments or a job over 1,800,000 playback records stops the estimate. It models a flat drawing with layer resolution, kerf, clip bounds, loop compensation, speed limits and final travel home. It includes standard flat fast-gradient engraving at 5, 10 and 20 dots/mm. It excludes device-specific acceleration, offsets, automatic erosion, special textures and firmware behavior.

## Rollout

1. Ship the Swiftray target and reproducible build with its tests.
2. Default missing preferences to enabled without prompting. Exercise both adapters and preserve a direct off switch.
3. Check corpus results and actual UIs before release. Verify cross-browser and platform behavior, static dependency notices and corresponding source distribution with release owners.

## Open decisions

1. ~~Should local previews include raster scheduling?~~ Resolved 2026-12-13. The 2.2.0 planner shares native fill and bitmap scanning. Machine-specific compensation remains on the established path.
2. Which visual differences from historical Cairo output may be accepted for release, especially font substitution, masks, pattern fills and the extra outlines observed in one CorelDRAW export. Compare saved and reopened projects and machine task previews before releasing.

3. ~~Separate estimate and task buttons~~ Resolved 2026-12-13. Use one Paths action. Share the actual C++ laser path pipeline between builds. Keep machine file generation in the native exporter for the machine-specific controls.

## Risks and follow-ups

Font availability, linked images, SVG presentation, inexact curve flattening and legacy clipping semantics require explicit coverage. Fallback requires the normal backend. Memory and browser isolation limit WASM on small devices.

## Test plan

- Scenario 11 uses the Swiftray ABI tests, generated files, an offline browser import with worker responses, heap disposal and comparison against source coordinates and image dimensions.

- Scenario 10 uses batched provider callbacks, sequential paste tests, simulated socket termination and fake timers, plus direct and styled text fixtures.

Check curve and pass-through flags independently in localPathOptions.

- Scenarios 1–2 and 5 use preference, import adapter and Worker lifecycle tests, plus browser imports with network observation.
- Scenario 3 uses the corpus harness and editor inspections; retain per-file data.
- Scenario 9 uses the offline `--examples` suite. Compare the two color rings, magenta single-channel file and mixed job. Ensure the 150-image calibration chart replays its ten layers and the legacy text labels on the Ador and Beambox II material charts keep their position.
- Scenario 4 uses path-record and mode tests, on-screen playback, cancellation and unsupported documents. Hardware is not needed.

### Local engraving preview extension, 2026-12-13

A mixed Beambox document with six box outlines and one filled compound path previously stopped in `PathPreview/localVectors.ts` before the worker was called. A disconnected user needs to inspect the complete artwork in one Paths view. Keep the user's design outside the repository.

**Acceptance.** Open the mixed drawing on a disconnected web profile, enable preprocessing, then choose Preview → Paths. The upper layer must show engraved runs at 20 mm/s with white gaps and alternating direction before six lower outlines at 6 mm/s. At medium resolution the local desktop reference has 3,160 active runs over 352 distinct y coordinates and 192 nonstationary outline segments. Check the first run, order, travel, last return and totals separately. A solid shape with a same-color outline must not be cut twice. A filled-only document must play, a wireframe must still cut, and reversing scan direction, layer repetition and internal holes must be respected. Mixed unsupported operations must never generate a partial job.

**Must not change.**
- `PathPreview/localVectors.ts` and `localPathOptions.ts` — PathPreview receives the same cancellable simulation result. Keep selection, canvas, symbols, DPI, repeat counts, vector speed limits, dash expansion and kerf unchanged.
- `helpers/svg-preprocessing/client.ts` and the packaged worker — import keeps its existing ABI. The path renderer keeps the nine-field record format, raster tags and inactive travel. No device or job file is created.
- `PathPreview/prepareTask.ts` and `pathLegend.ts` — both browser and native tasks keep playback, resume offsets and estimated time. Use the raster tag on the departure record to identify engraving. Never interpret printer swaths, G-code dwell or rotary motion as flat engraving distance.
- `PathPreview/SidePanel.tsx`, `app/lang/{en,zh-tw}.ts` and `interfaces/ILang.ts` — split engraving and cut lengths only when there are active raster runs. Keep cut-only, printing, G-code, hidden-data states, navigation, controls and other locales intact.
- Swiftray divider, bitmap factory, workspace and common utilities — see companion contract. The generated revision and sync guard must stay tied to the compiled version.

**Design and rollout.** Use the native Qt monochrome paint operation and scanline helpers for both builds. Keep a separate speed for filled artwork and apply the vector cap only to actual outlines. Bound surface allocations, output records and component work. On failure, defer the entire document to the existing recovery path. Ship with the existing preference. Run native and WASM tests, the ten captured vector comparisons and a real browser with the original file before packaging.

### 2.7.0 verification on 2026-12-14

The [standalone page, text decoration and partial path scenarios](svg-import-geometry.md) add six local W3C results. Chrome 159 handled 512 nonempty documents locally, recognized one empty page and reported 13 compatibility cases in both the linked-resource and standalone runs. All 41 Swiftray worker tests passed against the synced bundle.

### 2.6.0 verification on 2026-12-14

- Scenarios 17–19. Chrome 159 processed the 526 W3C SVG 1.1 Second Edition files with supplied resources and as single files. Both runs produced 506 local documents, 19 compatibility decisions and one confirmed blank. All 342 previous local documents with supplied resources stayed local. See [remaining cases and limits](../analysis/svg-wasm-2.6-compatibility.md) for how to interpret these results.
- Checked actual canvas insertion, bitmap and text counts, clip links and Undo offline. Reused identical results across configurations and reran the resource and filter cases. With resources, 65 documents isolated effects into bitmaps. The two configurations yielded 3,339 editable text records each. Thirteen focused pixel comparisons had zero pixels above the difference threshold. Four compatibility fixtures declined unsupported input. A separate stripe and blur check verified eight transitions, partially transparent red pixels, bitmap placement and a retained stroke.
- Double-clicking the imported curved label, editing it, Undo and Redo worked in the disconnected editor. In a separate test bundle a local probe invoked the production withTaskScene function and inspected the live document inside the preparation callback. With the packaged Lobster font and font conversion 2.0, the edited label produced one nonempty path and two positioned spans produced two. After the callback both cases restored the original text elements and the curved label retained its 50% offset. Without priming the local copy of this face, remote resolution failed with #846. Unknown fonts still depend on available outlines or substitution.
- 790 tests across 77 Jest suites, 36 Swiftray module tests and seven Cypress Electron tests passed. Web and Electron renderer production outputs matched revision 90290433235f60c79b6f. The web type check matched 438 existing diagnostics and lint completed with 34 warnings. No physical machine, signed installer or compatibility-backend validation.

### 2.5.0 verification on 2026-12-14

The [offline runner](../../tools/svg-preprocessing/README.md#svg-11-import-coverage) exercised all 526 W3C documents twice in Chrome. The static base frame is the input for scripted and animated documents. Event responses and animation timing are outside the import contract.

| Resource access | Local artwork | Empty | Compatibility requested | Files containing editable text | Missing or skipped image elements |
| --- | ---: | ---: | ---: | ---: | ---: |
| Individual browser files without companions | 352 | 1 | 173 | 349 | 186 across 45 documents |
| Explicit archive images directory | 342 | 1 | 183 | 340 | 4 across 3 documents |

Available images can introduce unsupported filters, clipping or viewport rules. With the archive assets the importer processed 18 of 19 struct-image documents, 8 of 14 struct-use documents, the struct-symbol document, 10 of 14 masking-path documents and 7 of 10 styling-css documents locally. Fifty documents require an unsupported effect. External use targets, conditional rendering and complex typography also remain open. This run counts local conversions. It does not claim visual equivalence or a successful backend conversion for the other documents.

The disconnected editor imported all 352 standalone local results, counted 1,844 native text objects and undid each batch. With the supplied graphics it placed 1,788 native labels in 340 documents and a combined bitmap in 27 documents. Counts include revision strings and instructions. Reuse the same canvas check for an identical document with no linked references. Browser tests also served the archive images through an intercepted anonymous CORS endpoint. Separate mixed-artwork tests covered successful and missing links, the warning, undo, redo and double-click editing. The color import produced black, red and bitmap layers. After changing the label, the right arrow moved the text and Undo restored its previous position. The desktop reader exercised relative and escaped paths, file URLs, size limits and symlink containment using temporary files. The nine rendering fixtures passed the channel threshold and the five unsupported inputs returned explicit reasons. The Swiftray build passed all 34 engine tests. The 72 selected Beam Studio suites passed 748 tests and 12 snapshots in band.

### 2.4.0 verification on 2026-12-13

The [offline test runner](../../tools/svg-preprocessing/README.md#svg-11-import-coverage) used the W3C SVG 1.1 Second Edition archive. The 525 SVGs and one decompressed SVGZ were tested as original documents, including descriptive XML. Previously every file deferred. In 2.4.0, 173 produced WASM vector parts and a separate empty page showed the expected message. The remaining 352 requested compatibility. Of those, 99 selected static files also produced canvas objects with local FLUXGhost 2.5.8. The other 253 were only checked for routing. The editor check used Chrome 159, single-layer import, nonempty objects, bounds, local clip IDs and undo. A frame or label alone can create an object. These counts measure routing and insertion, without establishing visual conformance. For example, Ghost ignored three malformed paths in `paths-data-20-f`.

Check the rendered `masking-path-07-b` intersections and holes, `struct-use-09-b` nested symbols, `struct-use-10-f` three green squares with dark green outlines, `struct-use-11-f` twelve blue circles, and `styling-css-04-f` eighteen correctly colored swatches. CSS cases 01–04, 07 and 08 divided locally. Multi-span anchored language text, interactive selectors and external imports still defer. A linked bitmap in `struct-symbol-01-b` needs compatibility. Compare artwork independently of the revision label and locally substituted glyphs.

The mixed 16,469,343-byte atlas has 3,000 paths, an 8190 × 5460 JPEG and a 3072 × 2048 PNG. Both link spellings produced identical measured geometry and image hashes in the Web editor. A 29,922,833-byte three-PNG document also imported. Both produced 3000 × 2000 composites. The packaged Electron file-URL worker accepted those files and a 250,000-command path, rejected command 250,001 and successfully divided the following files. The 32 ABI tests include exact input and over-limit checks. Peak consumption still depends on image formats and concurrent renderer allocations.

### 2.3.1 verification on 2026-12-13

The Web and Electron production renderer bundles matched the verified worker, loader and binary byte for byte. All 30 Swiftray ABI tests passed. The engine rejects an additional command after 250,000, an additional image after 48 × 1,048,576 decoded pixels and a composite above 16 × 1,048,576 pixels. Preview kept its independent limits. Chrome passed the standalone worker failure and recovery checks.

In the production Web editor on an M2, Chrome 159, fresh browser per file with a previously installed profile missing the setting, no backend and the web worker preloaded, the SVG picker opened each file three times. Timing runs from single-layer confirmation through populated artwork, clearing the loading overlay and two animation frames. The test excludes startup, initial download, file selection and tracing.

| Fixture | Time in ms | Median in ms | Result |
| --- | --- | --- | --- |
| 03-spiral-200000 | 676, 679, 657 | 676 | All 200,000 coordinates match the scaled source within 0.00000001 mm. |
| 12-spiral-250000 | 796, 863, 772 | 796 | All 250,000 coordinates match to the same tolerance. |
| 06-terrain-8190-jpeg | 2819, 2871, 2764 | 2819 | The 8190 × 5460 source produced a 3000 × 2000 PNG at 300 × 200 mm. The worker terminated after returning it. |

The JPEG output matched the experimental local build byte for byte. The historical Ghost rendition at the same dimensions differed by a mean absolute 1.23 per 8-bit RGB channel. File 13 with 250,001 commands triggered whole-file recovery without partial canvas insertion. The 16 MiB mixed atlas exceeded the 2.3.1 XML budget. The earlier [dense drawing measurements](vector-import-compatibility.md#performance-and-packaging) used 2.3.0.

In an isolated Electron 43.8.1 window, the packaged worker loaded from a file URL. It accepted files 03 and 12, declined 13, converted 06 and signalled disposal, then accepted 09 in a new worker. This test covers worker output, excluding desktop UI timing and signed installers.

### 2.3.0 verification on 2026-12-13

The [Actions build](https://github.com/flux3dp/swiftray/actions/runs/49013754656) produced the checked-in binary and loader. The same artifacts passed 28 contract tests. The offline runner exercised 114 designs, 696 project files, 1,392 SVG division checks and 1,947 playable sheets, with separate stamp and print coverage. See the [report](../analysis/wasm-template-verification.md) for test boundaries.

### Earlier 2.2.0 verification in the simon workspace on 2026-12-13

- With engraving enabled, 81 in-band Jest suites passed 757 tests and 36 snapshots. Twelve Cypress scenarios passed across runs, including five Design / Preview cases, two Assembly Lab cases, three preference cases and two SVG import cases. The last two ran against a local copy of the compiled development bundles with live reload disconnected, after the dev server timed out during concurrent rebuilds. They exercised source layers, undo and redo, playback without a machine, intentionally blank frames and local text tracing. A separate generator kit test is outside this count. The lint diagnostics matched the workspace baseline. Neither TypeScript project reported new errors in the changed preview or preprocessing files.
- The [mixed file comparison](../analysis/wasm-path-parity.md) matched 7,628 nonstationary moves including 453 scan passes across two engraving regions. The browser and desktop traces played in 875.834759 and 875.834747 seconds with the same estimator. The desktop task metadata gave 873.595520 seconds. Three independent PNG reference captures matched 518 active intervals including power values. The [shared planner comparison](../analysis/wasm-path-parity.md) measures 163 directed cutting segments per speed group plus travel. Ten of ten vector traces matched the desktop capture within tolerance. For these vector cases the same renderer produced matching durations, while native task metadata differed by up to 0.218425 s.
- The [local text contract](svg-local-text.md) covers approximate outlines, character masks and worker cleanup. [Import results](../analysis/svg-preprocessing-comparison.md) distinguish artwork from blank stamp frames.
- The packaged binary passed all 20 ABI tests. The independent native build passed 19 Google Tests. Electron 43.8.1 loaded the worker over a local file URL and produced two vector passes followed by travel home. A second drawing with a filled rectangle produced the expected 12 engraved runs. The release check accepted the packaged bundle and rejected a changed worker in a temporary copy.
- Real machine output and packaged release builds remain untested.

### Previous baseline on 2026-12-12

- The 122-file corpus produced 232 native and 12 compatibility results in 244 comparisons with zero execution errors. Nine native pairs differed by over 10% in at least one rendered part. Cold line division was 12.2 ms on the running FLUXGhost service and 46.9 ms locally. Warm color division of 1,000 paths took 132.1 and 29.8 ms respectively. These are medians of 30 local samples.
- The 39 targeted core suites passed 385 tests and nine snapshots. Four Cypress scenarios passed without retries in `apps/web/cypress/e2e/{preference/svg-preprocessing,right-panel/svg-engine-local}.spec.ts`. They covered clean and existing profiles, dismissal, Apply, Cancel, local import, named layers, undo, redo and playback without a device. Chrome checks included three layer modes, mixed artwork, exact-font outlines, PNG placement, a missing-font fallback and disabling the feature.
- `verify-worker.mjs` exercised 2, 42, 1,000 and 4,096 subpaths, repeats, distance, a rejected 4,097-subpath layer and a failed binary download. The next operation succeeded with a new worker. The Swiftray contract suite passed 13 cases against the copied assets. An isolated Electron 43.8.1 BrowserWindow loaded the file URL, split a 40 mm drawing and generated two passes.
- Remaining checks include packaged Windows and macOS builds, browsers beyond Chromium, production service-worker cache updates, distribution and licensing review, additional fonts and machine output. No machine was operated.
