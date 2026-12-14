# Desktop service interruptions

| Field | Value |
| --- | --- |
| Status | Implemented and verified with mocked processes and sockets |
| Author | Codex |
| Created | 2026-12-14 |
| Target product | Beam Studio desktop |
| Owner area | Desktop services and connection feedback |
| Related code | `apps/app/src/node/backend-manager.ts`, `apps/app/src/node/electron-main.ts`, `apps/app/src/init-backend-events.ts`, `packages/core/src/web/helpers/websocket.ts`, `packages/core/src/web/helpers/api/swiftray-client.ts` |

## Summary

Identify FLUXGhost in #802 and Swiftray in its reconnect hints. Separate an interrupted session from a service that has yet to start. Offer a next step based only on a known failure.

## Background & current state

The desktop manager retries FLUXGhost and counts exits before readiness in `apps/app/src/node/backend-manager.ts`. Its boolean failure reaches the renderer through `apps/app/src/node/electron-main.ts` and `apps/app/src/init-backend-events.ts`. The #802 popup in `packages/core/src/web/helpers/websocket.ts` and Swiftray messages in `packages/core/src/web/helpers/api/swiftray-client.ts` use generic wording. `packages/core/src/web/app/contexts/MonitorContext.tsx` also suggests resending after reconnection.

## Goals & non-goals

Show the affected service, phase and relevant recovery advice. Avoid diagnosing antivirus, hardware or machine network faults. Do not add uploads, retries, new machine commands or automatic job submission.

## Scenarios

A slow launch, a failed launch, a dropped service during operation and a custom service endpoint each need different feedback.

## Acceptance criteria

1. Open desktop with either service slow. Wait through multiple retries. No startup failure appears for a live process that has yet to become ready. An explicit Swiftray operation while waiting may report that it is still connecting.
2. Simulate a missing required file, access denied, three consecutive exits before readiness, or another spawn failure for each service. The matching service alone gives reinstall, permissions, support or general restart advice. A single early exit waits quietly. Only FLUXGhost uses #802.
3. Drop each service after connecting. See a named interruption and reconnect hint. Restore it and verify its hint clears independently. Check the job state before resubmitting. No job sent before disconnection is replayed. If Swiftray reconnects but Promark does not confirm, keep machine status explicitly unconfirmed. A late Promark result cannot announce recovery of a closed connection.
4. Repeat with a custom Swiftray endpoint or a web build. A local process error must never be attributed to the remote endpoint.

## Must not change

- `apps/app/src/node/backend-manager.ts` — Electron main retains launch order, ownership checks, retry intervals, readiness, cleanup and availability checks.
- `apps/app/src/node/electron-main.ts` — tab views keep receiving the current backend port, log reference, device map and alive flag.
- `apps/app/src/init-backend-events.ts` — desktop entry in `apps/app/src/main.ts` keeps its initial status and language requests.
- `packages/core/src/web/app/constants/ipcEvents.ts` — IPC consumers keep all existing event names and signatures.
- `packages/core/src/web/helpers/websocket.ts` — API clients keep their queue, close, callback and reconnect behavior. Desktop startup retains version-based thresholds and one consent flow per #802 episode.
- `packages/core/src/web/helpers/api/swiftray-client.ts` — device clients keep action payloads and pending-request rejection. Framing, Promark dialogs, contour detection and monitor keep disconnect events. The monitor receives the Promark selection outcome.
- `packages/core/src/web/app/contexts/MonitorContext.tsx` — Promark monitor keeps cancel, confirm, close and report state behavior.
- `packages/core/src/web/app/lang/*.ts` and `packages/core/src/web/interfaces/ILang.ts` — existing translation callers retain their keys across all 23 locales.

## Design

Use FLUXGhost ready and stopped events and the existing socket retry checks. Show a lightweight hint for a single runtime interruption. Reserve the consent popup for existing failure thresholds. Swiftray provides its own readiness via the local socket. Read its last known startup failure on unsuccessful connections, reset on a successful local connection, and keep retry messaging keyed by service.

## Data contracts

The main process classifies spawn error codes ENOENT, EACCES and EPERM and counts exits until readiness. FLUXGhost attaches an optional `reason` to the existing status. On unsuccessful local Swiftray retries, the renderer asks for `get-swiftray-failure` and signals `swiftray-ready` on open. The only reason codes are `missing`, `permission`, `repeated` and `unknown`. No exception text, path, stderr or command line is forwarded. Existing log access and report consent remain unchanged.

## Performance and packaging

No new timer, dependency or service probe. Reuse existing retry intervals.

## Rollout

One desktop and shared core PR with translations and hardware-free tests.

## Open decisions

None.

## Risks and follow-ups

Some failures provide no actionable OS code. Keep the cause unspecified. Successful service reconnection does not establish the state of a job or a machine connection.

## Test plan

Use mocked child processes and timers for scenarios 1 and 2. Exercise mocked browser sockets, message keys, consent calls and send counts for scenarios 1–4. Verify languages and type-check the affected packages.

The focused suite passed 102 tests across `backend-manager.spec.ts`, `serviceNotice.spec.ts`, `websocket.spec.ts`, `swiftray-client.spec.ts` and `MonitorContext.spec.tsx`. All 23 locales have the eight service messages with matching placeholders. A packaged desktop or hardware run remains outside this mocked verification.
