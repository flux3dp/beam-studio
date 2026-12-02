# PRD：遠端 Web 字體目錄 — 新增 Web 字體不需發版

> 本檔為 [remote-web-font-catalog.md](remote-web-font-catalog.md) 的繁體中文翻譯。**英文版為決策依據**；章節編號與英文版一一對應，英文版任一章節修改後請同步更新本檔。程式路徑、識別字、設定鍵名維持英文。

| | |
|---|---|
| **狀態** | 已實作 — flux-id #701（後端）與 beam-studio #1073（前端），皆於 2026-12-01 合併；所有決策已於 2026-11-30 定案。2026-12-01 於 staging 測試：網頁版 S1–S7、桌面版轉路徑（fontkit）。待辦：#701 部署到 production、production 首次發布。內建字體已於 2026-12-02 匯入 production 目錄（§14：flux-id #703、beam-studio #1078；186 個檔案、128 個字族，逐欄驗證）；M4 移除內建清單未定 |
| **作者** | 產品，與 Claude Code 協作 |
| **建立** | 2026-11-30 |
| **翻譯** | 本檔；英文版為準 |
| **配套 PRD** | [backend.md](backend.md) — flux-id models、admin 驗證與預覽圖產生、endpoint |
| **目標產品** | Beam Studio 網頁版與桌面版（兩者都會列出並使用 Web 字體） |
| **負責範圍** | 字體、flux-id `beam_studio` app |
| **相關程式** | `packages/core/src/web/helpers/fonts/webFonts.ts`、`fontPreviewSrc.ts`、`fontNameMap.ts`、`fontHelper.ts`、`fontInitialization.ts`、`googleFontService.ts`、`monotypeFonts.ts`；`app/actions/beambox/font-funcs.util.ts`（`loadWebFont`）；`app/stores/googleFontStore/utils/detection.ts`；`app/svgedit/operations/import/importBvg.ts`；`app/actions/beambox/beambox-init.ts` |
| **外部 repo** | `../flux-id`：`fluxid/apps/beam_studio/`（`models/monotype.py`、`views/monotype.py`、`admin.py`、`storage.py`） |

---

## 1. 摘要

目前新增一套 Web 字體需要改程式碼再加上手動的 S3 作業：把檔案上傳到 `beam-studio-web/fonts/`、手工製作純路徑的預覽 SVG 並上傳到 `font-preview/`、修改三個 TypeScript 檔，最後發版。2026 年 11 月這批字體（22 個檔案、14 個字族，commit 714b5682b）就是這樣走完的——包括把 AWS access key 交給負責上傳的人。

本 PRD 新增一份**遠端字體目錄**：app 啟動時抓取、存在本機快取，並合併在內建清單之上。`webFonts.ts` 裡現有的字體維持不動，目錄中的字體是**額外新增**的（§11 決策 4）。新字體一發布就能送到使用者手上，不需要發版。目錄由 **flux-id endpoint 搭配 Django admin 頁面**提供，做法比照 flux-id 現有的 Monotype 字體清單；§7 保留了與「S3 上的 JSON manifest」方案的比較，作為此選擇的依據。

## 2. 背景與現況

### 2.1 清單放在哪裡

- `webFonts.ts` — 靜態的 `WebFont[]`（`family`、`fileName`、`postscriptName`、`style`、`weight`、`italic`、`supportLangs`，選填 `fontkitError`）。模組載入時就建立 `allFontNames`（`webFonts.ts:1605`），並替 `font-history` 中的字族注入 `@font-face`（`applyByFontNames`，`webFonts.ts:1661`）。
- `fontPreviewSrc.ts` — `family → 預覽 SVG URL`，位於 `beam-studio-web/font-preview/`。透過 `fontHelper.getWebFontPreviewUrl` 讀取（`fontHelper.ts:345`）。
- `fontNameMap.ts` — `family → 顯示名稱`（例如 `'Pop Gothic CJK TC': '大波浪圓體'`）。只有 `fontHelper.ts:12` 讀取。

### 2.2 bucket URL 寫死在哪裡

以下三處都組出 `https://beam-studio-web.s3.ap-northeast-1.amazonaws.com/fonts/${fileName}`：

| 位置 | 用途 |
|---|---|
| `webFonts.ts:1625`（`applyStyle`） | 畫布顯示用的 `@font-face` |
| `fontHelper.ts:252`（`getWebFontAndUpload`） | 網頁版：轉路徑前下載字體檔並推到機器的 `fontDirectory`（`/usr/share/fonts/truetype/beam-studio/`）；機器再用**字族名稱**找到字體。只有機器端轉換會用到：fontkit 是網頁版與桌面版預設的轉路徑方式（`font-convert` 為 `'2.0'`，`beambox-preference.ts:44`、`font-funcs.ts:842`）；機器端轉換只在選用舊的 `'1.0'` 或 fontkit 失敗時作為後備 |
| `font-funcs.util.ts:102`（`loadWebFont`） | 桌面版與網頁版：抓字體檔給 fontkit（缺字檢查，以及兩者預設的轉路徑方式）。有設定 `font.url` 時會改用它（`font-funcs.util.ts:95`） |

### 2.3 誰同步讀取清單

清單在 import 時或同步程式碼中就被讀取，任何網路請求都來不及完成：

- `fontHelper.ts:34–35` — 模組載入時 `getFonts()` 建立 `visibleFonts` / `allFonts`（字體選單與 `postscriptName` 查詢）。
- `fontInitialization.ts:28` — `initializeAllFonts`，由 `beambox-init.ts:58` 在啟動時呼叫。
- `detection.ts:51` — `isWebFont(family)` → `isLocalOrWebFont`，用來判斷某字族是否為 Google 字體。危險的是它的呼叫端：
  - `googleFontService.ts:37` `cleanGoogleFontsFromHistory` — **離線**時改寫 `font-history`，只保留 `isLocalOrWebFont` 認得的字族。不認得的遠端字體會被**永久移出歷史紀錄**。
  - `googleFontService.ts:88` `applyGoogleFontFallbacks` — **離線**時開檔（`importBvg.ts:327` → `loadContextGoogleFonts`），對所有不認得字族的文字**改寫 `font-family` 與 postscript 屬性**。使用者檔案裡不認得的遠端字體會被默默替換。
  - `googleFontStore/index.ts:139` — 連線時，不認得的字族會被拿去向 Google Fonts 請求（白發一個請求，不會遺失資料）。

### 2.4 前例：Monotype 已經是遠端清單

- 前端：`monotypeFonts.getAvailableFonts`（`monotypeFonts.ts:81`）向 flux-id 抓 `api/beam-studio/monotype/fonts?lang=`；`fontHelper.getMonotypeFonts`（`fontHelper.ts:40`）把結果合併進 `allFonts` / `visibleFonts` / `previewSourceMap`，並發出 `GET_MONOTYPE_FONTS` 讓選單更新（#1073 改名為 `FONT_LIST_CHANGED`：兩個監聽者原本就把它當成「字體清單變了」）。
- flux-id：`beam_studio/models/monotype.py` 的 `Font`（`font_id` 唯一、`family`、`italic`、`style`、`weight`、`fileName`、`postscript_name` 唯一、`preview_img` 透過 `BeamStudioWebStorage` 上傳到 `beam-studio-web/font-preview/monotype/`、`supported_lang` 多對多 `Locale`、`enabled`）、`FontAdmin`（`admin.py:94`）、`FontList` view（`views/monotype.py:24`）。字體檔本身經 FLUX+ 檢查後從 Monotype API 轉送（`DownloadFont`），所以這個 model 是 Monotype 專用的。
- flux-id 已經會寫入同一個 bucket：`BeamStudioWebStorage`（`storage.py`，`default_acl = 'public-read'`），測試環境設定指向 `beam-studio-web-test`（`settings.py:402`）。

### 2.5 新增 11 月這批字體實際做了什麼

1. 用 AWS key 上傳 22 個檔案（key 貼在對話中，事後停用）。
2. 用 fontTools 產生 14 張純路徑預覽圖（`<img>` 中的 SVG 無法載入外部字體，內嵌字體又會讓每張圖數 MB）。
3. 逐一比對每個 `family` / `postscriptName` 與字體的 name table（ID16 或 ID1、ID6）——已存檔案、字體選單與機器端轉換（`'1.0'`）都依字族名稱找字體，打錯字就會出錯。其中一套（`ProperScript`）的 Windows 名稱記錄是壞的。
4. 用 fontkit 解析每個檔案，決定 `fontkitError`。
5. 修改 `webFonts.ts`、`fontPreviewSrc.ts`、`fontNameMap.ts`，然後發版。

第 2–4 步是容易出錯的地方；第 5 步是延遲的來源。

## 3. 目標與非目標

**目標**

1. 新的 Web 字體不需發版，就能送到支援此功能的 app 版本使用者手上。
2. 新增字體的人不需要 AWS 憑證。
3. §2.5 第 2–4 步的檢查自動執行，且在任何人看到字體之前完成。
4. 使用目錄字體的檔案，絕不會因為目錄尚未載入而失去該字體（§2.3）。
5. 內建字體的離線行為不變。

**非目標**

- Monotype、Google Fonts 與 app 內建字體（`bundledFonts.ts`）— 不動。
- 子集化或轉 woff2（機器與 fontkit 都需要完整檔案；見 §2.2）。
- 使用者自行上傳的字體。
- 把 `webFonts.ts` 現有字體搬進目錄：它們維持內建，作為離線基準（§11 決策 4）。

## 4. 情境

- **S1 發布。** 有人新增一個字族（檔案、顯示名稱、語系）。
- **S2 連線使用者。** 使用支援版本的使用者開啟 app，選單中出現新字體與其預覽圖。
- **S3 快取後離線。** 同一位使用者之後離線啟動；字體仍列在選單中，且若字體檔已被瀏覽器快取就能使用（fontkit 與 `@font-face` 都從 S3 取得；只有 `'1.0'` 的機器端轉換能沿用已推到機器上的檔案）。
- **S4 先開檔。** 從未取得過目錄的使用者，開啟一個使用目錄字體的 `.beam`（先連線，再離線）。
- **S5 轉路徑。** 將目錄字體的文字轉成路徑：網頁版與桌面版（預設為 fontkit；選 `'1.0'` 時為機器端）。
- **S6 下架。** 某目錄字體之後被隱藏，但已存的檔案仍在使用它。
- **S7 舊版 app。** 沒有此功能的版本，繼續用它的內建清單正常運作。

## 5. 驗收標準

| # | 操作方式 | 完成條件 | 邊界情況 |
|---|---|---|---|
| S1 | flux-id admin → Web fonts → Add，上傳檔案，填顯示名稱與語系 | 目錄回應中出現該筆；預覽 SVG 可存取；驗證報告顯示從檔案讀到的 family / postscript / weight | 字族與檔案 name table 不符 → 拒絕，並列出檔案中的名稱。fontkit 無法解析 → 該筆標記 `fontkitError: true`。目錄內 `postscriptName` 重複 → 拒絕。與內建字體 `postscriptName` 相同 → 接受；前端只套用其呈現欄位（§8.2） |
| S2 | 全新設定檔、連線、語言 zh-tw；開啟字體選單 | 一次啟動內新字族就出現在選單並有預覽圖；不需重新整理 | 目錄請求失敗 → 選單只顯示內建字體，不跳錯誤視窗；console 警告 |
| S3 | S2 之後關閉、離線、再啟動 | 字族仍在選單中（來自快取） | 快取損毀 → 忽略，改用內建清單 |
| S4 | 全新設定檔；開啟使用目錄字體的檔案。(a) 連線 (b) 離線 | (a) 目錄到達後文字以該字體顯示；`font-family` 屬性不變。(b) `font-family` 屬性**不變**，且字族**不會**被移出 `font-history` | 目錄比 §8.3 的等待時間慢 → 到達前以後備字體顯示，屬性仍不變 |
| S5 | 選取目錄字體的文字 → 轉換為路徑，網頁版接機器、桌面版各測一次 | 路徑與字體字形一致 | 桌面版上 `fontKitError` 的字體 → 如現況從選單隱藏（`webFonts.ts:1656`） |
| S6 | 將字族設為隱藏；重新開啟使用它的舊檔 | 選單中不出現；舊檔仍能顯示與轉路徑 | — |
| S7 | 用上一版 app 搭配已發布的目錄 | 完全沒有變化 | — |

## 6. 不得改變

設計會動到的共用檔案，以及其呼叫端必須維持的行為：

- `helpers/fonts/webFonts.ts`（`allFontNames`、`applyStyle`、`getAvailableFonts`）
  - `fontHelper.getFonts` — 內建 Web 字體仍會列出，照現況依 `supportLangs` 與 `fontkitError` 過濾。
  - `fontInitialization.initializeAllFonts` — 啟動時的字體集合仍包含所有內建 Web 字體。
  - `detection.isWebFont` — 所有內建字族仍回傳 `true`。
  - 模組載入時的 `applyByFontNames` — 歷史紀錄中的字族仍在首次繪製前取得 `@font-face`。
- `helpers/fonts/fontHelper.ts`（`getFonts`、`getWebFontPreviewUrl`、`getWebFontAndUpload`、`getMonotypeFonts`）
  - 字體選單 — 內建字體的預覽圖與顯示名稱不變。
  - `font-funcs.ts:510` 網頁版轉路徑 — 相同 S3 路徑、相同 `fontDirectory`。
  - Monotype 合併（`fontHelper.ts:40–60`）— 仍會疊加 Monotype 字體；目錄更新不得把它們弄掉。
- `app/actions/beambox/font-funcs.util.ts` `loadWebFont` — Monotype 與 `font.url` 分支不變；內建字體仍從 S3 路徑載入。
- `helpers/fonts/googleFontService.ts` `cleanGoogleFontsFromHistory`、`applyGoogleFontFallbacks` — 真正的 Google 字體離線行為與現況完全相同。
- `app/svgedit/operations/import/importBvg.ts` 與 `loadAllInitialGoogleFonts` → `loadContextGoogleFonts` — 不含目錄字體的檔案，開檔時序不變。它現在是 `async`；兩個呼叫端原本就不使用回傳值，且有快取時不會 await，仍同步完成。
- `TextOptions/index.tsx`（字體選單）與 `app/actions/beambox/font-funcs.ts`（字族快取）— 收到改名後的 `FONT_LIST_CHANGED` 時的重新載入行為與原本收到 `GET_MONOTYPE_FONTS` 時相同；Monotype 載入仍會觸發它。
- `app/actions/beambox/beambox-init.ts` — 在 `initializeAllFonts` 之前呼叫 `refreshWebFontCatalog()`；啟動不會等待它。
- `interfaces/IStorage.d.ts`、`app/constants/storageConstants.ts` — 新增一個鍵 `web-font-catalog`；現有鍵不變。
- `fontNameMap.ts`、`fontPreviewSrc.ts` — 現有鍵值不變。
- flux-id：`Font`、`FontList`、`FontAdmin` — Monotype 清單回應不變。

## 7. 方案比較：S3 manifest 與 flux-id endpoint

§8 的前端設計兩者完全相同；差別只在目錄 URL 與發布流程。

**方案 A — S3 manifest。** `beam-studio-web/fonts/catalog.json`，由發布腳本（放在本 repo，例如 `tools/publish-web-fonts/`）產生：讀取資料夾加上類似 `WebFont上傳表.csv` 的 CSV，驗證每個檔案、產生預覽圖，上傳字體檔、預覽圖與合併後的 manifest。

**方案 B — flux-id endpoint。** 在 `fluxid/apps/beam_studio/` 新增 `WebFont` model 與 admin 頁面（結構比照 Monotype 的 `Font`），檔案透過 `BeamStudioWebStorage` 上傳到 `fonts/`，儲存時驗證並產生預覽圖，由 `GET api/beam-studio/web-fonts` 提供。

| | A：S3 manifest | B：flux-id endpoint |
|---|---|---|
| 誰能新增字體 | 持有該 bucket AWS 寫入 key 的人（或持有 key 的 CI job） | 有 flux-id admin staff 權限的人；AWS key 不離開伺服器 |
| 上線前的檢查 | 在發布腳本中——前提是發布者有跑腳本而不是手改 | admin 儲存時執行，無法跳過；Python 有 fontTools 可做名稱／字重檢查與預覽圖產生 |
| `fontkitError` 偵測 | 腳本直接跑 fontkit（Node）— 精確 | fontTools 只能近似；fontkit 需要 Node 步驟或手動勾選（§11 決策 5） |
| 修改／隱藏／回復 | 編輯 JSON 後重新上傳；只有開啟 bucket 版本控制才有歷史 | admin 表單、`enabled` 開關；Django admin log 記錄誰改了什麼 |
| Staging | 需手動另設 manifest key 或 bucket | flux-id 測試環境已使用 `beam-studio-web-test`（`settings.py:402`） |
| 可用性 | 直接走 S3；路徑上沒有伺服器 | 取決於 flux-id 是否正常；由前端快取 + 內建清單兜底（§8）— 與現在的 Monotype 相同 |
| 延遲／快取 | 物件上設 `Cache-Control`；最多過期 max-age | Django cache，以版本化的鍵儲存並於提交後換版本（backend.md §5）——修改於下一次請求生效 |
| 後端工作 | 無 | Model + migration、admin、serializer、view、儲存時驗證／預覽、測試（flux-id 約 1 個 PR） |
| 工具工作 | 發布腳本（驗證 + 預覽 + 上傳） | 同樣的驗證／預覽程式，改放在伺服器端 |
| 一致性 | 新模式 | 與 Monotype 清單一致（`monotypeFonts.ts:81`），前端程式結構相同 |
| 語系過濾 | 前端過濾（如現在的 `webFonts.getAvailableFonts`） | 相同；endpoint 回傳所有語系，一份快取適用所有介面語言 |

**已決定：B（flux-id），2026-11-30。** 11 月實際付出的成本是憑證與手動檢查，而不是託管。B 從結構上同時消除這兩者：key 不離開伺服器、驗證無法跳過。它唯一的結構性缺點——路徑上多一台伺服器——Monotype 早已接受，且前端快取加上內建清單可涵蓋服務中斷。本 PRD 其餘部分皆以 B 為前提；由於前端契約相同，日後若要改用 S3 也只需更換目錄 URL。

## 8. 設計（前端）

### 8.1 目錄模組

新增 `helpers/fonts/webFontCatalog.ts`：

- `getCached(): CatalogEntry[]` — 從 storage 同步讀取上一次成功的回應（鍵 `web-font-catalog`，`{ fetchedAt, fonts }`）。JSON 無效 → `[]`。
- `refresh(): Promise<boolean>` — 抓取、驗證格式、儲存、合併、通知。永不 throw。
- `ready: Promise<void>` — 第一次 `refresh()` 結束（成功或失敗皆然）**且**結果已交給監聽者後 resolve，因此等待它代表字體清單已重建。
- `onCatalogUpdate(listener)` — 每次抓到目錄時、在 `ready` resolve 之前同步呼叫；`fontHelper` 在此註冊合併。（實作時發現：只在 `refresh()` 裡 resolve `ready`，等待者可能在 `fontHelper` 合併前就被喚醒。）
- `hasCache()` — 曾經儲存過有效的目錄（空目錄也算）；§8.3 的防護依此判斷。
- `waitForReady(ms)` — `ready` 或逾時，先到者為準。

### 8.2 合併

`webFonts.ts` 新增 `mergeCatalog(entries)`，把目錄項目加入其 `fonts` 陣列與 `allFontNames`。規則：

- 以 `postscriptName` 為鍵，每個鍵只產生**一筆**，絕不會變成兩筆（樣式下拉選單會列出 `findFonts` 對某字族的所有結果，`fontHelper.ts:170`，鍵重複就會出現兩個一樣的樣式；字族選單本身已由 `font-funcs.ts:121–131` 的 `Map` 去重）。
- 目錄中的鍵若也是內建字體，目錄只能覆寫**呈現**欄位——`displayName`、`previewUrl`、`supportLangs`、`hidden`。**識別**欄位——`family`、`fileName`、`style`、`weight`、`italic`——必須與內建項目相同；否則捨棄該目錄項目、console 警告，保留內建那筆。已存檔案、字體選單與 `'1.0'` 的機器端轉換都是依識別欄位找字體，所以目錄出錯也永遠不會改變既有檔案的顯示或轉路徑結果。這也讓現有字體日後能搬進 flux-id 而不產生重複（§11 決策 4）。
- 使用者作業系統上安裝的字體（桌面版）照現況優先於兩者：`findFont` / `findFonts` 先回傳 `localFontHelper` 的結果（`fontHelper.ts:75–83、170–175`）。
- `hidden: true` 的項目會加入 `allFontNames`（偵測與舊檔仍可運作，S6），但會從 `getAvailableFonts` 中過濾掉。
- 目錄中的預覽 URL 與顯示名稱，合併進 `fontHelper` 讀取的對照表（`previewSourceMap`、`fontNameMap` 查詢），方式與 `fontHelper.ts:57` 合併 Monotype 預覽圖相同。

`webFonts.ts` / `fontHelper.ts` 的啟動順序：`mergeCatalog(getCached())` 必須在第一次讀取 `allFontNames`、以及 `getFonts()` 建立 `allFonts` **之前**執行，讓 §2.3 所有同步讀取者都看到最後一次已知的目錄。`refresh()` 之後，`fontHelper` 重建 `visibleFonts` / `allFonts`（保留 Monotype 項目），並發出選單已在監聽的 `FONT_LIST_CHANGED`（原名 `GET_MONOTYPE_FONTS`）。

### 8.3 保護檔案（S4）

- `loadContextGoogleFonts`（開檔時）在分類字族之前，先等待 `webFontCatalog.ready`，並設短暫逾時（長度見 §11 決策 3）。連線的首次啟動：目錄到達，分類正確。
- `applyGoogleFontFallbacks` 與 `cleanGoogleFontsFromHistory` 只處理**已知的 Google 字體**或目錄已明確排除的字族——在 `ready` 尚未結束前，絕不處理不認得的字族。離線且沒有快取時，不認得的字族維持原樣（以瀏覽器後備字體顯示），而不是被改寫。這縮小了現在對「真正不認得的字體」的離線處理；取捨列於 §12。

### 8.4 檔案 URL

每筆目錄項目都帶有檔案的完整 `url`（§9），因為 staging 的 flux-id 會上傳到 `beam-studio-web-test`（backend.md §3），而 §2.2 三個位置都寫死 production bucket。`loadWebFont` 已經優先使用 `font.url`（`font-funcs.util.ts:95`）；`applyStyle`（`webFonts.ts:1625`）與 `getWebFontAndUpload`（`fontHelper.ts:252`）改為 `font.url ?? <現有 S3 URL>`。內建項目沒有 `url`，行為不變。`fileName` 仍是推到機器上（`fontDirectory`）時使用的檔名。

## 9. 資料契約

```jsonc
// GET {FLUXID_HOST}/api/beam-studio/web-fonts   （不需登入）
{
  "version": 1,
  "fonts": [
    {
      "family": "Pop Gothic CJK TC",         // 必須等於檔案的 name ID16（無 ID16 時為 ID1）
      "postscriptName": "PopGothicCjkTc-Bold", // name ID6；內建 + 目錄之間唯一
      "fileName": "PopGothicCjkTc-Bold.ttf",   // fonts/ 底下的物件鍵；也是在機器上的檔名
      "url": "https://s3.ap-northeast-1.amazonaws.com/beam-studio-web/fonts/PopGothicCjkTc-Bold.ttf", // §8.4; path-style, as flux-id returns it
      "style": "Bold",
      "weight": 700,
      "italic": false,
      "supportLangs": ["zh-tw"],             // 省略 = 所有語系
      "displayName": "大波浪圓體",             // 以字族為單位；取第一筆
      "previewUrl": "https://beam-studio-web.s3.ap-northeast-1.amazonaws.com/font-preview/Pop Gothic CJK TC.svg",
      "fontkitError": false,
      "collectionIdx": 1,                    // 選填（flux-id #705）：.ttc 內的字面
      "hidden": false
    }
  ]
}
```

不認得的 `version` → 忽略此回應，保留快取。不認得的欄位 → 忽略。大小：每筆約 300 bytes，數百套字體也遠低於 100 KB。

## 10. 上線計畫（PR 規劃）

1. **flux-id：** `WebFont` model + migration、儲存時驗證並產生預覽圖的 admin、會讓快取失效的 `web-fonts` view、測試。細節見配套的 `backend.md`。
2. **beam-studio（#1073）：** 目錄模組、合併、啟動順序、§8.3 的防護、spec。目錄為空或不存在（endpoint 尚未部署或 404）時不做任何事，所以與 PR 1 的合併順序不拘。
3. **首次發布：** 先在 staging（`beam-studio-web-test`）透過 admin 發布一個字族，再上 production。

## 11. 待決事項

1. ~~**S3 manifest 還是 flux-id endpoint。**~~ **flux-id**（2026-11-30）。見 §7。
2. ~~**新的 `WebFont` model，還是在 Monotype 的 `Font` 加 `source` 欄位。**~~ **2026-11-30 確認採用新 model**（backend.md B-決策 1）。理由：`Font.font_id` 為必填且唯一，`DownloadFont` 假設是 Monotype；混在一起有被 FLUX+ 檢查擋住、汙染 Monotype 清單的風險。提案見 [backend.md](backend.md) §2：新增 `WebFontFamily` + `WebFontFile` 兩個 model，沿用 `Locale`。
3. ~~**開檔時的等待。**~~ **2026-11-30 確認：3 秒，僅在沒有快取時。** 有快取時 `isWebFont` 已認得目錄字族（§8.2），開檔完全不需等待。
4. ~~**現有字體：內建為基準，目錄字體為額外新增。**~~ **2026-11-30 確認。** `webFonts.ts` 現有字體維持內建、永不移除；目錄只新增字體，本功能上線後新字體一律只進目錄。理由：離線首次啟動與舊檔依賴的就是內建清單（§2.3），且 §8.2 的識別欄位規則代表目錄出錯也改不壞已發布的字體。**日後搬遷仍可行且不會重複**（§14）：現有字體可用其內建的 `postscriptName` 加進 flux-id；前端會把兩者合為一筆，之後它的顯示名稱、預覽圖、語系與是否顯示都能在 admin 管理而不需發版。其識別欄位仍固定以內建那份為準，內建那份也繼續支撐離線首次啟動。是否移除內建項目是另一個決策，要等所有支援中的版本都會讀目錄之後才考慮。
5. ~~**`fontkitError`。**~~ **2026-11-30 確認自動標記**（[backend.md](backend.md) §4.4，B-決策 3）：flux-id 對 CID-keyed CFF 檔案自動標記，即內建 Glow Sans 失敗的原因；勾選框可覆寫；不需 Node。
6. ~~**更新頻率。**~~ **2026-11-30 確認：每次啟動一次。** 切換語言不需重新抓取：endpoint 回傳所有語系，由前端過濾（§7、backend.md §5）。

## 12. 風險與後續

- **錯誤的項目會立刻影響所有人。** 緩解：發布時驗證、先上 staging、以 `hidden` 作為緊急開關（S6）。
- **字族必須與機器找到的名稱一致（僅 `'1.0'` 轉換）。** 選用舊的 `'1.0'` 或 fontkit 失敗時，網頁版轉路徑把字族名稱送到機器，機器依名稱找到推上去的檔案；驗證會比對檔案的 name table，但名稱記錄互相衝突的字體（例如 `ProperScript`）仍需實機確認。
- **§8.3 縮小了離線後備處理。** 離線開啟的檔案中，不認得的非 Google 字族不再被改寫，而是以瀏覽器後備字體顯示、不換成選定的 Google 後備字體——可接受，因為屬性被保留，連線後字體就能正確解析。
- **快取汙染／過期快取。** 只儲存通過格式驗證的回應；錯誤回應絕不會覆蓋正常的快取。
- **後續：** §2.2 三個寫死的 bucket URL 可以收斂成一個常數；本設計不需要。
- **後續（既有問題，測試時發現）：** `webFonts.applyStyle` 在字族加入一個字面後就跳過該字族（`appliedFontFamilies` 以字族為鍵），所以多字重字族只有第一個字重有 `@font-face`，畫布會以它合成其他字重。內建與目錄字族都受影響；改以字族 + 字重 + 斜體為鍵即可。
- **後續（既有問題）：** `beam-studio-web` 中部分較舊的 flux-id 上傳檔（例如 `font-preview/monotype/Adorn-Banners.png`）使用的伺服器端加密連帶憑證的 `HeadObject` 都會失敗，因此無法下載。目前 flux-id 的上傳為 `AES256` 且可公開讀取（2026-12-01 測試）。
- **離線檔案：** 字體檔與預覽圖只存在瀏覽器 HTTP 快取中（S3 未送 `Cache-Control`；網頁版 service worker 只預先快取建置產物）。staging 測試時離線字體仍能顯示，但預覽圖壞掉，與內建字體的預覽相同。為 `beam-studio-web*` 加上 Workbox runtime caching 可讓所有 Web 字體的離線行為一致——屬另一個變更。
- ~~**後續（既有問題，規劃 §14 時發現）：** `webFonts.ts` 將 `Carlito-Regular` 的字族寫成 `carlito`，但其字體檔與另外三個 Carlito 樣式都是 `Carlito`，選單因此出現兩個 Carlito 字族。~~ **2026-12-02 已修正**（`Carlito`，§14 M1）。已知問題：以 `carlito` 儲存的文字不再被精確比對的偵測（`detection.ts` 的 `isWebFont`）認為是 Web 字體——連線時可能另向 Google Fonts 請求，離線且有目錄快取時後備機制可能把這些文字換成其他字體——且預設字體存為 `carlito` 時設定頁不會顯示樣式。重新選一次 Carlito 即可；刻意不保留別名。
- ~~**後續（既有問題，規劃 §14 時發現）：** 20 筆內建項目共用 10 個 `.ttc` 字型集合檔，但只有 GenSenRounded Regular 的兩筆設定了 `collectionIdx`。~~ **2026-12-02 已於內建清單修正（#1078）。** 每個集合檔的第 0 個字面是 TW、第 1 個是 JP（逐一讀取全部 10 個檔案）；JP 字面約 2.45 萬個碼位且全都包含於 TW，TW 多出 6.6–8.3 千個；約 145 個漢字在 JP 對應到日本專用字形（真 清 税 説 …）。原本設定的兩個索引是相反的，其餘預設為 0，所以 fontkit（網頁版與桌面版預設的轉路徑方式，以及不支援字元檢查）對所有 JP 字族都讀 TW 字面，對 GenSenRounded TW Regular 則讀 JP 字面——字形錯誤，且數千個字元的支援判斷有誤。現在 20 筆一律 TW = 0、JP = 1，並以測試固定。此處無法修正的部分：瀏覽器的 `@font-face` 無法選擇 `.ttc` 中的字面，所以畫布上的 JP 字族仍顯示第 0 個字面——修正後這些字族在畫布與轉出的路徑上看得出差異（真：畫布上方為匕，路徑為十；2026-12-02 確認）。預定的修法只需改資料，與 M4 一起做：把每個 JP 字面另存成單一字面的檔案上傳，目錄改指向它（`fileName` 是識別欄位，所以要等內建項目移除後才能改）；`'1.0'` 的機器端轉換依字族名稱選字面，原本即正確。目錄自 flux-id #705 起有 `collectionIdx` 欄位，其 migration 已為這 20 筆填值；前端仍採用內建的值（內建項目在合併中優先，§8.2），尚未讀取目錄的值——這是 M4 剩下的一步。
- **Staging：** flux-id 的 test deploy 會在每個 PR 事件（含 Dependabot）時重新部署 id-test，測試前請先確認部署的是哪個分支；`beam-studio-web-test` 已於 2026-12-01 加上與 production 相同的 CORS 規則。

## 13. 測試計畫

| 涵蓋 | 測試 |
|---|---|
| §8.1 | Spec：`getCached` 在 storage 有效／損毀／不存在時的行為；`refresh` 只儲存格式正確的回應；失敗時 `ready` 仍會 resolve |
| §8.2 | Spec：同一鍵同時在內建與目錄 → 只有一筆，套用目錄的呈現欄位，識別欄位不符 → 捨棄目錄項目；`findFonts` 每個樣式只回傳一筆；`hidden` 在 `allFontNames` 中但不在 `getAvailableFonts` 中；`fontHelper` 目錄更新後 Monotype 字體仍在 |
| S2、S3 | 手動，網頁版 + 桌面版：全新設定檔連線 → 字體出現；離線重啟 → 仍出現 |
| S4 | Spec：`ready` 未結束時，`applyGoogleFontFallbacks` / `cleanGoogleFontsFromHistory` 不動不認得的字族。手動：全新設定檔開啟含目錄字體的檔案，連線與離線各一次；檢查 `font-family` 與 `font-history` |
| S5 | 手動：網頁版接機器（fbm2）與桌面版各轉路徑一次 |
| S6 | 手動：隱藏一個字族，重新開啟舊檔 |
| S7 | 手動：上一版 app 搭配已發布的目錄 |
| S1 | flux-id admin 拒絕情況的測試；在 staging 上傳 11 月那批檔案，重現 14 張預覽圖與名稱報告 |

## 14. 搬遷內建字體（後續，2026-12-01 開始）

**目標。** 為每個內建 Web 字體建立目錄項目，讓它的顯示名稱、預覽圖、語系與是否顯示都能在 admin 修改而不需發版，且**匯入當天畫面完全不變**。內建清單維持原樣：它仍是離線基準，也是舊版本使用的清單（§11 決策 4）。

**現況**（`main` 為 b491254ab，2026-12-01 檢查）：`webFonts.ts` 共 129 個字族、186 個檔案；186 個字體檔與 113 張預覽圖都存在於 `beam-studio-web`（匿名 `HEAD`）；81 個字族在 `fontNameMap.ts` 有顯示名稱，其餘 48 個顯示字族名稱；6 個檔案為 `fontkitError`（Glow Sans）；沒有兩個檔案的字族 + 字重 + 斜體相同；PostScript 名稱沒有衝突。`beam-studio-web-test` 沒有這些檔案。

**為何不用 admin。** admin 從字體檔讀出識別欄位（backend.md §4.2），對新字體正確、對這裡不對：已存檔案與前端的識別規則（§8.2）用的是內建字串，其中有些並不是檔案宣告的名稱（`allura`、`carlito`、`passengers script`），admin 會拒絕；另外 32 個字族的預覽圖鍵不是 `<family>.svg`（例如 `allura` → `Allura.svg`），admin 會產生新預覽圖蓋掉現有手工製作的。

**匯入規則**——照抄，不重新推導：

| 欄位 | 來源 |
|---|---|
| `family`、`postscript_name`、`style`、`weight`、`italic` | `webFonts.ts`，原樣 |
| `font_file` | 既有的鍵 `fonts/<fileName>`；不上傳任何檔案 |
| `fontkit_error` | `webFonts.ts` |
| `supported_lang` | `webFonts.ts` 的 `supportLangs`（186 個都有）；缺少的 `Locale` 會建立。flux-id 的語系以**字族**為單位，`webFonts.ts` 卻是逐檔設定，所以匯入取字族第一個檔案的值：同字族的檔案必須一致。有一個字族不一致——`irohamaru` Regular 是 `zh-tw`、Bold 是 `zh-tw, ja`——匯入後 Bold 從日文選單消失；2026-12-02 在 admin 將字族設為 `ja, zh-tw`，並在 `webFonts.ts` 為 Regular 加上 `ja`（#1078）修正。凡是從逐檔變成以字族為單位的欄位，都應逐字族比對確認。 |
| `display_name` | `fontNameMap.ts`，沒有則用字族名稱（即目前 `getFontName` 顯示的） |
| `preview_img` | `fontPreviewSrc.ts` 的既有鍵，並設 `preview_is_manual = true`，flux-id 永不重新產生；沒有預覽圖的字族不設預覽，同樣 `preview_is_manual = true`，維持以文字顯示 |
| `enabled` | `true` |

如此前端合併（§8.2）對每一筆都會看到相同的識別與呈現欄位，選單不變。只有預覽圖 URL 的形式不同（path-style，backend.md §5），指向同一個物件。

**工具。**
1. 一次性的輸出腳本，不進 repo：從 `webFonts.ts` 擷取 `bundledFonts` 陣列，連同 `fontNameMap.ts`、`fontPreviewSrc.ts` 以 `ts-node` 實際執行，因此 JSON 與 App 讀到的內容完全相同（先前以 regex 計算漏了 8 張網址換行的預覽圖）。JSON 與 flux-id 指令一起提交，在伺服器上執行；production 匯入後由另一個 flux-id PR 刪除兩者。
2. flux-id：`manage.py import_bundled_web_fonts <json> [--dry-run] [--only <字族,…>]`。`--only` 只匯入列出的字族（用於只有樣本的 staging，或一次處理一個字族）。單一交易（只換一次目錄版本）、略過已匯入的 PostScript 名稱（可重複執行）、以 `HeadObject` 檢查每個鍵，並輸出報告：將建立的列、缺少的鍵、略過的字族，以及（僅供參考）字體檔名稱表沒有宣告內建字族名稱的檔案。
3. 驗證：對每個匯入的 PostScript 名稱，逐欄比對目錄回應與輸出的 JSON。欄位相同代表合併在結構上不會改變任何東西。

**待決事項（M）。**
1. ~~**`carlito` / `Carlito`。**~~ **2026-12-02 定案，同日修訂：修正錯字，並將 `Carlito-Regular` 以 `Carlito` 匯入。** 字體檔已說明原因：四個 Carlito 檔案都宣告 `Carlito`（Mac 與 Windows 記錄皆然），所以 `carlito` 是 `webFonts.ts` 的錯字，並非另一個字族（Regular 檔案本身的 PostScript 名稱是 `Carlito`，內建項目維持 `Carlito-Regular`）。最初提案是略過，因為字族與內建不同的目錄項目會被前端忽略；錯字在同一版修正後，兩者即一致。指令仍會把只差大小寫的字族合併到檔案最多的寫法，並回報每個被移動的檔案。以 `carlito` 儲存的文字的已知問題見 §12。
2. ~~**Staging。**~~ **2026-12-02 定案。** id-test 的 bucket 沒有這些檔案：複製一組樣本（多字重字族、預覽圖鍵不同的字族、沒有預覽圖的字族、一個 Glow Sans 檔案、`Carlito`）到 `beam-studio-web-test`，在那裡以 `--only`（樣本字族）匯入；production 先跑 `--dry-run`，再完整執行。
3. ~~**在 production 執行。**~~ **2026-12-02 定案，同日完成：** flux-id 部署後在 production 伺服器上執行 `manage.py`（`docker compose exec -T web uv run manage.py import_bundled_web_fonts …`）。dry run：128 個字族、186 個檔案，沒有缺少、略過或改名，回報 20 筆 `.ttc`；實際執行結果相同。之後逐欄比對 production 目錄與輸出檔：186 筆中 185 筆相同，剩下一筆是上述 `irohamaru` 的語系差異，已在 admin 修正。事先在 staging（id-test）以 7 個字族的樣本（`--only`）演練。
4. **移除內建清單（之後規劃；2026-12-02 決定不放在 #1078）。** 離線時內建清單提供的是名稱，不是可用的字體：字體檔從未打包進 App，畫布顯示、預覽圖與轉路徑（fontkit）都從 S3 取得，所以不論有沒有內建清單，離線時只有瀏覽器快取過的字體可用（只有 `'1.0'` 的機器端轉換能沿用機器上已有的檔案）。它剩下的價值是在沒有目錄快取的首次啟動時列出字體並辨識已存檔案——後者已由 §8.3 的防護涵蓋。移除後的新風險是首次啟動必須等 flux-id 回應一次，即使 S3 正常。2026-12-02 在本機清空內建清單、對 production 目錄測試，選單、顯示與轉路徑都能只靠目錄運作。離線的真正改善是快取字體檔（Workbox，§12），與是否保留內建清單無關。 目錄收錄所有內建字體後，`webFonts.ts` 可以拿掉內建清單，讓字體只在 flux-id 管理。這會推翻 §11 決策 4，上線前需要：前端讀取目錄字體的 `collectionIdx`（欄位本身已由 flux-id #705 新增，§12）；接受沒有目錄快取的首次啟動（離線或 flux-id 停擺）完全沒有 Web 字體（已存檔案保留屬性，§8.3，但以後備字體顯示）。舊版本 App 保有自己的內建清單，不受影響。
