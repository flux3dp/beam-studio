# Travel-only hint for short laser jobs

| Field | Value |
| --- | --- |
| Status | Implemented and verified offline |
| Author | Codex |
| Created | 2026-12-14 |
| Target product | Beam Studio desktop and web |
| Owner area | Export and Dashboard handoff |
| Related code | `packages/core/src/web/app/actions/beambox/export-funcs.ts`, `packages/core/src/web/helpers/api/svg-laser-parser.ts`, `packages/core/src/web/app/components/beambox/PathPreview/parseFcode.ts` |

## Summary

After a short full job reaches the Dashboard handoff, quietly check the generated FCode. If the output contains only travel, show a temporary tip about layer output and the work area. Sending continues with no interaction.

## Background and current state

Paths below are relative to `packages/core/src/web/`. In `helpers/api/svg-laser-parser.ts`, Ghost's `getTaskCode` returns `floor(time) + 1` for display. A zero-second result can look like a valid short cut. Swiftray returns `timeCost` in `helpers/api/swiftray-client.ts`. The Path Preview parser returns partial records after errors in `app/components/beambox/PathPreview/parseFcode.ts`. A missing laser entry in `pathLegend.ts` is inconclusive for a partial parse.

## Goals and non-goals

Give operators a useful next check for suspected empty output. Keep current estimate formatting, transfer, start and failure behaviour. No confirmation, stop, retry, new device traffic or additional conversion.

## Scenarios and acceptance criteria

1. Use Go or send from the beginning of Path Preview with an offline device double and a planar beamo, Beambox, Beambox II or HEXA RF task. Replay a travel-only FCode at 0, 1 and exactly 2 seconds. Each attempt hands off the original bytes once, retains the existing time and auto-start choice, and shows one info toast suggesting checking enabled layers and artwork placement. It disappears without input.
2. Replay a short cut and a bitmap at the same duration. Both follow the same handoff once without a hint. A travel-only output above 2 seconds also stays silent.
3. Replay missing or malformed data, unsupported or mixed commands, rotary, curve, variable text, modules, printing and Promark jobs. No new toast or error. Cancel selection or fail conversion and verify the existing cancellation or error behaviour.
4. Delay or fail the inspection read. Handoff completes independently. An aborted or superseded read cannot post a stale hint.

## Must not change

| Shared file and function | Caller — behaviour to retain |
| --- | --- |
| `app/actions/beambox/export-funcs.ts` / `uploadFcode` | `app/actions/beambox/export/GoButton/exportTask.ts` — firmware and existing checks, selection, auto-start and monitor task remain intact. |
| Same | `app/components/beambox/PathPreview/PathPreview.tsx` — full-job send observes cancellation. Remaining-path transfers stay separate. |
| `helpers/api/svg-laser-parser.ts` / `getTaskCode` | `app/actions/beambox/export-funcs.ts` / `fetchTaskCode` — preserve the first three callback arguments, retry, cancellation and displayed time for all consumers. |
| Same | `app/actions/beambox/export-funcs.ts` / `fetchBeamo24CCalibrationTaskCode` — unchanged calibration output. |
| Same | `helpers/api/beam-easy-api.ts` — unchanged conversion and time. |
| `app/lang/*.ts` and `interfaces/ILang.ts` | `app/lang/createI18n.ts` — retain all existing keys and language selection, add the same tip across 23 locales. |
| `app/actions/beambox/export-funcs.spec.ts` and `helpers/api/svg-laser-parser.spec.ts` | Jest — retain existing expectations for conversion and handoff. |

## Design

Use the current full-job handoff as the sole trigger. Fire a detached best-effort read after opening the monitor. Use the job's rotary snapshot and variable-text status. Limit inspection to legacy Beam models with v1 files and the non-modular Beambox II and HEXA RF machines with the standard v2 layout. Require a single home-based v2 preamble and epilogue, empty module transitions and universal-laser metadata for every task. Validate all design blocks and reject commands outside the known planar subset. Read the complete checksummed script with the preview binary reader using a strict allowlist of non-marking commands. Negative PWM is the layer power limit. Any positive PWM, raster, printer, rotary, unfamiliar command or invalid data makes the result inconclusive. Never render from partial evidence.

## Data contracts

Ghost supplies raw seconds alongside the existing rounded duration to the local callback. The wire protocol stays the same. Use the original Swiftray estimate directly. Require finite seconds in [0, 2], laser and flat-task metadata and complete framing. Check v1 script and metadata CRCs, or v2 FILE, CONT and POST CRCs and their frame boundaries. Use `support.short_job.travel_only` through `MessageCaller` with one stable key.

## Performance and packaging

Read only eligible blobs up to 1 MiB. Limit the script and metadata to 16 KiB each. No preview geometry, raster expansion, inspection timers, workers or per-job cache. Drop reads after 2 seconds, cancellation or a later handoff. Use the existing 7-second toast timeout. No new dependency.

## Rollout

One shared core change with the localizations and offline tests. No firmware or service rollout.

## Open decisions

1. ~~Gate delivery on travel-only output?~~ 2026-12-14 — Simon requested a hint only, with no blocking.

## Risks and follow-ups

Strict format checks deliberately miss unsupported jobs. Skip job-origin v2, nonempty module transitions, printer and IR modules and unfamiliar command families. Verify scripts and module handling before expanding support.

## Test plan

Scenarios 1–4 are covered in `export-funcs.spec.ts` with binary fixtures and a mocked Dashboard. `svg-laser-parser.spec.ts` covers the exact Ghost duration boundary. `export/shortJob.spec.ts` covers v2 machine scripts, mixed layers and a message promise that rejects or never settles. On 2026-12-14, 148 tests in 7 focused suites passed in band, including Swiftray, Beam Easy, preview decoding and estimate display. Targeted ESLint passed.

Offline comparison against `parseFcode` and `getPathLegendContent` on ten locally generated files gave these results. Each row except the second includes a Beambox v1, Beambox II v2 and HEXA RF v2 output. The extra travel-only sample is v1. No machine was connected.

| Case | Seconds | Preview laser records present | Hints per file |
| --- | ---: | --- | ---: |
| Artwork outside the work area | 0 | No | 1 |
| Travel only | 0.819 | No | 1 |
| Short vector | 0.353 | Yes | 0 |
| Two-pixel-wide bitmap | 0.429 | Yes | 0 |
