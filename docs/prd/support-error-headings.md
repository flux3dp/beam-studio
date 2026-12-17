# Support error headings and camera troubleshooting

| | |
|---|---|
| Status | Implemented and verified offline. Hardware validation pending. |
| Author | Codex |
| Created | 2026-12-14 |
| Target product | Beam Studio web and desktop |
| Owner area | Shared feedback and camera preview |
| Related code | packages/core/src/web/app/components/dialogs/Alert.tsx, app/actions/camera/preview-helper/CameraCheck.tsx, app/contexts/AlertProgressContext.tsx, app/components/JobHistory/, app/components/dialogs/CurveEngraving/, app/components/SupportCode.tsx, helpers/error/formatSupportMessage.tsx |
| Companion PRD | [Camera preview diagnostics](camera-preview-diagnostics.md) |

## Summary

Let a customer read the support number directly from the heading. Give camera preview failures one immediate action and a manual path that also works without a network test.

## Background and current state

`dialogs/Alert.tsx` moved a single leading code into a secondary row beside Learn More. Some callers put the code in the caption (`app/actions/beambox/font-funcs.ts`, `helpers/handleAutoConnect.ts`). The menu timeout in `helpers/menubar/AbstractMenu.ts`, the replay failure in `JobHistory/describeBlock.ts` and point errors in `helpers/device/curve-measurer/translateError.ts` also appear outside Alert. `CameraCheck.tsx` showed every counter, the network test, the manual question, three answers and a hint before the first interaction.

## Goals and non-goals

Prioritize the code, the actual failure and the next useful action. Keep unnumbered alerts familiar. Leave transport, error classification, recovery actions, reports, consent and Help Center mapping intact.

## Scenarios and acceptance criteria

1. Trigger a preview disconnect after 2 of 5 captures on a supported private LAN. The heading reads #844 and Camera Preview, with a selectable number. The message and 2 / 5 remain visible. The primary action requests one frame and explains storage and upload before the click. No test begins automatically. A decode failure instead shows #845 and its own counts.
2. Cancel a pending test or dismiss the alert. The pending request is aborted. After an inconclusive result the manual question appears. A successful decode reports only receipt. Bypass testing by opening the manual check, pick visible, blank and unchecked in turn, and check the corresponding advice. A test cannot choose a manual answer. USB shows the manual check immediately. Unsupported models have neither check. Inspect technical details for reconnects, retries and any scrubbed diagnostics. Consent follows the checks and remains optional.
3. Trigger a service error #802, a connection error #805, a caption error #846 and a machine error #901. The supported code appears in the heading once, alongside any contextual caption. The original message, custom actions and help links work. Multiple machine causes retain their association with each explanation. Test a code alone, a color, a link fragment, escaped detail, HTML and a React node. Only real leading support codes are promoted. A timeout without a number stays unnumbered.
4. Trigger a menu timeout, a failed replay and a curve measurement failure. Each visible numeric code leads its message in larger, selectable type. Verify that normal history and selection text, warning toasts without codes and all non-error messages are unaffected.
5. Repeat at a narrow width and using only the keyboard. The title wraps, the body scrolls, actions remain reachable, and a focused Close or Escape cannot initiate a test. Check English, Traditional Chinese and a longer language.

## Must not change

Paths are relative to packages/core/src/web.

- interfaces/IAlert.d.ts → app/actions/alert-caller.ts — pass optional compact layout and plain diagnostic text through unchanged.
- interfaces/IAlert.d.ts → app/contexts/AlertProgressContext.tsx — preserve caption, message, button generation and all legacy behavior when these options are omitted.
- interfaces/IAlert.d.ts → app/components/dialogs/Alert.tsx — only opt-in callers request compact spacing or a diagnostic detail.
- app/contexts/MonitorContext.tsx → onPlay — retain upload and start outcomes, original exceptions, consent, status, machine detail and history for every #830.
- app/actions/camera/preview-helper/handlePreviewSetupError.tsx → preview-mode-controller.ts — keep the camera error code and message intact, including an unnumbered timeout.
- app/actions/camera/preview-helper/handlePreviewSetupError.tsx → helpers/device/camera/previewMode.ts — retain missing calibration, setup and cleanup behavior.
- app/actions/camera/preview-helper/handlePreviewSetupError.tsx → Ador, Beam, Beamo2, Bb2Hx2 and Promark preview managers — keep the distinction between setup failure, silent mode and manual diagnosis.
- app/components/dialogs/Alert.tsx and Alert.module.scss → AlertAndProgress.tsx — retain per-key dismissal, button order, focus, Esc, custom links, caller media, HTML rendering and checkbox callbacks. Progress and unnumbered alerts keep their existing layout unless the caller opts into compact mode.
- app/contexts/AlertProgressContext.tsx → app/router.tsx — preserve event payload fields, duration, close handlers and all stack and focus behavior. Only eligible string warning and error toasts get formatted content.
- app/actions/camera/preview-helper/CameraCheck.tsx → handlePreviewSetupError.tsx — preserve independent panel and test report fields, machine gates, cancellation, model-specific connection guide and opt-in behavior.
- app/components/JobHistory/JobDetails.tsx → JobHistoryPanel.tsx — preserve history focus, replay eligibility and actions.
- app/components/JobHistory/ResendPreview.tsx → show.tsx — preserve retry, launch, dismissal and status announcements.
- app/components/dialogs/CurveEngraving/CurveEngraving.tsx and CurveEngraving.module.scss → CurveEngraving/index.tsx — preserve selection, article destination, remeasurement, camera and canvas.
- app/lang/*.ts and interfaces/ILang.ts → helpers/i18n.ts — retain locale coverage and interpolation and keep existing error translations aligned to English support numbers.
- app/lang/*.ts and interfaces/ILang.ts → helpers/useI18n.ts — retain the existing language selection and other keys.

## Design

Use the themed heading text color for contrast, tabular digits and a shared compact variant for inline errors. Move the existing severity symbol to the heading on coded dialogs and keep the description left aligned. Preserve Learn More as a secondary action. Keep camera progress compact, show an optional manual alternative to the test, and reveal contextual guidance with the user's answer. Keep lower-level details collapsed and honor reduced space and keyboard focus.

## Data contracts

Match only recognized three-digit support prefixes at the beginning of plain strings using a whitespace or end boundary. Preserve numeric Help Center lookup and Promark exclusions. Treat React content as opaque and preserve the original alert data. Camera alerts opt into a compact heading and a footer that wraps when the labels need more space. Dashboard supplies the machine detail as a separate plain text field for #830. React escapes this text and never interprets it as markup. The existing CameraReport, one-frame check and upload schema stay unchanged.

## Performance and packaging

No new package, external service, capture or automatic request.

## Rollout

Ship both clients from shared core with all 23 locales and regression tests.

## Open decisions

1. ~~Should a comparison test choose a panel answer?~~ 2026-12-14. The machine screen is a separate observation. Only the user can set it.

## Risks and follow-ups

Three-digit color shorthand can resemble a support number. Restrict interpretation to recognized codes at designated message boundaries. Add new ranges to `helpers/error/formatSupportMessage.tsx` as support numbers are assigned. Check long headings and copy selection in both clients.

## Test plan

Use mocked camera tests for criteria 1 and 2. Run Alert, focus and stacked dialog tests for criteria 3 and 5. Exercise inline formatting, context, job history and curve tests for criterion 4. Manually inspect simulated alert states at desktop and mobile widths for criterion 5. No physical machine or actual upload is required.

On 2026-12-14, 496 tests in 50 targeted suites passed in band, including 11 snapshots. The 23 language files each contained the same 78 coded strings covering 64 distinct numbers. Visual review covered Traditional Chinese simulated camera states at desktop, 375 px and 320 px widths and a separate #830 machine detail. No physical machine or actual upload was used.
