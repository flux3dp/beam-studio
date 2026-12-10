# Favorites and My Assets

| Field | Value |
| --- | --- |
| Status | Draft, awaiting product-owner review |
| Author | Product design (Codex, UI/UX designer role) |
| Created | 2026-12-10 |
| Target product | Beam Studio 2D Elements library on desktop, web, tablet and phone |
| Owner area | Elements, canvas selection and local storage |
| Related code | `packages/core/src/web/app/contexts/ElementPanelContext.tsx`, `packages/core/src/web/app/components/dialogs/ElementPanel/`, `packages/core/src/web/app/widgets/ElementPicker/index.tsx`, `packages/core/src/web/helpers/api/flux-id/nounProject.ts` |
| Source finding(s) | [40-M2, Elements library](../../uiux_analytics/40-elements-library.md), [implementation index](../../uiux_analytics/00-all-findings.md) |
| Companion PRD | [Project templates](project-templates.md) shares the Elements navigation. Opening a project and inserting a reusable asset are separate actions. |
| External repos | None for local collections. Existing FLUX ID icon service for online icon insertion. Cross-device sync would require new account storage. |

## Summary

Let a studio keep a library icon beyond its next twelve uses and reuse a vector logo from the canvas at its original size. Put both in **Elements > My Assets**. Saving a favorite records a reference. Saving selected artwork explicitly creates a reusable local copy. Opening a project, inserting an icon and saving a selection should each take a deliberate, distinguishable action.

## Background & current state

Code references were checked at `5e5168a7e` on `r5/prd`. Core paths below are relative to `packages/core/src/web/`. The audit gives 40-M2 confidence 55 and cost M–L. Its signed-in walkthrough was inferred from code. The studio scenarios below are hypotheses for usability testing.

- `app/contexts/ElementPanelContext.tsx:153–245` reads up to twelve entries from `elements-history`, deduplicates, prepends and truncates. `Element/BuiltinElement.tsx` and `Element/NPElement.tsx` in `app/components/dialogs/ElementPanel/` call addToHistory before selection. A user has no way to pin one of these entries.
- The built-in asset folders under `app/icons/shape/` contain 425 SVG files across six folders. The provider initializes `hasLogin` from `getCurrentUser()`, listens for `update-user`, and adds NP-only main types for signed-in users. On login change it refreshes the current search. `helpers/api/flux-id/base.ts` can emit user updates on an email change. A collection scoped to a person needs an identity check on that event.
- `ElementPanelContext.tsx:365` matches whole localized category labels locally, supports English keywords/aliases, and fetches online results for eligible signed-in searches. `SearchBar.tsx` submits on Enter outside IME composition. `MainContent.tsx` has login-dependent examples and an empty-result sign-in message. Commits `1e2da8042` and `122ef9c93` landed after the audit.
- `GridContent.tsx` combines built-ins and signed-in Noun Project rows. `TileGrid.tsx` gives each section one tab stop with arrow navigation. The keyboard tile work landed in `e2185a2d9`. Built-ins have localized shape or subcategory/variant names. `interfaces/INounProject.ts` provides an ID and thumbnail URL, with no guaranteed human title.
- `ElementPanel.tsx` delegates to `utils/importElement.tsx`. The standalone library places inserts beside an open drawer, closes on tablet/phone, full coverage or inner engraving, and frames a phone insertion. These behaviors landed in `ad4257236` and `c95a9979a`. The same panel content inside `app/widgets/ElementPicker/index.tsx` instead returns an icon key to a generator.
- `helpers/api/flux-id/nounProject.ts` performs credentialed term and ID requests. `utils/importElement.tsx` marks NP paths with `data-np="1"`. `app/svgedit/utils/nounProject.ts` identifies marked ancestors and `helpers/file/export/utils/nounProject.ts` handles protected artwork in exports. A stored independent SVG copy of that artwork would bypass the existing import boundary.
- `apps/web/src/implementations/storage.ts` uses localStorage. `apps/app/src/implementations/storage.ts` uses electron-store and broadcasts settings changes. Neither existing history list is an appropriate place for user artwork bytes.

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
| `ElementPanel.tsx`, activate standalone library modes | `app/components/beambox/SvgEditor/SvgEditor.tsx` — Icons remains the default. Existing 3D extrusion, phone framing and return focus on close still work. |
| `ElementPanelContent.tsx`, optional section navigation | `ElementPanel.tsx` — wide drawer and phone sheet keep their normal open/close behavior. A Templates tab can coexist independently. |
| Same panel content | `app/widgets/ElementPicker/index.tsx` — return a single compatible shape key and focus More on close. No canvas-asset or project actions in this embedded browser. |
| `Element/BuiltinElement.tsx`, explicit standalone choose-favorites mode | `GridContent.tsx` — activating an ordinary category/search tile adds the usual history entry and selects the canonical folder/file key. |
| Same built-in tile | `MainContent.tsx` — Recently Used still resolves the localized name and calls its usual selection callback outside choose mode. |
| `Element/NPElement.tsx`, same mode | `GridContent.tsx` — normal signed-in results still load their thumbnail, respect failure/unready state and use the authenticated insert path. |
| Same NP tile | `MainContent.tsx` — recent online icons retain the same login filter and roving focus. |
| `utils/importElement.tsx`, optional pre-insert authorization check after fetching an online favorite | `ElementPanel.tsx` — ordinary 2D icon insertion and 3D extrusion retain their placement, marker rules and success/close behavior. |
| `app/components/settings/modal/SettingsModal.tsx`, confirmed Reset Beam Studio | `showSettingsModal` — await library erasure before restarting alongside other confirmed reset work. Cancel preserves preferences and every library record. |
| `interfaces/ILang.ts` and `app/lang/*.ts` | `app/lang/createI18n.ts` — language switches retain existing icon labels and user-authored names are never translated. |

Expose the new mode through a standalone-only wrapper/context with a neutral default. Keep `TileGrid`, the provider's existing history format, generator pickers, library search algorithm, clipboard, native scene format and third-party API as consumers/dependencies. The local asset inserter must not pass a personal logo through the icon importer that scales content to 500 scene units.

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
| Saved artwork | UUID, normalized name/index, physical bounds in mm, schema version, created time, validated vector fragment and a derived small preview. Owner is this profile. Layer power, speed, machine and account IDs are excluded. |
| Local library | Proposed dedicated IndexedDB database in the browser and packaged renderer. Store records per item, with a unique index for personal artwork names. A separate database keeps clear/reset independent from the web project recovery store. Verify sharing across native tabs and survival across packaged app updates before release. |

Use the current session identity on every online read and insertion. Derive a local bucket from a per-profile salt and canonical email (`interfaces/IUser.d.ts` only guarantees email). A change of email starts a separate bucket. Authorize each insertion through the current provider session and invalidate pending requests on user change. The bucket separates accounts in the interface. Anyone with access to the device profile can access its underlying storage.

Capture geometry relative to the selection bounds in scene units with mm dimensions. Resolve inherited styles into a small allowed vector representation preserving geometry, fill, outlines and holes. Recolor through the destination layer. Reject external URLs, event handlers, CSS references, unsafe markup, missing references, non-finite dimensions and unsupported descendants. Validate again on read. Never serialize a layer wrapper or the complete document. Generate the preview from the accepted representation. Preflight the entire selection and roll back the entire insert on error.

At launch, allow 200 favorites per profile, 100 saved pieces, 1 MiB per encoded fragment and 20 MiB for art and thumbnails combined. Report full/oversize before commit when possible. Never silently evict a kept item. Update the checked state, count or saved row only after the transaction commits. Synchronize sibling views by invalidation and re-read on focus, recheck quota/name inside the transaction, and fence outstanding writes on clear/reset. No migration from Recently Used and no automatic upload.

## Performance / packaging

Load the database when the standalone user enters My Assets or chooses favorites. Render visible thumbnails on demand. Opening a favorite list must issue zero online icon downloads. Reuse existing shape assets. Benchmark the full local fixture on a tablet and packaged desktop, including 100 artwork rows, a maximum-size insertion and switching between tabs. Measure the actual file-origin persistence of the packaged app (`apps/app/src/node/tabManager.ts:247` loads index.html via a file URL).

## Rollout (PR plan)

1. Ship built-in Favorites and the local manager, including removal, app reset, cross-tab refresh and keyboard controls. It solves the twelve-item history problem without accounts or authored artwork.
2. Add bounded Save selection, naming, local filtering, eligibility reasons and independent insert/undo. Release after .beam round-trip, storage durability and shared-profile cleanup pass.
3. Enable online reference favorites after authenticated-account, sign-out race and provider-use checks pass. Keep the two local workflows available during provider outages.

## Open decisions

1. **Local versus synced launch.** Ship local collections first, or fund a cloud library together with launch. Recommend local. Later sync needs stable account IDs, quotas, per-item versions, deletion tombstones, conflict handling and an explicit choice about uploading existing device artwork. Deferral delays cross-device use but avoids a silent ownership change.
2. **First supported artwork.** Qualify self-contained vector selections or also fund bitmaps and live fonts in the first release. Recommend vectors, including outlined logos and text. Adding live resources later needs a versioned payload, font/resource rights checks and larger budgets.

## Risks & follow-ups

The repository establishes the authenticated icon calls and existing artwork protections. Current provider terms for persistent reference IDs and authenticated behavior were not verified. Confirm before enabling online favorites. Cross-device services, storage durability on installed desktop/mobile builds and demand for larger library sizes are unverified. Keep product artwork out of diagnostics and cloud settings sync.

## Test plan

| Criteria | Verification |
| --- | --- |
| A1 | Favorite in category, search and Recently Used. Toggle repeatedly, roll history past twelve, restart and insert twice. Verify roving focus and original keychain/stamp picker behavior. |
| A2 | Compare physical bounds, transforms, inner holes, line-only geometry, relative order and destination layers before/after save, undo/redo and .beam reopen. Verify original clipboard, selection and dirty state on capture/cancel. |
| A3 | Test signed out, A, B, A again, offline, revoked auth, missing ID and delayed response during user switch. Inspect requests and storage for IDs only. Test protected descendants, ancestors and disassembled paths. |
| A4 | Test two-tab naming race, max counts/bytes, quota abort, unsupported types, hidden/locked targets, an oversize insert without silent scaling, erase/reset race and filter in Chinese. Run at 375/768/1440 px, keyboard and screen reader, in en/zh-TW and check the packaged desktop after restart/update. |
