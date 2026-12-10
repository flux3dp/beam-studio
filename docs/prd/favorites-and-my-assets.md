# Favorites and My Assets

| Field | Value |
| --- | --- |
| Status | Implemented on branch simon, 2026-12-10 — awaiting product-owner review. All three rollout steps are built for the web app and the desktop renderer: Choose favorites in Icons and the My Assets manager (built-in favorites, removal, Clear library, Reset, cross-tab refresh, keyboard), Save selection with naming, filtering and an independent insert, and account-scoped online references through the existing authenticated import. Storage is the renderer's Web Storage, not the proposed IndexedDB database (see Data contracts). Release checks that need a packaged build, a tablet or the provider's terms are listed under Implementation status. |
| Author | Product design (Codex, UI/UX designer role) |
| Created | 2026-12-10 |
| Target product | Beam Studio 2D Elements library on desktop, web, tablet and phone |
| Owner area | Elements, canvas selection and local storage |
| Related code | `packages/core/src/web/app/contexts/ElementPanelContext.tsx`, `packages/core/src/web/app/components/dialogs/ElementPanel/`, `packages/core/src/web/app/widgets/ElementPicker/index.tsx`, `packages/core/src/web/helpers/api/flux-id/nounProject.ts`; built: `packages/core/src/web/helpers/myAssets/` (storage, store, account buckets, capture, fragment, insert, names), `packages/core/src/web/app/components/dialogs/ElementPanel/MyAssets/` (section, rows, save form, choose-favorites bar, library context) |
| Source finding(s) | [40-M2, Elements library](../../uiux_analytics/40-elements-library.md), [implementation index](../../uiux_analytics/00-all-findings.md) |
| Companion PRD | [Project templates](project-templates.md) shares the Elements navigation. Opening a project and inserting a reusable asset are separate actions. |
| External repos | None for local collections. Existing FLUX ID icon service for online icon insertion. Cross-device sync would require new account storage. |

## Summary

Let a studio keep a library icon beyond its next twelve uses and reuse a vector logo from the canvas at its original size. Put both in **Elements > My Assets**. Saving a favorite records a reference. Saving selected artwork explicitly creates a reusable local copy. Opening a project, inserting an icon and saving a selection should each take a deliberate, distinguishable action.

## Background & current state

Code references were checked at `5e5168a7e` on `r5/prd`. Core paths below are relative to `packages/core/src/web/`. The audit gives 40-M2 confidence 55 and cost M–L. Its signed-in walkthrough was inferred from code. The studio scenarios below are hypotheses for usability testing.

- `app/contexts/ElementPanelContext.tsx:154–246` (line numbers as built) reads up to twelve entries from `elements-history`, deduplicates, prepends and truncates. `Element/BuiltinElement.tsx` and `Element/NPElement.tsx` in `app/components/dialogs/ElementPanel/` call addToHistory before selection. A user has no way to pin one of these entries.
- The built-in asset folders under `app/icons/shape/` contain 425 SVG files across six folders. The provider initializes `hasLogin` from `getCurrentUser()`, listens for `update-user`, and adds NP-only main types for signed-in users. On login change it refreshes the current search. `helpers/api/flux-id/base.ts` can emit user updates on an email change. A collection scoped to a person needs an identity check on that event.
- `ElementPanelContext.tsx:366` matches whole localized category labels locally, supports English keywords/aliases, and fetches online results for eligible signed-in searches. `SearchBar.tsx` submits on Enter outside IME composition. `MainContent.tsx` has login-dependent examples and an empty-result sign-in message. Commits `1e2da8042` and `122ef9c93` landed after the audit.
- `GridContent.tsx` combines built-ins and signed-in Noun Project rows. `TileGrid.tsx` gives each section one tab stop with arrow navigation. The keyboard tile work landed in `e2185a2d9`. Built-ins have localized shape or subcategory/variant names. `interfaces/INounProject.ts` provides an ID and thumbnail URL, with no guaranteed human title.
- `ElementPanel.tsx` delegates to `utils/importElement.tsx`. The standalone library places inserts beside an open drawer, closes on tablet/phone, full coverage or inner engraving, and frames a phone insertion. These behaviors landed in `ad4257236` and `c95a9979a`. The same panel content inside `app/widgets/ElementPicker/index.tsx` instead returns an icon key to a generator.
- `helpers/api/flux-id/nounProject.ts` performs credentialed term and ID requests. `utils/importElement.tsx` marks NP paths with `data-np="1"`. `app/svgedit/utils/nounProject.ts` identifies marked ancestors and `helpers/file/export/utils/nounProject.ts` handles protected artwork in exports. A stored independent SVG copy of that artwork would bypass the existing import boundary.
- `apps/web/src/implementations/storage.ts` uses localStorage. `apps/app/src/implementations/storage.ts` uses electron-store and broadcasts settings changes. Neither existing history list is an appropriate place for user artwork bytes. Checked while building: the repository has no IndexedDB code and no web project recovery store; its larger local data (the web font catalog, presets, maintenance records) goes through that same storage manager. electron-store reads and writes its whole settings file on every access, so artwork bytes do not belong in it either.

## Goals & non-goals

- Retrieve a consciously saved icon after history rolls over. Let signed-out users keep built-ins and their own supported 2D artwork.
- Preserve physical scale, filled/outline geometry and proportions when inserting a saved selection into another project. Support brand marks composed of simple paths or shapes, including groups.
- Exclude account sync, folders, bulk file upload, personal bitmaps, live text/font packaging, 3D objects and storing laser settings. The canvas remains the place to edit source artwork. Projects with multiple operation layers belong in a .beam file.

## Scenarios

| ID | Situation |
| --- | --- |
| A1 | A teacher repeatedly uses a star in classroom projects. Other students' icon choices push it out of Recently Used. |
| A2 | A Beambox II business owner wants the same 35 mm outlined logo in several orders. Its internal holes and proportions matter. |
| A3 | A returning FLUX ID user favorites an online icon, works offline and later signs into a different account in the same browser. |
| A4 | A tablet hobbyist cleans up a shared profile and a saved drawing contains an unsupported object. |

## Acceptance criteria

**A1 — keep an icon without drawing it**

1. Signed out, open Elements, search `star`, choose **Choose favorites**, then activate one result. See and hear its selected state. The drawing, undo count and Recently Used order stay as they were. Activate it twice more and finish with it selected.
2. Choose Done. Insert thirteen other distinct icons normally. Reopen the app and visit My Assets > Favorites. The star appears once and opens with one activation. Its ordinary canvas size, layer color, placement, selection and single Undo match inserting the same icon from Icons.
3. Remove it from Favorites. Undoing a canvas insertion leaves library membership alone. The icon is still available in the built-in library. A generator's More icons picker continues to select into the generator without a favorite-management mode.

**A2 — save and insert a logo**

1. Select a 35 mm wide vector group on one editable laser layer, with a rotated path and a hole. Open Elements > My Assets > Save selection. Enter **Shop seal** and save. The preview matches the selected group. The drawing and system clipboard are untouched.
2. Open a different project. Filter My Assets by `seal`, insert Shop seal on a visible editable laser layer and measure 35 mm on the canvas. Relative positions, cutouts and fill/outline match. It uses the destination layer color and parameters. The result is selected and one Undo removes only the new copy.
3. Edit one inserted copy. Insert again. The stored original is still 35 mm. Remove its record. Both previously inserted copies still load from their own .beam project without the library.
4. Save another item with an existing name. The name dialog requests a different name and preserves the first logo. Canceling at any point makes no asset, layer or history entry.

**A3 — online icons and identity**

1. As account A, favorite a Noun Project result. Observe that favoriting sends no ID-download request. Restart, sign into A on the same profile, open My Assets, then insert the icon. The ordinary authenticated import runs once and the inserted object retains its protection marker.
2. While disconnected with A still identified, the reference can be removed but cannot insert from a saved SVG. On reconnect, Retry obtains the icon through the existing service. If the service denies it or it disappeared, keep a removable reference and report failure. Do not announce a successful canvas insert.
3. Sign out or switch directly from A to B during a pending load. A's online favorites and pending result disappear. Returning as A restores the references. Device-local built-ins and explicitly saved artwork follow the shared-profile disclosure. Sign-in alone uploads nothing.
4. Select that protected icon, a disassembled marked path or a group containing either. Save selection explains why the selection is ineligible and writes no artwork or preview.

**A4 — tablet, unsupported selections and cleanup**

1. Open My Assets at 375 or 768 px with no machine. With no selection, read the instruction. Select text plus a vector, then two shapes on different layers. Each selection has an actionable reason it cannot be saved. Selecting one supported group enables Save selection.
2. Enter an asset name in Chinese with an IME. Confirm only after composition is complete. Filter with a substring of the saved name. Clearing the filter returns all items. It sends no library query to the online service.
3. Cancel Remove and Clear library once, then confirm Clear library with another tab open. Counts reach zero in both tabs, including hidden account-specific references on this profile. Existing documents, built-in icon inventory, Recently Used and web recovery copies survive this library-specific operation.
4. Simulate a storage failure during save. The form keeps the name, drawing and selection. Free space and retry once. Exactly one item appears.

## Must not change

Directory for panel files in this table is `app/components/dialogs/ElementPanel/`. New feature-specific storage, capture and insert routines live behind the standalone canvas library.

| Planned shared seam | Caller — regression contract |
| --- | --- |
| `ElementPanel.tsx`, activate standalone library modes (built 2026-12-10: a My Assets section after Templates, `ElementLibraryProvider` around the content, and `insertAsset` with the same placement and phone framing as `insertElement`) | `app/components/beambox/SvgEditor/SvgEditor.tsx` — Icons remains the default. Existing 3D extrusion, phone framing and return focus on close still work. In inner engraving there are no sections and no library context, so the Icons interface is exactly as before. |
| `ElementPanelContent.tsx`, optional section navigation (not changed: My Assets uses the `sections` prop the Templates work added) | `ElementPanel.tsx` — wide drawer and phone sheet keep their normal open/close behavior. A Templates tab can coexist independently. |
| Same panel content | `app/widgets/ElementPicker/index.tsx` — return a single compatible shape key and focus More on close. No canvas-asset or project actions in this embedded browser: it passes no sections and has no library provider, so no Choose favorites either. |
| `app/contexts/ElementPanelContext.tsx`, `selectElement(shapeKey, select?)` (built 2026-12-10): an optional select function stands in for `onElementSelect` | `Element/BuiltinElement.tsx`, `Element/NPElement.tsx` — call it with one argument, unchanged: the host's `onElementSelect`, the close rule, the added-to-canvas count and the double-activation guard as before. `app/widgets/ElementPicker/index.tsx` — still closes after a pick. |
| `Element/BuiltinElement.tsx`, explicit standalone choose-favorites mode (built 2026-12-10; the name helpers moved unchanged to `Element/elementName.ts`) | `GridContent.tsx` — activating an ordinary category/search tile adds the usual history entry and selects the canonical folder/file key. Outside choose mode the tile has no `aria-pressed` and no star. |
| Same built-in tile | `MainContent.tsx` — Recently Used still resolves the localized name and calls its usual selection callback outside choose mode. |
| `Element/NPElement.tsx`, same mode (built 2026-12-10) | `GridContent.tsx` — normal signed-in results still load their thumbnail, respect failure/unready state and use the authenticated insert path. |
| Same NP tile | `MainContent.tsx` — recent online icons retain the same login filter and roving focus. |
| `Element/Element.module.scss`, `.choosing` and `.favorite-mark` (built 2026-12-10) | `BuiltinElement.tsx`, `NPElement.tsx`, `Skeleton.tsx` — tiles outside choose mode keep their size, border, hover and focus ring. |
| `MainContent.tsx`, `ChooseFavoritesBar` at the top of the results (built 2026-12-10) | `ElementPanelContent.tsx` in the canvas drawer — the bar sits above the sign-in banner, search hints and results. `app/widgets/ElementPicker/index.tsx` — the bar renders nothing without a library provider, so the picker's DOM and the `MainContent` snapshots are unchanged. |
| `sections.ts`, `MY_ASSETS_SECTION_KEY` (built 2026-12-10) | `ElementPanelContent.tsx`, `SectionTabs.tsx` — Icons and Templates keys and their tab/panel ids unchanged. |
| `utils/importElement.tsx`, optional pre-insert authorization check after fetching an online favorite (built 2026-12-10: third argument `{ authorize }`, asked after the icon arrives and before it is placed) | `ElementPanel.tsx` — ordinary 2D icon insertion and 3D extrusion retain their placement, marker rules and success/close behavior; they pass no options, so nothing is checked. |
| `app/components/settings/modal/SettingsModal.tsx`, confirmed Reset Beam Studio (built 2026-12-10: one more line in the confirmation, `clearLibraryStorage()` before `localStorage.clear()`) | `showSettingsModal` — await library erasure before restarting alongside other confirmed reset work. Cancel preserves preferences and every library record. The question stays the alert's title; Cancel stays the default button. |
| `interfaces/ILang.ts` and `app/lang/*.ts` (built 2026-12-10: one new `my_assets` block in `en.ts`, `zh-tw.ts` and `ILang.ts`; the other languages follow in the translation pass) | `app/lang/createI18n.ts` — language switches retain existing icon labels and user-authored names are never translated. |

Expose the new mode through a standalone-only wrapper/context with a neutral default. Keep `TileGrid`, the provider's existing history format, generator pickers, library search algorithm, clipboard, native scene format and third-party API as consumers/dependencies. The local asset inserter must not pass a personal logo through the icon importer that scales content to 500 scene units. As built: the wrapper is `MyAssets/ElementLibraryContext.ts` (default `null`); `TileGrid.tsx`, `GridContent.tsx`, `ElementPanelContent.tsx`, the `elements-history` format, the search, the clipboard and the scene format are untouched; saved artwork goes through `helpers/myAssets/insertArtwork.ts`, never through `importElementToCanvas`; no new persisted `data-*` attribute is written on canvas elements, so `sanitize.js` needs no entry.

## Design

### Save from Icons

Choose favorites sits above results, also available when viewing categories and Recently Used. It switches the current grid temporarily into toggle buttons. This avoids nested buttons, hover-only stars and long-press gestures. A checked star and a pressed state distinguish kept icons without relying on color. Keep search, query, scroll and focus while choosing.

```text
Elements                                    [Close]
[Icons]  [Templates]  [My Assets]
[Search                   star]   [Choose favorites]
star
[star] [star] [star]

Choose icons to keep.                        [Done]
[★ Shape 17] [☆ Shape 18] [☆ Shape 19]
```

Use the tile’s localized accessible name for each toggle. Show the device-local disclosure beside Choose favorites before the first stored choice, as well as in My Assets. Each toggle commits immediately. Done, Esc or closing the drawer exits mode with successful choices retained. If persistence fails, restore the previous check state and announce the error. Favorites can be removed from the original tile or its My Assets row.

### Save a canvas selection

Open My Assets with the intended artwork already selected. The header has **Save selection** with a visible reason when disabled. Read the current selection again on activation. Inspect temporary group members without ungrouping them. `app/components/beambox/SvgEditor/SelectionStatus.tsx` reads those members directly, while `app/svgedit/selection/SelectionManager.ts:35` with its ungroup flag changes the selection. Capture a detached snapshot then show the name dialog. Closing the dialog or changing documents cannot accidentally capture a different selection.

```text
My Assets                                    [Close]
Kept on this device. People using this profile can open your saved artwork.
[Filter my assets                   ]  [Save selection]
Favorites
[star] Shape 17                     [Insert] [Remove]
Saved artwork
[logo] Shop seal · 35 × 18 mm      [Insert] [Remove]
                                      [Clear library]

Save selection
[logo preview]  35 × 18 mm
Name [Shop seal                       ]
[Cancel]                                   [Save asset]
```

Offer a localized default **Artwork %d** using the next free number. Select its text for immediate replacement. Trim whitespace, accept 1–60 grapheme clusters, Unicode and RTL text. Enforce case-insensitive, NFC-normalized uniqueness among saved artwork in the profile. Confirm the name at commit, including two tabs saving simultaneously. A same-name favorite or a different selection with a different name is allowed.

Capture one or more visible 2D vector shapes on the same editable ordinary laser layer. Accept plain paths, rectangles, circles, ellipses, lines, polygons, polylines and groups composed solely of these. Preserve transforms, physical dimensions, aspect ratio, strokes, fill rules and holes. A user with text can convert a duplicate to paths first. Reserve images, symbols/uses, dependencies on defs, styled effects, variable text, printing and inner engraving for future formats. Reject the whole unsupported selection with a reason. Detect NP markers on ancestors and descendants before any conversion, preview or persistence.

### Insert, find and manage

Show Favorites first and Saved artwork second, newest first within each. Filter both by localized display name or personal name, using trimmed, normalized, case-insensitive substring matching. Keep the current Icons query when switching sections. No network request, sign-in prompt or English-only validation for this filter.

Each My Assets row has two sibling buttons. The thumbnail and name activate Insert. Remove is secondary. Display the original physical dimensions for saved art and a plain ID label if an online reference lacks a current preview. A favorite's Insert calls the normal 2D importer and uses the existing icon-history shape. A null result in this 2D-only route is a failed insert. Preserve the row, show the error and skip the success announcement, mobile close and history update. Gate the online operation against the current principal again before placing returned artwork. Personal artwork stays in My Assets and never enters the old icon-key history.

Place an independent editable group into the current layer through the usual place-in-view rule. Give each node a fresh canvas ID. One batch includes insertion, placement and selection. Group an ungrouped multi-selection in the copy only. If a single line has zero height or width, preserve that dimension. For content larger than the destination work area, keep its saved size, show its dimensions and disable Insert until a suitable work area is selected. Refuse an unusable target layer before adding anything. Closing/framing follows standalone Elements. In 3D, keep only the existing Icons interface. Within a generator use its existing picker even on wide screens.

```text
Remove “Shop seal” from My Assets?
[Cancel]                                   [Remove]

Clear this device's library?
This removes all favorites and saved artwork from this profile.
[Cancel]                            [Clear library]
```

### States and exact wording

| English | Traditional Chinese |
| --- | --- |
| Icons / Templates / My Assets | 圖示／範本／我的素材 |
| Choose favorites / Choose icons to keep. / Done | 選擇收藏／選擇要收藏的圖示。／完成 |
| Favorites / Saved artwork / Save selection | 收藏／已儲存的圖稿／儲存選取物件 |
| Kept on this device. People using this profile can open your saved artwork. | 素材保留在此裝置。使用此設定檔的人都能開啟您儲存的圖稿。 |
| Filter my assets / No matching assets. / Clear filter | 篩選我的素材／沒有符合的素材。／清除篩選 |
| No favorites yet. Choose favorites in Icons. | 目前沒有收藏。請到「圖示」選擇收藏。 |
| Select artwork on the canvas to save it here. | 在畫布上選取圖稿，即可將它儲存在這裡。 |
| Name / Artwork %d / Save asset / Insert / Remove | 名稱／圖稿 %d／儲存素材／插入／移除 |
| Search / Category name or English keyword / Shape %d | 搜尋／類別名稱或英文關鍵字／形狀 %d |
| Enter a name of 1–60 characters. / This name is in use. Choose another name. | 請輸入 1 至 60 個字元的名稱。／已有同名素材，請使用其他名稱。 |
| Choose vector shapes from one laser layer. / Convert a copy of your text to paths first. | 請在同一個雷射圖層中選取向量圖形。／請先複製文字，再將副本轉換為路徑。 |
| This selection contains protected artwork. Save the icon in Favorites instead. | 選取範圍含受保護的圖稿。請在圖示上使用收藏功能。 |
| This artwork is larger than the work area. | 此圖稿超出工作範圍。 |
| Choose a visible, editable laser layer to insert here. | 請選擇可見且可編輯的雷射圖層，再插入素材。 |
| Added to favorites / Removed from favorites / Asset saved | 已加入收藏／已取消收藏／已儲存素材 |
| Online icon %s / Connect to insert this online icon. / This icon is unavailable. | 線上圖示 %s／請連上網路以插入此線上圖示。／此圖示目前無法使用。 |
| Loading assets… / Saving asset… / Couldn't save. Try again. | 正在載入素材⋯／正在儲存素材⋯／無法儲存，請重試。 |
| Library storage is unavailable. / This library is full. Remove an item to continue. | 無法使用素材庫儲存空間。／素材庫已滿，請先移除一個項目。 |
| This selection exceeds 1 MiB. Choose a smaller selection. | 選取物件超過 1 MiB，請縮小選取範圍。 |
| Remove “%s” from My Assets? / Clear library | 要從「我的素材」移除「%s」嗎？／清除素材庫 |
| Clear this device's library? / This removes all favorites and saved artwork from this profile. | 要清除此裝置的素材庫嗎？／將移除此設定檔的所有收藏與已儲存的圖稿。 |
| Reset will also remove this profile’s favorites and saved artwork. | 重設也會移除此設定檔的收藏與已儲存的圖稿。 |
| Couldn't load this item. / Couldn't remove this item. / Retry / Cancel / Close | 無法載入此項目。／無法移除此項目。／重試／取消／關閉 |

Add the library consequence to the existing app-reset confirmation whenever this feature ships. A fresh library shows both empty instructions. Loading reserves the list space. Storage blocked leaves Icons functional and offers Retry. Signed out, only shared local content appears. The sign-in action lives in the icon browser. Offline built-ins require installed/cached application assets. A missing built-in after an update is a named removable row. A failed online insert leaves the drawer open. No machine is needed for either local action.

Use one column at phone width with thumb-sized controls. Tab sections use arrow keys/Home/End. Preserve the grid's roving tab stop and Space/Enter, set aria-pressed only in choose mode, and keep canvas shortcuts out of text inputs. Name each row action with the asset name. Announce a successful save/remove once, focus the next row or heading on removal, and return to Save selection on cancel. Focus Cancel in destructive confirmations. No hover-only affordances.

## Data contracts

| Record | Stored values and lifetime |
| --- | --- |
| Built-in favorite | Unique key (device, builtin, canonical folder/file). Store added time and schema version. Resolve localized name and thumbnail at display time. |
| Online favorite | Unique key (local principal, np, provider ID). Keep only reference and timestamp. No downloaded artwork, thumbnail bytes, session tokens or signed URLs. Fetch on explicit insert via the existing authorized ID path. |
| Saved artwork | UUID, normalized name/index, physical bounds in mm, schema version, created time, validated vector fragment and a derived small preview. Owner is this profile. Layer power, speed, machine and account IDs are excluded. As built (`helpers/myAssets/types.ts`): a random 128-bit hex id, `name` and `nameKey` (trimmed, NFC, lower-cased), `bounds` in scene units (10 per mm; mm are derived for display), `version: 1`, `createdAt` and `markup`. The preview is drawn from `markup` at display time as an image, so no thumbnail bytes are stored. |
| Local library | Proposed dedicated IndexedDB database in the browser and packaged renderer. Store records per item, with a unique index for personal artwork names. A separate database keeps clear/reset independent from the web project recovery store. Verify sharing across native tabs and survival across packaged app updates before release. As built (`helpers/myAssets/libraryStorage.ts`): the renderer's Web Storage (`window.localStorage`), which the app already uses on both platforms and which Reset already erases, under its own keys `beam-studio-library/favorites`, `beam-studio-library/artwork` and `beam-studio-library/salt`. No new dependency, no IndexedDB wrapper; not the app settings manager, whose desktop electron-store rewrites its whole file on each access. Name uniqueness, counts and budgets are checked against a fresh read inside each write. Web Storage is synchronous and its quota (about 5 MB per origin, shared with the app's own keys) binds before the 20 MiB budget; a refused write is reported, never evicted. Moving to IndexedDB later only replaces `libraryStorage.ts`. |

Use the current session identity on every online read and insertion. Derive a local bucket from a per-profile salt and canonical email (`interfaces/IUser.d.ts` only guarantees email). As built (`helpers/myAssets/principal.ts`): a 64-bit string hash of a random 128-bit salt and the trimmed, NFC, lower-cased email; the salt is created only when the first online favorite is kept, and the email is never stored. A pending insert holds a guard that fails after any sign-out or change of account, even one that comes back; a refresh of the same account's info does not count. A change of email starts a separate bucket. Authorize each insertion through the current provider session and invalidate pending requests on user change. The bucket separates accounts in the interface. Anyone with access to the device profile can access its underlying storage.

Capture geometry relative to the selection bounds in scene units with mm dimensions. Resolve inherited styles into a small allowed vector representation preserving geometry, fill, outlines and holes. Recolor through the destination layer. Reject external URLs, event handlers, CSS references, unsafe markup, missing references, non-finite dimensions and unsupported descendants. Validate again on read. Never serialize a layer wrapper or the complete document. Generate the preview from the accepted representation. Preflight the entire selection and roll back the entire insert on error.

At launch, allow 200 favorites per profile, 100 saved pieces, 1 MiB per encoded fragment and 20 MiB for art and thumbnails combined (built as `helpers/myAssets/constants.ts`; the Web Storage quota binds first, see Local library). Report full/oversize before commit when possible. Never silently evict a kept item. Update the checked state, count or saved row only after the transaction commits. Synchronize sibling views by invalidation and re-read on focus, recheck quota/name inside the transaction, and fence outstanding writes on clear/reset. No migration from Recently Used and no automatic upload.

## Performance / packaging

Load the database when the standalone user enters My Assets or chooses favorites. Render visible thumbnails on demand. Opening a favorite list must issue zero online icon downloads. Reuse existing shape assets. Benchmark the full local fixture on a tablet and packaged desktop, including 100 artwork rows, a maximum-size insertion and switching between tabs. Measure the actual file-origin persistence of the packaged app (`apps/app/src/node/tabManager.ts:247` loads index.html via a file URL).

## Rollout (PR plan)

1. Ship built-in Favorites and the local manager, including removal, app reset, cross-tab refresh and keyboard controls. It solves the twelve-item history problem without accounts or authored artwork. Built 2026-12-10 (commit "Keep favorite icons in Elements > My Assets").
2. Add bounded Save selection, naming, local filtering, eligibility reasons and independent insert/undo. Release after .beam round-trip, storage durability and shared-profile cleanup pass. Built 2026-12-10 (commit "Save a selected vector as reusable artwork in My Assets"); the release checks named here are still open.
3. Enable online reference favorites after authenticated-account, sign-out race and provider-use checks pass. Keep the two local workflows available during provider outages. Built 2026-12-10 (commit "Keep online icons as account-scoped references in My Assets"); the account and race behaviour is covered by specs, the provider-terms check is still open.

## Open decisions

1. ~~**Local versus synced launch.** Ship local collections first, or fund a cloud library together with launch. Recommend local. Later sync needs stable account IDs, quotas, per-item versions, deletion tombstones, conflict handling and an explicit choice about uploading existing device artwork. Deferral delays cross-device use but avoids a silent ownership change.~~ Built as recommended 2026-12-10; the product owner has not confirmed it yet. Nothing is uploaded; online favorites are local references per account bucket.
2. ~~**First supported artwork.** Qualify self-contained vector selections or also fund bitmaps and live fonts in the first release. Recommend vectors, including outlined logos and text. Adding live resources later needs a versioned payload, font/resource rights checks and larger budgets.~~ Built as recommended 2026-12-10; the product owner has not confirmed it yet. Live text asks for a converted copy; outlined text (paths) is accepted. Records carry `version: 1` for a later payload.
3. ~~**Storage engine.**~~ Decided while building, 2026-12-10; the product owner has not confirmed it yet. The renderer's Web Storage instead of the proposed IndexedDB database, because the repository has no IndexedDB code or test support and no new package was to be added; see Data contracts. Revisit if real libraries approach the Web Storage quota.

## Risks & follow-ups

The repository establishes the authenticated icon calls and existing artwork protections. Current provider terms for persistent reference IDs and authenticated behavior were not verified. Confirm before enabling online favorites. Cross-device services, storage durability on installed desktop/mobile builds and demand for larger library sizes are unverified. Keep product artwork out of diagnostics and cloud settings sync.

## Implementation status (2026-12-10)

Paths are relative to `packages/core/src/web/`.

| Item | State | Where |
| --- | --- | --- |
| A1.1 Choose favorites in Icons (categories, search, Recently Used): toggles with `aria-pressed` and a filled/outlined star, a polite status, no insert, no history, no undo step; Done, Esc in the grid or closing the drawer ends the mode | Built | `ElementPanel/MyAssets/ChooseFavoritesBar.tsx`, `ElementLibraryProvider.tsx`, `Element/BuiltinElement.tsx`; `MyAssets/ChooseFavorites.spec.tsx`, `Element/BuiltinElement.spec.tsx` |
| A1.2 Favorites survive history roll-over and restarts; Insert uses the Icons importer, placement, close rule and Recently Used entry | Built | `MyAssets/MyAssets.tsx`, `helpers/myAssets/store.ts`; `MyAssets/MyAssets.spec.tsx`, `helpers/myAssets/store.spec.ts`, `ElementPanel.spec.tsx`, `contexts/ElementPanelContext.spec.tsx` |
| A1.3 Remove (with confirmation); undo leaves membership alone; generators' picker unchanged | Built | `MyAssets.spec.tsx`, `widgets/ElementPicker/index.spec.tsx`, `ChooseFavorites.spec.tsx` (no bar without a library) |
| A2.1 Save selection of shapes/groups on one usable laser layer, detached snapshot, preview and size, nothing on the clipboard or canvas changed | Built | `helpers/myAssets/capture.ts`, `fragment.ts`, `MyAssets/SaveSelectionForm.tsx`; `capture.spec.ts`, `fragment.spec.ts`, `MyAssets.spec.tsx` |
| A2.2 Filter by name; insert at saved size on the current layer, recoloured by it, selected, one undo step | Built | `helpers/myAssets/insertArtwork.ts`, `names.ts`; `insertArtwork.spec.ts`, `names.spec.ts`, `MyAssets.spec.tsx` |
| A2.3 Copies are independent; removing the record leaves documents alone | Built (no reference is written on the copy) | `insertArtwork.spec.ts`, `fragment.spec.ts` |
| A2.4 Duplicate names refused case-insensitively and across tabs; Cancel creates nothing | Built | `store.spec.ts`, `MyAssets.spec.tsx` |
| A3.1 Online favorite keeps a reference only; insert runs the authenticated import once and keeps `data-np` | Built | `Element/NPElement.tsx`, `helpers/myAssets/principal.ts`, `utils/importElement.tsx`; `NPElement.spec.tsx`, `store.spec.ts`, `MyAssets.spec.tsx`, `utils/importElement.spec.tsx` |
| A3.2 Offline: removable reference, "Connect to insert…" with Retry; denied/missing icon reported, no success | Built (offline = `navigator.onLine` false) | `MyAssets.spec.tsx` |
| A3.3 Sign-out or switch during a pending load drops the references and the result; returning restores them; nothing uploaded | Built | `principal.spec.ts`, `store.spec.ts`, `MyAssets.spec.tsx`, `utils/importElement.spec.tsx` |
| A3.4 Protected artwork (shape, ancestor, descendant) refused with its reason before anything is written | Built | `capture.spec.ts`, `MyAssets.spec.tsx` |
| A4.1 Reasons for no selection, text, other layers, unsupported content; one supported group enables Save selection | Built; the 375/768 px layout is CSS only and needs the browser check | `MyAssets.spec.tsx`, `capture.spec.ts` |
| A4.2 IME-safe naming, Chinese/emoji/RTL names, local substring filter | Built | `MyAssets.spec.tsx`, `store.spec.ts`, `names.spec.ts` |
| A4.3 Remove/Clear library with Cancel focused; other tabs follow; Recently Used and other app data survive | Built (storage events, re-read on focus and tab visibility) | `MyAssets.spec.tsx`, `store.spec.ts`, `libraryStorage.spec.ts` |
| A4.4 Storage failure keeps the form and name; one retry saves exactly one item | Built | `MyAssets.spec.tsx`, `store.spec.ts` |
| Reset Beam Studio names and erases the library | Built | `settings/modal/SettingsModal.spec.tsx` |
| Packaged desktop: storage shared across native tabs, kept across app updates, the file-origin persistence (Performance / packaging) | Not verified: needs a packaged build | — |
| Tablet benchmark with 100 artwork rows and a maximum-size insert | Not done: needs hardware | — |
| Provider terms for keeping Noun Project ids (Risks) | Not verified: outside the repository | — |
| The other 21 languages of the `my_assets` block | Not done: translation pass | `app/lang/*.ts` |

Decisions taken while building (the product owner has not confirmed them yet):

1. The device-local disclosure shows in the Choose favorites bar until anything is stored, and always at the top of My Assets.
2. Remove asks for confirmation on favorites as well as saved artwork; un-starring a tile in choose mode does not.
3. A Web Storage quota error while saving says "Couldn't save. Try again." and keeps the form; the count and byte budgets say "This library is full. Remove an item to continue."
4. An online favorite inserted from My Assets moves an existing Recently Used entry up but never makes one: the reference keeps no preview for that tile to show.
5. A disabled Insert (oversize artwork, a built-in missing after an update) stays focusable with `aria-disabled` and its reason as description.
6. Saving is synchronous, so "Saving asset…" and "Loading assets…" are not shown in practice (the latter keeps the reserved space if a read is slow); a removed saved item is announced as "“%s” removed" (`my_assets.removed_asset`, not in the wording table).
7. "Usable laser layer" means visible, unlocked, not full-colour and not a printing or UV module; both Save selection and Insert use it.

## Test plan

| Criteria | Verification |
| --- | --- |
| A1 | Favorite in category, search and Recently Used. Toggle repeatedly, roll history past twelve, restart and insert twice. Verify roving focus and original keychain/stamp picker behavior. |
| A2 | Compare physical bounds, transforms, inner holes, line-only geometry, relative order and destination layers before/after save, undo/redo and .beam reopen. Verify original clipboard, selection and dirty state on capture/cancel. |
| A3 | Test signed out, A, B, A again, offline, revoked auth, missing ID and delayed response during user switch. Inspect requests and storage for IDs only. Test protected descendants, ancestors and disassembled paths. |
| A4 | Test two-tab naming race, max counts/bytes, quota abort, unsupported types, hidden/locked targets, an oversize insert without silent scaling, erase/reset race and filter in Chinese. Run at 375/768/1440 px, keyboard and screen reader, in en/zh-TW and check the packaged desktop after restart/update. |

As built, the unit specs listed under Implementation status cover each criterion with the storage, the account and the canvas mocked; what remains for a person is the browser check (layout at 375/768/1440 px, screen reader, a real `.beam` round-trip) and the packaged-desktop and tablet checks above.
