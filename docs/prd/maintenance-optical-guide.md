# Illustrated maintenance and beamo II optical alignment

| Field | Value |
| --- | --- |
| Status | Implemented, supervised hardware verification pending |
| Author | Codex |
| Created | 2026-12-14 |
| Target product | Beam Studio desktop and web |
| Owner area | Machine maintenance |
| Related code | packages/core/src/web/app/components/dialogs/MaintenanceChecklist, packages/core/src/web/helpers/api/control.ts |
| External repo | flux-go, src/devices/flux/optical and src/optical-alignment/figures.ts |

## Summary and background

The catalog in `app/constants/maintenance/tasks.ts` distinguishes the monthly optical inspection from conditional alignment. Before this change the inspection only logged a result. FLUX Go already has an interactive guide with a state machine, tape diagrams and manual mark reporting.

## Goals and scenarios

Identify parts at a glance on every model, then run an inspection on a selected beamo II. Users can record an existing service by hand or follow the connected guide through the necessary adjustments. No new firmware, cloud sync or automatic camera diagnosis.

## Acceptance criteria

1. From Machine > Maintenance checklist, switch models. Every task has a matching illustration, frequency, status and action. Help is keyboard accessible. Narrow windows keep actions reachable. History, reminder preference and print remain usable.
2. Select beamo II. Only its optical inspection offers Run. An offline or model-only selection explains how to connect. Opening the guide never starts motion or marks a task complete.
3. On a connected idle machine, prepare the tape and follow the cover prompts. An explicit pulse action checks device identity, head and covers. Stop, lost connection, invalid readings, hidden app and cover interruption prevent further pulses and never award completion.
4. Report a good check or enter the mirror workflow. Compare dots, select offsets, adjust and verify, or seek help. The third mirror entrance shows plain vertical tape, including on retries and after adjustments in both apps. Keep the separate nozzle reference ring. Confirm cleanup and finish to log the inspection once on the original device.

## Must not change

- `helpers/api/control.ts` and `interfaces/IControlSocket.d.ts` — camera preview, framing, monitoring and existing commands keep their transport, queue and door semantics. The sensor getter is optional for other transports.
- `app/lang/*.ts` and `interfaces/ILang.ts` — existing captions and callers remain unchanged. Add only the maintenance action.
- `helpers/designTokens/colourLiteralAllowances.json` — the colour check still enforces UI tokens outside the guide artwork.
- FLUX Go `figures.ts` and `text.ts` — the existing screen keeps nozzle and second mirror references, target scales, commands, diagnosis and screw geometry.
- Maintenance record IDs, usage calculation, priority ordering, manual results and reminder behavior stay unchanged.

## Design and data contracts

Use catalog keys for 20 local illustrations. Match the beamo II printed manual’s front and top views, graphite housings and unbranded accessories. The unboxing and monthly optical tasks share one asset. Carry the selected machine identity into a separate guide dialog. Reuse the FLUX Go stage definitions, reducer, diagram geometry and bilingual copy. Use the existing FLUXGhost play get command for idle cover readings. Submit each complete run as a single queued task on a pinned socket. Check covers again in raw mode. Stop polling during motion, never retry motion or pulse commands and always attempt cleanup. Keep resumable guide progress local per machine for 24 hours. Never restore live sensor or firing state.

## Packaging and rollout

Ship the illustrations under core-img and load the guide on demand. Verify the local changes before release. No database migration.

## Open decisions, risks and follow-ups

1. Confirm the inherited pulse positions, movement and hand-reported dot directions on a supervised beamo II before release. Simulation cannot validate these.
2. The guide follows FLUX Go's English and Traditional Chinese copy. Other languages fall back to English.

## Verification

- All nine maintenance catalogs were checked for artwork, task mapping and model gating. The maintenance suites passed 206 tests, including seven simulated alignment scenarios, sensor parsing, device loss and cleanup. The FLUX Go optical suites passed 48 tests.
- Reviewed the checklist, guide, plain third-mirror entrance tape, and mark selection in a simulated browser session, including a 390 px wide viewport.
- Project lint passed. The Beam Studio application type-check output matched the previous baseline. The separate colour inventory test still flags other components.
- Physical verification is still open. No commands were sent to hardware during these tests.
