# 檔案流程（開啟／儲存／匯入／匯出）— UI/UX 分析

| 項目 | 內容 |
| --- | --- |
| 審查範圍 | 檔案生命週期：新增、開啟、範例檔、匯入格式與各格式選項對話框（SVG 分層、DXF 單位、圖片、PDF／AI）、儲存／另存（本機 vs 雲端）、匯出（BVG／SVG／PNG／JPG／FLUX 工作）、自動儲存與復原、未儲存提醒、檔名顯示、多分頁（桌面版） |
| 入口 | 左上角 logo 選單 →「檔案」；頂列中央檔名；拖放檔案到畫布；快捷鍵 `⌥N`／`⌘S`／`⇧⌘S`／`⌘E`（`#/studio/beambox`） |
| 審查方式 | 實測（網頁版 dev build, 1440×900, zh-TW／en）＋程式碼。瀏覽器原生檔案選擇視窗無法操作、會觸發下載的動作停在觸發前，因此**匯入對話框、實際存檔、雲端（未登入）、桌面版自動儲存／多分頁均為程式碼推論**，逐條標示 |
| 主要程式碼 | `app/components/beambox/TopBar/useMenuData.ts`、`app/actions/beambox/menuActions.ts`、`app/actions/beambox/svg-editor.ts`、`helpers/file/export/handlers/{save,export,cloud}.ts`、`helpers/file/export/utils/common.ts`、`helpers/menubar/exampleFiles.ts`、`app/svgedit/operations/import/`、`app/svgedit/currentFileManager.ts`、`helpers/auto-save-helper.ts`、`apps/web/src/implementations/dialog.ts`（路徑皆相對 `packages/core/src/web/`，最後一項除外） |
| 審查日期 | 2026-12-09 |

## 一句話結論

檔案流程是照「桌面版有原生檔案對話框」設計的，搬到網頁版後有三個洞沒補：**按「儲存」會直接下載一個叫「未命名」的檔案、之後標題仍是「未命名」而且每按一次就再下載一份；重新整理就全部消失、沒有任何自動儲存或復原；匯入／開啟／範例共用一顆沒有快捷鍵的「打開」**。對新手個人創作者與教育 Makerspace 來說，第一份作品「存到哪裡去了」答不出來，是比任何進階功能都更早碰到的信任問題；先把網頁版的儲存語意、未儲存提醒與範例檔入口修好，再談匯出選項。

## 現況走查

1. **檔案選單**（實測）：logo → 檔案，9 個項目分 4 組：`新增檔案 ⌥N`／`打開`／`我的雲端`｜`儲存 ⌘S`／`另存新檔 ⇧⌘S`／`儲存到雲端`｜`範例 ›`｜`匯出成... ›`｜`偏好設定 ⌘K`。選單字級 13.33px。English：New／Open／My Cloud／Save／Save As...／Save to Cloud／Examples／Export To...／Preferences。**沒有「匯入」項目、沒有「最近開啟」（網頁版）、「打開」沒有快捷鍵**（`useMenuData.ts:278-456`）。

   ![檔案選單（zh-TW）](screenshots/43-file-menu.jpg)

2. **開啟＝匯入**（程式碼推論）：`OPEN` 直接呼叫 `FnWrapper.importImage()`（`menuActions.ts`），同一個檔案選擇視窗同時收 `.beam/.bvg`（取代整個場景）與 `png/jpg/svg/dxf/ai/pdf/webp…`（加進目前場景）；篩選器名稱是 `'Images'`（`svgeditor-function-wrapper.ts`）。
3. **範例**（實測）：檔案 → 範例 → 範例檔案／材質測試／配件 → 依機種再分一到兩層，最深 4–5 層選單。選了之後若有未儲存變更先跳確認，再從 S3 下載並取代場景。

   ![範例檔在第 4 層選單、以機種命名](screenshots/43-example-files-4-levels.jpg)

4. **載入範例後**（實測）：標題仍是「未命名*」（一載入就算「有未儲存變更」）、範例圖在 58% 縮放下縮在畫布左上角。

   ![載入 beamo 範例後：標題「未命名*」、圖很小](screenshots/43-example-loaded-untitled.jpg)

5. **未儲存提醒**（實測）：新增檔案／載入範例時跳出，沒有標題、沒有檔名，文字「請問是否要儲存未儲存的變更，否則變更將會遺失？」，按鈕由左至右 `儲存`（藍色主按鈕）／`不要儲存`／`取消`。

   ![未儲存變更對話框](screenshots/43-unsaved-changes-dialog.jpg)

6. **匯出**（實測到子選單為止）：`BVG／SVG／PNG／JPG／FLUX 工作 ⌘E`，空畫布時五項全部可點；沒有任何格式說明。PNG／JPG 沒有選項對話框，直接輸出整個工作範圍（程式碼推論，`export.ts`）。

   ![匯出子選單，空畫布時全部可點](screenshots/43-export-submenu.jpg)

7. **雲端**（實測）：未登入時點「我的雲端」直接跳「登入或註冊」對話框，沒有說明雲端是什麼、有多少空間；對話框內有英文 `Continue with Facebook／Google`、`or`（zh-TW 介面）。依規定未登入，登入後流程為程式碼推論。

   ![未登入點「我的雲端」](screenshots/43-cloud-login-no-context.jpg)

8. **重新整理**（實測）：畫布上有未儲存的矩形＋橢圓時重新載入頁面，回來是空白的「未命名」，沒有復原提示。網頁版 `beforeunload` 有攔截（`svg-editor.ts:847-863`），但自動儲存在網頁版整個關閉（`auto-save-helper.ts` `toggleAutoSave` 開頭 `if (isWeb()) return`；設定頁的自動儲存分類 `visible: !isWeb()`，`settings/modal/constants.tsx:45-47`）。
9. **檔名顯示**（實測＋程式碼）：頂列中央純文字 `檔名` + `*`，雲端檔多一個雲圖示；不能點、不能改名（`TopBar/FileName/index.tsx`）。

**做得好、請保留的地方**

- 未儲存提醒的三個選項語意完整（存／不存／取消），沒有只給「確定／取消」。
- 匯出 SVG 會自動把文字轉外框、清掉剪裁路徑與不可列印元素（`export.ts`），對要拿去其他軟體的人是對的預設。
- SVG 過大（3 MB／1000 元素／50,000 路徑指令）會先警告（`importSvg/index.tsx`），不會無預警卡死。
- 桌面版自動儲存預設開啟（每 10 分鐘、保留 5 份，`auto-save-helper.ts`）。

## 問題與建議

### 43-1 網頁版「儲存」＝直接下載，檔名永遠是「未命名」

- **嚴重度**：P1
- **類型**：流程／心智模型（web）
- **現況（證據）**：程式碼推論（依規定未觸發下載）。網頁版 `writeFileDialog` 不問檔名、不問位置，直接 `saveAs(data, fileName)` 並回傳 `null`（`apps/web/src/implementations/dialog.ts:124-150`，註解說明因 Firefox 不支援而不用 `showSaveFilePicker`）。`saveAsFile` 拿到 `null` 後在網頁版仍把狀態設成「已儲存」但**沒有設定檔名或路徑**（`save.ts:59-63`）；`saveFile` 因為 `getPath()` 永遠是空的，每次 `⌘S` 都重新走 `saveAsFile`（`save.ts:68-72`）。預設檔名是 `getDefaultFileName()` = 目前檔名或「未命名」（`common.ts:10`）。
- **影響**：使用者按 5 次 `⌘S` 會得到 `未命名.beam`、`未命名 (1).beam`…五個檔，標題仍顯示「未命名」，無法分辨哪個是最新；「另存新檔」與「儲存」在網頁版行為完全相同。新手個人創作者與教育 Makerspace（多半用網頁版／Chromebook）最容易中。
- **建議修改**：
  1. 網頁版第一次儲存先跳一個命名對話框（沿用 `SaveFileModal` 的輸入框即可），存完把檔名寫回 `currentFileManager`，標題同步更新。
  2. 支援 File System Access API 的瀏覽器（Chrome／Edge）用 `showSaveFilePicker` 並保留 handle，之後 `⌘S` 原地覆寫；不支援時才退回下載，並在選單上把文案改成「下載 .beam」。
  3. 文案：`儲存` → 網頁版無 handle 時顯示 `下載檔案 (.beam)`／en `Download file (.beam)`；下載後 toast「已下載 貓咪杯墊.beam，請到瀏覽器的下載資料夾查看」／en `Downloaded "cat-coaster.beam" to your browser's Downloads folder`。
- **Reasoning**：「儲存」在所有生產力工具的共同語意是「之後打開還在、再按一次是更新同一份」。Glowforge App 與 xTool Studio 的網頁／雲端版都是自動存在帳號裡；LightBurn 是本機原地覆寫。現在的行為兩邊都不是。
- **改善有感信心**：72/100 — 程式碼路徑很明確，但未實際觸發下載驗證瀏覽器端檔名，故不給到 80 以上。
- **實作成本**：M — `apps/web/src/implementations/dialog.ts`、`helpers/file/export/handlers/save.ts`、`TopBar/useMenuData.ts`、`lang/*.ts`

### 43-2 網頁版沒有自動儲存也沒有復原，重新整理即全部消失

- **嚴重度**：P1
- **類型**：資料安全（web）
- **現況（證據）**：實測：畫布有未儲存圖形時重新載入，回來是空白「未命名」、無任何復原提示（Browser pane 不顯示原生「離開網站？」對話框，故 `beforeunload` 提示本身未能目視）。程式碼：`toggleAutoSave` 在網頁版直接 return；設定頁隱藏自動儲存分類（`settings/modal/constants.tsx:45-47`）。桌面版有自動儲存檔，但在程式碼中沒有找到「啟動時偵測到上次未正常關閉 → 詢問是否復原」的流程（未驗證，見文末）。
- **影響**：瀏覽器當掉、分頁被誤關、筆電沒電，作品直接歸零。這是會讓人「再也不用網頁版」的單次事件。
- **建議修改**：網頁版每次 `hasUnsavedChanges` 變 true 後 debounce 30 秒，把場景寫進 IndexedDB（單一 slot 即可）；下次進編輯器若 slot 存在且比上次正常儲存新，顯示一條非阻斷橫幅「找到 12 月 9 日 14:32 尚未儲存的作品 ［復原］［捨棄］」／en `Found unsaved work from Dec 9, 2:32 PM [Restore] [Discard]`。桌面版同樣補上復原提示，而不是只把檔案放在 `Documents/Beam Studio/auto-save` 等使用者自己發現。
- **Reasoning**：自動儲存的價值在「復原的那一刻」；只寫檔不提示等於沒有。Glowforge、Canva、Figma 把這件事變成使用者預期的底線。
- **改善有感信心**：80/100 — 遺失資料是實測可重現的事實；有感程度取決於當機頻率。
- **實作成本**：M — `helpers/auto-save-helper.ts`、新的 web storage adapter、編輯器啟動流程、`lang/*.ts`

### 43-3 範例檔埋在 4–5 層選單、以機種命名，載入後檔名仍是「未命名*」

- **嚴重度**：P1
- **類型**：可發現性／新手啟動
- **現況（證據）**：實測：檔案 → 範例 → 範例檔案 → 機種 →（部分再分一層）才到檔案；項目以機種與模組命名而非作品內容。載入後標題「未命名*」、圖形在左上角很小（截圖見走查 3、4）。程式碼：`loadExampleFile` 在網頁版用 XHR 抓 S3，**只有 `onload`，沒有 `onerror`、沒有進度**（`exampleFiles.ts:234` 起），離線或被擋時會沒有任何反應；圖層名稱用字串取代 "Engraving"／"Cutting" 來翻譯；從不設定檔名。不支援的工作範圍訊息 zh-TW 是語序錯亂的「選取範例文件不支援的目前工作範圍。」（`zh-tw.ts:2378`）。
- **影響**：範例是新手「第一次成功出圖」最短的路，現在要先知道自己機種在第幾層，而且載入後一動都沒動就被標成未儲存，接著切別的範例會被問「要不要儲存」。
- **建議修改**：
  1. 把範例做成有縮圖的畫廊（歡迎頁與編輯器「檔案 → 範例」都開同一個對話框），預設只列目前文件機種可用的範例，其他收在「其他機種」。
  2. 載入後檔名設為範例名稱（如「beamo 範例」）、`hasUnsavedChanges = false`，並自動「配合視窗尺寸」到內容範圍。
  3. 補 `onerror`：「範例下載失敗，請檢查網路後再試一次 ［重試］」／en `Couldn't download the example. Check your connection and try again. [Retry]`。
  4. 文案：`選取範例文件不支援的目前工作範圍。` → `這個範例不適用於目前的工作範圍，請先在「文件設定」切換機種。`；en `The selected example file is not supported by current workarea.` → `This example doesn't fit the current work area. Change the machine in Document Settings first.`
- **Reasoning**：xTool Studio、Glowforge 都把「範本／專案」放在首頁第一屏並以成品照片呈現；選單樹適合指令，不適合瀏覽內容。
- **改善有感信心**：76/100 — 層數與檔名狀態是實測；畫廊對首次出圖率的提升是合理推估。
- **實作成本**：M（畫廊）／S（檔名、錯誤處理、文案）— `helpers/menubar/exampleFiles.ts`、`TopBar/useMenuData.ts`、新對話框、`lang/*.ts`

### 43-4 「打開」同時是開啟與匯入，沒有快捷鍵，取代或加入無法預期

- **嚴重度**：P2
- **類型**：資訊架構／文案
- **現況（證據）**：實測：選單只有「打開」，沒有「匯入」；沒有 `⌘O`（`useMenuData.ts` 的 `OPEN` 無 hotkey）。程式碼：同一入口選 `.beam` 會取代場景、選圖片／SVG 會加進場景（`svg-editor.ts:993-1147`）；檔案類型篩選器名稱 `'Images'` 卻包含 `beam/bvg/dxf/ai/pdf`。語系檔其實有 `import: '匯入'`（`zh-tw.ts:3316`）但選單沒用到。
- **影響**：使用者想「把 logo 加進現有設計」時不確定「打開」會不會把現有內容蓋掉；專業使用者找不到 `⌘O`／`⌘I`。
- **建議修改**：拆成兩項：`開啟… ⌘O`（只收 `.beam/.bvg`，取代場景）與 `匯入… ⌘I`（其餘格式，加入場景）；en `Open… ⌘O`／`Import… ⌘I`。篩選器名稱改 `Beam Studio 檔案`／`可匯入的檔案（SVG、DXF、PDF、AI、圖片）`。zh-TW 用字「打開」→「開啟」（與「開啟偏好設定」等處一致）。
- **Reasoning**：LightBurn、Illustrator、Inkscape 都分 Open／Import，這是設計工具使用者的既有習慣；合併只省了一個選單項，卻讓最常見的「加一張圖」變得有風險感。
- **改善有感信心**：70/100 — 業界慣例明確；實際誤蓋場景的頻率未量測。
- **實作成本**：S — `TopBar/useMenuData.ts`、`menuActions.ts`、`svgeditor-function-wrapper.ts`、`lang/*.ts`

### 43-5 拖放匯入沒有任何落點提示；拖進 `.js` 檔會被直接執行

- **嚴重度**：P1（安全）／P3（提示）
- **類型**：安全／回饋
- **現況（證據）**：程式碼推論。`onDragEnter` 只有 `preventDefault`，註解寫著 `// and indicator should be displayed here, such as "drop files here"`（`svg-editor.ts:865-868`）。副檔名為 `.js` 的檔案會被判成 `'js'` 類型並執行 `Function(script)()`（`svg-editor.ts:953-963`、`:1028`、`:1106`），沒有開發模式判斷、沒有確認。
- **影響**：安全面：在已登入 FLUX 帳號、且能控制機器的頁面上，任何被誘導拖進來的 `.js` 都以頁面權限執行（可讀 token、可對機器下指令）。體驗面：拖檔案進來時畫面沒變化，不知道放開會不會成功。
- **建議修改**：`.js` 匯入至少改為只在 `localStorage.dev === 'true'` 時啟用，正式版一律走「不支援的檔案格式」。拖曳進入時在畫布上蓋一層半透明提示「放開以匯入（SVG、DXF、PDF、AI、PNG、JPG、.beam）」／en `Drop to import (SVG, DXF, PDF, AI, PNG, JPG, .beam)`。
- **Reasoning**：把檔案拖進網頁是使用者被教育為「安全」的動作；執行任意腳本違反這個預期，屬於應該由資安審查確認的項目。
- **改善有感信心**：88/100（安全）— 程式碼路徑無條件；55/100（落點提示）— 屬體驗細節。
- **實作成本**：S — `app/actions/beambox/svg-editor.ts`、一個 overlay 元件、`lang/*.ts`

### 43-6 未儲存提醒：沒有檔名、主按鈕在最左、儲存失敗會卡住

- **嚴重度**：P2
- **類型**：對話框一致性／錯誤處理
- **現況（證據）**：實測：無標題、不顯示檔名；按鈕順序 `儲存`（primary，x≈724）／`不要儲存`（x≈796）／`取消`（x≈892）——主按鈕在最左，而陣列、偏移、旋轉軸、偏好設定等對話框的主按鈕都在最右（`取消｜確認`）。程式碼：`toggleUnsavedChangedDialog`（`common.ts:28-51`）`buttonLabels: [save, dont_save, cancel]`、`primaryButtonIndex: 0`；選「儲存」後若 `saveFile()` 回傳 false（例如桌面版在存檔視窗按取消），promise 永遠不 resolve，原本要做的「新增檔案」就無聲無息地沒了。en 文案 `Do you want to save unsaved changes?` 沒有說不存的後果，zh-TW「請問是否要儲存未儲存的變更，否則變更將會遺失？」語句繞。
- **影響**：使用者要讀完整句才知道在問哪個檔；肌肉記憶「主按鈕在右」的人容易按到「取消」。
- **建議修改**：標題 `要儲存「貓咪杯墊」的變更嗎？`／en `Save changes to "cat-coaster"?`；內文 `不儲存的話，上次儲存之後的變更會遺失。`／en `Your changes will be lost if you don't save them.`；按鈕由左至右 `不儲存`（左側、danger 文字樣式）　`取消`｜`儲存`（primary，最右）。`saveFile()` 回傳 false 時 resolve(false) 並留在原畫面。
- **Reasoning**：macOS／Windows 與 antd 預設都是「主動作在右」；同一個 app 內主按鈕位置不一致會直接提高誤按率。破壞性選項與主動作拉開距離是標準做法。
- **改善有感信心**：74/100 — 位置與文案為實測，不一致為客觀事實；誤按率未量測。
- **實作成本**：S — `helpers/file/export/utils/common.ts`、`lang/*.ts`

### 43-7 匯出：沒有格式說明、沒有選項、空畫布可點但沒反應

- **嚴重度**：P2
- **類型**：可理解性／回饋
- **現況（證據）**：實測：子選單只有 `BVG／SVG／PNG／JPG／FLUX 工作`，空畫布時全部可點。程式碼：`EXPORT_FLUX_TASK` 遇空畫布 `if (isCanvasEmpty()) return;` 無聲結束（`menuActions.ts:80-84`）；PNG／JPG 直接輸出整個工作範圍、JPG 白底品質 1.0，沒有解析度、範圍（選取／內容）或透明背景選項（`export.ts` `exportAsImage`）；`exportAsBVG` 匯出後會 `currentFileManager.setLocalFile(newFilePath)`（`export.ts:62-66`），等於把目前檔案「改掛」到匯出的 BVG 上。English 的父項 `Export To...` 帶刪節號但它是子選單不是對話框。
- **影響**：新手不知道 BVG 是什麼、FLUX 工作是什麼（其實是可用隨身碟／之後再送的機器工作檔）；小型電商工作室想輸出商品預覽圖時只能拿到整張 400×375 mm 的大白底圖。
- **建議修改**：
  1. 子選單每項加一行副說明：`BVG — 舊版 Beam Studio 場景`、`SVG — 向量圖，可在 Illustrator／Inkscape 開啟`、`PNG／JPG — 預覽圖片`、`FLUX 工作 (.fc) — 可直接給機器執行的工作檔`；en `BVG — legacy Beam Studio scene`、`SVG — vector, opens in Illustrator/Inkscape`、`PNG/JPG — preview image`、`FLUX Task (.fc) — ready-to-run job file`。
  2. PNG／JPG 加一個小對話框：範圍（整個工作範圍／只含內容／只含選取）、解析度、PNG 透明背景。
  3. 空畫布時把匯出項目 disable 並附 tooltip「畫布上沒有可匯出的內容」／en `Nothing to export yet`。
  4. 匯出 BVG 不要改動目前檔案的路徑。
  5. en `Export To...` → `Export`。
- **Reasoning**：匯出是「離開這個工具」的出口，使用者在這裡最需要知道每個格式給誰用；無聲的 no-op 會被當成 bug。
- **改善有感信心**：66/100 — 無聲 no-op 與缺選項為程式碼事實；對使用者的痛感視匯出頻率而定。
- **實作成本**：S（說明、disable、文案）／M（圖片匯出選項）— `TopBar/useMenuData.ts`、`menuActions.ts`、`helpers/file/export/handlers/export.ts`、`lang/*.ts`

### 43-8 匯入選項對話框（SVG 分層、DXF 單位）不解釋選項會造成什麼結果

- **嚴重度**：P2
- **類型**：可理解性／文案／i18n
- **現況（證據）**：程式碼推論（無法操作檔案選擇視窗）。SVG：`RadioSelectDialog` 標題 `選擇分層方式:`（半形冒號），三個純 radio `依圖層分層／依顏色分層／不分層`（en `Layer／Color／Single Layer`），沒有說明、沒有預覽，按鈕是 antd 預設 OK／Cancel（`determineImportType.ts`、`RadioSelectDialog.tsx`）。DXF：`Prompt` 標題「請輸入該檔案的單位長度 (公釐)」／en `Please enter the Unit of your file (in mm)`，提示文字是 `"1, 2.54, 25.4, 72, 96, ...etc."`（`importDxf.ts`、`dialog-caller.tsx:415-434`）；錯誤訊息寫死英文 `'DXF Parsing Error'`（`importDxf.ts:87`）、`'Empty DXF file'`（`:97`）、`'Loading image, please wait...'`（`:111`）。PDF／AI 匯入後不會設定檔名（`handleFile` 第二個 switch 只處理 `dxf|svg|bitmap|ai`，漏了 `pdf`）。
- **影響**：新手不知道「依顏色分層」會讓每個顏色變成可分別設定功率的圖層（這正是雷射軟體的核心概念）；DXF 那串數字對不知道「1 英吋 = 25.4 mm、72／96 = px per inch」的人是謎語，填錯尺寸就差 25 倍。
- **建議修改**：
  - SVG：標題 `這個 SVG 要怎麼分圖層？`／en `How should this SVG be split into layers?`；選項改卡片並各附一句：`依顏色 — 每種顏色一個圖層，可分別設定功率與速度（建議）`、`依原始圖層 — 沿用檔案裡的圖層`、`單一圖層 — 全部放在同一層`；en `By color — one layer per color, each with its own power and speed (recommended)`／`By original layers`／`Single layer`。
  - DXF：改成下拉 `公釐 (mm)｜公分 (cm)｜英吋 (inch)｜自訂…`，並在下方即時顯示「匯入後尺寸：120 × 80 mm」／en `Size after import: 120 × 80 mm`。
  - 三個寫死英文字串搬進語系檔。
- **Reasoning**：匯入是外部檔案進到雷射語境的翻譯點，LightBurn 在 DXF 匯入直接給單位下拉；用自由輸入的數字要求使用者自己換算是把軟體的工作丟給人。
- **改善有感信心**：62/100 — 文案與控制項型態為程式碼事實；未能實際看到對話框版面。
- **實作成本**：S–M — `app/components/dialogs/RadioSelectDialog.tsx`、`importSvg/utils/determineImportType.ts`、`importDxf.ts`、`dialog-caller.tsx`、`lang/*.ts`

### 43-9 SVG 解析失敗的警告會被「不再顯示」一併關掉，之後匯入失敗無任何訊息

- **嚴重度**：P2
- **類型**：錯誤處理
- **現況（證據）**：程式碼推論。`callTooLargeAlert` 在 `skip-svg-import-warning` 已勾選時直接回 `true`；同一個函式也被用在**解析錯誤**的提示（`importSvg/index.tsx:133-137`），而且錯誤文案重用 `import_file_contain_invalid_path`（#808，原本是「圖片路徑無效」）。
- **影響**：曾經對「檔案很大」勾過不再提醒的人（多半是專業使用者），之後遇到壞掉的 SVG 會看到「什麼都沒發生」。
- **建議修改**：解析錯誤用獨立的 `alertCaller.popUpError`，不吃 skip 旗標；文案 `無法讀取這個 SVG，檔案可能已損毀或格式不完整。請在原軟體重新匯出後再試。`／en `This SVG couldn't be read. It may be damaged or incomplete — try exporting it again from the original app.`
- **Reasoning**：「不再顯示」只應該關掉使用者看到的那一則，不應擴散到另一種錯誤。
- **改善有感信心**：68/100 — 邏輯明確，但觸發需要特定前提，實際發生率不高。
- **實作成本**：S — `app/svgedit/operations/import/importSvg/index.tsx`、`lang/*.ts`

### 43-10 雲端入口沒有價值說明；儲存到雲端的流程與文案有多處粗糙

- **嚴重度**：P2
- **類型**：轉換／文案／一致性
- **現況（證據）**：實測：未登入點「我的雲端」→ 直接是「登入或註冊」表單，沒有任何一句話說明雲端儲存是什麼；zh-TW 介面內有 `Continue with Facebook`、`Continue with Google`、`or`。程式碼推論：`saveToCloud` 未登入時直接 `showLoginDialog()`（`cloud.ts`）；`Progress.openNonstopProgress` 在檔名對話框**之前**就開啟（`cloud.ts:37` vs `:60`）；錯誤訊息寫死 `Server Error: …`、`` `Error: ${lang.topbar.menu.save_to_cloud}` ``；覆寫確認對話框有兩顆 `type="primary"`（`另存新檔`、`覆蓋舊檔案`），標題用「保存檔案：」而其他地方都是「儲存」（`SaveFileModal.tsx`）。
- **影響**：雲端是 FLUX 帳號最具體的價值（換電腦、手機版接續），卻在使用者最有動機的時刻（要存檔）只丟出一張登入表單。
- **建議修改**：登入對話框上方加一段情境說明：`登入後可把作品存到雲端，在任何裝置接著做。免費方案可存 5 個檔案。`／en `Sign in to save projects to the cloud and pick up on any device. Free plan includes 5 files.`（數字以實際方案為準）。覆寫確認只留一顆 primary（`覆蓋`），`另存新檔` 用 default 樣式；「保存」→「儲存」；寫死英文搬進語系檔；進度遮罩移到使用者按下「儲存」之後。
- **Reasoning**：要求註冊前先說「你會得到什麼」是基本的轉換設計；兩顆主按鈕等於沒有主按鈕。
- **改善有感信心**：60/100 — 入口為實測，其餘為程式碼推論且未登入驗證。
- **實作成本**：S — `helpers/file/export/handlers/cloud.ts`、`app/components/dialogs/myCloud/SaveFileModal.tsx`、登入對話框、`lang/*.ts`

### 43-11 檔名不能在頂列直接改；星號是唯一的未儲存提示

- **嚴重度**：P3
- **類型**：效率／狀態可見性
- **現況（證據）**：實測＋程式碼：頂列是純 `div`，內容 `${fileName}${hasUnsavedChange ? '*' : ''}`（`TopBar/FileName/index.tsx`），不可點、沒有 tooltip。
- **影響**：改名只能透過「另存新檔」；`*` 是工程師慣例，新手不一定看得懂。
- **建議修改**：檔名可點擊就地編輯（Enter 確認、Esc 取消）；未儲存狀態用文字副標 `尚未儲存`／en `Unsaved`，已存雲端顯示 `已儲存到雲端 · 14:32`／en `Saved to cloud · 2:32 PM`。
- **Reasoning**：Figma／Canva／Glowforge 都以「點標題改名＋儲存狀態文字」作為雲端文件的標準樣式。
- **改善有感信心**：48/100 — 屬於效率與質感提升，非阻斷問題。
- **實作成本**：S — `app/components/beambox/TopBar/FileName/`、`currentFileManager.ts`、`lang/*.ts`

### 43-12 檔案相關用字與字串品質

- **嚴重度**：P3
- **類型**：文案／i18n
- **現況（證據）**：實測＋程式碼。zh-TW：「打開」（其他處用「開啟」）、「保存檔案」（其他處「儲存」）、「匯出成...」用三個半形句點、`unsupported_example_file` 語序錯亂、`save_scene` 的值是「匯出場景」卻被當成儲存對話框標題（`save.ts`）。en：`Export To...`、`The file type is not directly supported. Please convert the file into SVG or bitmap`（缺句號）、`Please enter the Unit of your file (in mm)`（大小寫）。key 拼字 `unnsupported_file_type`、`dxf_version_waring`（不影響使用者但影響維護）。
- **影響**：單看都是小事，累積起來讓產品顯得未經校對，也讓翻譯記憶難以重用。
- **建議修改**：統一詞彙表：開啟／儲存／另存新檔／匯入／匯出；刪節號一律用「…」。en `The file type is not directly supported. Please convert the file into SVG or bitmap` → `This file type isn't supported. Convert it to SVG, PNG, or JPG and try again.`；zh-TW → `不支援這個檔案格式，請先轉成 SVG、PNG 或 JPG 再匯入。`
- **Reasoning**：詞彙一致是最便宜的可用性改善。
- **改善有感信心**：45/100 — 多為潤飾。
- **實作成本**：S — `app/lang/*.ts`

## 缺失的功能／入口

- **最近開啟的檔案**（網頁版沒有；桌面版在原生選單，`updateRecentFiles`）：歡迎頁與「檔案」選單都應該有。
- **範例／範本畫廊**：有縮圖、依用途（杯墊、鑰匙圈、材質測試）而不是依機種。
- **匯出選取範圍／只含內容的圖片**，以及解析度與透明背景選項。
- **拖放落點提示**與支援格式清單。
- **版本紀錄／復原點**：自動儲存檔目前沒有 UI 可瀏覽。
- **「在新分頁開啟」**（桌面版多分頁）與網頁版「複製一份」。
- **分享連結**：雲端檔案目前只能自己開，Makerspace 老師無法把範本發給全班。

## 優先順序總表

| ID | 問題 | 嚴重度 | 信心 | 成本 | 建議排序 |
| --- | --- | --- | --- | --- | --- |
| 43-5 | 拖進 `.js` 會被執行（安全）；拖放無落點提示 | P1 | 88 | S | 1 |
| 43-2 | 網頁版無自動儲存／復原 | P1 | 80 | M | 2 |
| 43-1 | 網頁版「儲存」＝下載「未命名」 | P1 | 72 | M | 3 |
| 43-3 | 範例檔難找、載入後「未命名*」 | P1 | 76 | S–M | 4 |
| 43-6 | 未儲存提醒：無檔名、主按鈕在左 | P2 | 74 | S | 5 |
| 43-4 | 「打開」兼匯入、無快捷鍵 | P2 | 70 | S | 6 |
| 43-9 | SVG 解析錯誤被 skip 旗標吃掉 | P2 | 68 | S | 7 |
| 43-7 | 匯出無說明／無選項／空畫布無回饋 | P2 | 66 | S–M | 8 |
| 43-8 | SVG 分層、DXF 單位對話框難懂 | P2 | 62 | S–M | 9 |
| 43-10 | 雲端入口無價值說明、流程粗糙 | P2 | 60 | S | 10 |
| 43-11 | 檔名不能就地改、只有星號 | P3 | 48 | S | 11 |
| 43-12 | 用字與字串品質 | P3 | 45 | S | 12 |

## 成功指標與驗證方式

- **網頁版儲存後標題不再是「未命名」的比例**：事件 `file_saved`（帶 `platform`、`has_name`）；目標 > 95%。
- **同一工作階段重複下載 .beam 的次數**：修改前先埋點量基準，目標下降 70% 以上。
- **復原橫幅的接受率**：`autosave_restore_shown` → `autosave_restore_accepted`；只要 > 0 就代表過去這些作品是直接遺失的。
- **首次使用者 10 分鐘內載入範例的比例**（`example_loaded` ÷ 新使用者）：畫廊上線前後比較。
- **未儲存提醒的「取消」比例**：按鈕重排後若誤按減少，取消率應下降。
- **可用性測試**（5 位新手）：任務「把這張 SVG 加進現有設計並存檔，明天再打開」，記錄是否成功找回檔案。
- **安全**：加一個 Cypress 測試，拖入 `.js` 檔後 `window.__pwned` 必須仍為 undefined。

## 未驗證／待確認

- **原生檔案選擇視窗之後的所有匯入對話框**（SVG 分層、DXF 單位、過大警告、PDF／AI 轉換進度）：工具無法操作檔案選擇視窗，僅讀程式碼與語系檔。
- **實際下載行為**（網頁版存檔檔名、連按 `⌘S` 的結果、各匯出格式的輸出內容）：依規定停在觸發前。
- **`beforeunload` 提示**：Browser pane 不顯示原生「離開網站？」對話框，無法目視確認；程式碼顯示僅網頁版且有未儲存變更時攔截。
- **雲端登入後**（我的雲端清單、空間上限提示、覆寫流程）：依規定不登入。
- **桌面版**：自動儲存檔是否有復原提示（在程式碼中未找到，但搜尋不完整）、最近開啟清單、多分頁各自的未儲存狀態與關閉分頁時的提醒、`⌥N` 在歡迎頁開新分頁的行為（`svgeditor-function-wrapper.ts` `clearScene`），本次僅有網頁版環境，全部未實測。
- **網頁版未完成機器設定時匯入 SVG**：`webNeedConnectionWrapper` 會跳 `#801 請檢查機器狀態…`（`helpers/web-need-connection-helper.ts`、`svg-editor.ts` `handleFile`）；本次環境已 seed 後端連線，未能重現「沒有機器就不能匯入 SVG」的實際畫面，若屬實應列為 P1（新手還沒買機器／還沒設定就想試用）。
- **範例檔離線時的行為**：只從 `exampleFiles.ts` 沒有 `onerror` 推論，未斷網實測。
