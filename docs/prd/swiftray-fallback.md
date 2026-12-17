# Retry failed Swiftray job calculations with FLUXGhost

| Field | Value |
| --- | --- |
| Status | Verified with mocked parsers and an offline FLUXGhost integration test |
| Author | Astra |
| Created | 2026-12-14 |
| Target product | Beam Studio, shared desktop and web core |
| Owner area | Job preparation and path preview |
| Related code | `packages/core/src/web/app/actions/beambox/export-funcs.ts`, `packages/core/src/web/app/actions/beambox/export-funcs-swiftray.ts`, `packages/core/src/web/helpers/api/svg-laser-parser.ts`, `packages/core/src/web/helpers/api/swiftray-client.ts`, `packages/core/src/web/app/components/beambox/PathPreview/PathPreview.tsx` |
| External repos | `fluxclient/fluxclient/hw_profile/__init__.py` (supported models), `swiftray/src/server/worker.cpp` (parser responses), `fluxghost/fluxghost/api/svgeditor_toolpath.py` (upload and conversion) |

## Summary

Recover a supported job once after a Swiftray parser failure. Recalculate locally through the existing FLUXGhost API. Preserve the user's preference and leave every device action outside the retry.

## Background and current state

In `export-funcs.ts`, `getConvertEngine` chooses a parser before calculation. In `export-funcs-swiftray.ts`, the upload and conversion callbacks show #806 before the caller can recover. Cancellation and failure can both return an empty object. A plain GCode request has a second time-estimation pass. In `PathPreview.tsx`, sending the remainder can also ask for GCode based on positions in a previously computed path.

## Goals and non-goals

Recover upload, conversion and timing failures, including rejected requests and empty task bytes. Keep a single prepared scene and one complete output. Do not retry scene preparation, settings reads, user cancellations, busy responses, saves, device operations or unsupported jobs. Do not change protocols or add automatic reporting.

## Scenarios and acceptance criteria

1. Choose Swiftray and open a beamo design. Simulate a parser upload failure, then a conversion failure in separate runs. Use Calculate Time, Path Preview, Export FCode and Start. Each run shows FLUXGhost progress, uploads the original prepared design once to FLUXGhost and finishes once. The next job still prefers Swiftray. A manually exported Bug Report ZIP shows both attempts.
2. Fail the timing pass for plain GCode. The returned GCode and time both come from FLUXGhost. Fast-gradient requests retain that mode. Start from a preview position with binary slicing unavailable. Subsequent conversions stay with the preview engine or stop.
3. Cancel during either engine, close preview, or simulate a busy response, failed thumbnail, invalid 3D payload or failed device selection. No additional attempt, save or send occurs. Existing dedicated errors remain visible. Promark, inner engraving, hull, contour and unrecognized workareas never retry.
4. Fail both engines, including a disconnect or empty task. One final #806 shows escaped details and the existing consent choice. No partial output, dashboard or file is produced. Late callbacks cannot restart the operation.

## Must not change

Paths below are relative to `packages/core/src/web/`.

- `app/actions/beambox/export-funcs.ts` → `menuActions.ts` — save one complete task under the current file name.
- `export-funcs.ts` → `menuDeviceActions.tsx` — keep prepared job selection and dashboard behavior.
- `export-funcs.ts` → `export/GoButton/exportTask.ts` — preserve warnings, device, variable text and auto-start intent.
- `export-funcs.ts` → `app/contexts/MonitorContext.tsx` — keep variable and static Promark data separate until both are available.
- `export-funcs.ts` → `app/components/beambox/SvgEditor/TimeEstimationButton.tsx` — cancellation yields no estimate.
- `export-funcs.ts` → `app/components/beambox/PathPreview/PathPreview.tsx` — preserve FCode slicing and GCode origin handling. Closing preview cancels both remaining-path and whole-job preparation, including variable text. A pending device selection cannot open the dashboard after cancellation.
- `export-funcs.ts` → `helpers/device/framing.ts` — derive area from the resulting metadata.
- `export-funcs.ts` → `app/components/dialogs/camera/ModuleCalibration.tsx` — preserve the dedicated 4C task.
- `export-funcs.ts` → `app/components/dialogs/PrintAndCut/calibration/scratchTask.ts` — generated scenes retain embedded progress and direct Ghost conversion.
- `export-funcs.ts` → `helpers/api/beam-easy-api.ts` — retain wrapped file and thumbnail format.
- `export-funcs-swiftray.ts` → `export-funcs.ts` — successful jobs use Swiftray once.
- `export-funcs-swiftray.ts` → `helpers/device/framing.ts` — hull and contour remain Swiftray-only.
- `export-funcs-swiftray.ts` → `PathPreview.tsx` — retain DPI conversion.
- `helpers/api/swiftray-client.ts` → `export-funcs-swiftray.ts` — preview may return time only, other tasks require bytes. Preview and FCode require a finite, nonnegative time, including zero. GCode and Promark framing can omit the time.
- `helpers/api/swiftray-client.ts` → `helpers/device/promark/calibration.ts` — maintain the calibration workarea and callbacks.
- `helpers/api/svg-laser-parser.ts` → `export-funcs.ts` — preserve Ghost arguments, warnings, generated scenes and calibration. Only the isolated retry has a 30-second connection deadline. Ordinary parser sessions retain their reconnect behavior.
- `helpers/api/svg-laser-parser.ts` → `export-funcs-swiftray.ts` — preserve hardware-derived config and flags.
- `helpers/api/svg-laser-parser.ts` → `helpers/api/beam-easy-api.ts` — retain session ownership and callback API.
- `helpers/api/svg-laser-parser.ts` → `app/actions/beambox/font-funcs.ts` — preserve font division and timeout.
- `helpers/api/svg-laser-parser.ts` → `app/svgedit/operations/import/importSvg/utils/uploadAndDivideSvg.ts` — preserve SVG import and close handling.
- `PathPreview.tsx` → `app/components/beambox/PathPreview/index.tsx` — keep local preview independent of both parsers.
- `app/lang/*.ts` and `interfaces/ILang.ts` → job progress — add a retry caption, keeping existing #806 and other captions.

## Design

Only a Swiftray parser operation can trigger recovery. Finish its progress and trace before transferring control. For a supported 2D model, wrap the same SVG string and thumbnail into Ghost's binary envelope. Preserve target and options, reusing resolved config when available. Use a separate parser session so cancellation, disconnect or a late event cannot affect another operation. No recursion. Route only final failure through the existing alert and consent path.

Allow 30 seconds for the retry socket to open, matching the device connection timeout in `helpers/api/control.ts`. Clear the deadline on open so long uploads and conversions can finish. On timeout or cancellation, dispose of the retry session to discard queued sends and any late handshake.

## Data contracts

The model allowlist mirrors the canonical IDs in fluxclient's FCODE_VERSION_MAP. A changed active canvas, workarea, document setting or preference disqualifies the retry. No new wire fields. Track the producing engine with each completed preview. Record the handoff and its outcome via `helpers/bug-report/trace.ts`. Do not add scene bytes, device IDs or settings to trace events.

## Performance and packaging

Only a failed supported operation incurs the second upload and a temporary Ghost session. No new dependencies.

## Rollout

Land core changes, localized progress and regression tests together.

## Open decisions

None.

## Risks and follow-ups

Path ordering may vary across engines. Keep position-dependent operations pinned. Review the allowlist when adding hardware profiles.

## Test plan

Run the export, parser, preview, Monitor, Beam Easy and Bug Report suites in band. Use mocked parser callbacks, socket failures and device selection to verify scenarios 1–4 without hardware or external submissions.

For scenario 2, omit `timeCost` or return null for preview and FCode, then repeat with zero. Only the malformed results should trigger recovery. Verify that plain and Promark GCode still accept a missing time. For scenario 3, send from zero seconds and close preview during conversion or device selection. Confirm no further attempt, selection or dashboard opens after cancellation.

For scenarios 3 and 4, keep the retry socket unopened. Cancellation must settle silently and an uninterrupted wait must produce one #806 at 30 seconds. Open the socket just before that deadline and let upload and conversion each take longer than 30 seconds. The result should still be usable.

### Offline integration check

On 2026-12-14 an instrumented local web build in Chrome selected Swiftray and injected one failing Swiftray upload on a rectangle job. The local FLUXGhost parser produced valid FCode and GCode in separate runs. Each run made one Swiftray attempt and returned a five-second estimate. No machine connection or live hardware was involved.
