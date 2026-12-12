# Preprocessing Engine 2.0 preference

| Field | Value |
| --- | --- |
| Status | Implemented locally. Targeted Jest and web Cypress passed |
| Author | Codex for FLUX Product |
| Created | 2026-12-12 |
| Target product | Beam Studio web and desktop |
| Owner area | Preferences, startup and SVG import configuration |
| Related code | `packages/core/src/web/app/actions/beambox/beambox-preference.ts`, `packages/core/src/web/app/actions/beambox/beambox-init.ts`, `packages/core/src/web/app/stores/globalPreferenceStore.ts`, `packages/core/src/web/app/components/settings/categories/Editor/Performance.tsx` |
| Companion PRD | [SVG preprocessing and vector simulation](svg-preprocessing-v2.md) |
| Related study | [SVG preprocessing corpus](svg-preprocessing-corpus.md) |

## Summary

Offer **Preprocessing Engine 2.0** (前處理引擎 2.0) in Preferences → Editor → Performance. New profiles start with it enabled. Existing profiles keep the previous behavior and get one invitation to opt in. Explain that imported SVGs may look slightly different and that the user can change this choice later.

## Background and current state

Paths below are relative to `packages/core/src/web/` unless they start with `apps/`.

- `app/actions/beambox/beambox-preference.ts` initializes preferences before the editor mounts. Its deep default merge fills missing fields on upgrades. An unconditional enabled default would affect every upgraded installation.
- `app/actions/beambox/beambox-init.ts` sequences consent, change log, path engine upgrade and announcements. Its first visit covers setup and browsers without a recorded version. `app/pages/InitializeMachine/utils/exitSetup.ts` marks successful first-time setup with `new-user`. `app/pages/Beambox.tsx` starts dialogs in the editor.
- `helpers/initialization/showUpdatePathEngineDialog.ts` applies only to desktop with Swiftray. The new switch is independent of the path calculation engine. `app/actions/tabController.ts` identifies the first desktop editor and excludes utility tabs.
- `app/components/settings/categories/Editor/index.tsx` renders Performance in both layouts. `app/components/settings/shared/hooks/useSettingStore.ts` stages choices. `app/components/settings/modal/SettingsModal.tsx` applies or discards them.
- `apps/web/src/implementations/storage.ts` uses shared localStorage. `apps/app/src/implementations/storage.ts` can read electron-store without using the renderer cache. `apps/app/src/node/tabManager.ts` forwards global preference changes to sibling views. Web's `apps/web/src/implementations/communicator.ts` only delivers events in the current page.

## Goals and non-goals

- Keep the familiar import outcome for existing profiles until they explicitly opt in. Give new profiles the new default before their first import. Remember a decision across reloads and documents.
- Avoid duplicate questions in multiple tabs and preserve first-run onboarding. Handle incomplete or inaccessible data conservatively.
- This preference does not rewrite open documents, select FLUXGhost or Swiftray, change path calculation, change file formats, or define the implementation of SVG preprocessing.

## Scenarios and acceptance criteria

| ID | Steps | Expected outcome |
| --- | --- | --- |
| P1 | Start web with a clean local profile or finish first-run desktop setup. Open Preferences → Editor → Performance. Restart. | The switch is on before importing. No preprocessing upgrade prompt appears, including after setup reloads. A subsequent explicit off survives reopening. |
| P2 | Open an established profile with an installed version and no preprocessing key. Answer any existing consent or change-log questions. | Before a decision the engine is off. One localized prompt identifies the new engine, warns that imported SVGs may differ slightly and provides the settings path. The question is available on web without Swiftray. |
| P3 | Choose Enable. Restart the editor or open another document. Repeat using Keep Current, Esc, or closing the tab before answering. | Only Enable turns it on. All other outcomes stay off. None of the choices triggers a second prompt on a later launch or version update. |
| P4 | Open Preferences in either layout. Toggle the switch, cancel, then toggle again and apply. | Cancel retains the saved choice. Apply changes the next operation without restarting or changing an open drawing. Path engine and clipping settings remain unchanged. |
| P5 | Start two editor tabs at the same time. Change the preference in one tab while Preferences is open in the other. | The first desktop editor or one browser tab asks. Other tabs follow saved changes without echoing writes. An unsaved local edit stays staged. |
| P6 | Read the option before storage is available or with a malformed value, then try with explicit true and false. | Reads never throw and only a stored boolean true enables the feature. Explicit choices survive upgrades, setup flags and display language changes. |

## Must not change

| Shared file or entry point | Caller and preserved behavior |
| --- | --- |
| `app/actions/beambox/beambox-preference.ts` | `app/stores/globalPreferenceStore.ts` — the initial record still exists before store creation, retains ink, ruler and toolbar defaults, and migrates legacy keys. |
| Same | `app/actions/beambox/beambox-init.ts` — numeric-to-boolean migration and setup flags retain their existing lifetimes. |
| Same | `app/components/settings/shared/hooks/useSettingStore.ts` — Apply persists staged changes, errors stay available for retry and Cancel does not write. |
| `interfaces/Preference.d.ts` | `app/stores/documentStore.ts` — no additional document field or project serialization. |
| Same | `app/stores/globalPreferenceStore.ts` — existing preference keys, payloads and listeners retain their types. |
| `app/stores/globalPreferenceStore.ts` | `app/components/settings/categories/Editor/Workarea.tsx` — web toolbar viewport defaults continue to respond to changes. |
| Same | `app/components/settings/shared/hooks/useSettingStore.ts` — staged values take precedence over changes from other tabs. |
| Same | `apps/app/src/node/tabManager.ts` — existing IPC event and payload remain unchanged, with no echo. |
| `app/actions/beambox/beambox-init.ts` | `app/pages/Beambox.tsx` — consent first, first-visit onboarding remains uninterrupted, upgrades still get change logs and announcements. |
| Same | `apps/app/src/implementations/beamboxInit.ts` — startup settles on dismissal so OS compatibility checks continue. |
| `app/components/settings/categories/Editor/Performance.tsx` | `app/components/settings/categories/Editor/index.tsx` — both layouts retain existing settings and independent Swiftray visibility rules. |
| `interfaces/ILang.ts` and the 23 packs listed by `app/lang/index.ts` | `app/lang/createI18n.ts` — both renderers retain language selection, other translations and existing path-engine messages. |
| Same | `helpers/useI18n.ts` — the setting and warning update in the selected language. |
| `interfaces/ILang.ts`, `app/lang/en.ts` and `app/lang/zh-tw.ts` | `app/components/beambox/PathPreview/usePreviewLabels.ts` — keep the existing whole-group English fallback where no preview translations exist. |
| Same | `app/components/beambox/PathPreview/PathPreview.tsx` — keep ordinary Paths and 3D labels while distinguishing the local vector estimate, its limitations and its unsupported-content fallback. |
| `app/actions/beambox/{beambox-init,beambox-preference}.spec.ts` | Core Jest — keep setup, consent, upgrade, toolbar and legacy-default checks. |
| `app/components/settings/categories/Editor/index.spec.tsx` and its snapshot | Core Jest — preserve other editor controls and their staged effects. |
| `apps/web/cypress/support/commands.ts` | `cy.landingEditor` callers — preserve existing user fixtures and startup checks while explicitly retaining the old engine. |
| `apps/web/cypress/e2e/top-bar/flux-id-login.spec.ts` | Its private session initializer — retain the sign-in, cookie and account test flow without an unrelated prompt. |

## Design

A single profile key records both the preference and whether migration is complete. Do not add it to the blanket default merge. On the first creation of preferences without an installed version, initialize true. Explicit first-run setup can initialize a missing key as well. Keep existing boolean values, including false. On a previously installed profile leave a missing value absent until the editor is allowed to ask. The global store exposes it as off in the meantime.

After existing startup dialogs, skip first visits and non-primary desktop tabs. Claim the question by re-reading the current profile and saving false while the key is absent. On browsers with Web Locks, serialize that short claim across tabs. Release the lock before waiting for an answer. A fallback uses a synchronous read, write and verification. If the claim cannot be persisted, keep the feature off and skip the prompt. Use the standard Alert UI with the current setting focused by default. Escape follows the safe dismissal action. Only the explicit Enable button writes true.

Use the existing settings store and IPC flow. On web, mirror saved changes to this one key when another window writes localStorage. Do not overwrite unfinished settings edits. Import consumers use a small synchronous storage reader without importing the editor, UI or preference store.

## Data contracts

- Storage key `beambox-preference`, optional boolean field `svg-preprocessing`. Missing on upgrade means off with an invitation pending. Stored false covers decline, dismissal and a manual disabled setting. Stored true covers a fresh default or explicit activation.
- `helpers/svgPreprocessingPreference.ts` exports `isSvgPreprocessingEnabled(): boolean`. Read current storage without the desktop cache. Return false when unavailable, malformed or missing. No persistence occurs in this reader.
- Keep settings control ID `svg-preprocessing` stable and bind its description to the switch. Reuse existing localized action labels and settings category names.
- All 23 settings packs provide a switch label, warning and invitation, with `%s` for the localized route. The companion preview uses the optional fields `beambox.preview_modes.local_paths`, `local_paths_hint` and `local_paths_unsupported` in the two existing preview groups. Other locales keep the existing preview fallback.

## Performance and packaging

No new dependency, service or IPC channel. No remote lookup. Read the setting once per operation. Lock duration is limited to migration, independent of user response time. Store only the boolean in the profile.

## Rollout

1. Ship the preference migration, localized switch, startup prompt and synchronous reader alongside the import integration.
2. Verify the new and established profile paths on web and desktop. Keep the old path available through the switch. Changes affect subsequent operations.

## Open decisions

1. ~~Does closing the dialog opt in?~~ 2026-12-12 — only explicit activation enables the engine on an existing profile.
2. ~~Should this share the desktop path-engine preference?~~ 2026-12-12 — the new control is independent and available on both platforms.

## Risks and follow-ups

A clean browser or a profile reset behaves as a new local installation. Older browsers without lock support cannot guarantee cross-process exclusion during exactly simultaneous startup. Avoid changing existing startup flags or prompting during setup. Profile storage failure must never select the new code path by accident.

## Test plan

- P1, P2 and P6 — Jest migration and reader tests with fresh, upgraded, explicit, invalid and inaccessible states.
- P2, P3 and P5 — startup, dialog, multiple-tab claim and synchronization tests. Confirm dismissals complete startup and preserve the saved off state.
- P4 — settings component and staged-store tests, including localized labels and existing editor snapshots.
- P1–P4 — `apps/web/cypress/e2e/preference/svg-preprocessing.spec.ts` using editor launch fixtures, real keyboard dismissal and preference application. Desktop follow-up covers first editor selection and propagation across document tabs. No machine is required.

On 2026-12-12, 12 targeted core Jest suites passed with `--runInBand`, covering 108 tests and four snapshots. The editor snapshot changes contain only the new switch.

On 2026-12-12, the three Cypress scenarios passed on the web editor in headless Electron 138 with retries disabled in 22 seconds. They covered clean-profile activation, an upgrade dismissed with Esc, explicit activation, Cancel, Apply and reload. Desktop application tab coordination remains covered by unit tests.
