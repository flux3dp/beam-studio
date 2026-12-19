# Welcome navigation

| Field | Value |
| --- | --- |
| Status | Implemented and verified locally on macOS Electron and web |
| Author | Codex |
| Created | 2026-12-19 |
| Target product | Beam Studio desktop and web |
| Owner area | Welcome |
| Related code | `packages/core/src/web/app/pages/Welcome.tsx`, `Welcome.module.scss`, `packages/core/src/web/app/components/welcome/UserInfo.tsx`, `UserInfo.module.scss` |

## Summary

Group the eight Welcome destinations under Documents, Resources and Community. Keep the account and regional store separate so the user can scan the navigation by task.

## Background and current state

Before this change, `app/pages/Welcome.tsx` rendered a flat list on desktop and a horizontal capsule strip on phones. The fixed account area and optional shop left little vertical space in short windows. The old sidebar rule in `app/pages/Welcome.module.scss` set a flex basis of 240 or 280 px, but long content could increase its minimum width.

## Goals and non-goals

Make each group easy to find, distinguish selection from focus, and keep all controls reachable with long translations. Retain the existing actions, content, document tabs, regional availability and mobile navigation.

## Scenarios and acceptance criteria

1. Open Welcome at 1280 × 800. Read the following groups in order, each announced by its visible heading. Select a destination from each. Only the current internal page has a selected surface and `aria-current="page"`. Returning to Welcome restores that page.

   | Heading | Destinations in keyboard order |
   | --- | --- |
   | Documents / 文件 | Recent Files, My Cloud, Templates |
   | Resources / 資源 | FLUX 101, Help Center, Ask Beamy |
   | Community / 社群 | Follow Us, Design Market |

2. Starting on Help Center, activate Design Market or the regional shop. Each opens its existing external destination with a visible outward arrow. The selected page and session value stay unchanged. Outside TW and North America the shop leaves no empty footer.
3. At 900 × 600, try German, a long account name and Tab navigation through the final item. The 240 px sidebar keeps the content width stable. Longer labels wrap, focus stays visible and the menu can scroll without moving the main panel. At 1024 px wide the sidebar is 280 px. The account remains operable signed in and signed out.
4. Resize to 600 px wide or less. Only the existing capsule strip appears. Its order, selected item, external links and touch actions remain intact. Widening the window restores the groups and retains the selection.
5. Select Follow Us, reload at 768 × 500, then let a signed-in profile with AI credits load. The selected row remains visible as the profile changes height. Scroll up to access the account. Repeat by shrinking a taller window with Follow Us already selected.

## Must not change

Paths below are relative to `packages/core/src/web/`.

- `app/pages/Welcome.tsx` and `Welcome.module.scss` → `app/router.tsx` — preserve the Welcome route, mobile switch, desktop tab strip, browser-copy landing, account, drag and drop, open/new actions and content ordering.
- `app/pages/Welcome.tsx` → `app/components/welcome/TabRecentFiles.tsx` — preserve the `welcome-tab-recent-files` keyboard focus fallback and all other button IDs.
- `app/pages/Welcome.tsx` → `app/actions/beambox/menuActions.ts` — opening FLUX 101 from Help still selects and remembers the embedded course.
- `app/pages/Welcome.tsx` → `app/components/welcome/StartSection.tsx` and `MachineTemplates.tsx` — the course and template shortcuts retain their tab keys and preserve the mounted Beamy conversation.
- `app/components/welcome/UserInfo.tsx` and `UserInfo.module.scss` → `app/pages/Welcome.tsx` — keep the existing login, account and credits dialogs, member link, full accessible name and mobile account controls.
- `interfaces/ILang.ts` and all 23 language packs in `app/lang/` → `app/lang/index.ts` — retain the existing language codes, fallback, links and strings. Only the three section labels are added.
- `app/pages/Welcome.spec.tsx`, `app/components/welcome/UserInfo.spec.tsx` and their snapshots → Jest — preserve existing platform, landing, account and action coverage.

## Design

Display three non-interactive headings above native buttons, with one shared definition of destination order for both layouts. Use consistent icon columns, whitespace between groups, a softly tinted current row with stronger text, and distinct hover and keyboard focus. Align the account area and quieter shop footer to the navigation. Tighten spacing for shorter windows and permit scrolling when needed.

The sidebar uses its available height after the desktop tab strip and header. Navigation rows are at least 44 px high for touch. For fine pointers they step down to 40 px at 672 px of available height and 36 px at 600 px. At 600 px of available height and below the account, menu and shop scroll together. `keepCurrentItemVisible` observes layout changes while a desktop button is current and disconnects when the button is deselected. It leaves keyboard focus elsewhere in the sidebar undisturbed.

## Data contracts

Add `welcome_page.sections.{documents,resources,community}` to each language pack and `ILang`. The `welcome-last-tab` session key and the `select-tab` event continue to use the original destination IDs.

## Performance and packaging

Use local React and CSS with no new runtime dependencies, requests or storage.

## Rollout

Ship the shared view, translations and tests together. No migration or feature flag is required.

## Open decisions

1. ~~Where should templates go?~~ Keep Templates beside My Cloud, preserving the existing order and project workflow (2026-12-19).

## Risks and follow-ups

In the 900 × 700 Finnish test with the regional shop enabled, the menu content exceeded its available height by 16 px. Scrolling keeps the wrapped labels readable. The desktop check covered macOS.

## Test plan

- Scenarios 1–2 — Jest tests for group membership, tab selection, session state and regional links. Inspect selected, hover and focus states in the running app.
- Scenarios 3–5 — Check browser geometry and keyboard navigation across the two width thresholds, with and without the shop. Verify account behavior and mobile snapshots in Jest.

On 2026-12-19 the 23 Welcome, browser copy and language test suites passed (145 tests and 28 snapshots). The macOS build displayed the desktop tab strip and a 280 px sidebar at 1300 × 778. In Chrome the eight label origins measured 64 px from the left at full width and 56 px in the narrow layout. Restoring Follow Us at 768 × 500 placed the row at y = 375–411 after the test profile loaded.
