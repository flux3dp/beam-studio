# Dashboard upload and start failures (#830)

| Field | Value |
| --- | --- |
| Status | Implemented and tested offline |
| Author | Codex |
| Created | 2026-12-14 |
| Target product | Beam Studio Desktop and Web |
| Owner area | Dashboard, preview job launch |
| Related code | `packages/core/src/web/helpers/device-master.ts`, `packages/core/src/web/app/contexts/MonitorContext.tsx`, `packages/core/src/web/helpers/api/control.ts` |

## Summary

Tell the operator what was confirmed when launching a preview job fails. Retain #830 and the existing machine detail.

## Background and current state

Paths below are relative to `packages/core/src/web`. The guarded `DeviceMaster.go` in `helpers/device-master.ts` queues upload and start together. In `helpers/api/control.ts`, `prepareUpload` reports progress before receiving an OK. A start timeout is itself an error. In `app/contexts/MonitorContext.tsx`, `startRun` previously used the same #830 message for all these failures.

## Goals and non-goals

Differentiate unconfirmed upload, explicit start refusal and uncertain start. Keep the existing alert, diagnostics and history. No protocol, recovery, retry or connection changes.

## Scenarios and acceptance criteria

In Dashboard, open a canvas preview with an idle simulated machine and press Start once. Inspect the error, progress and command log.

1. Report 100% progress then reject upload with DISCONNECTED. Show #830 with receipt unconfirmed and start unsent. Show DISCONNECTED. One upload, zero starts.
2. Confirm upload then answer start with an ALARM error. Show #830 with upload complete, start refused and the original detail. One upload, one start.
3. Confirm upload then lose the start reply. For timeout, fatal disconnect or an unrecognized failure, show #830 with start uncertain. Warn that the job may be running and to check before sending again. One upload, one start.

Clear upload progress in each case. Keep generic #830 for failures outside those actions, including cancellation before start. Successful sends still start and record once.

## Must not change

`helpers/device-master.ts` (`go` callers)

- `MonitorContext.startRun` — retain the launch guard, one queue entry, lens checks, progress and original thrown error.
- `helpers/job-history/resend.ts` — retain its own history and error handling.
- `helpers/api/beam-easy-api.ts` — retain API responses.
- `app/components/dialogs/promark/DevControlBlock.tsx` — retain development controls.
- `runBeamboxCameraTest` — retain the calibration upload and start.
- `doDiodeCalibrationCut` — retain the calibration upload and start.
- `doCalibration` — retain task time and lens handling.
- `adjustZAxis` — retain the original command sequence.
- `adjustAAxis` — retain the original command sequence.

`app/contexts/MonitorContext.tsx` (`startRun`)

- `onPlay` — keep lock, auto-start, restart, resume, machine-file flow and original dispatch outcomes. No success events or variable text advancement on failure. Keep error-report consent.

`app/lang/*.ts` and `interfaces/ILang.ts`

- Existing language consumers — additive receipt keys only. Preserve generic #830 elsewhere.

## Design and data contracts

An optional per-launch observer in the guarded queue reports a failure category to Dashboard. The original exception goes to history. The [support error heading](support-error-headings.md) shows #830. Machine codes go to the separate plain text detail field, which preserves underscores, permits copying and escapes markup through React. Use only a rejected upload, a structured start refusal from FLUXGhost or a refused Swiftray lens start, or a start error of uncertain outcome. An unknown or malformed error remains uncertain. Keep single-string diagnostics such as TIMEOUT intact in the report code. Never infer acceptance from progress or a later status poll.

## Rollout

One shared-core change with 23 locales and offline tests.

## Open decisions

None.

## Risks and follow-ups

A transport that leaves a promise pending cannot produce a new error message. Existing lower-level transport behavior, including Swiftray's upload fallback in `helpers/api/swiftray-client.ts`, is outside this text change.

## Test plan

Exercise cases 1–3 through guarded preview sends with a simulated control. Check error code and details, progress cleanup, dispatch outcome and operation counts. Run the existing MonitorContext and DeviceMaster suites for cancellation, lens, success and non-preview paths. On 2026-12-14 all 254 tests passed across those suites, formatErrorDetail, capture, resend and beam-easy-api.
