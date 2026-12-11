# File notes in Document Settings

| Field | Value |
| --- | --- |
| Status | Implemented on simon-doc-notes. Browser and Electron acceptance checks pending. |
| Author | Beam Studio product engineering |
| Created | 2026-12-12 |
| Target product | Beam Studio desktop and web |
| Owner area | Document Settings and scene persistence |
| Related code | `packages/core/src/web/app/components/dialogs/DocumentSettings/`, `packages/core/src/web/app/svgedit/svgcanvas.ts`, `packages/core/src/web/helpers/file/export/`, `packages/core/public/js/lib/svgeditor/sanitize.js` |

## Summary

A maker can keep setup instructions, material observations and reference photos with an editable design. Document Settings presents the machine controls and a formatted notebook side by side. Each file has one notebook across all its canvases.

## Background & current state

Paths below are relative to `packages/core/src/web/` unless otherwise stated. Line references describe the implementation before this change.

- `app/actions/dialog-caller.tsx:462` opens the same dialog from the top bar, menu, mobile canvas tab and work-area warning. `app/components/dialogs/DocumentSettings/index.tsx:754–850` owns its confirmation sequence, scrollable body and 440 px width.
- The draft settings start at `DocumentSettings/index.tsx:163`. Its save routine at line 484 checks destructive mode changes, updates document state, writes layer DPI and the default for new layers, changes the work area and emits the saved event. `app/stores/documentStore.ts:22` and `app/stores/globalPreferenceStore.ts:18` read machine preferences. File notes belong to the individual scene.
- `app/svgedit/svgcanvas.ts:1374–1400` adds the work area and related settings to the SVG. `app/svgedit/canvases/registry.ts:17` defines a direct-child metadata precedent. `packages/core/public/js/lib/svgeditor/sanitize.js:400` already permits metadata and class.
- `helpers/beam-file-helper.ts:230` encodes the SVG as UTF-8 in block 1. `helpers/file/export/utils/beam.ts:97` serves file saves, cloud (`handlers/cloud.ts:54`), web checkpoints (`helpers/browserCopies/draftWriter.ts:113`) and desktop backups (`helpers/auto-save-helper.ts:157`). BVG Save and Export write scene text (`helpers/file/export/handlers/save.ts:203`, `export.ts:51`).
- Both project formats reach `app/svgedit/operations/import/importBvg.ts:71` and `setSvgContent.ts:151–168`, which prepares and adopts the replacement root. New File also reuses a root via `svgcanvas.ts:162`.
- Job conversion requests a canvas at `app/actions/beambox/export-funcs.ts:129` and `export-funcs-swiftray.ts:80`. SVG and bitmap exports do likewise at `helpers/file/export/handlers/export.ts:92,131`. Some views, including passthrough reference images, clone the live SVG directly.

## Goals & non-goals

Offer a keyboard-accessible, offline editor and portable, size-bounded pictures. Preserve the machine settings workflow. Collaboration, tables, task checkboxes, inline code, nested lists, HTML import and network-hosted images are outside this release.

## Scenarios

- A maker records which face of a material goes up and attaches a photo of the jig. A colleague opens the project on a second computer.
- An operator edits a note while changing machine models. They reconsider after seeing the work-area review and return to the dialog with the draft intact.
- After a browser restart, a maker recovers the project, reads the notes and exports just the artwork for a supplier.

## Acceptance criteria

| Scenario | How to verify | Expected result |
| --- | --- | --- |
| 1. Configure a file | Open Document Settings at 1024 px, then at 375 px. Change machine and resolution. Repeat from the work-area warning. | Settings and Notes share a header and footer. The phone layout reads settings first. All available fields, conditional subdialogs, DPI review and initial machine focus work. Save and Cancel remain reachable. |
| 2. Write and revise | Type two paragraphs. Select text, apply heading, bold, italic, bullet and numbered list styles. Use Cmd/Ctrl+B, I and K. Insert a link with a selected label or an empty selection. Tab through controls. | Content looks formatted as it is edited. Formatting survives closing, saving and reopening. The empty editor has a prompt. Unsafe URLs cannot become clickable links. |
| 3. Attach photos | Insert a landscape photo using the picker, paste a portrait screenshot, and drop a transparent image. Try a tiny image, corrupt file, or enough images to exceed the cap. | Aspect ratio is preserved within 640 × 360 or 360 × 640, small images retain their size, and alpha survives. An error explains a rejected insertion. Earlier insertions survive. Removing the last reference releases its file space. |
| 4. Commit a draft | Edit notes, cancel a settings review, then cancel the dialog. Repeat and Save. Clear the notes and Save again. Open a second tab and create a new document. | A cancelled review retains the draft. Closing discards it. A changed, accepted note marks just its file dirty and schedules normal recovery. Clearing the note removes its metadata. New files and other tabs have independent notes. |
| 5. Transport | Save As .beam, export .bvg, reopen each and compare notes and photos. Save to cloud, restore a web draft and a desktop backup. Open the project on an earlier release. | Supported versions restore the same note in each route. Older readers can open the artwork and ignore the optional metadata. Files that never had notes keep their existing byte representation. |
| 6. Output and untrusted input | Put a distinctive marker and image in Notes. Export SVG, PNG and JPG and inspect converter input for a job on each canvas. Open a note containing literal HTML and external image syntax. | Only editable project files carry the note. Exported artwork and converter input contain neither marker nor image. Markup displays as text, and opening the note makes no remote image requests. |

## Must not change

| Shared surface | Caller | Behaviour to preserve |
| --- | --- | --- |
| DocumentSettings and its stylesheet | TopBar/DocumentButton | Same title, conditional settings, field IDs, Save and Cancel. |
| DocumentSettings | menuActions.DOCUMENT_SETTING | Open the same settings dialog. |
| DocumentSettings | mobile/CanvasTabBar | Reach every field and the footer by touch or keyboard. |
| DocumentSettings | showUnavailableWorkareaAlert | Focus the machine field after opening. |
| DocumentSettings.handleSave | Modal Save button | Keep confirmation order, mode changes, documentStore updates, per-layer DPI, preference writes, device-specific side effects and the saved event. |
| svgcanvas.prepareSvg, sanitize.js | operations/import/setSvgContent | Sanitize the scene before adoption. Root-replacement undo restores the corresponding document. |
| svgcanvas.prepareSvg, sanitize.js | operations/import/importSvgString | Import artwork and leave the receiving document’s notes alone. |
| svgcanvas.prepareSvg, sanitize.js | operations/import/importStl/importSvgFile | Preserve SVG projection geometry and path conversion. |
| svgcanvas.clearSvgContentElement | Canvas initialization | First document opens empty. |
| svgcanvas.clearSvgContentElement | svgCanvas.clear | Reusing the root clears the prior file’s notes. |
| svgcanvas.getSvgString and ISVGCanvas | helpers/file/export/utils/beam.generateBeamBuffer | Keep the binary block table and optional thumbnail. Include notes in the existing scene block. |
| svgcanvas.getSvgString | handlers/save.saveFile | Saving an existing BVG retains notes, restores variable text and clears the dirty state on success. |
| svgcanvas.getSvgString | handlers/export.exportAsBVG | Export an editable copy and preserve the current file binding and dirty state. |
| svgcanvas.getSvgString | handlers/export.exportAsSVG | Keep the active canvas, units, text conversion and clip paths. |
| svgcanvas.getSvgString | handlers/export.exportAsImage | Render the active artwork for both PNG and JPG. |
| svgcanvas.getSvgString | export-funcs | Send existing artwork and settings to FLUXGhost. Error-report scenes also omit notes. |
| svgcanvas.getSvgString | export-funcs-swiftray | Send the same artwork scope to Swiftray. |
| utils/beam.generateBeamBuffer | handlers/save | Keep local Save, Save As and browser downloads on the existing project format. |
| utils/beam.generateBeamBuffer | handlers/cloud | Upload the project with the existing cloud file identity. |
| utils/beam.generateBeamBuffer | browserCopies/draftWriter | Checkpoint the latest revision with the thumbnail omitted. |
| utils/beam.generateBeamBuffer | browserCopies/localFiles | Keep an opened BVG as an editable browser copy. |
| utils/beam.generateBeamBuffer | auto-save-helper | Retain timer, names, retention and recovery behaviour for disk backups. |
| ILang and the 23 app/lang dictionaries | useI18n | Retain the existing keys and supply the new section, toolbar, editor and error strings in each locale. |
| Existing regression specs | DocumentSettings snapshots, beam-file-helper.spec and handlers/export.spec | Preserve assertions about the old settings, block reader and export-copy semantics. Extend coverage for notes. |

## Design

Use a 960 px dialog, a 24 px gutter and approximately equal columns with a little more space for the existing controls. Align the settings and Notes headings. Group machine and work-area fields, engraving controls and the existing conditional sections. Place a wrapping toolbar against the top of a white writing surface. On windows below 840 px stack the two sections in reading and keyboard order. The existing modal body scrolls and the common footer stays reachable.

The editor uses an uncontrolled contenteditable surface. Native text editing retains the caret during IME composition. Toolbar actions use the current selection. Insert Link opens an inline URL field. The picker, paste and drop share an image importer. Pasted text uses the plain-text clipboard representation. Other pasted markup receives no DOM privileges.

Drafts live only in the dialog. Save commits a changed note after all existing reviews and successful settings writes. Cancel and a rejected mode switch leave the file untouched. A mode switch starts a new file: only notes explicitly edited in that dialog apply to the new file. Native undo applies within the open editor. Accepted notes behave like document settings and do not add a canvas undo command. A notes-only change uses the ordinary unsaved indicator and autosave signal while retaining machine time estimates.

## Data contracts

Choose a direct SVG child `<metadata class="beam-notes">`. Inside it, `<file-notes xmlns="urn:flux:beam:notes">` holds JSON text with `version: 1`, `markdown`, and `images` (an object mapping local IDs to JPEG or PNG base64 data URIs). Markdown references an attachment as `![alt](notes:id)`. Keep only referenced attachments when committing. A distinct attachment table gives the editor small Markdown strings and permits reusing a picture. Embedding data URIs in Markdown would make ordinary parsing, copying and text limits depend on photo size. A new binary .beam block would avoid base64 overhead but would require a second BVG representation, duplicate reader and writer coverage, and compatibility handling for older block readers.

On disk the metadata travels in the same SVG in both formats. The current sanitizer flattens the private payload to inert text. Earlier sanitizers discard text inside the unrecognized child, so an older client can export the artwork without forwarding private notes. Re-saving from such a client drops the notes. On import detach the metadata before adopting the scene, retaining the payload against its root in a WeakMap. This also covers root replacement and undo, and keeps artwork clones free of notes. Only project writers request reinsertion of escaped metadata into the serialized SVG. An empty note adds zero bytes. Validate version, shape, byte budget, local IDs and raster URL types before presenting any attachment. Ignore malformed content and unsupported versions in the editor.

Canonical Markdown supports paragraphs separated by blank lines, soft line breaks, level-two headings, bold (`**text**`), italic (`_text_`), flat ordered and unordered lists, inline links and inline images. Backslash escapes literal punctuation. Normalize equivalent browser markup to this subset on edit. Render text with DOM text nodes and allowlisted elements. Link destinations require http, https or mailto. Image sources resolve exclusively inside the document's attachment table.

## Performance and packaging

No new runtime packages or network services. Respect EXIF orientation through the browser image decoder. Fit the short side to 360 px and the long side to 640 px, preserving aspect ratio. Accept JPEG, PNG, WebP and GIF input. Capture a single frame and use JPEG for opaque pixels or PNG for alpha. Cap encoded image bytes at 512 KiB each and 2 MiB total before base64. Cap Markdown at 65,536 UTF-16 code units. Reduce dimensions further if a transparent PNG exceeds its byte budget. Reject an insertion that would exceed the total, and keep the draft editable. At the 2 MiB attachment limit, base64 adds about 683 KiB to the SVG. Work on one image at a time.

## Rollout

Ship the layout, all locale strings, codec, persistence and tests in one change. Exercise the verification matrix on web and Electron before release. The feature is local to Beam Studio.

## Open decisions

1. Should more block styles be exposed? Ship one heading level and flat lists. Revisit if real handoff notes need more hierarchy.
2. Should transparency use WebP? Ship PNG for lossless screenshots and wide decoder compatibility. Reassess using real project sizes.
3. Should committed notes participate in canvas undo? Ship dialog-local undo and explicit Save/Cancel. Revisit together with other document settings.

## Risks and follow-ups

Contenteditable produces different DOM on WebKit and Chromium. Exercise selection after toolbar focus changes, Enter in lists, IME and undo. Browser clipboard and drop formats vary. Verify photographed, transparent and malformed inputs on both platforms. Check wrapping with long translated labels at the minimum desktop width.

## Test plan

1. Run the existing Document Settings suite, review its updated snapshot and exercise focus, save confirmation and cancel coverage (scenarios 1 and 4).
2. Round-trip the supported Markdown through real DOM nodes, including combined formatting, escapes, safe URLs, rejected URLs and inert raw markup (2 and 6).
3. Test scaling in both orientations and size boundaries, then exercise import and budget failures (3).
4. Serialize project metadata, run the production SVG sanitizer, reload and compare. Assert ordinary serialization and immutable artwork clones omit notes, including on a single canvas. Compare the no-notes output byte for byte (5 and 6).
5. Run nearby save, export, browser-copy and autosave specs. The integrator checks the live browser/Electron matrix from the acceptance table, including a historical build (1–6).

### Verification on this branch

All 366 tests across the 38 relevant core suites passed in band, including 10 snapshots. Six Document Settings snapshots were updated and reviewed. The tests cover binary and XML round-trips, the production sanitizer, empty-file byte equality, scoped output, image fitting and byte budgets, all three insertion routes, formatting shortcuts and dialog commit/cancel. A separate check against the sanitizer from the starting revision (`0f3bdc8fb`) retained the artwork and removed the note text and attachment bytes.

ESLint reported zero errors. The repository excludes the legacy sanitizer from lint. Its syntax check passed, and both changed SCSS modules compiled. The core TypeScript check reported the same 1,123 diagnostics as the starting revision.

Live browser and Electron checks remain for layout, IME and native undo, cloud reopening, recovery on both platforms, and opening a project in a historical application build.
