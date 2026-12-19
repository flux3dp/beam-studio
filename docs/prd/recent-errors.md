# Error dialogs and Recent Errors

| | |
|---|---|
| Status | Illustrated alerts verified in Error Lab v6 on 2026-12-19. Physical machine and Electron restart checks pending |
| Author | Codex |
| Created | 2026-12-18 |
| Target product | Beam Studio web and desktop |
| Owner area | Feedback, machine monitoring and support |
| Related code | packages/core/src/web/app/components/dialogs/Alert.tsx, packages/core/src/web/app/components/dialogs/ErrorArt, packages/core/src/web/helpers/help-center.ts, packages/core/src/web/app/contexts/MonitorContext.tsx, packages/core/src/web/helpers/device/taskPausePrompt.ts |
| Companion PRD | [Support headings](support-error-headings.md), [calibration errors](calibration-task-errors.md) |
| Playground | [Beam Studio Error Lab](https://beam-studio-error-lab.smxk.chatgpt.site/) · [Beambox II #920](https://beam-studio-error-lab.smxk.chatgpt.site/#fbb2-920) |
| External repos | Read-only reference to BeamOS_NX_backend cfda9c0 and ador-panel 5ab49ff6 |

## Summary

Explain the problem and the next action. Keep the official number visible, let a customer open the model's instructions at the machine and recover the correct event even after restarting the app.

## Background and current state

Paths below are relative to packages/core/src/web unless stated. The previous design in app/components/SupportCode.module.scss and app/components/dialogs/Alert.module.scss puts a 26 px code beside a 17 px caption. app/contexts/AlertProgressContext.tsx defaults that caption to Error. helpers/device-master.ts go distinguishes upload unconfirmed, start refused and start unknown. All use #830. The product review found that a visible number alone cannot distinguish these cases or help after dismissal.

BeamOS_NX_backend src/player_v4/src/periph_controllers/motion_controller.cpp:78,96 distinguishes BACK_OPENED from HOMING_PULLOFF_FAILED. ador-panel src/constants/errorState.ts:17,27,96–106,166 maps both homing failures to #904 and the back cover to #920. Compare the [Beambox II homing guide](https://support.flux3dp.com/hc/en-us/articles/10814847067791) and [back cover guide](https://support.flux3dp.com/hc/en-us/articles/10722024534543).

## Goals and non-goals

Preserve control semantics, resolve numbers at the event, make instructions discoverable, save up to 20 local events and support copying into a ticket. No remote history, changes to firmware or automatic ticket submission. No raw machine responses, names, paths, IP addresses, designs, logs or photos in the history.

## Scenarios and acceptance criteria

1. Send a job and simulate each failure in go. Check that the same #830 has different file and start outcomes, including a warning against resending when uncertain. Close, switch device and language, restart, open Help → Recent Errors, search by number and copy the desired entry. The code, original outcome, timestamp and model must still match. Copying the subject or body separately must include the code. A denied clipboard must allow manual selection.
2. Trigger BACK_OPENED on a Beambox II and a homing failure. The heading and support copy show #920 and #904 respectively. Open the matching article from Help Center. Guided alerts and their history entries omit the phone prompt and QR code. When no matching article is published, offer a Help Center search without guessing a hardware fix. Explicit links remain authoritative.
3. For a paused sensor warning, inspect the machine, then deliberately choose Resume when safe. The app requests resume once and can show a fresh pause if the condition persists. Escape sends no command. Stop remains available on the calibration prompt. No Resume for an alarm or fatal state. Multiple causes keep separate codes. A possible fire prioritizes safety and never auto-resumes.
4. Compare #805 (network and USB) and a camera preview interrupted after two photos. The network case gives ordered checks. The camera retains opt-in testing, manual comparison, progress and controls. An unnumbered timeout never becomes #803.
5. Open recent errors from Welcome and Help with no project. Close and reopen, then clear, cancel once and confirm once. History is bounded and remains clear after relaunch. Invalid records, unavailable storage or a denied clipboard cannot prevent handling a machine error.
6. In Error Lab, open every numbered example in both languages. Match a 112 px black and yellow isometric illustration to the incident, including the head-mounted camera and missing preview on #845. At narrow widths keep advice and controls readable. With reduced motion enabled the complete illustration remains still. A caller-provided picture or video takes precedence. Unknown numbers and unnumbered prompts retain their original presentation.

## Must not change

- app/components/dialogs/Alert.tsx and Alert.module.scss → AlertAndProgress — preserve per-key dismissal, caller buttons and order, callbacks, Escape, focus, HTML, React content, links, media and consent, with no layout changes to unrelated dialogs.
- app/components/SupportCode.module.scss → helpers/error/formatSupportMessage.tsx — retain the compact selectable inline variant.
- app/contexts/AlertProgressContext.tsx → app/router.tsx — preserve the stack, toast levels, durations and opener focus.
- interfaces/IAlert.d.ts → app/actions/alert-caller.ts and AlertProgressContext — existing callers may omit all event metadata.
- helpers/device/taskPausePrompt.ts → helpers/device-master.ts — preserve pause polling, grace period, accumulated causes and the calibration-only air assist exception.
- helpers/device-error-handler.ts → monitor and device command callers — retain unknown-code escaping and command mappings.
- app/contexts/MonitorContext.tsx → Dashboard and MonitorControl — preserve session checks, Stop, guarded starts, reports, history and consent. Never resubmit on failure.
- app/actions/camera/preview-helper/handlePreviewSetupError.tsx → preview managers — retain camera checks, privacy, cleanup and consent.
- helpers/help-center.ts → dialogs/Alert.tsx — honor model, locale, caller overrides and missing translations.
- helpers/help-center.ts → helpers/device/curve-measurer/translateError.ts — preserve unnumbered and range errors.
- app/components/beambox/TopBar/useMenuData.ts → Menu, DrawerMenu and Find in Beam Studio — retain Help group order and connection guide eligibility.
- apps/app/src/node/helpers/initStore.ts → tabManager — preserve settings migration and exclude installation-local error records.
- apps/app/src/node/menu-manager.ts → native menu — use the existing menu callback channel, leave accelerators unchanged.
- app/actions/beambox/menuActions.ts → editor and welcome menu handlers — open one read-only history without modifying a document.
- app/svgedit/symbolDef/editMode/gate.ts → menu handlers — allow this read-only action and preserve all edit restrictions.
- app/components/welcome/TabHelpCenter.tsx → Welcome — keep machine guide ordering, search and submit request links.
- app/lang/*.ts and interfaces/ILang.ts → helpers/i18n.ts, helpers/useI18n.ts and Electron menu — preserve all 23 locales, interpolation and non-dialog uses of numbered messages.

## Design

In app/components/dialogs/ErrorArt, use a local, decorative inline SVG for each supported number with separate variants when the meaning changes. Put the art to the left of the explanation without obscuring the number, heading or state. Keep ink and brand yellow as the primary palette. Contextual accents distinguish faults and media such as coolant. A short animation illustrates the reported condition without suggesting a machine command. Use the same static end state for reduced motion. Preserve the text as the only source of instructions and leave the history schema unchanged.

Keep the code and descriptive title prominent with a separate copy action. Prefer concise guidance, a two-row receipt for dispatch, steps for network checks and the existing conditional CameraCheck for questions. Separate report consent from copy, help and QR. A safety warning appears before troubleshooting. A user who has checked the machine can consciously resume a resumable pause. History has no machine controls.

## Data contracts

Only trusted message identities and scalar status fields enter history. A record binds its original code(s), occurrence time, model where known, receipt state or machine status and camera progress where applicable. Resolve historical text from known templates, never from the current job. Use the official numeric code in search. Treat the language pack as content, never persist an entire translated dialog.

## Performance and packaging

Local storage scoped to this installation or web origin. Fail to a session list if storage is unavailable. Keep records out of the settings and bug report payload. For other alerts, generate QR locally with Ant Design, with no additional package or backend request.

Render only the illustration for the primary issue. Multiple causes keep all the text and prioritize the fire sensor. No image requests, embedded bitmaps, playback timers or additional dependencies are required for illustrations. At viewport widths through 520 px the illustration shrinks to 72 px beside the title and the advice uses the full row.

## Rollout

Shared core plus native Help entry. Verify both clients against simulated reports before physical checks.

## Open decisions

1. ~~Is #920 a homing error?~~ 2026-12-18. Firmware and published articles confirm back cover.
2. ~~Remove Resume for sensor pauses?~~ 2026-12-18. Keep deliberate Resume on resumable states. Never infer a pause from a code alone.

## Risks and follow-ups

Different models use different repair steps. Prefer the matching guide and avoid internal repairs in a generic dialog. Storage is local to a browser profile and can be removed by clearing app data. Shared computers can clear the history.

## Test plan

Test scenarios 1 and 5 with storage reinitialization, locale changes and copy failures. Test 2 against model-specific article IDs and real translation keys. Exercise 3 with simulated repeated pause, alarm, multiple causes and a stale session. Verify 4 in the alert and preview suites. Check long copy, keyboard access and narrow layouts.

For scenario 6, open the [illustration gallery](https://beam-studio-error-lab.smxk.chatgpt.site/?lang=zh-tw#messages) and select [#845](https://beam-studio-error-lab.smxk.chatgpt.site/?lang=zh-tw#error-camera_invalid). Only the preview should lose two bands. Replay from the toolbar without changing the diagnostic state. Compare all four #830 outcomes and try #910 on beamo II and Beambox II. Repeat with reduced motion. The gallery stays still and the dialog skips movement.

The December 19 review covered 75 primary codes and 105 examples, including 83 distinct drawings when counting the model-specific #910. The same disconnection image fits #891 and #892. Vertical homing uses the same drawing for #916 and the vertical-axis variant of #910. The browser harness verified 30 flows, 489 nodes and 1,179 transitions per language and viewport at 1,380 px and 375 px. Standalone SVGs and the dialog use the same vector shapes. Simulated first-time users reviewed the unlabeled images and a second group reviewed revised artwork.

## Guided diagnostics and review page

Extend scenario 2 with the 31 supplied partner charts for beamo II, Beambox II and HEXA RF. Merge the two beamo II homing charts. Follow the #916 and #921 referrals into that model’s #910 steps while keeping the reported number. Open a read-only guide from both the live alert and its saved occurrence. Allow Back, restart, a clear stop if uncertain, and a copy of the path for support. A resolution never sends a command. Closing the guide returns to the alert. Keep private Drive links and service-only operations out of the customer experience.

Use a small shared parser for a documented subset of Mermaid flowcharts. Validate node identities, edges, reachability and termination in tests. Only use vetted public media, with user-initiated videos and an article fallback if media cannot load. Select by original product and number, never infer a model from the document. The standalone local review page uses the same components and catalog with simulated reports, no real machine or report uploads. Exercise every branch and every message in that page, including narrow screens and a restart.

Additional regression scope

- helpers/device-master.ts → calibration and preview tasks — preserve polling and command routing, pass the actual pause status.
- helpers/error and app/components/dialogs/RecentErrors → alerts and review page — new modules, no existing callers.
- helpers/troubleshooting → the guide only — new modules, no existing callers.


## Review harness

Open the standalone Beam Error Lab from the delivery. Choose a model and number, open the error dialog and launch troubleshooting. Each flow also opens directly, with a separate view of its Mermaid source. Use the message list to compare English and Traditional Chinese layouts. Select a paused or alarm state and confirm the controls differ. Test the copy button and reload the page to check retention in that browser. The review page is isolated from product history and hardware. The language control switches between English and Traditional Chinese, including the steps, observations and picture captions. It loads public demonstration media on demand.

In testing, check beamo II #900 at 1.7 L/min and Beambox II at the same value. Only beamo II reaches the normal-flow branch. Try an intermittent #920 even when the cover reads Closed, and a #912 with missing sensor readings. Include the original number when escalating a #916 or #921 case even though both use #910 steps.


## Initial verification on 2026-12-18

- The 21 core suites passed 617 tests with 21 matching snapshots. The two Electron suites passed 19 tests for native menus and local settings migration. All three lint targets passed with 35 warnings. The core app type check still reports diagnostics in unrelated files, including SVG and Potrace code. No diagnostics were reported in the feature files.
- At 1380 px and 375 px the browser harness opened 95 error scenarios and exercised all 30 model-specific flows, 263 steps and 353 transitions at each width. The checks used cached official images and a simulated clipboard. Video metadata was reachable. Live playback was not verified.
- A new Chrome profile retained both an unconfirmed start and a refused start across a full browser restart. Their copied states remained distinct. Clearing and restarting again left no entries. This does not exercise an installed Electron build.
- Ten independent simulated novice walkthroughs informed changes to distinguish Paused from Ready, retain the initial number across shared diagnostics, avoid duplicate cuts, explain intermittent cover warnings and make the support destination discoverable. Confirm with actual customers and machines before rollout.

## Second review — model-specific troubleshooting

The first walk-through reached every node but still let customers misread the part, the illustration and the result. Use the #920 layout for supported 9xx alerts. Anchor the code at the top left, put the state beside it and use a small model tag at the top right. Keep that hierarchy in the guide. Provide one plain-language check, one primary action and a direct article link. Show actual Ador-panel icons next to the matching cover answers and pair comparison photos with their answers. Keep enlargement separate from choosing an answer. Keep support copy and the history location together. Describe the effect of dismissing a pause and put the conditions for deliberate Resume next to the command.

- Match the article for each of the 30 combinations. Where the manual moves into service work, defeat of protection or re-running a cut to reproduce a symptom, finish with an explicit safe handoff or use prior observations. Use the current reading and the live machine panel to finish the guide. Ask about earlier incidents only when they explain the original interruption. Describe a future recurrence as follow-up advice. A user who has not run another job can still finish the guide.
- Given #912 together with a second code, the user can close or get help. Require a fresh explicit no-hazard check before opening other procedures or resuming. Never treat a historic answer as permission to control the machine.
- Given an answer, an optional numeric observation and a dismissal, reopening the same incident in Recent Errors retains the path and the original event. The support text distinguishes the two. Changing an answer invalidates the copied indicator. Never revive cleared history, accept arbitrary text from storage or reuse a path with a different code.
- Inspect each picture against its step. Verify article section links, embedded media captions, small screens, full keyboard use, support copy after reload, and repeated sensor warnings. Use independent first-time users to check the revised paths, then replay fixes.
- Shared files and callers retain the regression contracts above. helpers/error/supportEvent.ts and recentErrors.ts serve Alert, Guide and Recent Errors. Preserve legacy records, bounded storage and the existing issue identity. helpers/troubleshooting/guides.ts serves Guide and the test page. Preserve model routing, original codes and Mermaid export.

### Verification after the second review, 2026-12-18

- The private lab served the same shared Alert and Guide components with simulated device actions. In Chrome at 375 and 1380 px, 96 error scenarios and 30 guides passed the layout and path checks. Each width covered 491 distinct steps and 1,150 transitions. The article audit checked 130 media placements from 65 distinct references. Browser checks used local copies of the original pictures. Playback of the hosted videos remains unverified.
- A second set of ten independent simulated customers reviewed the flows. Three more tested the illustrated choices. The cover options now pair untouched panel icons with visible descriptions. The alert and the guide both put the code first. Zoom keeps the full screenshot available and Escape dismisses the preview without leaving the question. No guided alert or history entry contains a phone prompt.
- The #920 walkthrough changed an answer, copied the updated report, reopened the record and continued at the same step. #900 preserved readings. #912 plus #920 required a fresh safety check and blocked Resume on the emergency path. These checks exercised a simulated clipboard and browser storage.
- 623 core tests and 19 native tests passed with 21 snapshots. Lint passed with 35 warnings. The core app type check still reports errors outside this feature. Physical devices and restart of an installed Electron application remain to be verified.

## Firmware advice and bilingual troubleshooting

- Open #401 and both #402 alerts in English and Traditional Chinese. Each identifies the fault, points to the latest machine firmware first, and offers remote assistance only if updating is impossible or does not resolve it. Check against the beamo [#401 article](https://support.flux3dp.com/hc/en-us/articles/4402854376079) and [#402 article](https://support.flux3dp.com/hc/en-us/articles/4402854398095). These alerts cannot issue a firmware command.
- Walk all 30 guides in both languages. Highlight actions, safety warnings or thresholds within the instructions. The guide displays translated choices, reading labels, captions, comparison hints, review and support copy. Use the corresponding article section if published. Label any English article fallback explicitly.
- app/lang/en.ts and zh-tw.ts and interfaces/ILang.ts serve Alert, Help and the guide. Retain code and cause keys for old reports. Locale data only changes presentation. Both languages use the same Mermaid nodes, choice order, validation, sensor examples and stored revision. Switching language cannot advance a step, reset readings or enable Resume.
- helpers/error/supportEvent.ts and helpers/troubleshooting/progress.ts serve Alert, Recent Errors, Copy and Guide. Keep one occurrence timestamp, code, model and status per event across languages. Default English reports and unsupported locales retain their existing copy behavior. Test code matching, every translated choice, exact thresholds, missing articles, clipboard text and history after reload.

### Bilingual review results, 2026-12-18

The [Traditional Chinese lab](https://beam-studio-error-lab.smxk.chatgpt.site/?lang=zh-tw) opens both [#401](https://beam-studio-error-lab.smxk.chatgpt.site/?lang=zh-tw#fbm1-401) and [#402](https://beam-studio-error-lab.smxk.chatgpt.site/?lang=zh-tw#fbm1-402) directly. Both beamo articles were checked in both locales. The firmware action matches the panel labels. The remaining control names use Ador-panel src/lib/beamos/i18n/cht/panel.ts and machine.ts. HEXA RF #903 has no published Traditional Chinese article, so its article link indicates English. Beambox II #920 uses a language-specific anchor at step 9.

Each language passed 96 alert cases, 491 steps and 1,150 choices at both 375 and 1380 px. Checks covered switching language with #912 values already entered, distinguishing two separate #920 events on reload and matching the exact observation history on copy. All 656 core and 19 Electron tests passed. Lint reported 35 warnings and no errors. No feature diagnostics were found in the core app type check. Pre-existing unrelated errors and hardware verification remain open.

## Help Center coverage and article review

Review every numbered alert variant in both languages, including backend startup and interruption causes, desktop update checks and simultaneous machine errors. Distinguish published code articles from related maintenance or setup instructions. Use the actual failing operation to resolve differences between articles. Keep technical output local to the live dialog.

- Open #805 over LAN and USB. LAN checks must include software and firmware updates before remote help. USB checks must remain cable-specific.
- Open #829 from the desktop updater, then reopen Recent Errors in the other language. Both views explain updating Beam Studio, preserve #829 and omit the raw updater failure from copied text.
- Test #803 on Promark, #905 on beamo and Beambox, and #932 on HEXA RF. Follow the link or QR and verify the correct model and article language. When only the other language exists, identify it before opening the article. Never present an unpublished article as a solution.
- Check every catalog item and dynamic example in the two review languages. Test same-number variations and confirm that descriptions and recorded codes survive a locale change.

Regression boundaries
- helpers/help-center.ts — existing camera, monitor and menu callers retain explicit model selection, language and home fallback. Related articles must stay model-specific.
- app/lang/en.ts, app/lang/zh-tw.ts and interfaces/ILang.ts — inline alerts, network tests, monitor and calibration callers retain placeholders, trusted links and existing message keys. Other locales remain compatible.
- helpers/serviceNotice.ts — websocket and Swiftray callers retain the original phase and reason formatting.
- app/components/dialogs/Alert.tsx — custom actions, technical details, explicit links, resume and safety checks stay intact.

## Support review and self-service

Start with an observation the user can make while the job is paused. For #900, look for water outside the machine. For #902, check the panel temperature and ventilation. For #913, check whether the air filter has already been replaced. Present shutdown and disconnection requirements immediately before maintenance. Closing the guide at the tank or filter step preserves the paused job and lets the user return to that step from the same alert or Recent Errors.

Open beamo II #900, choose to check the tank, confirm it is dry outside, then choose a low level or cloudy water. Expect the model’s water tutorial, an explicit leak stop, and a way back to a measured flow check after correction. A low flow with no water movement should show the power cord, one minute unplugged and a circulation video. The same checks apply to Beambox II where its article matches. Never treat a clean tank alone as proof that flow is normal.

After a normal #900, #902 or #913 reading, ask what the panel currently shows. If clear, let the user close the guide without a test cut, a report or a machine command. A low reading, a leak or an outstanding warning must never lead to a success screen. If another occurrence is reported later, save it separately.

For #912, start with a sensor report and check the material through the lid from a safe distance. Distinguish visible burning or heavy smoke, an obstructed view and no signs of burning. The first two paths never unlock Resume. On the third, check for direct light and the current panel warning. Keep detection enabled and leave the sensitivity alone. Use the [FLUX sensor guide](https://support.flux3dp.com/hc/zh-tw/articles/14166938370447) for light interference and the [FLUX safety guidance](https://support.flux3dp.com/hc/en-us/articles/333757063556) for an actual fire. A stored answer never substitutes for a new visual check.

On Beambox II #904, check both the smooth and stiff movement branches. Look for the homing demonstration on the first and a direct lubrication link next to the instructions on the second. Model-specific maintenance articles and demonstration captions must match the active step and language. On a support outcome, preview and copy the code and actual checks, open the form manually and follow the paste instructions. All requests require manual review and submission. Emergency stops retain priority.

The guide content, translations and RecentErrors components are feature-local. The shared language files and ILang contract above also supply action labels. Existing progress validation must keep the incident, code and timestamp if a changed procedure invalidates previous answers. No machine commands are added.

### Help Center verification on 2026-12-18

The review covers 75 primary error codes and 105 alert examples. After separating machine and connection variants, 156 examples have a matching article number, 23 have a related guide and six have no applicable numbered or model-specific guide. The last group includes USB #805 and #848, #849, #852, #933 and #938. Five other codes (#813, #819, #828, #923 and #926) appear in the article table without a confirmed numbered alert entry point. No new triggers were assigned to them.

The #829 desktop alert follows the software updater and Traditional Chinese article. The English article mentions firmware in its final step. The beamo II #900 water link uses the published [filling tutorial](https://support.flux3dp.com/hc/en-us/articles/14128368849935). The English #900 link to 13258760562959 was unavailable and the replacement page does not describe draining. The guide labels the tutorial as filling and offers a stop if the user cannot safely change the water.

Both languages passed the 105 alert layouts and 30 guides at 375 and 1380 px. The graphs contain 489 nodes, 1,179 choices and 195 references to 78 original media assets. Browser tests checked link destinations, simulated clipboard output and both support form locales without submitting a request. Asset checks used cached original images and video metadata. Streaming, physical machine operation and a full Electron restart remain unverified. The 22 core and two desktop suites passed 709 tests. ESLint passed for the revised files. The core TypeScript check still reports errors outside these changes.
