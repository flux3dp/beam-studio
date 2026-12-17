# Repeated point camera preview

| Field | Value |
| --- | --- |
| Status | Implemented locally, hardware QA pending |
| Author | Codex |
| Created | 2026-12-14 |
| Target product | Beam Studio desktop and web, including touch |
| Owner area | 2D canvas and Camera Preview |
| Related code | `packages/core/src/web/app/svgedit/interaction/mouse/index.ts`, `packages/core/src/web/helpers/device/camera/previewMode.ts`, `packages/core/src/web/app/components/beambox/SvgEditor/PreviewFloatingBar.tsx` |

## Summary

Select the regional camera once, then click each desired point after the last capture finishes. Each point requires a separate gesture.

## Background and current state

Support ticket #76434 reports that a HEXA user must select the camera for each location. Under `packages/core/src/web/`, `app/svgedit/interaction/mouse/index.ts` returns to Select before processing both clicks and drags. `helpers/device/camera/previewMode.ts` arms either `pre_preview` (setup on first gesture) or `preview` (already connected). `app/actions/beambox/preview-mode-controller.ts` reports point success with a boolean and rejects concurrent requests.

## Goals and non-goals

Keep the point tool ready after each successful region or precise-region shot. No automatic shots, grid, queue, preference, changes to the camera protocol or changes to 3D inner engraving.

## Scenarios

1. Capture several separate details of a workpiece.
2. Stop using the point tool, including during a pending request.
3. Use the existing box, full-area and tutorial flows.

## Acceptance criteria

1. In the 2D editor choose Camera Preview on HEXA, or choose a region camera on a machine with several cameras. Click A, B and C, waiting for each image. Observe three images from three clicks and one tool selection. The camera stays highlighted and a hint under the toolbar gives the next step. On a phone the hint refers to ×. Rapid clicks during setup or a shot have no effect, including after the wait ends.
2. After a shot press Escape, choose a drawing tool, change machine, open Path Preview, end Camera Preview or start a job. The hint vanishes and the next edit cannot request a photo. Escape leaves the preview image available. On touch, × still ends preview. Repeat during setup and capture. A late result must leave the chosen tool alone. A cancelled setup or failed shot leaves the camera tool inactive. Starting preview with an active job retains the existing notice.
3. Drag a box after a shot. The usual stoppable region capture runs once and Select becomes active. Choosing whole work area takes the existing full capture and disables point gestures. During onboarding a point capture advances the tutorial once, with Select active.

## Must not change

Paths below are relative to `packages/core/src/web/`.

- `app/svgedit/interaction/mouse/index.ts` called by `app/svgedit/svgcanvas.ts` — preserve drawing, selection, coordinates, rubber-box cleanup and right-click handling.
- The touch delegates in `app/svgedit/touchEvents.ts` — keep their existing gesture classification and pan/zoom.
- `app/components/beambox/SvgEditor/PreviewFloatingBar.tsx` and `PreviewFloatingBar.module.scss` used by `SvgEditor.tsx` on desktop — keep button names, active/disabled states, clear, trace and close actions.
- `SvgEditor.tsx` on mobile — retain the scrollable controls and long-press tooltips.
- `helpers/device/camera/previewMode.ts` called by `handlePreviewClick` — keep motion acknowledgement, active job checks and full-area capture.
- `app/components/beambox/InnerEngraving/InnerEngravingCanvas.tsx` — keep one-shot 3D canvas gestures and background opacity.
- `app/svgedit/operations/autoFit/retakeContourPreview.ts` — preserve pending region mode and setup.
- `app/components/dialogs/PrintAndCut/utils/align/previewSession.ts` — keep waiting for full-area capture.
- `app/svgedit/interaction/mouse/utils/previewGesture.ts` — keep stoppable drag and tutorial callbacks, check point ownership before starting the controller.

The optional field in `app/stores/cameraPreview.ts` leaves existing subscribers and their inputs intact.

- `app/actions/beambox/preview-mode-background-drawer.ts` — keep preview image, timing and opacity updates.
- `app/actions/beambox/preview-mode-controller.ts` — retain session, camera, start and drawing states.
- `app/actions/canvas/preview-region-indicator.ts` — preserve position and size of the camera footprint.
- `app/actions/tabController.ts` — mirror the preview session to Electron tabs.
- `app/components/FirstProjectGuide/store.ts` — keep photo timestamps.
- `app/components/FirstProjectGuide/useFreshPhoto.ts` — keep photo freshness updates.
- `app/components/beambox/LeftPanel/components/DrawingToolButtonGroup.tsx` — keep busy camera button behaviour.
- `app/components/beambox/PathPreview/ObjectPreview/index.tsx` — show only available, completed preview backgrounds.
- `app/components/beambox/SvgEditor/Banner.tsx` — retain preview visibility rules.
- `app/components/beambox/SvgEditor/CanvasControl.tsx` — keep photo age and preview controls.
- `app/components/beambox/SvgEditor/OpacitySlider.tsx` — preserve opacity editing.
- `app/components/beambox/SvgEditor/PreviewSlider.tsx` — retain the correct camera and mode.
- `app/components/beambox/SvgEditor/SelectionActions.tsx` — hide during setup or preview.
- `app/components/beambox/TopBar/AutoFocusButton/index.tsx` — retain existing preview gating.
- `app/components/beambox/TopBar/SelectMachineButton.tsx` — end the session on a machine switch.
- `app/components/mobile/CanvasTabBar.tsx` — preserve busy state and camera toggle.
- `app/pages/InitializeMachine/EditorSetup/commitEditorMachine.ts` — retain busy detection.
- `app/svgedit/autoAlign/imageContourDetection.ts` — preserve batch end and live feed checks.
- `helpers/device/camera/checkPanelFrame.ts` — retain idle checks.
- `helpers/device/camera/previewMode.ts` — retain mode selection and boundary handling.
- `app/lang/*.ts` and `interfaces/ILang.ts` used by `helpers/useI18n.ts` and `helpers/i18n.ts` — only add the point-preview hint keys in all locales.

## Design

Use the canvas mouse mode as the active tool. Hold it through a point request, promote the first successful gesture to the connected preview tool and never restore a tool after the user has left it. Observe session, camera, device, canvas and job transitions. Keep setup's active-job check. Use the existing Escape binding to Select in `app/actions/beambox/svg-editor.ts` and the existing close button on touch. Place a non-interactive hint beside the active camera toolbar so it cannot intercept canvas input. Route drags and tutorial gestures through the original single-use flow.

## Data contracts

`pointPreview` stores a device UUID and whether the next click is allowed. Its request object identifies the pending operation. An optional `isCurrent` predicate checks ownership before and after device startup. The existing controller receives canvas coordinates and returns a success boolean. No document, preference, device command or API changes.

## Performance and packaging

No polling, image buffers, additional packages or timers.

## Rollout

One shared core change for desktop and web. Verify with mocked camera calls before hardware QA.

## Open decisions

1. ~~Should a drag keep the camera armed?~~ 2026-12-14 — retain the existing one-shot box preview.

## Risks and follow-ups

A response can arrive after a tool change. Discard stale tool transitions. Ending point input does not revoke a request already sent to the camera. Check physical-device timing separately.

## Test plan

1. Jest with mocked setup and camera promises for repeated points, duplicate input and precise region. Render the toolbar in desktop and touch states.
2. Exercise cancellation, failure, device change, preview teardown, job preparation and tool switches during pending operations. Run the existing preview setup and export tests.
3. Verify box and tutorial callbacks and full-area mode changes. Run the existing camera toolbar and touch regression suites.

### Local verification

2026-12-14 — 296 tests in 35 related Jest suites passed. An isolated web build using a simulated HEXA returned three numbered tiles from one tool selection and three taps at widths of 320 and 375 px. The 375 px retest includes the point previously covered by the canvas controls. On desktop at 1390 px, the same simulated session also verified Escape during and after a shot, switching devices, box capture and a failed frame. The simulation uses the normal canvas gestures and preview controller with a test camera manager. Hardware behaviour remains unverified.
