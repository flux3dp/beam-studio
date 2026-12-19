# Bug Report Review and manual archive v2

| Field | Value |
| --- | --- |
| Status | Implemented locally. Packaging, hardware and Windows validation pending. |
| Author | Codex |
| Created | 2026-12-14 |
| Target product | Beam Studio desktop and web |
| Owner area | Support diagnostics, file open, device logs |
| Related code | `packages/core/src/web/helpers/output-error.ts`, `helpers/device-master.ts`, `app/actions/beambox/menuDeviceActions.tsx`, `app/actions/beambox/svgeditor-function-wrapper.ts`, `helpers/bug-report/review/`, `app/components/dialogs/BugReportReview/`, `apps/app/src/implementations/os.ts` |
| Companion PRD | [Automatic uploads](error-report-upload/error-report-upload.md) |
| External repos | Existing fluxghost log downloads, Swiftray and SVG WASM. No protocol change. |

## Summary

Help → Bug Report offers a local, self-contained ZIP and a legacy TXT alternative. File → Open recognizes reports by content and opens a read-only Bug Report Review window. The feature has no new menu item. Support can compare the chosen preferences with work actually attempted, find the original exception and determine which logs are available.

## Background and current state

Among 827 distinct Zendesk search results from December 2025 through November 2026, public conversations mention version terms in 309 tickets, networking in 195, OS terms in 116, and firewall or antivirus in 24 (overlapping keyword counts, including staff replies). Of 45 submitted text reports from 38 tickets, only one includes an OS section. All have path preferences and 16 contain a traceback. In two acceleration conversations the customer explicitly reported improvement after disabling the option. Two further responses confirmed improvement after receiving screenshots of this specific switch. Successful advice involving several changes cannot identify a single cause.

`helpers/output-error.ts` serializes a legacy settings and log dump. `helpers/error-report/index.ts` optionally sends two logs with separate consent. `app/components/beambox/TopBar/useMenuData.ts` and `app/actions/beambox/menuDeviceActions.tsx` offer eight downloadable logs and a separate interactive USB list. `app/actions/beambox/export-funcs.ts` may route work differently from the stored path preference. This makes a version string or the presence of a particular log section insufficient evidence of actual use.

## Goals and non-goals

Reduce repeat requests for environment details, settings, firmware and timestamps. Keep viewing offline. No remote submission, machine commands that change state, project capture, credential export, antivirus process inventory or automatic diagnosis of causality.

## Scenarios and acceptance criteria

1. Open an old sectioned TXT or a ZIP containing one. Recognize reordered/missing optional sections and CRLF. Show available machine, app, system, settings, log evidence and exceptions with provenance. Unknowns remain explicitly unknown. Never execute or render embedded HTML.
2. Open a v2 archive after conversion or SVG work. Compare the selected engine preference with recent stage-specific operations, times and outcomes. Review firmware collection status per file. Empty event history and missing logs do not imply success. Filter settings and logs. Copy a minimal summary without IP addresses, user paths, raw logs or credentials.
3. Choose Help → Bug Report with the machine selected in the editor. After confirming collection and saving, find all eight downloadable log entries with success or reason, using the version-specific player name. A different connection must never supply a log. A busy device, denied access, timeouts or disconnection still produce the local report. With no selection, skip machine access. Cancelling before save collects no firmware logs.
4. With an unsaved project, open plain text, an unrelated ZIP, corrupted/oversized input or a future schema. Do not replace the canvas, interpret arbitrary ZIP entries as files or silently load a newer schema as v2. Existing project and artwork handling stays intact.
5. On desktop inspect OS product/kernel, CPU model and architecture, logical cores, RAM and host IPs. Collect registered Windows antivirus names when available using a bounded read-only query. On web show only exposed browser information and label estimated memory. A failed probe leaves the corresponding value unknown.

## Must not change

Paths below are relative to `packages/core/src/web` unless stated otherwise.

- `helpers/output-error.ts#getOutput` — `helpers/error-report/index.ts` retains its own scrub, image exclusion, consent, limit and two-log policy.
- `helpers/output-error.ts#downloadErrorLog` — Help in `menuActions.ts` and connection failure in `device-master.ts` preserve cancel, save error, escaped filename and explicit contact link. No automatic upload.
- `helpers/api/swiftray-client.ts#downloadLog` — SwiftrayControl keeps the current port for single log downloads. Manual archives bind to the chosen UUID and set a timeout.
- `helpers/api/control.ts`, `helpers/api/swiftray-control.ts` and `interfaces/IControlSocket.d.ts` — expose read-only queue state. Existing control clients connect without a lifetime signal and keep the original handshake and timeout semantics. Only private diagnostics pass a signal and close their transport on expiry, including an unfinished handshake.
- `helpers/device-master.ts` — manual log menu, automatic reports, camera and job controls keep their current selection, socket queue and error semantics.
- `interfaces/IOperatingSystem.d.ts` and `apps/app/src/implementations/os.ts` — About, machine ID, network and web implementations keep working with no optional probes.
- `app/actions/beambox/export-funcs.ts` and `export-funcs-swiftray.ts` — estimation, preview, generated scenes, file export and device upload preserve backend selection, errors, callbacks and output.
- `app/svgedit/operations/import/importSvg/utils/uploadAndDivideSvg.ts` — legacy and compatibility SVG division preserve linked-image handling, consent and socket reuse.
- `helpers/svg-preprocessing/client.ts` — import, simulation and warm-up preserve worker lifecycle, transfers, fallback and cancellation.
- `app/actions/beambox/svgeditor-function-wrapper.ts#importImage` (covered by `svgeditor-function-wrapper.spec.ts`)
  - `app/actions/beambox/menuActions.ts#OPEN` — menu and shortcut still open drawings. No recent artwork or unsaved-state changes for reports.
  - `app/pages/Welcome.tsx` — keep the tab limit and hand off documents to another tab.
  - `app/components/welcome/StartSection.tsx` — same welcome-page behavior. Review reports on the current page.
  - `app/stores/canvas/utils/registerCanvasShortcuts.ts` — The I shortcut still opens the supported file picker.
  - `app/components/beambox/TopBar/StandardToolbar/commands.ts` — Open keeps existing formats and Import remains artwork only.
  - `app/components/beambox/LeftPanel/components/DrawingToolButtonGroup.tsx` — preserve file handling and selection for drawings.
  - `app/components/mobile/CanvasTabBar.tsx` — retain editor guard, picker and project routing.
- `app/lang/*.ts` and `interfaces/ILang.ts` — each of the 23 locales has a collection notice and progress message. Review uses Traditional Chinese and English, with English fallback.

## Design

Build after save confirmation. Read the live selector through TopBarController. Freeze its identity. Skip active jobs, pending controls and maintenance. Check the same device before every download. On fluxghost, open a private control for the selected UUID so a stalled log cannot retire an interactive connection. Close the private transport even during a pending handshake. On Swiftray, address the port explicitly. Never select, kick or reconnect a different machine. Load diagnostics only for manual export. Use best effort, bounded collection, mark missing data and preserve the old text payload for offline fallback. Mask secrets in stored settings and text, keep IPs for local diagnostics and warn before saving. Private reports may contain identifiers, addresses and application logs. Observations are held in a small renderer-only ring with no source artwork. Opening a report must never contact its devices.

File → Open includes TXT and ZIP in the supported-files filter. Intercept these extensions before editor dispatch and welcome-page tab transfer. Lazy-load the review dialog. Render strings only as React text, page large values and logs, and keep the report in the dialog until close. The copy action uses a small allowlist of diagnostic codes and counts. Show legacy preferences and discovered devices separately from any live selection, and mark operations inferred from sent commands. Search logs locally, including individual firmware files.

The legacy reader matches `======::section::======` at line boundaries, reads `beambox-preference` and matches `selected-device` against discovery UUIDs. Display the stored model separately. For older reports infer only from Swiftray conversion actions or outgoing commands on the svgeditor websocket. A command does not prove it succeeded. Group tracebacks by log source and exception class, retain an example and keep the log searchable. Firmware listed as saved with missing or mismatched bytes is flagged as missing. Only report format, a strictly numeric application version, known model/engine codes and aggregate counts can enter the clipboard summary.

## Data contracts

UTF-8 ZIP at root with `manifest.json`, `bug_report.txt` (sectioned legacy data) and successful `firmware/<name>.log` files. Manifest JSON fields are additive within v2.

- `format: "beam-studio-bug-report"`, `version: 2`, `createdAt` (ISO UTC), `app: {version, platform, language, swiftrayVersion, wasmVersion, wasmRevision}`.
- `system: {os, osVersion, release, arch, cpu, logicalCores, totalMemoryBytes, freeMemoryBytes, estimatedMemoryGiB, ips, antivirus, userAgent, timezone}`. Optional values are omitted or null.
- `device: {model, version, source, ipaddr, uuid, st_id, alive} | null` uses an allowlist. `firmware: [{name, status, bytes?, reason?}]` uses saved, skipped or failed. An empty list means no selection.
- `engine: {preference, events: [{at, stage, engine, status, durationMs?, error?}]}`. Engine is swiftray, fluxghost or wasm. Stage identifies conversion, SVG division or simulation. Only operations, never preloading or preference reads, enter the history. Use legacy evidence when history is absent, labeling inferences.
- Unknown keys are inert. Parse trusted section boundaries, bound decompression and display text. Never extract paths to disk.

## Performance and packaging

Write with JSZip. Reserve space for remaining firmware logs and label any retained tails. Limit transfer inactivity to ten seconds with an outer deadline per file and a 45 second collection budget. Read up to 64 entries in a single-volume ZIP32 using stored data or deflate-raw (requires browser DecompressionStream). A legacy ZIP must have one TXT candidate. Validate names, counts, sizes and CRC, and bound actual decompressed bytes with a streaming reader. Reject ambiguous reports and unsafe paths. Limits are 100 MiB archive, 32 MiB text, 256 KiB manifest, 16 MiB per firmware log and 64 MiB combined. Defer parsing and packaging until requested. Bound collection time, text, firmware and decompressed bytes. Keep the reader compatible with the writer limits and identify truncation. No extra native dependencies. The desktop picker already materializes the selected Blob in `apps/app/src/implementations/dialog.ts` before the reader applies its size check.

## Rollout

Review the writer, reader and tests together. Verify a local ZIP round trip and real prior formats before release. Retain the legacy payload so older support tools can still read it.

## Open decisions

1. Confirm retention guidance with support before distributing collected archives outside a ticket.
2. Revisit signed sharing only if requested. There is no remote review service.

## Risks and follow-ups

The current Swiftray server has an empty downloadLog handler in src/server/swiftray-server.cpp. An unsupported reply yields an unavailable entry, never a fabricated file. The manual TXT and ZIP omit captured images, hide credential fields and preserve auto-save options without the backup directory. A pre-existing log may include personal details or IPs. Neither a stack trace nor a registered security product proves the cause. Hardware access, OS permissions and browser APIs differ. Test Windows and actual firmware separately before release.

## Test plan

- Scenarios 1, 2, 4 — `helpers/bug-report/review/index.spec.ts`, `app/actions/beambox/svgeditor-function-wrapper.spec.ts` and `app/components/dialogs/BugReportReview/index.spec.tsx` cover parsing, bounds, unsafe archive paths, malformed inputs, routing, inert text, search and copy. On 2026-12-14 all 45 prior TXT reports parsed locally without copying any customer data into the repository. All 45 included model and path preferences, 44 the last installed version, 34 a matching discovered device and 15 sent-command hints. An offline Chrome check switched through all five tabs of the isolated dialog with synthetic data at 1280×1080 and 390×844.
- Scenarios 2, 3 — ZIP round trip, old/new player, partial failure, no selector, changing selector, active jobs, queue contention, hung control, cancelled handshake, cancellation, current consent and upload regression tests.
- Scenario 5 — `apps/app/src/implementations/os.spec.ts` covers platform-specific diagnostics, denied and timed-out queries and registered Windows product names. `helpers/bug-report/archive.spec.ts` exercises web fallback and a complete read-back through the reader. Validate on representative machines before release.
