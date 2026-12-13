# Preprocessing Engine 2.0 preference

| Field | Value |
| --- | --- |
| Status | Implemented and tested locally, 2026-12-14 |
| Author | Codex for FLUX Product |
| Created | 2026-12-12 |
| Target product | Beam Studio web and desktop |
| Owner area | Preferences, startup and SVG import configuration |
| Related code | `packages/core/src/web/app/actions/beambox/beambox-preference.ts`, `packages/core/src/web/app/actions/beambox/beambox-init.ts`, `packages/core/src/web/app/stores/globalPreferenceStore.ts`, `packages/core/src/web/app/components/settings/categories/Editor/Performance.tsx` |
| Companion PRD | [SVG preprocessing and vector simulation](svg-preprocessing-v2.md) |
| Related study | [SVG preprocessing corpus](svg-preprocessing-corpus.md) |

## Summary

Offer **Preprocessing Engine 2.0** (前處理引擎 2.0) in Preferences → Editor → Performance. On web and desktop, start new and upgraded profiles with WASM enabled unless a saved preference says otherwise. Skip the upgrade invitation. Keep the warning about rendering differences in settings.

## Background and current state

Paths below are relative to `packages/core/src/web/` unless they start with `apps/`.

- `app/actions/beambox/beambox-preference.ts` initializes preferences before the editor mounts. Its deep default merge fills missing fields on upgrades. The former invitation wrote false before the user answered, so a dismissal cannot be distinguished from choosing off in settings.
- `app/actions/beambox/beambox-init.ts` sequences consent, change log, path engine upgrade and announcements. Its first visit covers setup and browsers without a recorded version. `app/pages/InitializeMachine/utils/exitSetup.ts` marks successful first-time setup with `new-user`. `app/pages/Beambox.tsx` starts dialogs in the editor.
- `helpers/initialization/showUpdatePathEngineDialog.ts` applies only to desktop with Swiftray. The new switch is independent of the path calculation engine. `app/actions/tabController.ts` identifies the first desktop editor and excludes utility tabs.
- `app/components/settings/categories/Editor/index.tsx` renders Performance in both layouts. `app/components/settings/shared/hooks/useSettingStore.ts` stages choices. `app/components/settings/modal/SettingsModal.tsx` applies or discards them.
- `apps/web/src/implementations/storage.ts` uses shared localStorage. `apps/app/src/implementations/storage.ts` can read electron-store without using the renderer cache. `apps/app/src/node/tabManager.ts` forwards global preference changes to sibling views. Web's `apps/web/src/implementations/communicator.ts` only delivers events in the current page.

## Goals and non-goals

- Use the same default on both platforms before the first import. Remember a decision across reloads and documents.
- Remove preprocessing questions from startup and preserve first-run onboarding. Handle incomplete or inaccessible data conservatively.
- This preference does not rewrite open documents, select FLUXGhost or Swiftray, change path calculation, change file formats, or define the implementation of SVG preprocessing.

## Scenarios and acceptance criteria

| ID | Steps | Expected outcome |
| --- | --- | --- |
| P1 | Start web with a clean local profile or finish first-run desktop setup. Open Preferences → Editor → Performance. Restart. | The switch is on before importing. No preprocessing upgrade prompt appears, including after setup reloads. A subsequent explicit off survives reopening. |
| P2 | Open an established profile without the key, with and without other saved settings. | The switch starts on. No preprocessing question interrupts consent, the change log, or announcements. |
| P3 | Start the web editor with a delayed engine download. Import a file during the download and another after it finishes. Repeat offline and with a failed download. | Editor startup proceeds immediately. Imports wait for the same worker whether a backend is reachable or offline. Subsequent imports use WASM when ready. A failed load permits recovery without changing the preference. |
| P4 | Open Preferences in either layout. Toggle the switch, cancel, then toggle again and apply. | Cancel retains the saved choice. Apply changes the next operation without restarting or changing an open drawing. Path engine and clipping settings remain unchanged. |
| P5 | Start two editor tabs at the same time. Change the preference in one tab while Preferences is open in the other. | Neither tab asks. Other tabs follow saved changes without echoing writes. An unsaved local edit stays staged. |
| P6 | Read the option before storage is available or with a malformed value, then try with explicit true and false. | A missing key defaults on. Malformed values or a thrown read use compatibility mode. Explicit choices survive upgrades, setup flags and display language changes. |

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
| `helpers/svgPreprocessingPreference.ts` | `handleImportFile.ts` — preserve the connection check when the user disables the engine. |
| Same | `importSvg/utils/uploadAndDivideSvg.ts` — determine the route once per import with current storage. |
| Same | `PathPreview/localVectors.ts` — honor a saved off selection for local playback. |
| Same | `globalPreferenceStore.ts` — resolve the same value in web storage listeners and initial state. |
| `helpers/initialization/showSvgPreprocessingDialog.ts` (removed) | `beambox-init.ts` — keep the separate path engine question and all unrelated startup ordering. |
| `helpers/svg-preprocessing/client.ts` and `assets/assets/svg-preprocessing/worker.mjs` | `beambox-init.ts` — an enabled web editor can initialize without sending a document or delaying launch. |
| Same | `preprocess.ts` — preserve serialized imports, timeouts, idle disposal and fresh-worker recovery. |
| Same | `PathPreview/localVectors.ts` — preserve cancellation, data transfers and simulation records. |
| `helpers/svg-preprocessing/revision.ts` | `client.ts` — fingerprint all three runtime files together. |
| Same | `AboutBeamStudio.tsx` and `AboutInfo.tsx` — keep the packaged version visible without creating an engine. |
| `importSvg/utils/uploadAndDivideSvg.ts` | `importSvg/index.tsx` — preserve normalized XML, file paths, layers, placement and one complete result. |
| Same | `importStl/importSvgFile.ts` — preserve single-layer division and bitmap output. |

## Design

Initialize missing keys through the ordinary preference merge. Preserve saved true and false, including false left by the former invitation. Use the existing settings store, storage listener and desktop IPC to apply manual changes.

Start a background initialization request only on entry to the enabled web editor. The worker acknowledges after loading its bundled module. No synthetic SVG or user file is needed. Share that worker with subsequent divisions and simulations. Await the pending initialization for the first SVG import, including on connected devices. This keeps native labels and linked resource handling consistent regardless of download timing. A failed load or unsupported document uses the existing whole-file fallback and connection gate. Desktop loads the packaged runtime on demand. See the [engine contract](svg-preprocessing-v2.md).

## Data contracts

- `beambox-preference.svg-preprocessing` is optional for older records. A missing key means enabled. An explicit false disables it.
- A worker request with `kind: 'initialize'` returns `{ ok: true }` or the existing failure shape. The divider and simulation payloads are unchanged.
- Preserve the settings control ID, localized switch label and rendering warning. Remove the unused invitation translation.

## Performance and packaging

No startup wait or additional dependency. The enabled web editor downloads the versioned worker, loader and binary once via the shared client. Retain the 30-second timeout and 60-second idle disposal. Release heaps over 256 MiB after import. See the engine contract for the revised import budgets. No prefetch on the homepage or in a disabled profile.

## Rollout

Ship the preference migration, web initialization and worker revision together. Retain the manual off switch and the compatibility converter.

## Open decisions

1. ~~Does closing the dialog opt in?~~ Superseded 2026-12-13. Remove the invitation and preserve every saved boolean.
2. ~~Should this share the desktop path-engine preference?~~ 2026-12-12 — the control is independent on both platforms.

## Risks and follow-ups

The old profile format cannot distinguish dismissals from manual opt-outs. Preloading uses bandwidth in enabled web editors. Compatibility conversion still requires the backend.

## Test plan

- P1, P2 and P6 — test fresh, upgraded, explicit, malformed and inaccessible preference states in Jest.
- P3 — test initialization, reuse, connection routing, failure and recovery. Exercise the actual engine offline in `apps/web/cypress/e2e/right-panel/svg-engine-local.spec.ts`.
- P4 and P5 — verify Apply, Cancel, reload, cross-tab propagation and no invitation using store tests and `apps/web/cypress/e2e/preference/svg-preprocessing.spec.ts`.

On 2026-12-14 the importer also waited for a pending initialization on connected profiles. The six preference and local import scenarios passed in Cypress Electron.

On 2026-12-13, 70 selected core suites passed 725 tests and 12 snapshots. Both web Cypress specs passed all five cases in the embedded Electron runner and in separate Chrome runs. With a deliberately delayed binary, Chrome used the connected parser for the first import and WASM after initialization. Without a connection the same import shared the pending request. A simulated download outage released the failed worker and the next import succeeded after service resumed.
