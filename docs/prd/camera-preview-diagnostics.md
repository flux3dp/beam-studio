# Camera preview diagnostics

| | |
|---|---|
| Status | Implemented, hardware validation pending |
| Author | Astra |
| Created | 2026-12-14 |
| Target product | Beam Studio desktop and web |
| Owner area | Camera preview |
| Related code | packages/core/src/web/helpers/api/camera.ts, helpers/device-master.ts, app/actions/beambox/preview-mode-controller.ts, app/actions/camera/preview-helper/, helpers/error-report/ |
| External repos | ador-panel (src/lib/beamos/{robot,BeamOSCamera}.ts, README.md), fluxghost (docs/api/camera.md, fluxghost/api/discover.py). Reference only. |

## Summary

Give a preview failure one cause, the number of completed captures and a local way to compare what the machine can deliver. Leave a failed check inconclusive. Let users dismiss immediately.

## Background and current state

`Camera.sendOneShot` catches even the invalid-frame retry limit and rewraps it with the closed-socket message. `DeviceMaster.takeOnePicture` reconnects and may lose the original error. `BasePreviewManager.previewRegionFromPoints` clears its count on exit. `handlePreviewSetupError` separates missing calibration from #803. `preview-mode-controller.onPreviewFail` sends the message into the common alert. The panel is itself a client. Its README documents LAN targeting. Its unencrypted camera service uses a different path from FLUXGhost.

## Goals and non-goals

Identify the stage of failure and suggest a next step. No hardware verdict, user tracking, additional automatic capture, movement, lighting, exposure changes, image upload, credential forwarding or firmware changes.

## Scenarios and acceptance criteria

1. Start Camera Preview with a failing camera connection. #803 retains a technical disclosure and a comparison prompt on supported machines. Missing calibration still offers import and calibration. Promark and unknown models have no machine-panel test.
2. Drag a region for four photos. Drop the socket on the third. Expect #844 alone and 2/4, including reconnects earlier in the region. Exhaust invalid-image retries on the first instead. Expect #845 alone and 0/4. A timeout reads as a timeout. A new region starts at zero. Stop or end during a failed shot leaves no failure alert.
3. From a supported LAN alert, click the single-frame test. One camera request is allowed on the same idle machine. Success indicates only that a frame decoded. Busy, switched, unavailable, protected, expired, denied and malformed responses cannot imply hardware damage. Close or cancel disposes of the request. USB, HTTPS and unsupported transport keep manual comparison only.
4. Select image visible, no image or unchecked. Verify connection, machine and manual-check steps respectively. Dismiss without consenting and verify no report under Ask. Opt in and verify only classification, counters and choices are added. Never and upload throttling still win.

## Must not change

Paths below are relative to packages/core/src/web.

- helpers/api/camera.ts — dashboard and calibration callers retain frame shape, queue, low-resolution, pose and stream behavior.
- helpers/device-master.ts — check-camera, autoFullAreaPreview, useCamera, AdorCalibration, ModuleCalibration and autoLocateMarks keep their existing shot and reconnect behavior.
- app/actions/camera/preview-helper/BasePreviewManager.tsx — BeamPreviewManager and RegionPreviewMixin retain snake order, stop-after-photo, focus and cable warning.
- app/actions/camera/preview-helper/{Ador,Beam,Beamo2,Bb2Hx2}PreviewManager.ts — manual setup keeps its retry policy. Silent background capture stays silent.
- app/actions/camera/preview-helper/handlePreviewSetupError.tsx — previewMode, all managers and Promark keep non-camera setup and calibration paths.
- app/actions/beambox/preview-mode-controller.ts — canvas, region and live callers retain cleanup and callbacks. Other errors retain the existing reporting path.
- app/components/dialogs/Alert.tsx and interfaces/IAlert.d.ts — an optional checkbox placement puts camera consent after comparison and details. Other alerts keep the original reading order.
- helpers/error-report/index.ts and consent.tsx — existing non-camera callers retain timing, consent, rate limits, scrubbed logs and scene handling. No extra multipart field.

## Design

Use the standard responsive error alert. Use [support error headings](support-error-headings.md) for numbered failures. Show the capture count and a user-requested test on eligible machines. Offer manual comparison directly, expand it after an inconclusive test, and show it immediately when it is the only option. Keep three radio answers, contextual guidance and collapsed technical details including retries and reconnects. Keep the panel answer independent of the test. Gate the test on current discovery identity and idle state, control and preview ownership, background activity and a private IPv4 LAN address. Never select, kick or take over a device for the test.

## Data contracts

Setup retains the first connection error across retries. A failed full-area setup releases only its own camera. A replacement session must never receive the previous session's camera settings or retry. A pending control command blocks the panel request even if raw mode has already cleared.

Use a typed capture error, preserving the first cause through reconnection. Stage, reason, photo counts and reconnect attempts travel with the error. Add only fixed enum values and counts to the consented text report. The panel client sends [3, 0, 102] once to ws://<LAN IPv4>:8080/camera. Parse a four-byte little-endian length followed by JPEG chunks. Decode locally and release the frame immediately.

## Performance and packaging

One bounded request, a 10 second timeout and a 16 MiB cap. No new package or service.

## Rollout

Ship with localized copy and mocked protocol and UI tests in the shared core. Validate on supported panels before release.

## Open decisions

1. ~~Use an authenticated backend change?~~ 2026-12-14. Keep the optional panel protocol separate from the authenticated camera stream. Never downgrade an HTTPS page.

## Risks and follow-ups

Network policy may block the panel endpoint. The active camera on dual-camera machines may differ from the preview source. Manual comparison remains available. Verify model and firmware coverage on hardware.

## Test plan

Use Jest in band. Cover setup and exclusions (1), retry classification, progress and stop cleanup (2), fake sockets, identity and cancellation (3), choices and report consent (4). Manually exercise narrow layouts and keyboard dismissal.

2026-12-14. All 204 tests in 19 targeted suites passed in band. Socket tests used simulated data only. No physical machine or external upload was used.
