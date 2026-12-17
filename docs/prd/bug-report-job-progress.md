# Progress after an acknowledged start

- Status: Implemented, hardware validation pending
- Author: Beam Studio
- Created: 2026-12-14
- Target product: Beam Studio desktop and web
- Owner area: Work Manager and Bug Report Review
- Related code: packages/core/src/web/helpers/job-history/observer.ts, packages/core/src/web/helpers/bug-report/{jobProgress,archive}.ts, packages/core/src/web/app/components/dialogs/BugReportReview/Summary.tsx

## Summary
Add an optional, bounded timeline of the selected machine's most recent accepted job to a manually exported V2 report. Support can tell when progress last moved and when the machine last answered.

## Background and current state
Work Manager already correlates Dashboard and discovery observations and distinguishes an observed result from an unknown ending. A final percentage alone cannot distinguish missing reports, a pause, or waiting for a completion signal.

## Goals and non-goals
Follow accepted work automatically within that tab. Reuse existing evidence. No new polling, background service, user alert, retry, new permanent store or automatic transmission.

## Scenarios
- A user closes Dashboard and progress remains at 62%. Later discovery replies are visible independently of the last progress change.
- At 100% without a terminal reply, support sees pending confirmation. Pauses, alarms, confirmed outcomes, a lost connection and an unobserved end remain distinct.
- On a new start, no observations from a previous job or another selected machine are inherited.

## Acceptance criteria
A V2 ZIP round trip preserves report times, percentages and outcome. Replayed discovery, wrong sessions and stale terminal events cannot advance the timeline. Omit it when no machine is selected, no record exists in this tab or history is off. Legacy files and malformed optional data open without this section.

## Must not change
The observer retains its filters, writes, release locks and timers for all callers. Archive collection still snapshots selection before awaiting firmware. The viewer preserves TXT and V2 compatibility. Existing issue extraction, device selection and engine events are unaffected. No machine identifiers, paths, file names, session IDs or raw error text in this additional field.

## Design
Keep the latest accepted run per machine, up to four machines. A start replaces the prior run for that machine. Save transitions, a periodic sample when replies continue and the latest reply. Keep the first sample and a rolling tail. Only the matched selected machine is exported. Display the summary and expandable events under diagnostics, with an allowlisted, relative-time copy summary.

## Data contracts
Optional manifest.jobProgress contains acceptedAt, status, lastChangedAt when known, optional endedAt and samples (at, source, status, optional percent). Times are UTC epoch milliseconds. A lost connection is the observer's timeout. Other unknown outcomes remain unknown. Validate values on import and ignore malformed timelines.

## Performance and packaging
At most four in-memory entries and 32 samples each. No new dependency. No new log files or RPCs.

## Rollout
Ship as a backwards-compatible optional field. No migration.

## Open decisions
None for this scope.

## Risks and follow-ups
Tabs and app restarts lose observations. Disabled or unavailable history limits coverage. A constant progress value is evidence only, never a failure diagnosis.

## Test plan
Exercise repeated progress, expiry, paused and alarm states, 100% without confirmation, terminal, replacement, independent devices, stale data, malformed imports and a ZIP round trip. Inspect the viewer with synthetic data.
