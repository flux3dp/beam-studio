# Path inspection and job output

| Field | Value |
| --- | --- |
| Status | Implemented locally on simon-third-batch. Verified in Chrome with simulated storage on 2026-12-16 |
| Author | Codex for Simon |
| Created | 2026-12-16 |
| Target product | Beam Studio Web and Electron |
| Owner area | Preview, job preparation and device selection |
| Related code | `packages/core/src/web/app/components/beambox/{PathPreview,TopBar}`, `packages/core/src/web/helpers/device/get-device.ts` |
| Companion PRD | [Design and Preview](design-preview.md) |

## Summary
Keep a completed path inspection available across preview tabs. Distinguish starting a job, storing a file on a machine and saving a local file.

## Background and current state
`PathPreview/index.tsx` unmounts playback on tab switches. `PathPreview/PathPreview.tsx` initially seeks to the end and `sendState.ts` previously disabled that position. `TopBar/SelectMachineButton.tsx` only presented the menu while drawing.

## Goals and non-goals
Avoid repeated work on the same document. Use the editor's normal job preparation and confirmation process. Never use simulation records as a machine file. No automatic machine starts. Preserve machine-specific formats and workflow restrictions.

## Scenarios and acceptance criteria
1. Enter Paths, scrub to a position, change speed, switch to 3D or Assembly and return. Show the completed path without a second conversion. Keep playback paused. Clear stale results on Design, different artwork or changed machine inputs. Interrupted and failed work can be retried.
2. At the initial 100% choose Start entire job. The job goes through the regular Start workflow. Pause at an interior point. The primary label shows its percentage and prepares only the remainder. At zero, label the control Start from 0% and use the full-job route. A moving playhead or an empty job cannot dispatch. Play up to 100× without overshooting.
3. Upload to machine and Export FLUX task (.fc) default to the complete job regardless of a paused position. Each disclosure offers the remainder with its time when one exists. Saving a prepared file uses no device selector. Upload stores a named file without running it. Avoid accidental replacement and refuse stale connections.
4. Open the same machine menu from Design and Preview. Cancelling it preserves playback. A switch must not reuse another machine's prepared task.

## Must not change
- `TopBar/SelectMachineButton.tsx` — retain live status, Dashboard, checklists, auto photo, camera mode and the direct offline picker. Escape dismisses the dropdown before leaving Preview.
- `helpers/device/get-device.ts` — camera, job and maintenance callers retain connection and rollback checks. In Preview an explicit pick publishes a new target only on success. Dismissal, cancellation and a failed connection preserve playback.
- `helpers/device/fit-device-workarea-alert.ts` — camera callers keep their resize flow. In the explicit picker, only accepting a new work area exits Preview before document edits.
- `app/pages/InitializeMachine/EditorSetup/commitEditorMachine.ts` — Add Machine preserves the document, backend rollback and connection checks. Like the picker, it respects the job lock and uses `helpers/device/previewSelection.ts` to refresh Paths once after a confirmed switch.
- `PathPreview/index.tsx` — 3D, assembly, canvas switching and preview cancellation retain the existing scene lock.
- `PathPreview/PathPreview.tsx` — remaining task slicing, thumbnail, calibration, GCode fallback, job history and timeline controls preserve the selected source.
- `app/lang/*.ts`, `interfaces/ILang.ts` — keep the existing locale and other commands intact.
- `actions/beambox/export/GoButton/{handleExportClick,exportTask}.ts` — toolbar, F2 and Promark preserve the same preflight and upload. Preview can provide a cancellation signal that stops a pending handoff.
- `actions/beambox/export/GoButton/checkExportBlockers.ts` — all machine destinations enforce the same firmware and work area restrictions. Document Settings exits Preview only after a positive choice.
- `actions/beambox/export/generate-thumbnail.ts` — preview, file export and job start keep the same crop, scale, PNG dimensions, alpha and URL handling when using a readback-optimized canvas. Inner engraving still uses its own renderer.
- File export and device upload must not execute a job or bypass the existing Start checks.

## Design and data contracts
A single preview session owns a bounded successful result. Treat display records separately from executable FCode. Send an explicit destination and scope with the paused position, independent of playback speed. Use the existing dashboard for Start, machine file storage for Upload, and the file dialog for Export.

## Simple vector display

An isolated native parser and local Chrome profile on 2026-12-16 showed 1,204 ms in the second WebGL context acquisition on the first switch from 3D to a four-edge job. Conversion itself took 23 ms. In tabbed preview decide the renderer after parsing. Use Canvas 2D for short, untagged flat vector records. Preserve the WebGL path for raster, rotary offsets, print, long arrays, unsupported tags and the standalone engraving player. Draw the same machine-space segments, bed, head, inversion and travel from the same parsed job. No SVG approximation, alternate job or change to time slicing. When available, an offscreen 2D surface encodes the preview PNG asynchronously. Regular monitor thumbnails keep the original HTML canvas. The encoded thumbnail can change without changing the motion data.

Verify both the real isolated Swiftray path and offline local playback, including switching back from 3D, zooming, inversion and scrubbed position. Check unexpected records use WebGL and that display-only changes cannot change output bytes.

## Performance and rollout
Ship cache, controls, picker and tests together. Discard the session on editor return. No document migration.

## Open decisions
1. Whether to retain multiple canvas snapshots in a future version after profiling memory.

## Risks and follow-ups
Data changed by machine selection, edits and failed tasks must invalidate reuse. Device storage may be unavailable. Keep whole-file actions separate from partial-file actions.

## Test plan
Cover 1–4 with in-band Jest, local web playback, simulated task data and mocked storage. Do not send real jobs.

Scenarios 1–3, 2026-12-16. Chrome at 1340 px in Traditional Chinese and 1024 px in English used one synthetic FCode conversion for Paths → 3D → Paths. The timeline returned to 0:25 at 100× and a new session made a second conversion. Both full and partial downloads were byte-identical to their respective simulated machine uploads. The English run exercised a duplicate filename and stored Untitled-2.fc. A third run at 1280 px exercised both Start buttons with mocked handoffs. Full Start supplied auto-start false and the middle position supplied 34.85 s of a 60 s job with the remaining-path marker. No physical machine was connected.

Scenario 4, 2026-12-16. All 97 tests across `SelectMachineButton`, `get-device` and `commitEditorMachine` passed in band, with four snapshots. An isolated Chrome session using simulated discovery, connection results and FCode verified identical menus, ArrowDown and Escape, picker dismissal, busy handling, a cancelled connection, one new conversion for a successful switch and return to Design on a confirmed work area change.

### Vector timing validation

2026-12-16, Chrome 1280 × 880 with SwiftShader. A local native Swiftray parser processed a 44 × 58 mm four-edge job with simulated device discovery and no machine. Timed from clicking Paths 350 ms after entering 3D. Every run returned to Design to invalidate the cache. To isolate rendering costs, interleave the original eager WebGL and HTML thumbnail route with the new route in the same build. Each variant ran five times. Median preparation UI 380 → 16 ms, legend 558 → 252 ms, and two requestAnimationFrame callbacks after the legend 609 → 352 ms. The last metric approximates a displayed frame, not physical presentation. Conversion 7 → 7 ms. The 527-byte CONT section of all ten FCx0003 jobs had the same SHA-256 digest `9b04fd9251acec5c25d81b3dfca8a54fc6ff5b01ebc2bc4db7c437602c53f498`. Full file sizes differed due to the PNG.

In Chrome, verified the local simulation and real parser flows with pan, zoom, inversion and scrubbing. The green head and scrubbed timeline survived switching to 3D and back. Pixel occupancy matched after restoration and the worker parsed once per session. Paint the first vector frame synchronously to avoid an unpainted dark surface while a 3D frame is pending.
