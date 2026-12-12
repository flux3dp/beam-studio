# Beam Studio — product design review

**12 December 2026** · Desktop and web · Design proposal for the FLUX product and engineering teams

## The decision

Keep the canvas at the center of Beam Studio. Make it possible to answer three questions without opening a menu.

1. **What will change?** Name the object, layer or selection next to the control that edits it.
2. **What will run?** Show included layers, the job range and the physical destination together.
3. **What is happening now?** Keep the active job and its controls visible when the operator changes tabs.

A small example illustrates why this matters. In path preview, a maker can pause to inspect an intricate corner. At that point the send action can mean “send the remaining job.” The small hint changes while the action retains its name. A person inspecting a drawing has made no deliberate choice about production scope. Keep the playhead for inspection. Offer **Full job** and **From 02:14** as explicit choices, then repeat the choice on the action itself.

Start there, with multi-layer visibility and with Dashboard continuity. These are narrow changes with consequential effects. Ship them independently of a visual refresh.

## Basis and limits

I reviewed the working tree at `6405b3301` with local changes present. During review the branch advanced to `6f514cf3e`. I checked the intervening editor changes and added the new shape-transform interaction below. The other references use the starting revision. I also inspected Beam Studio Web in English at approximately 1200 × 620–656 in Chrome. The web session had a recoverable draft, a detected Connect extension and no selected machine. **Seen** below means directly observed in that session. **Source** means behavior traced through the current implementation. Consequences, priorities and design recommendations are expert judgments. They are not user research results. No live job, hardware control, pairing, account change, draft restore or deletion was performed. Desktop-specific behavior, populated object controls, preview dispatch and live Dashboard states were reviewed from source. The running tab's exact revision was not independently identified.

The earlier [UI inventory](../uiux_analytics/README.md) covered a different revision. Several earlier recommendations already exist. The model list is flat, first run offers an exit and resume, material choice includes a review step, and promotions follow the files on Home. Preserve those improvements.

**Companion designs** — Open **Beam-Studio.html** in a desktop browser for the click-through. Use **?** for the screen index and **Esc** to return from overlays. **Beam-Studio-Screens.pdf** is the static review set. **Beam-Studio-Artboards.zip** contains 20 editable SVG layouts. The interface uses sample projects, times, addresses, selections and parameter values. It has no connection to a machine or production backend.

### A five-minute walkthrough

| Screens | Try this | Check the decision |
|---|---|---|
| 01–05 · Home, first visit, library and recovery | Compare an empty account with returning work, then open Summit Club | Is the next action clear with and without hardware? |
| 06–08 · Canvas, Objects and Shape transform | Select the badge, edit W, try Align, then compare Warp and Deform | Can you predict the anchor, scope and result of leaving the mode? |
| 09–10 · Multi-select and material review | Hide a mixed selection, undo, then compare two materials | Can you tell which fields and layers will change? |
| 11–12 · Preview and review | Scrub to a non-zero time, then deliberately select From | Does a glance at the last button tell you what will be sent? |
| 13–16 · Devices and Dashboard | Switch from Job to History, pause, then compare Connection lost | Can you still identify the job and tell whether its progress is current? |
| 17–20 · Setup | Test a found machine or use the IP route. Compare the mismatch review with the current bed | Can you return without silently changing your drawing? |

**Prototype limits.** These are 1440 × 900 desktop artboards. The screen menu loads independent sample states. The Summit Club path has the most complete interactions. Shapes, mesh movement, playback and live telemetry are illustrative. Several peripheral tools and file actions show only their entry point. The HTML has no external dependencies. The vector layouts and PDF were rendered and visually checked. The interactive HTML was exercised in a DOM test harness. A browser restriction prevented a final live browser check of that local file.

## Priority and ownership

| Order | Outcome | First change | Verification before release |
|---|---|---|---|
| 1 · Job control | Inspecting a path cannot silently change the requested job | Separate playback from send range, repeat destination and range | Compare submitted job boundary with the visible selection after scrubbing, cancellation and reconnection |
| 2 · Editor | An eye icon cannot unexpectedly hide a batch | Announce count and action, show mixed state, preserve undo | Test mixed visibility, selected and unselected rows, keyboard and one-step undo |
| 3 · Devices | Operators can find Pause or Stop while inspecting history | Lift the active-job strip above tab content and normalize status | Simulate stale reports, session switch, 99.99% and completion on every tab |
| 4 · Home and setup | A saved file never removes the obvious path to adding hardware | Expose Machines on Home, consolidate recovery and name the test action | Check file-only, machine-only, draft-only, offline and first-run states |
| 5 · Editor | Precision controls explain their scope | Bring transform, units, reference point and alignment target together | Compare one object, group, line and mixed selection |
| 6 · Visual system | Familiar controls stay readable on a small laptop | Introduce a quieter surface scale, one action color and density rules | Compare at 1200 × 640, 1280 × 800 and 1440 × 900 with long translations |

## 01  Welcome and return visits

**Seen · Recovery competes with itself.** The same draft title, model and timestamp appeared in a blue restore banner and the Drafts list. One offered Restore / Later, the other Restore / Discard. A user must establish whether they are copies and what Later does. Put a single recoverable row at the top of Recent projects with source, timestamp and Restore. Keep “Dismiss for now” separate from permanent removal, and preserve the full list behind Manage copies. In the editor, a slim recovery affordance can open this row without covering artwork. Do not recommend a draft owned by a live tab. See `components/browserCopies/WelcomeNotice.tsx:16–55`, `RecentFilesPanel.tsx:23–76` and `pages/Welcome.tsx:473–489`.

**Source · Setup disappears after making a file.** The newcomer predicate requires both no machine and no files. A maker who tries a project before unboxing the machine loses the Start section, including Connect machine. Make Machines a permanent destination in the left rail with a named Add machine action even with zero devices. A saved device ID means “remembered,” never “online.” Keep the initial asynchronous read to prevent Start flashing in and out. See `components/welcome/useWelcomeAudience.ts:17–32` and `pages/Welcome.tsx:350–352`.

**Source · New project can appear three times on first desktop visit.** Header, Start and the first position in Recent Files all launch a blank project. The grid version also uses a clickable div. Keep one labeled action beside Open file. Give the first grid position to actual work, or a complete starter project if there is none. Preserve import by drop, keyboard shortcuts, missing-file removal and focus restoration. See `pages/Welcome.tsx:335–350,386–414`, `components/welcome/StartSection.tsx:60–99`, `GridNew.tsx:10–19` and `TabRecentFiles.tsx:141–207`.

**Seen · The account pitch outranks the files.** The observed 280 px rail started with a credit offer and nine destinations including the shop. The 60 px dark header highlighted New Project in yellow while Restore and navigation used blue. The only large image was a retail promotion. In the proposed Home, use the first visual row for work, the next for compatible ideas, and the footer for account and preferences. Keep offers in an opt-in news area and mark external links. Retain My Cloud and on-device distinctions so that a browser copy cannot be mistaken for a synced original. See `pages/Welcome.tsx:140–154,247–321,414–493` and `pages/Welcome.module.scss:5–64`.

**Seen · Templates already have a good foundation.** The material photography, model filter, sheet counts and operations make feasibility visible. A four-card seasonal row repeats some sheet counts in a badge and metadata, while two lines of title plus two lines of pitch put the specification at different heights. Align photo ratios. Keep title, material, thickness and sheets on the card. Move the pitch, operation order and actual sheet previews to detail. Preserve the distinction between largest part and project dimensions. Changing the browsing model must not silently change an open document. See `components/ProjectTemplates/{TemplateCard,TemplateDetail,TemplateBrowser}.tsx`, `components/welcome/MachineTemplates.tsx:23–59` and `../helpers/projectTemplates/fluxPicks.ts`.

**Proposed hierarchy by state**

| State | First content | Persistent action |
|---|---|---|
| Nothing saved, no machine | One starter project and a clear setup invitation | New project, open file, explore without hardware |
| Draft eligible for recovery | One recoverable row with source and timestamp | Restore, defer, manage copies |
| Files, no machine | Recent projects, local or cloud labels | Add machine remains reachable |
| Known machine offline | Recents and compatible templates by model | Reconnect, switch or continue designing |
| Active job | Compact machine name, job and status in rail | Open Dashboard without abandoning work |

Respect the user's last explicit tab and existing browser-copy landing rules. The unified Recent projects view is a proposal. It needs provenance-aware aggregation, not an implicit move or cloud upload.

## 02  Canvas and tools

**Seen · The empty canvas has too many competing prompts.** At the inspected height, the editor showed a drop hint above the ruler, a recovery banner over the upper work area and an extension redirect dialog over both. The large grid remained visible behind them. Prioritize one interruption. Explain the connection option at the moment a machine is needed, reserve an unobstructed drawing area and put an empty-state shortcut in the center until the first object appears. Account for the independently installed extension when testing. Its dialog may be outside the app's control.

**Seen · The whole toolbar has almost equal visual weight.** Ten file/edit controls appeared together, six disabled. The vertical rail mixed Camera Preview, primitive drawing tools, generators, object list, lessons and assistant. Keep Select, shape, pen, text, image and elements visible. Group related primitives with keyboard access and expose the full tool set on demand. Give Camera a named placement near framing. Put learning at the bottom and move lesson counts away from drawing. Retain the optional Standard Toolbar and menu accelerators for experts. See `components/beambox/TopBar/TopBar.tsx:44–151` and `LeftPanel/components/DrawingToolButtonGroup.tsx` under the same component root.

**Seen · Visual weight inverts priority.** Dark floating pills for canvas, colors, estimate and zoom pull attention from thin artwork. The fine and coarse grid, two scrollbars and partly empty layer region are especially conspicuous on short displays. Use pale neutral surroundings, a distinct white bed, restrained major lines and hairline subdivisions at useful zoom levels. Keep high-contrast rulers and the out-of-bounds edge. Dock canvas and zoom controls outside the bed. Preserve canvas switching, color shortcuts, estimation, custom grid and pan. The faint grid in the mockup is decorative to reading. Critical geometry must remain legible with it off.

**Source · Make modes explicit.** Exposure or opacity can replace zoom in the canvas control. Keep scale independent of camera adjustments. Design and Preview share the same bed and transform. Camera opens as a reversible placement tool, with an explicit exit and no silent persistence of the captured image in exported art. Reuse the existing disabled reasons when WebGL or a device is unavailable. See `components/beambox/SvgEditor/CanvasControl.tsx:120–165,199–237`, `LeftPanel/index.tsx` and `TopBar/PathPreviewButton.tsx:31–61`.

**Source · The target deserves space before the job starts.** The toolbar adapts to web, desktop and narrow screens. The selected device control can collapse to an icon. Keep a short, unique machine name in the last decision before dispatch even when the toolbar is compact. Put model and work area on the bed, and the actual connected destination beside Send. A configured model and a reachable machine are different facts. See `components/beambox/TopBar/{TopBar,SelectMachineButton}.tsx`.

## 03  Objects and precision editing

**Seen · Empty panel.** Selecting Objects with nothing selected yields an instruction and a blank column. Add an actionable “Find an object” shortcut into the existing object list. Preserve the short instruction. Keep text, image and path operations conditional on selection.

**Source · Auto-switching can move the controls during an edit.** Desktop follows selection when its preference is enabled. A user comparing layer settings may keep landing in Objects. Place a pin beside Layers / Objects that exposes the existing behavior with “Follow selection” and “Keep this panel open.” The pin should never prevent node editing or override a user's floating panel layout. Preserve mobile's separate rules and L / O. See `components/beambox/RightPanel/RightPanel.tsx:68–139`.

**Source · Precision sits below an icon matrix.** Align, distribute and Boolean controls precede dimensions. Place name, object type and layer first, then position and dimensions, then alignment. Keep fewer frequently used actions visible, with path actions grouped below. A disabled operation should say why, such as “Select three objects to distribute.” Preserve image, text fitting and STL-specific tools. See `components/beambox/RightPanel/ObjectPanel.tsx:84–117,248–360,403–409`.

**Source · A coordinate is incomplete without its origin.** A rectangle, ellipse and line do not share positioning semantics. Reflect the actual reference point with a marker at both the fields and canvas. Label center X/Y for ellipses and endpoints for lines. Keep width and height together and place a visibly pressed link control between them. A fit-text dimension controlled by content should say so. A temporary selection uses a rotation delta, while a saved cross-layer group remembers its angle. Label those as “Rotate by” and “Angle.” Preserve a single undo entry for a gesture. See `RightPanel/DimensionPanel/DimensionPanel.tsx:42–53,88–163`, `SizeInput.tsx:71–88` and `Rotation.tsx:51–66` in that folder.

**Source · A mode change can erase an in-progress shape adjustment.** The new Warp / Deform switch clears the control points, image preview and errors as it selects the other mode. It reads like a view toggle, which makes it tempting to compare the two. Keep a separate set of points per mode for the same selection and source revision. Reset only the current mode, and drop the alternative when the user applies or cancels. Cache points only. Retain the existing bitmap progress and invalid-mesh feedback. Keep the immediate numeric shear route distinct. Test changing mode twice after moving a point, Undo after Apply, switching tools while an image is still processing and leaving an invalid mesh. A transition that cannot commit should keep the draft visible and explain what to fix. See `RightPanel/DimensionPanel/ShapeTransform/index.tsx:27–64`, `CanvasWarpEditor.tsx:121–149,265–300`, and `svgedit/warp/draft.ts:43–90` at `6f514cf3e`. Screen 08 illustrates the proposed two previews.

**Source · Same glyph, different target.** Alignment resolves to the page for one object and the selection for several. Display “Align to work area” or “Align to selection” beside the icons. Outline the reference on hover or keyboard focus. Keep existing automatic defaults. With several layers, say “3 objects on 2 layers” and use a verb for “Move to layer…” because changing this field changes production assignment. Preserve the screen-reader selection announcements and treat cross-layer groups as one coherent selection. See `actions/beambox/svgeditor-function-wrapper.ts:53–58`, `components/beambox/RightPanel/ObjectLayerRow.tsx:58–66` and `components/beambox/SvgEditor/ElementTitle.tsx:24–39`.

_Source path convention throughout this review — paths start at_ `packages/core/src/web/app/` _unless a shorter neighboring path is clear. The editor components share_ `components/beambox/` _as their root._

## 04  Layers, materials and parameters

**Source · The scope of the eye is underspecified.** The accessible name identifies a single row. When that row is part of a selected set, the handler applies the inverse of that row's visibility to every selected layer, including a mixed set. Keep the behavior predictable by showing a count on the batch toolbar, using “Hide 3 selected layers” as both tooltip and accessible name, and providing a mixed indicator. An eye outside the selection still acts on one row. Preserve the single batch history command and multi-layer drag. See `RightPanel/LayerPanel/LayerList.tsx:257–271` and `RightPanel/LayerPanel.tsx:379–398,430–441`.

**Seen + source · Comparing layers requires switching context.** The dark selected row shows identity and visibility. Numeric settings live below the splitter. Add a second line to each row with the operation or preset, power and speed for laser layers. Use “Custom” when intent is unknown. Never infer Cut from red or Engrave from black. Use actual parameters even when they diverge from the saved preset. Give dense mode a one-line layout and preserve the adjustable split. Confirm execution order against generated output before numbering rows. Visual stacking can differ from job order. See `RightPanel/LayerPanel/LayerList.tsx:113–154,196–319` and `RightPanel/LayerPanel.tsx:675–711`.

**Seen · Unit and magnitude should read as one control.** Power and speed each used the same green-yellow-red track, although the consequences of increasing them differ. A red high end can suggest a universal invalid range. Use identical neutral tracks with a colored filled portion, precise editable values and visible units. Keep existing computed constraints as position-specific markers with a written explanation. Preserve keyboard steps, device limits and numeric precision. At the tested height, Pass Count was at the bottom edge. Keep the first four applicable fields above the fold when possible. See `RightPanel/ConfigPanel/ConfigSlider.module.scss:42–69` and `SpeedBlock.tsx:166–219`.

**Seen · Keep the two-pane material review.** Selecting Wood → 3 mm cutting exposed power, speed and pass count before Apply. The next useful addition is a comparison with current values and a named target. Search across materials and saved presets, show only published thicknesses, and retain a path to Material Test. Cancel leaves the document untouched. Show “Modified” beside a preset after manual editing with a reset action confined to those fields. Prevent stale review if model, module, DPI or target layers change while open. See `RightPanel/MaterialPicker/{MaterialPicker,ReviewTable}.tsx`, `pickerContext.ts:28–77` and `applyMaterialPreset.ts`.

**Source · Teach the route the maker will repeat.** The new-user tutorial suppresses the material picker and points to the older preset list. Anchor it to the supported material workflow and mark the step complete when the intended values have actually been applied. For unsupported contexts, keep the list. See `RightPanel/MaterialPicker/useMaterialPickerShown.ts:9–22` and `catalogue.ts:7–23`.

| Selection | What users should see | Invariant |
|---|---|---|
| One supported 2D laser layer | Material and operation, power and speed, applicable resolution, passes | Omit thickness when the preset has none |
| Same-module batch | Named count and mixed values per field | Update only explicitly touched values |
| Different modules | Explain why a shared preset cannot be applied | Preserve each module and provide a route to individual editing |
| Print or UV | Ink, halftone and relevant passes | Never substitute generic laser fields |
| Promark or inner engraving | Applicable pulse, frequency, spacing or slice controls | Keep capability gates, including cases with no travel speed |

The mockups show the 2D beamo II branch. See `RightPanel/ConfigPanel/ConfigPanel.tsx:333–486,531–570` for the product-wide field contract.

## 05  Preview and dispatch

**Source · Explicitly choose the start point.** In a paused, non-zero preview, the hint changes but the button still uses a common string. Default to Full job until the user deliberately selects a partial job. Update the secondary option on scrub, label it with time, and repeat the selected boundary in the final button. If a range becomes invalid, require a new choice. Preserve disabled states while calculating, playing, empty, at the end or sending. Promark must not acquire unsupported partial dispatch. See `PathPreview/SidePanel.tsx:87–98,107–142` and `PathPreview/PathPreview.tsx:1532–1589,1697–1701`.

**Source · Show the few facts that change the decision.** The current summary lists seven statistics including rapid distance and current position. Lead with target, work area, included layers, size, time and range. Put movement diagnostics in Details. On mismatch, name both models and offer change destination or review document settings. Do not silently scale or change a drawing. Revalidate on commit, including the device identity, connection, output bounds and latest document revision. On cancel return to the same pan, zoom and time.

**Source · Keep the fast path.** Preview is conditional on device, WebGL, viewport and product. Preserve direct Send and F2 with their current eligibility checks. Route both through the same truthful destination summary. Do not add a second routine confirmation to an already confirmed action. Upload, acceptance and running are distinct statuses. The mockup ends at a simulated handoff. See `TopBar/GoButton.tsx:31–75` and `TopBar/PathPreviewButton.tsx:31–61`.

## 06  Adding and selecting a machine

**Seen + source · Maintain separate entry intents.** The observed web picker presents seven model cards and a three-step tracker. First run can resume or exit without hardware. On supported desktop routes an already discovered machine can skip the instructions and start a connection test. An editor add must preserve the project. Keep the first-run language chooser, resume and exit, and use an in-context sheet for editor setup. Web should start with the supported manual path and never claim that LAN discovery is running without a backend. See `pages/Home.tsx:23–113`, `pages/InitializeMachine/SelectMachineModel.tsx:39–135` and `EditorSetup/ReviewMachine.tsx:72–94`.

**Source · Make a found device an unambiguous choice.** The discovered row has a name and IP with a visually hidden description of the test. Give it a visible “Test connection” action, model and address or short serial. Reserve the results region to prevent new entries moving the model grid under a pointer. Maintain stable UUID order and restore focus if a row disappears. Use “Network” when a connection could be wired. Preserve the actual USB and model-specific paths. See `pages/InitializeMachine/ConnectMachineIp/components/DiscoveredMachines.tsx:28–42,87–148`, `components/dialogs/DeviceSelector.tsx:140–184` and `../helpers/device/deviceIdentity.ts:15–23`.

**Source · Recovery belongs where discovery failed.** The selector can show an additional alert after its discovery wait. Keep results live, insert a contextual diagnostic, retain typed IP and offer Retry, enter address or choose model. Give macOS Local Network permission guidance only where applicable. A connection test with optional camera trouble is different from an unreachable machine. Don't make a camera problem block otherwise supported setup. See `components/dialogs/DeviceSelector.tsx:43–137,221–255`, `pages/InitializeMachine/ConnectMachineIp/index.tsx:153–204,272–298`.

**Source · “Connected” and “used by this drawing” require different decisions.** First run can initialize defaults from the detected device. Editor setup needs an explicit review of the actual connected model. On a mismatch keep the document size, flag incompatibility and offer to select another machine. Preserve busy-editor checks, cancellation, rollback of a provisional web endpoint and the routed Promark setup. Never resume an interrupted send merely because setup succeeded. See `pages/InitializeMachine/ConnectMachineIp/utils/finishWithDevice.ts:15–39` and `pages/InitializeMachine/EditorSetup/commitEditorMachine.ts:44–101`.

## 07  Dashboard, history and recovery

**Source · Keep the current job in view.** Dashboard mounts progress and controls inside MonitorTask. The header has machine information and a previous-job action. A move to Files, History or Camera can therefore hide current controls while retaining a repeat action. Put the live job beside all tab bodies. Move Repeat to the historical item with name and date and require an explicit destination check. Keep camera mounted only when active and supported, respect region and Promark restrictions, and preserve the local provenance of history. See `components/monitor/Monitor.tsx:75–130,182–212`, `MonitorTask.tsx:204–214` and `components/JobHistory/DashboardJobActions.tsx:39–65`.

**Source · One progress report, three conventions.** With a running fraction of 1.0, the top bar can show 100%, the picker 100% and the monitor 99%. Reserve 100% for confirmed completion, use an indeterminate indicator when a report has no usable fraction, and keep upload distinct. After a disconnect show “Last update 14:32” and freeze the estimate. Never imply that a disconnected app has stopped the job. See `components/beambox/TopBar/SelectMachineButton.tsx:221–223`, `components/dialogs/DeviceSelector.tsx:39–41,152–154` and `components/monitor/JobProgress.tsx:22–45`.

**Source · Preserve the exact Stop contract.** An active stop must stay immediate. A quietly paused session asks first, with Cancel focused. If the job, session, report state or connection changes, invalidate the question. Keep error states distinct from a quiet pause. Do not put another modal or a decorative transition in front of an active Stop. See `components/monitor/MonitorControl.tsx:27–40,63–98`.

## 08  Design handoff

The visual direction uses the Beam Studio mark, blue for an active choice and a neutral bed surround. Project artwork and FLUX project photography supply the other colors. A selection must remain distinguishable from a real layer color. The mockup uses a pale backing, border or check in addition to hue.

| Element | Desktop target | Behavior under pressure |
|---|---|---|
| Navigation | 224–232 px rail, grouped workspace and help, account last | Collapse labels before removing actions, provide a labeled drawer on mobile |
| Editor | 56–64 px top strip, 52–60 px tool rail, 304–320 px inspector | Move secondary actions into More, retain machine and send context |
| Field | 32–36 px high with aligned tabular numbers | Wrap long labels above the field, keep unit attached, allow decimal input |
| Typography | 28–32 page, 18–20 section, 14 body, 12–13 metadata | Test English, Traditional Chinese, German and 200% scaling. Keep action labels intact |
| Motion | 120–180 ms for a changed surface or selection | No delay on status updates, instant reduced-motion alternative |
| Feedback | In-place error beside the rejected value, announcement for asynchronous completion | Restore focus to the initiating control after closing. Never hide the only reason inside a hover tooltip |

Use the existing [appearance plan](../docs/prd/design-tokens-and-dark-mode.md) to map surfaces, focus, dividers and text to semantic roles. Keep real layer colors and the document white point independent from interface appearance. For a narrow phone layout, use one bottom sheet at a time for Objects or Layers, keep the selection visible above it, provide a 44 px touch target and show the full destination before send. Do not shrink a desktop inspector into a phone column. The supplied artboards are desktop designs.

### Copy worth testing

| Situation | English | 繁體中文 |
|---|---|---|
| Batch visibility | Hide 3 selected layers | 隱藏所選的 3 個圖層 |
| Mixed object selection | 3 objects on 2 layers | 3 個物件，分布於 2 個圖層 |
| Alignment | Align to work area | 對齊工作區 |
| Partial dispatch | Send from 02:14 | 從 02:14 開始傳送 |
| Editor setup | Use this machine · Keep document size | 使用這台機器，保留文件尺寸 |
| Stale connection | Connection lost · Last update 14:32 | 連線中斷，上次更新於 14:32 |

### Evaluation plan

Use a simulator first. Counterbalance current and proposed layouts. Recruit first-time makers, returning single-machine owners and experienced multi-machine operators. Record first action, wrong turns, corrections, time and what the participant believes will happen. Do not present a task's expected control label in the prompt.

| Task | Passing observation | Failure to investigate |
|---|---|---|
| Return to yesterday's interrupted project | Identifies the correct copy and knows where it lives | Opens a different original or mistakes a local copy for cloud sync |
| Start offline, save work, add hardware later | Finds setup from Home and returns with dimensions unchanged | Needs an empty profile or silently resizes |
| Set width to 80 mm, then center the selection | Names the anchor, preserves ratio and predicts alignment | Aligns to the page unexpectedly or changes height independently |
| Modify one of three layers, then hide two together | Correct scope, mixed untouched values and one undo | Unintended layer change or visibility loss |
| Inspect halfway and send the entire simulated job | Predicts full range and correct destination before acting | Any unintended partial job or wrong target blocks rollout |
| Read history during a run and pause | Finds the current job without leaving history | Acts on an earlier job or cannot find the controls |
| Disconnect at 99% and reconnect to another session | Recognizes stale data and a new session | Sees false completion or can act on an obsolete confirmation |

Start with five participants from each cohort for a formative round. These are proposed checks, not measured success rates. Require zero wrong-target, wrong-range and stale-command events in the verification suite. Compare ordinary task time and errors against the current experience before setting wider rollout targets. Instrument anonymous state transitions only, excluding artwork, addresses, filenames and serials.

### Sequence

1. Establish one range, visibility and job-state contract across input methods. Test the edge cases above before moving controls.
2. Trial the editor shell and a compact density against the existing dockable layout. Retain saved layouts and shortcuts behind a reversible rollout.
3. Introduce Home, setup and template changes together so the add-machine path stays available after first use. Validate localization, small windows and permission recovery.
4. Expand to specialized modules after capability testing with their owners. The design files are a review prototype. They do not implement machine communication, file persistence, validated processing parameters or production accessibility.
