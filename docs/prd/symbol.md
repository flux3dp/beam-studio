# PRD：Symbol（可重複使用的定義與連結實例）

| | |
|---|---|
| **狀態** | 已於 #1092 實作（分支 `feat/symbol`，單一 PR、squash merge）：V1 與 V2（跨圖層實例、跨分頁貼上），有單元測試；實機驗證項目列在 PR 的 Test plan，尚未全部完成。效能已於 2026-12-14 以網頁正式 build 在開發機（headless）實測，達標（第 7 節）；參考用 Mac 實機數字待確認。設計由作者於 2026-12-08 決定，2026-12-09 修訂（同分頁編輯模式、跨圖層延到 V2、匯入匯出格式），2026-12-14 決定 V2 與 V1 一起實作。 |
| **作者** | 軟體團隊 |
| **建立日期** | 2026-12-08 |
| **目標產品** | Beam Studio 桌面版（Electron）與網頁版。常用庫先做桌面版（第 9 節 #1）。不支援內雕（3D）模式：內雕文件中停用所有 Symbol 入口（5.12 節）。 |
| **負責領域** | SVG 編輯器／畫布物件 |
| **相關程式碼** | 新增：`app/svgedit/symbolDef/`（模型、轉換、套用、解除連結、貼上、圖層 hook；`editMode/` 編輯模式與基準點十字；`library/` symbol 檔、插入、匯入匯出、常用庫編輯分頁）、`app/components/SymbolsDrawer/`（抽屜）、`app/components/beambox/TopBar/SymbolEditControls.tsx`（編輯模式的取消／套用）、`app/components/dialogs/ExportSymbolsModal/`、`app/components/settings/categories/Editor/Symbol.tsx`、`@core/implementations/symbolLibrary`（`apps/app/src/implementations/symbolLibrary.ts`、`apps/web/src/implementations/symbolLibrary.ts`）。修改：見 4.2 節表格。未標套件前綴的路徑皆位於 `packages/core/src/web/` 下。 |
| **參考產品** | AutoCAD Block（定義／參照、Block Editor、基準點、0 圖層）、Illustrator Symbol、Figma Component。研究紀錄在產出本 PRD 的對話中；本設計借用的 AutoCAD 行為列於 2.4 節。 |

---

## 1. 摘要

使用者希望把一個或多個物件存成 **symbol**（定義），並在畫布上放置多個 **實例**。修改一次定義，檔案中所有實例一起更新。每位使用者另有一個 **常用庫**，所有檔案都能使用，並支援匯入匯出。

最核心的設計選擇是：**實例是同步複本，不是 `<use>` 參照**。

- 每個實例是一個真實的 `<g>`，裡面放著定義內容的真實複本。
- 「套用」會依定義重建每個實例的子物件，並保留各實例自己的變形。

這樣既有的流程都能繼續作用在一般元素上：圖層顏色、輸出到 Swiftray／fluxclient、可變文字、路徑預覽。

匯入 SVG 用的既有 `<use>`／`<symbol>` 機制不沿用，因為它會把圖層顏色寫進共用的 `<symbol>`，並且依單一 use 的狀態點陣化（見 2.1 節）。

一個 **完整的 symbol** = 定義（`<defs>` 中的 `<symbol>`，可包含多個圖層與多個物件）+ 它用到的畫布圖層（圖層參數）。

- 在檔案內，兩者分開存放：圖層參數屬於畫布，定義只記錄圖層 **名稱**（AutoCAD 模型，見 2.4 節）。同一畫布的實例共用該畫布的圖層參數，跨畫布只共用元件定義，各自保留同名圖層的參數。
- 離開檔案時，兩者打包在一起：symbol 檔（6.3 節）、常用庫項目、跨分頁的剪貼簿（6.2 節）都帶著完整的 symbol，插入另一個檔案時再依 5.11 節 A 處理同名圖層。

資料模型從一開始就以圖層分組。V1 的實例只在單一圖層；V2 開放跨圖層實例：實例在定義用到的每個圖層各有一個 **部件**，部件之間以跨圖層群組（#1085）的共用 id 連結（5.1、5.4 節）。V2 已和 V1 一起實作（2026-12-14）。

編輯 symbol 在 **同一個分頁內** 進入編輯模式：畫布暫時只顯示定義內容，套用或取消後還原（5.6 節）。這樣網頁版也能使用，且不需要跨分頁同步。

### 1.1 專有名詞

介面用語與程式命名集中在這裡，之後要改叫法時只改這張表。

繁中介面把 Symbol 叫做「**元件**」（2026-12-15 決定；比較過 Illustrator／CorelDRAW 的「符號」，容易被當成文字的特殊符號，以及 AutoCAD 的「圖塊」，非 CAD 使用者不熟）：轉換為元件、編輯元件、元件檔、元件實例，抽屜標題為「元件」。英文介面維持 Symbol。本文件內文為了和程式命名對應，仍寫作 Symbol。

| 介面用語（英文介面；繁中見上） | 程式命名 | 意義 |
|---|---|---|
| Symbol | `symbolDef` | 定義：存在 `<defs>` 中，可重複使用的內容 |
| 實例 | `symbolInstance` | 畫布上連結到某個定義的複本，有自己的變形 |
| 部件 | `instance part` | 實例在單一圖層上的 `<g>`；定義用到幾個圖層，實例就有幾個部件（V2） |
| 基準點 | `basePoint` | 定義座標系的原點，實例的變形以它為準 |
| 轉換為 Symbol | `convertToSymbol` | 把選取內容變成定義，原選取成為第一個實例 |
| 編輯 Symbol／編輯模式 | `symbolEditMode` | 在同一分頁中暫時只顯示並編輯定義內容 |
| 套用 | `applySymbol` | 把編輯結果寫回定義並重建所有實例 |
| 解除連結 | `unlinkSymbol` | 把實例變回一般群組，不再跟著定義更新 |
| 此檔案 | `fileSymbols` | 目前檔案中所有定義的清單（抽屜分頁） |
| 常用庫 | `symbolLibrary` | 每位使用者跨檔案共用的 symbol 收藏 |
| 完整的 symbol | `symbolPackage` | 定義加上它用到的圖層參數；symbol 檔、常用庫項目與跨分頁剪貼簿的內容 |
| Symbol 檔 | `symbolFile` | 匯入匯出用的單一 symbol 檔案，內容是一個完整的 symbol（6.3 節） |

### 1.2 圖示與畫布標記

圖示由作者於 2026-12-15 定案，不另外經過設計：一組自繪圖示，以「實心菱形」代表元件，「疊起來的卡片」代表常用庫（一份定義、多個複本）。全部是線條圖示（`currentColor`、圓角端點），桌面版線寬 1.3（24 viewBox），手機版線寬 1.5（32px），左側面板線寬 1.75。右下角的徽章（鉛筆、＋）不用雙色挖空，改為讓主體線條在徽章處斷開，單色就能顯示。

| 位置 | 用途 | 目前來源 | 狀態 |
|---|---|---|---|
| 左側面板「Symbols」按鈕 | 開關 Symbols 抽屜 | `icons/left-panel/symbols.svg`（`LeftPanelIcons.Symbols`）：三張疊起的卡片，前卡有菱形 | ~~暫代 antd `BlockOutlined`~~ 已定案（2026-12-15） |
| Actions →「轉換為 Symbol」 | 選取內容轉為 symbol | `icons/action-panel/symbol.svg`、`symbol-mobile.svg`（`ConvertToSymbol`／`ConvertToSymbolMobile`）：左上虛線、右下實線的框，中間菱形，箭頭表示轉換 | 已定案（2026-12-15） |
| Actions →「編輯 Symbol」（實例） | 進入編輯模式 | `symbol-edit.svg`、`symbol-edit-mobile.svg`（`SymbolEdit`／`SymbolEditMobile`）：框加菱形，右下鉛筆 | ~~借用「編輯路徑」~~ 已定案（2026-12-15） |
| Actions →「解除連結」（實例） | 實例變回一般群組 | `symbol-unlink.svg`、`symbol-unlink-mobile.svg`（`SymbolUnlink`／`SymbolUnlinkMobile`）：四邊斷開的框，空心菱形 | ~~借用「拆解」~~ 已定案（2026-12-15） |
| Actions →「加入常用庫」（實例） | 複製到常用庫 | `symbol-add-to-library.svg`、`symbol-add-to-library-mobile.svg`（`SymbolAddToLibrary`／`SymbolAddToLibraryMobile`）：疊起的卡片，右下＋ | ~~借用「取代」~~ 已定案（2026-12-15） |
| Symbols 抽屜項目右上角「…」 | 開啟項目選單（hover 出現，觸控螢幕常駐） | antd `EllipsisOutlined`，白色膠囊加陰影，樣式比照 My Cloud（`SymbolsDrawer/SymbolGrid.tsx`、`SymbolsDrawer.module.scss` 的 `.more-button`） | 沿用既有慣例；確認即可 |
| Symbols 抽屜項目（無縮圖時） | 縮圖產生失敗時的佔位 | 淺灰方塊（`SymbolsDrawer.module.scss` 的 `.placeholder`） | 暫代；可換成佔位圖示 |
| Symbols 抽屜標題列 | 關閉抽屜 | antd `CloseOutlined` | 沿用既有慣例 |
| 編輯模式畫布 | 基準點十字 | 程式繪製：橘色 `#ff7a00`、線寬 1.5（不隨縮放）、每臂 60 文件單位（`svgedit/symbolDef/editMode/session.ts` 的 `drawBasePoint`） | 暫代；顏色、大小與形狀待定（例如加圓圈或改用固定螢幕尺寸） |

## 2. 背景與現況

### 2.1 既有的 `<symbol>`／`<use>`（匯入 SVG）

- `helpers/symbol-helper/symbolMaker.ts` 的 `makeSymbol` 把匯入的 SVG 包成 `<symbol>`，放進 `#svg_defs > defs`（`app/svgedit/utils/findDef.ts`）。這個位置在 `#svgcontent` 之外，只有序列化時才會移進去。
- 複製、貼上、複製一份、陣列都會把 symbol 深拷貝成新 id（`app/svgedit/operations/clipboard/helpers/paste.ts` 的 `pasteRef`），所以**目前不存在兩個 `<use>` 共用同一個 symbol 的情況**。
- 圖層顏色會寫進 symbol 的子元素（`helpers/color/setElementsColor.ts`）。畫布上顯示的點陣替身（`<symbol id="…_image">`）依某一個 use 的縮放與 fullcolor 狀態產生。兩個位在不同圖層或不同縮放的實例會互相覆蓋。
- `svgCanvas.removeUnusedDefs`（`app/svgedit/svgcanvas.ts:1714`）反覆呼叫 `removeUnusedDefElems`（`svgcanvas.ts:1235`），刪掉沒有被引用的 defs。它在存檔（`helpers/file/export/handlers/save.ts:29,76`）、輸出、雲端存檔和 Print and Cut 時執行。
  - 它只處理 `#svgcontent` **之內**的 `<defs>`，引用也只在 `#svgcontent` 內計算。`#svg_defs`（`makeSymbol` 與 Symbol 定義所在之處）是 `#svgcontent` 的兄弟節點，編輯期間不在掃描範圍內。（本 PRD 初稿寫成「掃描包含 `<defs>` 內部」，與程式不符，2026-12-14 更正。）
  - 為了保險，`isDefUsed` 仍讓 `symbol[data-symbol-def]` 一律保留，沒有實例的定義不會因為這條路徑被刪。
- `deleteUseRef`（`app/svgedit/operations/delete.ts:29`）原本只在 `#svgcontent` 找 `<use>` 的引用。定義在 `#svg_defs`，所以刪掉最後一個實例時，定義內 `<use>` 指向的匯入 SVG `<symbol>` 會被誤刪；本功能加上對 `#svg_defs` 中定義內 `<use>` 的檢查。

### 2.2 群組、選取、圖層

- `getMouseTarget`（`app/svgedit/svgcanvas.ts:1042`）會往上找到圖層底下的最上層子元素，所以點擊 `<g>` 的任一子物件時，本來就會選到整個群組。遇到 `data-tempgroup` 時則找到多選的暫時群組（L1182）。
- 沒有「進入群組」或隔離模式。雙擊（`interaction/mouse/index.ts:1464`）只處理文字、文字路徑群組，以及離開路徑編輯。
- 多選時會在 `#svgcontent` 下建立暫時的 `<g data-tempgroup>`。子物件記住 `data-original-layer`，解散時放回原圖層（`app/svgedit/selection/SelectionManager.ts`）。
- 跨圖層群組已於 #1085 上線（`docs/prd/cross-layer-group.md`）。`groupSelectedElements`（`app/svgedit/group/group.ts:61`）群組不同圖層的物件時，不再把它們搬進同一個圖層：每個成員留在原圖層，只帶一個共用的 `data-group-ids`。選到任一成員時，透過暫時群組選起所有成員（`app/svgedit/group/crossLayerGroup.ts` 的 `expandToGroups`）。同一圖層的選取照舊包成 `<g>`。
- **群組的變形會被推進子物件**。`recalculateDimensions`（`app/svgedit/transform/recalculate.ts:302` 之後）會把群組的位移和 `[T][S][-T]` 縮放推到子物件上，只有旋轉留在 `<g>` 上。5.2 節的設計需要讓實例繞過這個處理。
- 鎖定與隱藏圖層的判斷分散在多處：`getVisibleElementsAndBBoxes`（`svgcanvas.ts:787`，框選與感應範圍）、`getMouseTarget`（`svgcanvas.ts:1093`）、`selectAll`（L1019）、`selectAllInCurrentLayer`（L986）、`interaction/mouse/index.ts:235` 與 `:1095`。5.6 節的編輯模式刻意不改動這些判斷。
- 圖層是 DOM 容器（`g.layer`）：
  - 刪除：`deleteLayers`（`helpers/layer/deleteLayer.ts:36`）。
  - 合併：`mergeLayers`（`helpers/layer/layer-helper.ts:338`）。
  - 改名：`LayerPanel.tsx:133` → `svgCanvas.renameCurrentLayer` → `layerManager.setCurrentLayerName`（`app/svgedit/layer/layerManager.ts:159`）。
  - 移到其他圖層：`moveToOtherLayer`（`helpers/layer/layer-helper.ts:487`），呼叫端為 `SelLayerBlock.tsx`、`ConfigPanel.tsx`、`Workarea.tsx`（右鍵選單）。

### 2.3 物件面板、剪貼簿、分頁、儲存

- **物件面板**：
  - `selectedElementStore.ts` 推導 `nodeType`。
  - `ActionsPanel.tsx` 以 ts-pattern 依 tag 分派（L731–742），分成 Actions／Conversions／Optimizations 三段。
  - `g` 有 Offset、Array、To Image（L581）；暫時群組套用多選的按鈕組合（L596）。
  - Boolean 只接受 `fillableElems`，也就是 ellipse、path、polygon、rect、text（`app/constants/canvasElements.ts:3`）。
  - **Offset 無法處理匯入的 SVG**（`helpers/clipper/offset/validateAndPrepareOffsetData.ts`）：
    - 頂層的 `<use>` 先經過 `disassembleUse`；含 clip-path 的 use 會被跳過並警告（`app/svgedit/operations/disassembleUse.ts:35`、`:286`），因此無法 offset。
    - 巢狀在 `<g>` 中的 `<use>` 不論有沒有 clip-path，都原樣交給 `getPathDFromElement`，它不認得 `use`，最後被當成不支援而略過。
- **剪貼簿與貼上**：
  - 複製時記錄每個元素的來源圖層（`data-origin-layer`）。選取只在一個圖層時移除這個記錄（`operations/clipboard/class/Clipboard.ts:47-73`）。
  - 貼上時，只有「多個元素且有來源圖層記錄」才依名稱放回同名圖層，否則一律放進目前圖層（`operations/clipboard/actions/paste.ts:134-140`）。
  - 所以單一圖層的選取，即使目標檔案有同名圖層，也是貼到目前圖層。同一分頁與跨分頁規則相同；不會新建圖層，也不帶參數。
- **快捷鍵與選單**：
  - 快捷鍵由 `helpers/shortcuts.ts` 管理，支援 `enterScope()` 暫時切換一組快捷鍵。
  - 選單動作集中在 `app/actions/beambox/menuActions.ts`，由 `helpers/menubar/AbstractMenu.ts` 派發。
- **分頁**：
  - 一個 `BaseWindow`，每個分頁是一個 `WebContentsView`（`apps/app/src/node/tabManager.ts`），以 `file://` 載入（L233），共用預設 session。只有歡迎分頁和編輯分頁兩種，沒有父子關係。
  - `TabConstants.maxTab = 7`（`app/constants/ipcEvents.ts:141`）。
  - 關閉確認（`helpers/file/export/utils/common.ts:28` 的 `toggleUnsavedChangedDialog`）只認得「檔案未儲存」。
  - **網頁版沒有分頁**，「開新分頁」會在同一頁導向，蓋掉目前開啟的文件。
- **app 層級的收藏**：目前只有雷射參數 preset，存在 `storage`（electron-store／localStorage），透過 `TabEvents.StorageValueChanged` 在分頁間同步。目前沒有任何地方存大型 SVG 或圖片，也沒有使用 IndexedDB。
- **重置 Beam Studio**（`components/settings/modal/SettingsModal.tsx:66`）會執行 `storage.clearAllExceptIP()` 與 `localStorage.clear()` 後重新載入。放在 `storage` 的資料（含雷射參數 preset）都會被清掉。
- **自動存檔**：`helpers/auto-save-helper.ts` 定時序列化畫布（`startAutoSave`，L84）。
- **zip 的前例**：`helpers/device/camera/backUpCalibrationData.ts` 用 `jszip` 透過 `dialog.writeFileDialog`／`getFileFromDialog` 讀寫 zip，兩個平台都適用。
- **選擇資料夾**：桌面版的 Electron dialog 支援 `openDirectory`；網頁版的 `apps/web/src/implementations/dialog.ts` 忽略這個選項（L31 的 TODO），且只回傳第一個檔案（L104）。

### 2.4 借用的 AutoCAD 行為（除特別標註外，皆已對照 Autodesk 官方說明）

- 定義獨立於參照存在：刪掉所有參照後定義仍在，直到 `PURGE`。
- Block 內的物件保有自己的圖層，只有 0 圖層的物件跟隨參照所在圖層。
- 被 Block 定義引用的圖層無法一般刪除；`LAYDEL` 會把那些物件從定義中移除，並重新定義 Block。
- 基準點是 Block 座標系的原點。
- 屬性值存在每個參照上：定義中的屬性定義（ATTDEF）像一個欄位樣板（例如「零件編號」），每次插入時為該參照填入自己的值（ATTRIB）。之後修改屬性定義，已插入參照的值不會被改寫。本設計的對應：每個實例的可變文字 offset（`data-symbol-vt-offset`）在定義修改後保留。
- 圖層鎖定作用在物件所在的圖層：參照本身所在圖層未鎖定時，參照可以移動，即使內部有物件在鎖定圖層上。
- 從 DesignCenter 或 tool palette 插入的 Block 是複製進圖檔，之後來源改變不會跟著更新。
- 未經官方文件證實（僅論壇或廠商資料）：插入的圖檔若已有同名圖層，保留目的圖檔的圖層屬性。本設計改為偏好設定（5.11 節 A）。

## 3. 目標與非目標

### 目標

1. 把一個或多個物件轉成 symbol，原本的選取成為第一個實例。選取可以跨多個圖層（V2，5.1、5.4 節）。
2. 點擊實例的任一部分，就會選取（或取消選取）整個實例。
3. 實例有自己的位置、大小與旋轉，定義修改後仍保留。
4. 在同一分頁的編輯模式中編輯 symbol：新增、刪除、移動元素，修改圖層參數，新增圖層。套用時更新所有實例；取消則捨棄。桌面版與網頁版都支援。
5. 每位使用者的常用庫可在所有檔案與分頁中使用，具備庫內編輯和匯入匯出。從常用庫插入時，會把定義複製進檔案（不保持連結）。

### 非目標（V1）

- ~~跨圖層實例~~：V2 已實作（2026-12-14）。
- 實例對定義內容的局部覆寫（Figma 式）。
- 常用庫 symbol 與畫布複本保持連結（AutoCAD Xref 式）。
- 巢狀 symbol（定義內含實例）。
- 0 圖層／「跟隨實例圖層」的部件，以及每實例的圖層插槽。資料模型保留 `data-symbol-slot`（6.1 節）。是否在後續版本支援待定（第 9 節 #2）。
- 內雕（3D）模式。該模式下停用轉換、插入、編輯與 Symbols 抽屜，貼上的實例變成一般群組（5.12 節）。
- 對實例做 Boolean 與 Offset。Offset 的主因是匯入的 SVG（`<use>`）無法 offset（2.3 節）。
- 在作業系統的檔案管理員（Finder、檔案總管）顯示 symbol 檔縮圖。需要原生擴充（Quick Look extension、Windows thumbnail handler），不做。
- 編輯模式中顯示畫布其他內容作為參考（5.6 節）。

## 4. 情境

- **S1 轉換**：選取物件 → Actions 面板 → Conversions →「轉換為 Symbol」→ 命名（預設「Symbol N」）。選取內容成為實例 #1。
- **S2 放置更多**：複製一份、複製貼上（同一分頁或跨分頁）或陣列一個實例，每份都是同一個 symbol 的新實例。
- **S3 選取**：點擊任一部分即選取整個實例。
- **S4 變形**：在尺寸面板或用控制點移動、縮放、旋轉實例。
- **S5 編輯**：Actions →「編輯 Symbol」、雙擊實例，或從「此檔案」清單進入編輯模式，編輯後套用或取消。
- **S6 解除連結**：Actions →「解除連結」、編輯選單的「解散群組」或解散群組快捷鍵，把實例變回一般群組。物件面板的解散按鈕與畫布右鍵選單的「解散群組」維持停用，和 `<use>` 一致（5.4 節）。
- **S7 圖層操作**：刪除、改名、合併 symbol 用到的圖層，或把實例移到其他圖層。
- **S8 存入常用庫**：把檔案中的 symbol 加入常用庫。
- **S9 從常用庫插入**：把常用 symbol 插入畫布。
- **S10 編輯常用 symbol**：從常用庫抽屜編輯常用 symbol。
- **S11 匯入匯出**：把選取的常用 symbol 匯出，或匯入 symbol 檔、zip、資料夾。
- **S12 檔案內的 symbol**：瀏覽目前檔案中的 symbol（包含沒有實例的），插入新實例、全部解除連結或刪除定義。
- **S13 重新開啟**：存檔後重新開啟，連結仍然存在。
- **S14 切片**：對含有實例的畫布執行 pass-through 切片。

## 4.1 驗收條件

每條先寫操作方式，再寫可觀察的結果，最後是邊界情況。

**S1 轉換**
- 選取圖層「Cut」上的一個 rect 和一個 path → Conversions → 轉換為 Symbol → 輸入「Badge」→ 確定。
  - 結果：變成一個被選取的物件，物件面板顯示 symbol 面板（5.5 節），圖層面板不變。
  - 復原一次，恢復原本的兩個物件並保持選取。
- 選取「Cut」上的 rect 和「Engrave」上的 path → 轉換為 Symbol（V2）。
  - 結果：定義有「Cut」與「Engrave」兩個圖層群組；實例在兩個圖層各有一個部件，變形相同，並共用一個跨圖層群組 id。兩個部件一起被選取，物件面板顯示 symbol 面板。
  - 復原一次，恢復原本的兩個物件。
- 邊界：選取中有物件不在任何圖層 → 按鈕停用。
- 邊界：內雕文件 → 「轉換為 Symbol」不出現（5.12 節）。
- 邊界：選取內容包含實例或 pass-through 物件 → 按鈕停用，提示說明原因（不支援巢狀；pass-through 物件帶有切片用的 clip-path）。
- 邊界：選取內容包含 params label → 允許。label 依所在圖層渲染，同一定義同一圖層的部件都在同一個圖層，結果一致。
- 邊界：編輯模式中隱藏「轉換為 Symbol」（不支援巢狀）。
- 邊界：名稱空白時用「Symbol N」，N 取檔案中「Symbol N」格式名稱的最小未使用數字；名稱已在檔案中使用時加數字後綴。

**S2 放置更多**
- 對實例按 Ctrl/Cmd+D，再進入編輯 Symbol → 新增一個圓 → 套用。結果：兩個實例都多了圓。
- 對實例做 3×2 陣列，得到同一個 symbol 的六個實例。若定義含可變文字，每份的實例 offset 增加 `i + j*column`，和目前的陣列規則一致；實例包在一般群組裡一起陣列時也一樣（`clipboard/helpers/shiftVtOffsets.ts`）。
- 同一分頁複製貼上實例 → 實例一律放在定義記錄的圖層，不管目前選的是哪個圖層（不同於一般物件的貼上規則，2.3 節）。
  - 包著實例的一般群組也一樣：整個群組貼回實例所屬的定義圖層（複製時所在的圖層；該圖層已不在定義中時取定義的第一個圖層），不跟目前圖層。否則實例會在下次重建時離開群組、回到定義的圖層。
- 複製實例 → 編輯並套用 → 貼上 → 貼上的實例使用**最新的**定義內容。目標檔案中已有同 id 的定義時，一律以目標檔案的定義重建，不使用剪貼簿裡的內容。
- 在分頁 A 複製實例，貼到分頁 B（另一個檔案）：比照從常用庫插入（S9）處理。剪貼簿帶有每個用到的定義的 symbol 檔，內含定義與它用到的圖層參數（6.2 節）。
  - B 已有同 id 的定義：直接使用 B 的定義，不詢問。
  - B 沒有同 id 的定義：複製定義進 B（新 id），貼上的實例改指向它。同名但不同 id 時依 5.11 節 B 處理。
  - 再貼一次同一份剪貼簿內容：使用第一次貼上時加入的定義，不再詢問，兩次貼上是同一個 symbol 的實例。判斷依據是定義上的 `data-symbol-origin`（來源定義 id 加上內容雜湊，6.1 節）。以下情況視為不同的 symbol，照上一條重新加入：來源定義在 A 修改後重新複製；B 的那份定義被編輯過（套用時清掉標記）、因刪除或拆分圖層而少了內容，或已刪除；第一次貼上時選了「取代」既有的同名 symbol（不標記）。
  - 圖層一律依定義：同名圖層依 5.11 節 A；缺少的圖層以剪貼簿的參數建立，參數轉換與從常用庫插入相同。
  - 在 A、B 的詢問中選取消 → 該定義不加入，它的實例貼上為一般群組；其他物件照常貼上。
  - 貼上與加入定義是同一個復原步驟。
- 跨圖層實例（V2）：複製貼上後，各部件放回定義記錄的同名圖層，同一次貼上中同一個實例的部件共用一個新實例 id。複製之後定義新增或移除了圖層，貼上的實例依目前的定義補齊或移除部件。
- 邊界：在編輯模式中貼上實例 → 貼上為一般群組（解除連結），不支援巢狀。
- 邊界：內雕文件中貼上實例 → 一般群組，再照內雕的貼上規則處理（5.12 節）。
- 邊界：只有原生剪貼簿（`NativeClipboard`）跨得了分頁。沒有剪貼簿權限、退回記憶體剪貼簿時，跨分頁貼上沒有資料，和一般物件相同。

**S3 選取**
- 點擊實例的任一子物件 → 選取整個實例。按住 Shift 再點一次 → 取消選取。
- 實例與其他圖層的物件群組：選取「預設圖層」上的實例和「圖層 1」上的橢圓 → 物件面板「群組」。結果：實例仍在「預設圖層」、橢圓仍在「圖層 1」，兩者帶相同的 `data-group-ids`。點擊實例 → 實例與橢圓一起被選取。
  - 解散群組 → 只移除跨圖層群組，實例仍是實例；再選取實例解散（或「解除連結」）→ 才解除連結。復原依序還原。
  - 套用編輯後，實例仍在群組中。
  - 邊界：轉換為 Symbol 時，被轉換的物件身上的群組 id 會移除（實例取代它們在群組中的位置；選取一定是完整的最外層群組，見 5.4 節），定義內容不帶群組 id。
- 跨圖層實例（V2）：點擊它在「Cut」的部件，也會選到它在「Engrave」的部件，選取框涵蓋兩者；物件面板顯示 symbol 面板，不是多選。按住 Shift 點擊任一部件 → 整個實例取消選取。
  - 解散（快捷鍵或編輯選單）→ 解除連結。部件保留共用的群組 id，仍是一個跨圖層群組；再解散一次才各自分開。復原依序還原。
  - 「Engrave」鎖定時，點擊「Engrave」的部件選不到；點擊「Cut」的部件仍會選起整個實例（跨圖層群組的鎖定規則，#1085）。
  - 已知限制：單一圖層的實例被包進同圖層的 `<g>` 後，再編輯定義加上第二個圖層，新部件放在該圖層的最上層，不在任何群組中；`<g>` 裡的部件不是圖層的直接子物件，不算跨圖層群組成員，兩者因此各自被選取。解除連結或先解散 `<g>` 即可恢復一般行為。

**S4 變形**
- 解除比例鎖定後縮放，旋轉 30°，再進入編輯 Symbol → 移動一個元素 → 套用。結果：實例保留 30° 旋轉和非等比縮放，被移動的元素出現在變形後的座標中。
- 定義變大時，實例位置不變，基準點（5.3 節）固定。

**S5 編輯**
- 選取實例 → Actions →「編輯 Symbol」（或雙擊實例）→ 進入編輯模式：
  - 畫布上其他物件全部暫時移除，只剩定義內容；圖層面板仍顯示所有圖層與參數。
  - 定義內容以未旋轉、未縮放的狀態顯示，基準點位在該實例的基準點位置，畫一個不可選取的十字。
  - 畫布上方以既有的 banner（`SvgEditor/Banner.tsx`）顯示「編輯 Symbol：Badge」。
  - 頂部列顯示「取消」與「套用」；機器、Frame、Go、路徑預覽、Document 等隱藏（5.6 節允許清單）。
- 從「此檔案」清單進入編輯 → 同上，但基準點放在目前視野中心。
- 邊界：進入編輯時出錯（定義內容無法鋪到畫布上）→ 不進入編輯模式，畫布與復原紀錄回到進入前的狀態，為編輯建立的圖層移除，顯示錯誤與原因；之後仍可再試一次。
- 修改「Cut」的功率，新增圖層「Score」並畫一條路徑 → 套用。結果：
  - 畫布其他物件還原，每個實例都多了「Score」上的路徑。
  - 「Score」圖層保留；「Cut」的功率已更新，套用到畫布上所有「Cut」的物件。
- 修改「Cut」的圖層顏色 → 套用。結果：
  - 所有實例，以及進入編輯前就在「Cut」上的一般物件（被暫存再放回的），都顯示新顏色。
  - 復原一次，所有物件恢復原本的顏色。
  - 若改為取消，所有物件維持原本的顏色。
  - 顯示訊息「已更新『Badge』的 5 個實例」。
  - 復原一次，就能還原上述全部變更（含圖層參數與新增的圖層）。
- 取消 → 還原到進入編輯前的狀態，包括編輯期間的圖層參數變更與新增的圖層。
- 有修改時，用套用以外的方式離開（關閉分頁、關閉 app、網頁重新整理、開啟其他檔案）→ 詢問「套用／捨棄／繼續編輯」（5.11 節 F）。
  - 選「繼續編輯」：停止離開，留在編輯模式。
  - 選「套用」或「捨棄」：離開編輯模式後，若檔案本身有未儲存的變更（包含剛套用的），再照現有流程詢問「儲存／不儲存／取消」。兩個詢問分開出現，各自只回答一件事。
  - 編輯模式沒有修改、但檔案有未儲存變更 → 直接離開編輯模式，只出現現有的存檔詢問。
- 編輯期間 Ctrl/Cmd+Z 只復原編輯模式中的操作，不會復原到進入編輯前的動作。
- 邊界：編輯期間刪光所有內容 → 按「套用」時提示「Symbol 沒有內容，請先繪製後再套用。」，留在編輯模式（按鈕不停用）。
- 邊界：內雕文件 → 沒有任何入口；`enterSymbolEditMode` 直接回傳 false（5.12 節）。
- 邊界：套用過程出錯（例如內容無法換算座標、重建實例失敗）→ 一定回到畫布：暫存的物件放回、編輯模式結束、主 undo 堆疊還原；已改寫的定義與實例撤回，定義維持進入前的樣子，不新增復原步驟。顯示「無法套用 Symbol：<原因>。已回到畫布，Symbol 維持原狀。」編輯內容會遺失。常用庫編輯分頁此時不關閉。
- 邊界：編輯期間存檔、匯出、Go、Frame、開檔等被停用的快捷鍵與選單 → 不動作。
- 邊界：編輯期間刪除、合併、改名、排序圖層 → 停用。

**S6 解除連結**
- 解除連結後，實例變成一般 `<g>`，外觀完全不變。之後套用不再更新它，定義仍保留。復原一次可恢復連結。
  - 邊界：內容含旋轉過的群組、實例又經過非等比縮放時，復原後位置與形狀同樣回到解除前（子物件的 transform 一併記錄）。

**S7 圖層操作**
- 刪除 symbol 用到的圖層 → 確認對話框列出受影響的 symbol。例如：「刪除『Engrave』會從 2 個 symbol（7 個實例）中移除該圖層的內容；其中『Logo』將完全清空並移除（3 個實例）。」
  - 確認後：刪除圖層，從定義和所有實例中移除對應內容。因此變空的定義連同實例一起移除。
  - 取消則不做任何事。
  - 復原一次可還原全部。
- 拆分全彩圖層（圖層右鍵選單）會把整個圖層點陣化成各色圖片並刪除原圖層，所以比照刪除：先顯示拆分原本的確認，再顯示同一個 symbol 確認對話框；確認後實例的內容留在拆出的圖片裡，定義移除該圖層的內容，一次復原還原全部。編輯模式中停用。
  - Ador 的列印圖層拆成 `(K)`／`(C)`／`(M)`／`(Y)` 四個圖層；Beambox II 的 4C 模組拆成一個 `(4C)` 圖層、內含四張圖。兩者都刪除原圖層，symbol 的處理相同。
  - 輸出工作時的暫時拆分（`tempSplitFullColorLayers`）事後會還原，不動定義。
- 其他會刪除圖層的地方：匯入 SVG／DXF／點陣圖後移除空的預設圖層（`removeDefaultLayerIfEmpty`）——定義在該圖層有內容時、或編輯模式中（內容只是被暫存）不移除；Print and Cut 重新產生切割圖層時，舊切割圖層上的 symbol 內容不詢問、直接比照刪除從定義移除。
- 改名 symbol 用到的圖層 → 定義裡的圖層名稱一起更新，之後套用不會重建舊名稱的圖層。
- 合併圖層 → 定義中的圖層名稱改寫為合併目標。一個定義在兩個被合併的圖層都有內容時，兩個圖層群組依定義中的順序串接成一個，並重建它的實例，維持每個實例每個圖層只有一個部件（5.1 節）。
- 複製圖層（圖層右鍵選單「複製圖層」，可一次選多個圖層）→ 新圖層裡，實例的複本自動解除連結，變成外觀相同的一般群組；不詢問。
  - 操作：在「Cut」上放一個實例和一個矩形 → 對「Cut」按「複製圖層」。結果：出現「Cut copy」，裡面是一個一般群組和一個矩形，位置與外觀和原本相同；選取它時物件面板顯示群組的操作，沒有「編輯元件」。原圖層上的實例仍是實例，定義不變，「此檔案」的實例數不變。
  - 之後編輯元件並套用 → 只有原圖層的實例更新，複本不變。
  - 復原一次 → 新圖層連同複本移除，原圖層不受影響。
  - 邊界：包在一般群組裡的實例，複本一樣解除連結（群組本身保留）。
  - 邊界：跨圖層實例只複製其中一個圖層 → 該部件的複本是不屬於任何跨圖層群組的一般群組；同時複製它所有的圖層 → 各部件的複本都是一般群組，彼此連成一個新的跨圖層群組，和原實例分開。
  - 邊界：編輯模式中畫布上沒有實例（其他物件已暫存），複製圖層等同新增一個含相同內容的圖層，套用時和其他新增的圖層一樣成為定義的圖層（套用讀取所有圖層的內容；這個組合沒有單元測試，列入手動驗證）。
  - 原因：複本若保留連結，會和原實例共用同一個 instance id，而且位在定義沒有記錄的圖層上；下次重建時會被當成同一個實例的部件而搬回定義的圖層。複製圖層的用意是得到一份可以另設參數的內容，所以複本不跟定義走。
- 把實例移到其他圖層（圖層選單、物件面板圖層選擇、右鍵選單）→ 依 5.11 節 C 決定：
  - 維持在原圖層：實例不移動，其他被選取的一般物件照常移動。
  - 移動元件（按鈕文字；原稱「改寫定義」）：定義所有圖層群組改成目標圖層並串接成一個，所有實例重建在目標圖層上（跨圖層實例因此變成單一圖層）。移動後選取包含重建後的實例。
  - 選取的是包著實例的一般群組（例如「實例＋矩形」群組）時同樣詢問：維持在原圖層 → 整個群組留在原圖層，其他選取物件照常移動；移動元件 → 先移動群組，再改寫定義，群組裡的實例在群組內原地重建。群組裡的實例本來就屬於目標圖層時不詢問。
  - 定義只有一個圖層、且就是目標圖層的實例不會觸發詢問。

**S8–S11 常用庫**
- 左側面板新增「Symbols」按鈕，開啟的抽屜有「此檔案」和「常用庫」兩個分頁，每個項目顯示縮圖與名稱。編輯模式中停用。
  - 「此檔案」沒有元件時，顯示從右側面板建立元件的提示。「常用庫」沒有元件時提供匯入按鈕。有項目後才顯示選取與匯出工具列。
  - 鍵盤焦點在元件時，空白鍵選取，Enter 插入。按 Tab 可移到該元件的「…」按鈕。
  - 項目的操作（插入、編輯、加入常用庫、匯出、刪除等）收在項目選單。滑鼠移到項目上時，右上角出現「…」按鈕，點它開啟選單；觸控螢幕上這個按鈕常駐。右鍵也能開啟同一個選單。從「…」或右鍵開啟時，若該項目未被選取，改為只選取它，不論是否按著 Ctrl/Cmd/Shift；已被選取時維持目前的選取（2026-12-14 統一）。雙擊項目等同插入。
- 加入常用庫：從「此檔案」或實例的 Actions →「加入常用庫」。常用庫會得到一份複本，並以它用到的圖層參數作為預設值。
  - 同一個 symbol 再加入一次，會得到另一筆新項目，不覆蓋原本那筆；名稱與常用庫中已有的名稱重複時加數字後綴（「名稱 2」，取最小的未使用數字）。常用庫是複本、不保持連結，所以不追蹤來源（2026-12-15 確認）。
- 從常用庫插入：
  - 定義以新 id 複製進檔案，放置一個實例，基準點對齊目前視野中心，並自動選取。
  - 畫布已有的同名圖層依 5.11 節 A 處理：使用畫布圖層，或建立加後綴名稱、使用常用庫參數的新圖層。
  - 檔案已有同名 symbol 時，依 5.11 節 B：「取代」（重新定義檔案中的 symbol，所有實例更新）或「兩者都保留」（加後綴）。
- 從常用庫編輯：桌面版開一個新分頁，網頁版開新的瀏覽器分頁，以常用庫為來源進入編輯模式。套用後改寫該常用庫項目並關閉分頁，所有已開分頁的抽屜在 1 秒內更新。畫布上的複本不受影響（不保持連結）。
  - 邊界：寫回常用庫失敗（桌面版磁碟已滿或沒有寫入權限、網頁版 IndexedDB 配額不足或被瀏覽器封鎖）→ 分頁不關閉，顯示錯誤與原因，提供「重試」與「不儲存並關閉」。關掉對話框時分頁保留，套用後的內容仍在畫面上。
    - 從首頁按鈕、重新整理等方式離開並在詢問時選「套用」，寫回又失敗時：同樣顯示這個對話框，頁面不離開、不重新載入；寫入成功或選「不儲存並關閉」之後才離開（#1092 review）。
  - 縮圖無法產生不算失敗：照常寫回，該項目在抽屜顯示佔位方塊（1.2 節），不影響插入、匯出與編輯。
  - 編輯期間該項目在其他分頁被改名 → 以常用庫目前的名稱寫回；被刪除 → 以原名稱重新寫入。兩個分頁同時編輯同一個項目時，後套用的覆蓋先套用的（第 10 節）。
- 常用庫管理：改名、刪除（需確認）、依名稱搜尋。刪除常用 symbol 不影響任何檔案。
- 檔案 →「匯入 Symbols…」／「匯出 Symbols…」，桌面選單與網頁選單都要有：
  - 選擇要匯出的 symbol：抽屜的「常用庫」與「此檔案」分頁都支援單選、多選（Ctrl/Cmd、Shift 點擊）與全選，再按「匯出」。從檔案選單進入時，開啟同樣的清單對話框，預設全選。
  - 從「此檔案」匯出時，圖層參數取自目前畫布（完整的 symbol，第 1 節），不需要先加入常用庫。
  - 選了一個 symbol：寫成一個 symbol 檔（6.3 節）。
  - 選了多個 symbol：寫成一個 zip，裡面每個 symbol 一個 symbol 檔。
  - 匯入：接受單一 symbol 檔、zip、資料夾三種來源，自動判斷（6.3 節）。全部加入常用庫，名稱衝突時加後綴。
  - 匯入的入口：
    - 常用庫抽屜的「匯入」選單：「檔案…」可多選 symbol 檔與 zip（zip 算檔案）；「資料夾…」選一個資料夾。兩個平台相同（2026-12-15 統一：Windows／Linux 的對話框不能同時選檔案與資料夾）。
    - 檔案 →「匯入 Symbols…」等同「檔案…」。
    - 把 symbol 檔、zip 或資料夾拖放到常用庫分頁，兩個平台都可以，可一次拖多個。拖放到畫布不會匯入。
- 重置 Beam Studio 不影響常用庫。
- 網頁版：常用庫抽屜顯示提醒「瀏覽器資料可能被清除，請定期匯出備份」。
- 邊界：檔案損毀或版本不符 → 顯示警告，列出無法匯入的檔案，其餘照常匯入。
- 邊界：資料夾或 zip 中沒有任何 symbol 檔 → 顯示「找不到 symbol」，不匯入。

**S12 檔案內的 symbol**
- 「此檔案」分頁列出所有定義（包含沒有實例的）及其實例數。
  - 插入：放置一個新實例。畫布一將無填色的外框轉換為元件，在畫布二從「此檔案」插入並取消選取，外框仍須可見。重複插入、編輯後套用，兩張畫布的實例留在各自畫布，圖層清單不增加重名項目。
  - 目標畫布已有同名圖層時沿用其顏色與參數。沒有時建立一個獨立圖層，從來源帶入顏色與參數，保留目標畫布的歸屬。復原插入會移除該次新增的圖層和實例，重做一起恢復。從其他畫布插回第一張也適用。
  - 編輯：進入編輯模式（S5）。
  - 全部解除連結：需確認，並顯示實例數。確認後讓所有實例解除連結，定義保留。
  - 刪除：需確認，並顯示實例數。確認後移除定義及其所有實例。

**S13 重新開啟**
- 存成 `.beam`、關閉、重新開啟 → 實例仍以整體被選取，編輯後套用仍會更新。雲端存檔與開啟也一樣。
  - 含圖片的元件：定義裡圖片的原圖也寫進 `.beam` 的原圖區塊。重新開啟後進入編輯並套用，實例的圖片仍有原圖，可以調整門檻、漸層或切回全彩。（定義不在畫布上，原本只收畫布上的圖片；實例由定義重建，少了這份原圖，重開後第一次套用就會讓所有實例失去原圖。）
- 舊版 Beam Studio 開啟時，顯示相同的圖案，但變成一般群組；用舊版存檔後連結會消失（已接受，第 9 節 #3）。

**S14 切片**
- 對含有實例的畫布執行 pass-through 切片 → 先提示「所有 Symbol 實例將被解除連結」（5.11 節 D）→ 確認後切片，切片結果中只有一般群組；定義保留在「此檔案」。取消則不切片。
- 原因：切片會把每段內容複製進各自的 clip 群組，再刪掉原圖層（`pass-through/sliceWorkarea.ts:248`）。一個實例跨兩段時，會變成兩份同 id 的複本。

## 4.2 不可改變的行為

列出本功能會修改的每個共用檔案、它的呼叫端，以及每個呼叫端必須維持的行為。審查時對照 `git diff --stat`。

| 共用程式碼 | 呼叫端 | 必須維持 |
|---|---|---|
| `layerManager.createLayer`（`app/svgedit/layer/layerManager.ts`） | `helpers/layer/layer-helper.ts` 的 createLayer、cloneLayer | 未指定畫布時仍在使用中的畫布建立、命名並選取圖層 |
| `layerManager.createLayer` | `helpers/layer/deleteLayer.ts` | 刪空後建立的替代圖層與復原行為不變 |
| `layerManager.createLayer` | `operations/clipboard/layers/commit.ts` | 保留貼上的名稱衝突策略與同一筆歷史記錄 |
| `layerManager.createLayer` | `symbolDef/library/addToDocument.ts`、`symbolDef/editMode/session.ts` | 同名衝突的使用者選擇、取消編輯時移除新圖層的行為不變 |
| `recalculateDimensions`（`app/svgedit/transform/recalculate.ts`） | `svgcanvas.ts`、`operations/move.ts`、`operations/flip.ts`、`operations/disassembleUse.ts`、`interaction/mouse/index.ts`、`text/textactions.ts`、`text/textedit/renderText.ts`、`pass-through/sliceWorkarea.ts`、`actions/beambox/font-funcs.ts` | 所有非實例的元素與群組照舊計算；只有 `g[data-symbol-instance]` 保留自身變形 |
| `getMouseTarget`（`svgcanvas.ts:1042`） | `interaction/mouse/index.ts`、`operations/pathActions.ts` | 非實例元素、暫時群組與路徑編輯的目標判斷不變 |
| 選取判斷：`getVisibleElementsAndBBoxes`、`selectAll`、`selectAllInCurrentLayer`、`mouse/index.ts` 的圖層檢查 | 框選、點選、全選 | **不修改**。編輯模式靠暫存其他物件達成（5.6 節），不需要新的過濾條件 |
| `removeUnusedDefs`（`svgcanvas.ts:1714`） | `handlers/save.ts`、`handlers/export.ts`、`handlers/cloud.ts`、`export-funcs.ts`、`export-funcs-swiftray.ts`、`dialogs/PrintAndCut/index.tsx` | 仍會移除未被引用的 `<symbol>`／`<clipPath>` 等；只有 `symbol[data-symbol-def]` 豁免 |
| `svgCanvas.getImageSource`（`svgcanvas.ts`，圖片清單改由 `helpers/image/getImagesWithSource.ts` 提供） | `helpers/file/export/utils/beam.ts` 的 `generateBeamBuffer` → 存檔、自動存檔、雲端；讀回是 `beam-file-helper.ts` 的 `readImageSource` | 畫布上的圖片照舊寫入原圖區塊；只多收元件定義裡的圖片（匯入 SVG symbol 的圖片不收，和原本一樣）。`readImageSource` 以 id 在整份文件找圖，不需修改 |
| `svgToString`（`svgcanvas.ts`） | 存檔、匯出、複製等所有序列化 | 只有 `data-symbol-name`、`data-symbol-layer` 兩個屬性改為原樣輸出；其他屬性的數值縮寫與 `pointer-events` 過濾不變 |
| `isAtPage`（`helpers/hashHelper.ts`） | `checkIsAtEditor`、`registerCanvasShortcuts` 等快捷鍵與頁面判斷、`toggleUnsavedChangedDialog`（`helpers/file/export/utils/common.ts`，原本直接比對 hash） | 沒有 query 的 hash 結果不變；帶 query 時以 `?` 之前的路徑比對 |
| `groupSelectedElements`／`ungroupSelectedElement`（`group/group.ts:61`、`139`） | `ObjectPanel` 群組／解散按鈕、`Workarea.tsx` 右鍵選單、`menuActions.ts` 的群組／解散、快捷鍵 | 群組不改；解散只在選取剛好是一個實例時新增解除連結分支：單一部件，或跨圖層實例的全部部件、且整組的 id 就是實例自己的最內層 id（`getInstanceGroupId`）。其他跨圖層群組、`<g>`、`<use>` 的解散照舊，且外層的跨圖層群組優先 |
| 雙擊（`interaction/mouse/index.ts:1464`） | 畫布 `dblclick` | 文字、文字路徑群組與路徑編輯的雙擊行為不變；只新增實例分支 |
| `selectedElementStore.ts` 的 `nodeType`、`canUngroup`、`canUngroupOrDisassemble` | ObjectPanel、ActionsPanel、OptionsPanel、DimensionPanel、`Workarea.tsx` 右鍵選單、`beambox-global-interaction.ts` 選單狀態 | 既有 node type 推導方式與啟用條件不變；`canUngroup` 不改；`canUngroupOrDisassemble` 只新增 `symbol_instance`；另新增 `symbol_instance` 與 `canConvertToSymbol`（編輯模式與內雕文件中為 false）。暫時群組原本一律是 `multi_select`（`docs/prd/cross-layer-group.md` 的不可改變行為）；只有剛好是一個實例的全部部件時改為 `symbol_instance`（`getSelectedInstanceParts`），`canGroup` 對它為 false |
| `ActionsPanel.tsx` | RightPanel | 除了在 Conversions 新增「轉換為 Symbol」，各類型既有的段落與按鈕不變；暫時群組只在剛好是一個實例的全部部件時改顯示實例的動作 |
| `OptionsPanel.tsx`、`DimensionPanel/` | ObjectPanel | 既有類型不變；實例只在定義含可變文字時多顯示「偏移（實例）」 |
| `OptionsBlocks/VariableTextBlock.tsx` | `OptionsPanel.tsx`、`TextOptions` | 未進入編輯模式時標籤與行為不變；編輯模式中只把「偏移」的標籤換成「偏移（定義）」 |
| `clipboard/class/Clipboard.ts`、`NativeClipboard.ts`、`interfaces/Clipboard.ts`（`ClipboardData.symbols`、`ClipboardCore.getSymbolPackages`） | 複製、剪下、貼上 | 非實例元素的 `data-origin-layer` 規則與剪貼簿內容不變；只有含實例時，`NativeClipboard` 另外附帶用到的定義的 symbol 檔。序列化失敗時只記錄錯誤，複製照常。`MemoryClipboard` 不變（`getSymbolPackages` 回傳空物件） |
| `clipboard/actions/paste.ts`、`clipboard/helpers/paste.ts`（`pasteRef`、`handlePastedRef`） | 貼上、`helpers/layer/layer-helper.ts`（`cloneLayer`）、`pass-through/sliceWorkarea.ts` | 不含實例的元素（群組裡也沒有實例）目標圖層規則不變（2.3 節）；`<use>` 的 symbol 仍在每次貼上時深拷貝；只有實例走新路徑。含跨分頁實例時，貼上前會等待 5.11 節 A、B 的詢問；不含實例時不出現任何詢問，貼上結果不變 |
| `clipboard/actions/array.ts`（offset 的計算移到 `clipboard/helpers/shiftVtOffsets.ts`） | `clipboard/actions/index.ts` → 陣列對話框 | 非實例元素的可變文字 offset 仍增加 `i + j*column`（元素本身帶 offset 時只加本身，否則加所有後代）；實例的每個部件都加上同樣的實例 offset，包在群組裡的實例也是 |
| `deleteLayers`（`helpers/layer/deleteLayer.ts`） | `LayerPanel/LayerContextMenu.tsx`、`LayerPanel/LayerList.tsx` | 刪除沒被 symbol 使用的圖層時，不出現新對話框，行為照舊。函式改為 async（要等確認對話框），兩個呼叫端都不使用回傳值；編輯模式中不執行 |
| `removeDefaultLayerIfEmpty`（`helpers/layer/deleteLayer.ts`） | `operations/import/importSvgString.ts`、`importDxf.ts`、`importSvg/utils/handleBitmapImport.ts` | 沒有 symbol 用到預設圖層、且不在編輯模式時，空的預設圖層照舊移除 |
| 拆分全彩圖層：`LayerContextMenu.tsx` 的 `handleSplitColor`（`splitFullColorLayer` 本身不改） | 圖層右鍵選單；`tempSplitFullColorLayers` ← `export-funcs.ts`、`export-funcs-swiftray.ts` | 圖層沒有 symbol 內容時，確認、拆分結果與復原步數不變（歷史指令改由選單端加入，仍是一筆）；輸出時的暫時拆分與還原不變 |
| `generateCutLayer`（`dialogs/PrintAndCut/utils/generateCutLayer.ts`） | Print and Cut 對話框 | 舊切割圖層沒有 symbol 內容時不變；有時在同一個批次指令中從定義移除 |
| `interfaces/IDialog.d.ts`（`OpenDialogProperties` 新增 `multiSelections`） | `implementations/dialog` 的所有呼叫端 | 只放寬型別，既有呼叫不變 |
| `cloneLayer`、`cloneLayers`（`helpers/layer/layer-helper.ts`） | `LayerPanel/LayerContextMenu.tsx`（複製圖層）、`full-color/splitFullColorLayer.ts`（`configOnly`） | 不含實例的圖層，複本與歷史紀錄不變；含實例時只多一步把複本解除連結。`configOnly` 的呼叫不複製內容，行為不變 |
| `mergeLayers`（`helpers/layer/layer-helper.ts`） | `LayerPanel/LayerContextMenu.tsx` | 不涉及 symbol 的合併不變；涉及時在同一個批次指令中改寫圖層名稱、串接同名的定義圖層群組並重建實例 |
| `moveLayersToPosition`（`helpers/layer/layer-helper.ts`） | `LayerPanel.tsx` 拖曳排序 | 未進入編輯模式時不變；編輯模式中不執行（定義圖層群組的順序取自圖層順序） |
| `deleteUseRef`（`app/svgedit/operations/delete.ts`） | 刪除 `<use>`（`delete.ts`）、`pass-through/sliceWorkarea.ts` | 畫布上還有其他 `<use>` 引用時照舊保留 symbol；只新增一個保留條件：Symbol 定義裡的 `<use>` 還在引用 |
| `flipSelectedElements`（`app/svgedit/operations/flip.ts`） | 物件面板翻轉、選單、快捷鍵 | 一般 `<g>` 仍逐一翻轉子元素；只有實例整個翻轉（5.2 節） |
| `handlePreviewClick`（`helpers/device/camera/previewMode.ts`） | 相機預覽入口 | 未進入編輯模式時不變；編輯模式中不開始預覽並顯示提示 |
| `importFileInCurrentTab`、`FileData`（`helpers/fileImportHelper.ts`） | 開新分頁匯入、`SvgEditor.tsx` | 既有的檔案類型照舊；只新增 `symbol-library` 類型（常用庫編輯分頁） |
| `svg-editor.ts`（關閉前的未儲存判斷、拖放／開啟 `.beam`／`.bvg`） | 視窗關閉、檔案拖放與開啟 | 未進入編輯模式時不變；編輯模式中視為有未儲存變更，且不開啟會取代畫布的文件檔 |
| `SvgEditor.tsx` | 編輯器頁面 | 既有的抽屜與版面不變；新增 Symbols 抽屜（行動版與內雕不顯示），以及網頁版以網址帶常用庫 id 進入編輯 |
| `menuActions.ts`、`helpers/menubar/menuItemStatus.ts`、`apps/app/src/node/menu-manager.ts` | 選單動作與啟用狀態 | 既有項目不變；新增 `IMPORT_SYMBOLS`、`EXPORT_SYMBOLS`、`SYMBOLS_IN_FILE` 三個項目 |
| `moveSelectedToLayer`（`helpers/layer/moveToLayer.ts`，由 `moveToOtherLayer` 呼叫） | `SelLayerBlock.tsx`、`ConfigPanel.tsx`、`Workarea.tsx` | 選取中沒有實例、群組裡也沒有實例時，不出現新對話框，行為照舊 |
| `layerManager.setCurrentLayerName`（`layerManager.ts:159`） | `svgcanvas.renameCurrentLayer` ← `LayerPanel.tsx:133` | 沒有 symbol 的圖層，改名結果與復原不變 |
| `UndoManager`（`app/svgedit/history/undoManager.ts`） | 所有歷史指令 | 未進入編輯模式時，堆疊行為不變；只新增暫存與還原堆疊的方法 |
| `helpers/shortcuts.ts`、`menubar/AbstractMenu.ts` | 所有快捷鍵與選單 | 未進入編輯模式時，所有快捷鍵與選單照舊；編輯模式只套用允許清單 |
| `app/svgedit/canvases/canvasLock.ts` | 切換與增刪畫布 | 編輯元件時固定原畫布，離開編輯模式後恢復原本的鎖定規則 |
| `helpers/file/export/handlers/save.ts` | 工具列儲存與另存新檔 | 編輯元件時不將暫時畫面寫入文件 |
| `helpers/browserCopies/signals.ts` | 瀏覽器復原副本 | 在編輯元件期間暫停擷取，還原畫布後再繼續 |
| `helpers/auto-save-helper.ts` | 自動存檔計時 | 未進入編輯模式時照舊；編輯模式中暫停 |
| `toggleUnsavedChangedDialog`（`helpers/file/export/utils/common.ts:28`） | `apps/app/src/main.ts`、`menuActions.ts`、`svg-editor.ts`、`font-funcs.ts`、`DeviceSelector.tsx`、`WelcomePageButton.tsx`、`exampleFiles.ts`、`web-need-connection-helper.ts`、`file/export/index.ts`、`electron-updater.ts`、`recentMenuUpdater.ts` | 未進入編輯模式時，顯示相同的「儲存／不儲存／取消」；編輯模式中先詢問「套用／捨棄／繼續編輯」 |
| `text/paramsLabel.ts` 的 `renderAllParamsLabels`（L473） | 圖層參數變更 | 畫布上的 label 照常更新；只新增跳過 `<defs>` 內元素 |
| `pass-through/sliceWorkarea.ts` | pass-through 對話框 | 畫布沒有實例時，不出現新提示，切片結果不變 |
| `sanitize.js`（`g`、`symbol` 清單） | 每次開檔時的 `prepareSvg`；另由 `parseSymbolFile` 以 `svgedit.sanitize.sanitizeSvg` 直接呼叫（6.3 節） | 只新增屬性，不移除；`sanitizeSvg` 本身不改 |
| `TopBar.tsx` | SvgEditor | 未進入編輯模式時不變 |
| `SvgEditor/Banner.tsx` | SvgEditor | 既有的旋轉軸、穿透、自動送料等訊息照舊；只新增編輯模式的訊息 |
| `DrawingToolButtonGroup.tsx`、`canvasStore.ts`（`CanvasDrawerMode`） | LeftPanel、ElementPanel、AI 抽屜 | 既有抽屜照常開關；只新增一個模式 |
| 選單（`apps/app/src/node/menu/fileMenu.ts`、`TopBar/useMenuData.ts`） | 選單列 | 既有項目的 id、順序與快捷鍵不變 |
| `convertAllTextToPath`（`helpers/path/convertToPath.ts`） | 送出與匯出工作（`export-funcs.ts` 的 `prepareCanvasScene`、`uploadFcode`、`beam-easy-api.ts`）、Promark 送出與框線（`export-funcs-swiftray.ts`）、匯出 SVG（`export/handlers/export.ts`） | 畫布可見圖層的文字與匯入 SVG `<symbol>` 內的文字照舊轉換並還原；只跳過 Symbol 定義內的文字 |
| `writeDataLayer`（`helpers/layer/layer-config-helper.ts`） | 所有寫入圖層參數的地方 | 只移除開頭的除錯 `console.warn`（#1029 留下），行為不變 |
| `tabManager.ts`、`ipcEvents.ts`（常用庫編輯分頁、常用庫變更廣播） | 分頁列、所有 `TabEvents` 使用者 | 既有分頁的建立、預載、關閉、聚焦與廣播不變 |
| `interfaces/Preference.d.ts`、`stores/globalPreferenceStore.ts`（新增三個選填 key） | 所有讀寫偏好設定的地方 | 既有 key 與預設值不變；新 key 不在 `DEFAULT_PREFERENCE`，未設定時視為總是詢問 |
| 偏好設定 `categories/Editor/index.tsx`（新增 Symbol 小節） | `SettingsContent.tsx` | 工作區域、文字、效能三個小節的項目與順序不變 |
| 重置 Beam Studio（`SettingsModal.tsx:66`） | 設定 | **不修改**；常用庫不放在 `storage`，因此不受影響 |
| 跨圖層群組（`group/crossLayerGroup.ts`、`SelectionManager`） | 選取、群組、對齊、Smart Nest | **不修改**。跨圖層實例的部件只是帶著共用 id 的群組成員，直接沿用既有的擴充、鎖定與角度規則 |
| 內雕的貼上與畫布（`helpers/addOn/innerEngraving.ts` 只被讀取） | 內雕模式 | **不修改**內雕程式；Symbol 這邊在內雕文件中停用自己的入口（5.12 節） |

## 5. 設計

### 5.1 模型

- **定義**：放在 `#svg_defs > defs` 的 `<symbol data-symbol-def="<uuid>" data-symbol-name="…" data-symbol-version="1">`。
  - 每個圖層一個 `<g data-symbol-layer="<圖層名稱>">`，子元素是該圖層的定義內容，依轉換或套用當時的圖層堆疊順序排列。
  - 座標以基準點為原點（基準點即 `0,0`）。
- **實例**：定義用到的每個圖層，各有一個部件 `<g data-symbol-instance="<uuid>" data-symbol-ref="<定義 uuid>" transform="matrix(…)">`，直接放在該圖層中。
  - 同一實例的部件共用實例 uuid 與 `transform`。超過一個部件時，部件另外共用一個最內層的跨圖層群組 id（`data-group-ids` 的最後一個，`symbolDef/instance.ts` 的 `linkInstanceParts`），選取、對齊、鎖定因此直接沿用 #1085。
  - 子元素是定義對應圖層群組的複本，使用新 id。
  - `transform` **就是**實例的變形（從基準點座標轉換到畫布）。
  - 選填的 `data-symbol-vt-offset` 存放實例的可變文字 offset。
  - 每個實例在每個圖層只有一個 `<g>`：實例群組與定義的圖層群組依名稱一對一對應，套用時直接重建。
- **跨畫布放置**（2026-12-16）：`data-symbol-layer` 儲存來源的圖層鍵。依 `layer/layerNames.ts` 取顯示名稱，在實例所屬畫布上組回該畫布的鍵。新插入及進入編輯模式以使用中的畫布為準，套用時依既有實例決定畫布，新增圖層不切換畫布。複製圖層參數時排除畫布識別、顯示名稱與鎖定狀態。缺少顏色時採用圖層色盤第一色，避免無填色物件失去外框。
- **套用**：對每個實例 id，依定義重建它在各圖層的部件（`symbolDef/instance.ts` 的 `syncInstanceParts`）。
  - 已有部件的圖層，以 `cloneNode(false)` 換上新內容，保留 id、變形與群組 id；定義新用到的圖層，以第一個部件為樣板建立部件（缺少的畫布圖層一併建立）；不再使用的圖層，移除部件。最後補上共用的群組 id。
  - 沿用原本的變形與可變文字 offset。
  - 逐群組執行 `updateElementColor`，讓圖層顏色生效。
  - 以上全部包成一個批次指令。
- **定義內含匯入 SVG 的 `<use>`**：每個實例複本中的 `<use>` 都指向同一個匯入 SVG `<symbol>`，套用時不深拷貝它。`deleteUseRef` 另外檢查定義內的 `<use>`（2.1 節），所以刪掉最後一個實例時不會被誤刪。

為什麼用 defs 裡的 `<symbol>`：它不會被渲染，原本就能經過 `svgCanvasToString` 完整存取，也不需要處理圖層。為什麼每個圖層一個群組：圖層是 DOM 容器（2.2 節），一個實例無法用單一節點跨越多個圖層。

### 5.2 保留實例的變形

`recalculateDimensions` 會把群組的位移與縮放推進子物件（2.2 節）。對 `g[data-symbol-instance]`，要改成把新的變形併入群組自身的矩陣，就像 `gsvg` 分支保留 `<svg>` 的變形一樣。暫時群組的移動會以群組變形的形式傳到實例群組上，所以同一個繞道也涵蓋這種情況。

**這是 PR 1 的第一個驗證項目。** 實例群組上帶矩陣（縮放、旋轉，不含斜切）時，以下各項都要正常：

- 輸出到 Swiftray 和 fluxclient
- 路徑預覽
- bbox、尺寸面板與控制點

如果繞道會弄壞太多東西，退路是照常讓變形推進子物件，另外把矩陣存在 `data-symbol-matrix`，由同一個 hook 更新。這種做法比較脆弱；屆時依結果更新本 PRD。

### 5.3 基準點

轉換時，基準點取**選取範圍 bbox 的中心**。定義內容平移到以基準點為原點，實例 #1 的變形是 `translate(cx, cy)`。之後基準點不會自行移動。

編輯模式中，基準點以十字標示。使用者把內容相對十字移動，就等於調整基準點；V1 不提供另外的基準點設定介面。實例的旋轉與縮放依它的變形作用，尺寸面板和其他群組一樣顯示實例的 bbox。

### 5.4 選取與群組

- `getMouseTarget` 本來就會回傳實例群組。
- 跨圖層實例（V2）的部件共用最內層的跨圖層群組 id（5.1 節），所以點選任一部件時，既有的 `expandToGroups` 就把所有部件經由暫時群組選起；不需要另寫選取擴充。
  - 暫時群組剛好是一個實例的全部部件時，視為選取一個實例（`symbolDef/getters.ts` 的 `getSelectedInstanceParts`）：物件面板顯示實例面板，雙擊、「編輯 Symbol」、「加入常用庫」都以第一個部件為準。
  - 解散時，若整組的 id 就是實例自己的最內層 id，改為解除連結；解除連結後部件保留這個 id，仍是一個跨圖層群組，再解散一次才分開（`ungroupSelectedElement`）。
  - 解除連結後選取所有部件（`multiSelect`），單一部件時照舊 `selectOnly`。
  - 已知限制：見 4.1 節 S3（部件在同圖層 `<g>` 中時不算跨圖層群組成員）。
- **群組**：和同圖層物件群組時，實例成為 `<g>` 的子物件，套用時仍會更新。和其他圖層的物件群組時走跨圖層群組（2.2 節），實例留在原圖層，只多 `data-group-ids`；原本「會把實例搬到別的圖層時停用」的規則不再需要。跨圖層實例的部件在外層群組 id 之後才是實例自己的 id，所以實例可以再和其他物件群組。
  - 選到群組中的實例時，整組成員經由暫時群組選起，移動、旋轉等沿用多選流程，實例的變形照 5.2 節保留。
  - 解散一次只剝一層：選取剛好是一整個跨圖層群組時，先移除群組 id（`getWholeGroupId` 優先於實例判斷，`group/group.ts` 的 `ungroupSelectedElement`）；選取剛好是一個實例時才是解除連結（單一部件，或跨圖層實例而整組 id 是實例自己的 id）。
  - 套用重建實例時以 `cloneNode(false)` 取代實例群組，`data-group-ids` 跟著保留（`symbolDef/redefine.ts`）。解除連結就地改寫實例群組，群組 id 也保留。
  - 定義內容不帶群組 id（`symbolDef/instance.ts` 的 `removeGroupIds`）：所有實例都是定義的複本，若帶著 id，把兩個實例解除連結再解散後，兩份內容會被同一個 id 併成一個群組。轉換（連同復原紀錄）、套用與從常用庫加入時都會清除。轉換的選取一定是完整的最外層群組（選取時已擴充），所以清除不會讓群組外的成員失去同伴。
- **解散群組**：對實例而言等於解除連結，會移除 `data-symbol-*`，並把變形重新計算進子物件。對包含實例的一般群組做解散，則是一般的解散。
- **解散群組各入口的啟用條件**：現況並不一致，對 `<use>` 而言只有部分入口可用：
  - 物件面板的解散按鈕（`ObjectPanel.tsx:148`、`:284`）與畫布右鍵選單（`Workarea.tsx:108`）看 `canUngroup`，只有 `nodeType === 'g'` 時啟用（`selectedElementStore.ts:109`），選到 `<use>` 時停用。
  - 編輯選單的「解散群組」看 `canUngroupOrDisassemble`（`beambox-global-interaction.ts:100`），`g` 與 `<use>` 都啟用。
  - 快捷鍵直接呼叫 `ungroupSelectedElement`（`group/group.ts:139`，#1085 從 `svgcanvas.ts` 搬出），遇到 `<use>` 時改為拆解。
  - 實例比照 `<use>`：`<use>` 不能拆解的入口，實例也不能解除連結。
    - `canUngroup` 維持只看 `nodeType === 'g'`；實例的 `nodeType` 是 `symbol_instance`，所以物件面板的解散按鈕與右鍵選單自然停用，不需修改。
    - `canUngroupOrDisassemble` 把 `symbol_instance` 算進去，編輯選單的「解散群組」啟用。
    - `ungroupSelectedElement` 加上實例分支（改為解除連結），快捷鍵因此可用。
    - 實例的主要入口是 Actions 面板的「解除連結」按鈕。`<use>` 的現有行為不變。
- **Boolean**：選取中含有實例時停用。
- **雙擊實例**：進入編輯模式（5.6 節）。

### 5.5 物件面板

- `nodeType` 新增 `symbol_instance`：選取單一實例時使用，包括剛好是一個跨圖層實例全部部件的暫時群組。
- **尺寸**：X、Y、W、H 與旋轉。比例鎖預設開啟，可切換；允許非等比縮放。
- **選項**：隱藏。
- **動作**：Array、編輯 Symbol、解除連結、加入常用庫。不顯示 Offset、Conversions 與 Optimizations（Offset 見第 3 節非目標）。
- 所有 2D 類型和多選的 Conversions 段落都新增「轉換為 Symbol」。排除的類型見 4.1 節 S1。

### 5.6 編輯模式（同一分頁）

**為什麼選擇同分頁、空白畫布**：
- 不需要跨分頁同步，也不需要父子分頁；網頁版沒有分頁也能用。
- 圖層參數就是畫布本身的圖層，不需要參數快照與衝突比較。
- 原本考慮讓其他物件半透明並禁止互動，以方便對照。但那需要在 2.2 節列出的所有選取判斷加入新條件，風險高於好處，所以改成暫時移除其他物件。

**進入**（實例的 Actions、雙擊實例，或「此檔案」清單）：

1. 解散暫時群組，清空選取。
2. **暫存其他物件**：每個圖層 `g.layer` 的所有子物件依原順序移到記憶體中的 `DocumentFragment`（每圖層一個）。只搬移節點，不序列化也不複製，所以 undo 指令引用的節點仍然有效，圖片替身與 `<defs>` 都不受影響。
3. **展開定義**：每個 `g[data-symbol-layer]` 的子物件以新 id 複製進同名圖層，並平移到基準點 P：
   - 從實例進入：P 是該實例變形後的基準點位置。內容以未旋轉、未縮放的狀態顯示。
   - 從「此檔案」進入：P 是目前視野中心。
4. 在 `#svgcontent` 之外（與選取框同一層）畫基準點十字，不可選取、不會被存檔。
5. **暫存 undo 堆疊**：`UndoManager` 新增 `stash()`／`restore()`，保存主堆疊與指標後換成空堆疊。
6. 記錄進入時每個圖層的屬性（參數、顏色、可見、鎖定）與圖層清單。
7. 設定 `symbolEditMode` store：`{ defId, basePoint, entry, layerSnapshot, dirty }`。

**編輯模式中**：

- 選單與選單的加速鍵：在 `AbstractMenu` 派發處套用允許清單（`symbolDef/editMode/gate.ts` 的 `checkMenuActionInSymbolEdit`）。
- 快捷鍵：實作時沒有使用 `shortcuts.enterScope()`（與原設計不同）。快捷鍵大多對應選單項目，已由上一項攔下；其餘會出問題的動作（開檔、拖放開檔、圖層刪除／合併／改名／排序、相機預覽）在動作本身呼叫 `blockedBySymbolEdit`。被擋下時顯示提示。
- 允許：繪圖工具、選取、變形、復原／重做、複製／貼上／刪除、群組、對齊、匯入圖片與 SVG、縮放視圖、修改圖層參數、新增圖層、切換圖層隱藏與鎖定。
- 停用：
  - 存檔、另存、匯出、雲端存檔、開檔、新檔、範例檔；
  - Go、Frame、路徑預覽、相機預覽、自動對焦、文件設定、切換內雕模式；
  - 刪除、合併、改名、排序圖層；
  - Symbols 抽屜、「轉換為 Symbol」、「加入常用庫」。
- 自動存檔暫停。
- 既有的 banner 顯示「編輯 Symbol：<名稱>」；TopBar 顯示「取消」、「套用」，隱藏機器與執行相關控制。
- **物件面板**：編輯模式中不存在實例。定義內容展開後就是一般元素，貼上的實例也會解除連結（S2），所以「編輯 Symbol」、「解除連結」、「加入常用庫」自然不會出現。只有「轉換為 Symbol」出現在一般元素上，需要在編輯模式中隱藏。不為「定義內容」另設一種物件類型；在 `selectedElementStore` 推導 `canConvertToSymbol`（編輯模式中為 false），ActionsPanel 只看這個值。

**套用**：

1. 內容 = 每個圖層目前的所有子物件。全部為空時顯示提示並留在編輯模式。
2. 平移 −P 回到定義座標，每個有內容的圖層產生一個定義圖層群組（依圖層堆疊順序）；沒有內容的圖層不列入定義。
3. 比較圖層屬性和進入時的快照，記下被修改的圖層與新增的圖層。
4. 移除編輯內容，把暫存的物件放回各圖層，還原主 undo 堆疊。
5. 在主堆疊上加入一個批次指令，內容包括：
   - 被修改圖層的屬性變更（以快照作為舊值）；
   - 新增的圖層；
   - 定義改寫與所有實例重建（5.1 節）；
   - 圖層顏色變更後，對還原的物件執行 `updateElementColor`。
6. 實例超過 20 個時顯示逐實例的進度（第 7 節），完成後以 MessageCaller 顯示「已更新『<名稱>』的 N 個實例」。

**取消**：依序 unapply 編輯期間的所有指令，再依快照把圖層屬性與圖層清單補回原狀（防止有指令沒被記錄），移除剩下的編輯內容，放回暫存的物件，還原主 undo 堆疊。每一步各自攔截錯誤，任何一步失敗都不會擋住後面的步驟，所以一定會放回畫布並結束編輯模式（`editMode/session.ts` 的 `leaveWithoutApplying`）。

**套用失敗**：
- 產生定義內容（第 2 步）時出錯：內容可能已被移動一半，無法信任，改走取消的流程回到畫布，但不呼叫結束 hook（常用庫分頁保留以顯示錯誤）。
- 放回畫布之後、重建實例時出錯：unapply 已記錄的批次指令（定義改寫、實例重建、編輯中的圖層變更），不加入主堆疊。
- 兩者都以錯誤對話框告知原因。TopBar 的「套用」另外攔截預料外的錯誤：顯示錯誤，並重新啟用「取消」，讓使用者仍可離開編輯模式。

**進入失敗**：暫存畫布與 undo 堆疊之後就先建立 session，再把定義內容鋪到圖層上（`layOutDefinition`）。鋪設時出錯，走取消的流程（`leaveWithoutApplying`，不呼叫結束 hook）放回畫布與堆疊，顯示 `symbol.enter_failed`，`enterSymbolEditMode` 回傳 false。

**結束 hook 的結果**：`onEnd(true)` 回傳 false 表示套用後該做的事沒做完（常用庫寫回失敗），`applySymbolEdit` 也回傳 false；`confirmLeaveSymbolEdit` → `toggleUnsavedChangedDialog` 因此回傳 false，呼叫端停止離開頁面。hook 拋出例外同樣視為 false。

**離開確認**：`toggleUnsavedChangedDialog` 在編輯模式中先詢問「套用／捨棄／繼續編輯」（5.11 節 F）。選套用或捨棄後離開編輯模式，再進入原本的未存檔流程；兩個詢問分開出現（4.1 節 S5）。選「繼續編輯」時回傳取消，不進入未存檔流程。網頁版用 `beforeunload` 提示。

**常用庫的 symbol**：開一個新的編輯分頁（桌面版）或瀏覽器分頁（網頁版，路由 `#/studio/beambox?symbolLibraryId=<id>`，`library/constants.ts` 的 `LIBRARY_EDIT_PARAM`）。內容是一份新文件，依常用庫記錄的圖層參數建立圖層，並直接進入編輯模式。套用時寫回常用庫，然後關閉分頁。這個分頁不需要父分頁，因此不需要跨分頁傳遞畫布內容。因為網址帶 query，`hashHelper.isAtPage` 只比對 `?` 之前的路徑，快捷鍵與未存檔詢問才會把這一頁當成編輯器。

### 5.7 圖層操作

- `deleteLayers`、`mergeLayers`、改名與 `moveSelectedToLayer`，在修改前呼叫 `symbolDef/layerOps.ts` 的 hook。hook 找出 `data-symbol-layer` 相符的定義，顯示 4.1 節 S7 的對話框，並在同一個批次指令中改寫定義與實例：
  - 刪除（`confirmDeleteSymbolLayers`、`removeSymbolsOnLayers`）：只移除該圖層的定義圖層群組；部件隨圖層一起刪除。定義因此變空時，連同所有實例移除。
  - 改名（`renameSymbolLayers`）：只改寫 `data-symbol-layer`。
  - 合併：改名後以 `normalizeSymbolLayers` 串接同名的定義圖層群組，並重建實例。
  - 移到其他圖層（`rewriteSymbolLayer`）：所有定義圖層群組改名、串接，實例重建在目標圖層。
- 拆分全彩圖層沿用刪除的兩個 hook，由 `LayerContextMenu.tsx` 在拆分前後呼叫（`removeSymbolsOnLayers` 在拆分之後：實例要先被點陣化進圖片）。`removeDefaultLayerIfEmpty` 與 Print and Cut 的處理見 4.1 節 S7。
- 複製圖層：`cloneLayer`（`helpers/layer/layer-helper.ts`）在複製子元素之後、`handlePastedRef` 之前，對新圖層裡每個 `g[data-symbol-instance]`（含巢狀）呼叫 `unlinkInstanceGroup`。新圖層以整棵子樹的插入記錄歷史，所以解除連結不另記指令。`cloneLayers` 之後的 `remapGroupIds` 讓各圖層的複本換發自己的跨圖層群組 id。`configOnly`（拆分全彩圖層用）不複製內容，不受影響。
- 編輯模式離開時（套用、取消、失敗），`putCanvasBack` 會把被移出文件的圖層放回原本的順序再還原內容：刪除圖層的操作在編輯模式中都已停用，這是最後一道防線，避免暫存的物件隨圖層消失。
- 圖層隱藏與鎖定依各部件作用。實例有部件在鎖定圖層上時，無法透過這個部件選取，但可以透過其他圖層的部件選取並移動整個實例（跨圖層群組的規則，和 AutoCAD 一致，2.4 節）。

### 5.8 可變文字

- 定義中的元素保有自己的 `data-vt-offset`。重建時加上實例的 `data-symbol-vt-offset`，所以每個複本的 offset 等於定義 offset 加實例 offset。
- 對實例做陣列時，增加的是實例 offset（`clipboard/helpers/shiftVtOffsets.ts`），而不是複本的 offset。跨圖層實例的每個部件都加上同樣的 offset，包括目前沒有可變文字的部件（之後編輯可能加入）。
  - 包在一般群組裡的實例一樣要加：複本上的 offset 在下次重建（任何一次套用）時會由實例 offset 重寫，只改複本的話，陣列出來的各份會在重建後變回同一個值。
- 介面上有兩個 offset：
  - 編輯模式中，可變文字的「偏移」欄位標示為「偏移（定義）」（`VariableTextBlock.tsx`）：這是定義的值，所有實例共用。
  - 選取實例時，物件面板顯示「偏移（實例）」（`OptionsBlocks/SymbolVtOffsetBlock.tsx`），只在支援可變文字的機型、且定義含編號或 CSV 可變文字時出現。修改時實例每個部件的 `data-symbol-vt-offset` 與部件內文字的 `data-vt-offset` 一起加上差值（`symbolDef/vtOffset.ts`），可復原，不重建實例。
- 複製貼上時保持不變，和目前規則一致。
- 可變文字仍只支援 Promark。

### 5.9 常用庫

- **桌面版**：
  - 每個 symbol 一個 symbol 檔（6.3 節），存放於 `userData/symbol-library/`。
    - `userData` 是 Electron 的 `app.getPath('userData')`：每位使用者自己的 app 資料夾（macOS `~/Library/Application Support/Beam Studio`、Windows `%APPDATA%\Beam Studio`、Linux `~/.config/Beam Studio`），不需要系統權限。
    - 現有的 electron-store 設定檔與 `backend.log` 已經放在這裡（`apps/app/src/node/electron-main.ts:75`、`:86`），renderer 透過 `fileSystem.getPath('userData')` 存取（`apps/app/src/implementations/fileSystem.ts:17`）。
    - 不用 `documents`：macOS 存取「文件」資料夾會跳出隱私權詢問。
    - App 更新不影響這個資料夾；Windows 解除安裝也不會刪除它（NSIS 設定沒有 `deleteAppDataOnUninstall`，`apps/app/package.json:154`）。
  - 同一資料夾放 `index.json`（`[{ id, name, updatedAt, file }]`），作為名稱的快取。symbol 檔才是依據：每次讀取索引時比對資料夾，沒有檔案的項目移除、沒有項目的檔案補上、檔案比項目新的重讀名稱，所以索引遺失、損毀，或兩個分頁同時寫入而漏掉一筆新增、刪除或改名時都會自行修復。讀不出定義的檔案記在記憶體裡，檔案沒變就不重讀。項目的 id 就是檔名（`<id>.bsym`），不是檔案裡的定義 id：同一個定義可以加入常用庫多次，定義 id 會重複。
  - **不放在 `storage`**，所以重置 Beam Studio 不影響常用庫。
  - 寫入時先寫 symbol 檔再更新索引，然後透過 main 廣播常用庫變更（新增 IPC 事件），所有分頁的抽屜重新載入。
  - 縮圖嵌在 symbol 檔中（6.3 節），列出清單時直接讀取。
- **網頁版**（PR 5）：
  - 使用 IndexedDB，寫入後以 `BroadcastChannel('symbol-library')` 通知其他頁面。實作時沒有引入 `idb-keyval`，改為自行包裝的少量 IndexedDB 呼叫（`apps/web/src/implementations/symbolLibrary.ts`），避免新增依賴。
  - 第一次寫入時呼叫 `navigator.storage.persist()`。即使成功，使用者清除網站資料、解除安裝 PWA、無痕模式，或瀏覽器拒絕 persist 時仍可能遺失資料，所以抽屜顯示定期匯出的提醒。
- **介面**：兩者都位於 `@core/implementations/symbolLibrary` 之後，提供非同步 API：`list`、`get`、`put`、`remove`、`subscribe`。
- **插入（不保持連結）**，跨分頁貼上（S2）也走同一流程：
  1. 以新 uuid 複製定義。
  2. 處理圖層與名稱衝突（5.11 節 A、B）。
  3. 缺少的圖層以 symbol 檔的參數建立；來自其他機型時，走開啟其他機型檔案時的流程（`toggleModuleAfterWorkareaChange`、`postPresetChange`）。
  4. 放置一個實例（每個定義圖層一個部件）。跨分頁貼上不在這裡放置，由貼上本身放置（`symbolDef/clipboard.ts` 的 `addPastedSymbolDefs` 只做前三步，再把貼上的實例指向新定義）。

### 5.10 復原

以下每項在主文件中都是一個批次指令：轉換、套用（含編輯模式中的圖層變更）、解除連結、插入、圖層操作造成的改寫、刪除檔案內 symbol、全部解除連結。編輯模式有自己的 undo 堆疊，取消時捨棄。

### 5.11 詢問使用者的情境

所有需要使用者決定的地方集中列在這裡。A、B、C 在偏好設定的「編輯器 > Symbol」小節（位於「文字」與「效能」之間）各有一個下拉選單：「總是詢問」或固定其中一個選項，預設為總是詢問；固定選項時直接採用，不再跳出詢問（第 9 節 #15）。偏好存在 `beambox-preference` 的 `symbol-layer-conflict`、`symbol-name-conflict`、`symbol-move-layer`，未設定等於總是詢問。

| # | 時機 | 選項 | 分類 |
|---|---|---|---|
| A | 從常用庫插入、跨分頁貼上時，畫布已有同名圖層 | 使用畫布圖層／使用 symbol 的參數（建立加後綴的新圖層） | 偏好設定 |
| B | 從常用庫插入、跨分頁貼上時，檔案已有同名但不同 id 的 symbol | 取代／兩者都保留 | 偏好設定 |
| C | 把實例移到其他圖層 | 維持在原圖層／移動元件（改寫定義並同步所有實例）；包著實例的群組也適用 | 偏好設定 |
| D | 對含有實例的畫布切片（S14） | 確認（實例將解除連結）／取消 | 偏好設定候選（「不再提示」） |
| E | 對實例解散群組（等於解除連結） | 目前不詢問；可考慮加上提醒 | 偏好設定候選（「不再提示」） |
| F | 編輯模式中有修改，卻以套用以外的方式離開 | 套用／捨棄／繼續編輯 | 總是詢問 |
| G | 刪除 symbol 用到的圖層 | 確認（列出受影響與會清空的 symbol）／取消 | 總是詢問（破壞性） |
| H | 「此檔案」中刪除 symbol | 確認（顯示實例數）／取消 | 總是詢問（破壞性） |
| I | 「此檔案」中全部解除連結 | 確認（顯示實例數）／取消 | 總是詢問 |
| J | 刪除常用庫項目 | 確認／取消 | 總是詢問（破壞性） |

合併圖層與改名圖層不詢問，直接同步定義。

### 5.12 內雕（3D）文件

內雕畫布同時把物件存在 stl store，編輯模式無法暫存，跨圖層、圖層參數的語意也不同，所以內雕文件中不提供 Symbol（判斷皆用 `helpers/addOn/innerEngraving.ts` 的 `isInnerEngravingActive`）：

- 「轉換為 Symbol」不出現（`selectedElementStore` 的 `canConvertToSymbol`）；`getConvertBlockReason` 回傳 `inner_engraving`（對應訊息「內雕文件不支援 Symbol」）。
- Symbols 抽屜無法開啟；切換到內雕時自動關閉（`SymbolsDrawer/index.tsx`）。
- 插入（`insertSymbolInstance`、`insertSymbolFile`）與進入編輯模式（`enterSymbolEditMode`）直接回傳。
- 貼上的實例先變成一般群組（`preparePastedSymbols`），再照內雕的貼上規則擠出或略過；跨分頁貼上也不加入定義。
- 已有實例的 2D 文件切換成內雕時，實例如何處理尚未驗證（第 9 節 #22）。

## 6. 資料格式

### 6.1 SVG 屬性（需加入 `sanitize.js`）

| 元素 | 屬性 | 意義 |
|---|---|---|
| `symbol` | `data-symbol-def` | 定義 uuid |
| `symbol` | `data-symbol-name` | 顯示名稱 |
| `symbol` | `data-symbol-version` | 格式版本，`1` |
| `symbol` | `data-symbol-origin` | 跨分頁貼上加入的定義：`<來源定義 id>:<剪貼簿內容雜湊>`，同一份內容再貼上時用來找回這個定義（S2）。定義被改寫時移除；寫成 symbol 檔時不帶 |
| `g` | `data-symbol-layer` | 定義中圖層群組的圖層名稱 |
| `g` | `data-symbol-slot` | 保留給跟隨圖層的部件或插槽；V1 不使用 |
| `g` | `data-symbol-instance` | 實例 uuid（同一實例的各部件共用） |
| `g` | `data-symbol-ref` | 定義 uuid |
| `g` | `data-symbol-vt-offset` | 實例的可變文字 offset（整數） |

`data-symbol-name` 與 `data-symbol-layer` 是使用者輸入的名稱（`constants.ts` 的 `symbolTextAttrs`）。`svgToString` 對這兩個屬性原樣輸出：一般屬性的值若可轉成數字會被縮寫（`001` → `1`），以 `pointer-events` 開頭會被略過，圖層名稱因此會和圖層的 `<title>` 對不上（#1092 review）。

定義內容與實例內容互為複本（`symbolDef/copyContent.ts` 的 `copyWithNewIds`）：`drawing.copyElem` 會換發每個子元素的 id，但不更新指向它們的參照，所以複製後另外把複本內部的 `href`／`url(#id)` 改指向新 id（例如路徑文字的 `<textPath href>`）。指向複本以外的參照（匯入 SVG symbol、漸層）不變。

### 6.2 剪貼簿

複製實例時，`NativeClipboard` 在既有的 `ClipboardData`（`interfaces/Clipboard.ts`）上另外附帶：

```ts
interface ClipboardData {
  // …既有欄位
  symbols?: Record<string, string>; // 定義 id → 該定義的 symbol 檔文字（6.3 節），不含縮圖
}
```

- 一個 symbol 檔已經包含定義、它引用的匯入 SVG symbol 與 clipPath 等、它用到的圖層參數與機型，跨分頁插入需要的都在裡面，所以不另訂格式（`symbolDef/clipboard.ts` 的 `serializeSymbolPackages`，呼叫 `serializeFileSymbol(id, { withThumbnail: false })`）。
- 讀取時存在 `NativeClipboard`，由 `ClipboardCore.getSymbolPackages()` 取得。
- 同一分頁貼上時只用到定義 id（定義已在文件中）；跨分頁貼上時才使用 symbol 檔（S2）。
- 記憶體剪貼簿只在同一分頁內，不附帶。

### 6.3 Symbol 檔（匯入匯出與桌面版常用庫）

**單一 symbol**：一個 SVG 文字檔，副檔名暫定 `.bsym`（第 9 節 #6）。內容沿用 `.beam` 中 SVG 區塊的寫法，以便重用既有的圖層參數讀寫：

```xml
<svg xmlns="http://www.w3.org/2000/svg" data-symbol-file-version="1" data-workarea="<機型>">
  <metadata>
    <thumbnail>data:image/png;base64,…</thumbnail>
  </metadata>
  <!-- 定義用到的每個圖層，一個空的圖層群組，屬性即圖層參數 -->
  <g class="layer" data-color="…" data-speed="…" …><title>Cut</title></g>
  <defs>
    <symbol data-symbol-def="…" data-symbol-name="…" data-symbol-version="1">…</symbol>
    <!-- 定義內部引用的匯入 SVG symbol、clipPath、漸層等 -->
  </defs>
</svg>
```

- 圖片以 data URI 內嵌。
- 不使用 `.beam` 的二進位容器：`readBeam`／`readBlocks` 讀取時會直接改寫畫布與 undo（`helpers/beam-file-helper.ts:735`），沒有只解析的版本。
- 不需要 manifest：版本寫在根元素上，名稱與 id 在定義上。
- **縮圖**在寫檔時產生，PNG，邊長為抽屜顯示尺寸的 1–2 倍。
- **讀取時先過白名單**：symbol 檔來自外部（別人給的檔案、zip、剪貼簿），`parseSymbolFile` 讀出版本、機型與縮圖後，對整份文件執行開檔用的 `sanitizeSvg`（`sanitizeSymbolFile`），再只從根元素直屬的 `<defs>` 取定義；不在白名單的元素與屬性（`<script>`、`on*`、`<foreignObject>`、外部 `<use>`）不會進入文件。白名單之外再多做幾件開檔不做的事：`<image>` 的連結只留 `data:`（`origImage` 白名單不認得，消毒前記下、消毒後補回）；`<a>` 只留文件內連結；`<style>` 只留匯入 SVG symbol 內的，並去掉 `@import`；縮圖只接受 `data:image/`。圖層群組只取 `data-*` 屬性作為圖層參數（不含 `data-lock`）。symbol 名稱、圖層名稱與匯入失敗的檔名放進對話框前先跳脫（`symbolDef/utils/escapeHtml.ts`）：對話框會把字串訊息當 HTML 顯示。匯入常用庫、從常用庫插入、跨分頁貼上都經過這裡。
- 圖層群組的直屬子元素只留畫布物件（`CanvasElements.visibleElems`：`ellipse`、`line`、`path`、`polygon`、`rect`、`g`、`use`、`image`、`text`）；其他元素（`<title>`、`<desc>` 等）不是圖形、也無法鋪到畫布上編輯，讀取時濾掉，其餘照常匯入。濾完變空的圖層群組一併移除。只檢查直屬子元素，群組內部不動。
- 定義底下沒有任何 `g[data-symbol-layer]` 的檔案視為損毀（`parseSymbolFile` 回傳 null），（含濾除後全部變空的情況）走無效檔案的流程：這種定義沒有可放置的內容，用它取代同名元件會清空所有實例。
- **插入時換發所有 id**：定義引用的匯入 SVG symbol、clipPath、漸層等，連同它們內部的每個 id 都換成新 id，`href`、`url(#…)`、`data-origin-symbol`／`data-image-symbol`，以及 symbol 內 `<style>` 的 `#id` 選擇器與 `url(#…)` 一併改寫（`addToDocument.ts` 的 `addExtraDefs`、`symbolFile.ts` 的 `replaceReferences`／`replaceIdsInCss`）。每個屬性與每段 CSS 都以原值一次改寫完，因為新 id 可能等於另一個舊 id，或是另一個 id 的開頭（`svg_1`、`svg_12`）。匯入 SVG symbol 的點陣替身維持 `<symbol id>_image` 的命名（`symbolMaker` 以這個後綴判斷）。

**多個 symbol**：一個 `.zip`，內含多個單一 symbol 檔，解壓縮後即為一個資料夾。

**匯入時判斷來源**：
- 單一檔案：依副檔名與內容判斷。開頭為 zip 標頭（`PK\x03\x04`）就當 zip 處理；否則以 SVG 解析，根元素須有 `data-symbol-file-version`。
- zip：讀取其中所有 symbol 檔（不限層級）。
- 資料夾：讀取其中所有 symbol 檔與 zip（不限層級）。兩個平台一致（桌面版原本只讀 symbol 檔，2026-12-14 統一）。
  - 選擇檔案與選擇資料夾是兩個入口（4.1 節 S8–S11），實作在 `symbolDef/library/importPicker.ts`：
    - 桌面版：Electron dialog，檔案用 `openFile` + `multiSelections`，資料夾用 `openDirectory`。
    - 網頁版：自建的 `<input type="file">`（資料夾加 `webkitdirectory`），沒有修改 `apps/web/src/implementations/dialog.ts`。
  - 拖放：`webkitGetAsEntry` 逐層讀取資料夾，兩個平台共用。

## 7. 效能

- 套用會重建所有實例。目標：參考用 Mac 上，50 個元素的 symbol 有 200 個實例時，套用在 2 秒內完成。實測中位數 **227 ms**（見下方實測紀錄）。跨圖層實例的重建量是部件數，而不是實例數。
- 實例超過 20 個時，套用顯示 `progressCaller.openSteppingProgress`，逐實例更新進度（AGENTS.md 開發提示第 9 點）。
- 進入與離開編輯模式只搬移 DOM 節點，不序列化；目標是 1 萬個元素的畫布在 200 ms 內完成。實測中位數：進入 56 ms、取消 68 ms、套用並離開 80 ms。
- 常用庫的大型資料一律不經過 `storage` 或 IPC 廣播；廣播只帶變更的 id。
- 複製實例時要序列化它用到的定義（內嵌圖片），定義大時複製會變慢；不產生縮圖以節省時間。實測：含 3 張 2000×2000 照片（共 5.1 MB）的 symbol，複製約 30 ms，剪貼簿資料 6.9 MB。
- 含圖片的定義：重建實例與進入編輯模式時，複製出來的圖片沿用定義中已處理好的顯示圖，不重新產生灰階顯示圖（`symbolDef/updateCopyColor.ts`）。只有在顯示圖的全彩狀態和所在圖層不符時才重新產生。原因：共用的 `helpers/image/updateImageDisplay.ts` 用 `getAttributeNS(NS.XLINK, 'xlink:href')` 判斷顯示圖是否已是最新，但 `getAttributeNS` 要的是 local name `href`，這個判斷永遠不成立，所以每次更新顏色都會重算圖片。修正前，200 個實例 × 3 張照片套用要 2.6–5.2 秒；共用檔案的修正見風險與後續。

**實測紀錄**（2026-12-14，commit `c669ed861`）：
- 環境：網頁版正式 build（`apps/web` 的 `pnpm run build`，以靜態伺服器提供），headless Chrome 158，Apple M5、16 GB 記憶體的開發機。這台不是 PRD 所說的「參考用 Mac」，實機數字仍待確認。
- 方法：
  - 以介面畫矩形並轉換為 Symbol，其餘測試資料直接以 DOM 複製產生（定義內容、實例、背景元素）。
  - 在頁面內以 `performance.now()` 計時：從按下按鈕開始，到結果出現在 DOM（套用：「已更新」訊息出現且編輯模式結束；進入：banner 出現；取消：banner 消失），再加上下一個 frame。
  - 每項跑 3–6 次取中位數。
- headless 以軟體點陣化，大量 SVG 的實際繪製成本可能被低估；數字主要反映 JS 與 DOM 操作。

| 情境 | 次數 | 中位數 | 各次（ms） |
|---|---|---|---|
| 套用：50 元素 × 200 實例（約 1 萬個元素） | 5 | 227 ms | 227、217、239、251、216 |
| 進入編輯：同上畫布 | 5 | 29 ms | 19、41、41、18、29 |
| 進入編輯：1 萬個其他元素 | 6 | 56 ms | 52、77、56、46、77、50 |
| 取消：1 萬個其他元素 | 3 | 68 ms | 51、70、68 |
| 套用並離開：1 萬個其他元素、1 個實例 | 3 | 80 ms | 79、80、104 |
| 壓力測試，套用：50 元素 × 1000 實例（約 5 萬個元素） | 3 | 1879 ms | 1192、1879、1997 |
| 含圖片，複製：3 張 2000×2000 JPEG（5.1 MB） | 5 | 36 ms | 47、51、36、25、27 |
| 含圖片，重新載入後貼上（定義來自剪貼簿）：按下貼上到出現圖層衝突詢問 | 3 | 90 ms | 64、96、90 |
| 含圖片，同上：選擇「使用畫布圖層」後到完成 | 3 | 112 ms | 112、125、108 |
| 含圖片，套用 200 個實例（貼上來的定義，圖片為 data URL） | 3 | 129 ms | 160、129、122（修正前 5208、4466、4333） |
| 含圖片，套用 200 個實例（原文件） | 3 | 149 ms | 161、149、118（修正前 2585、2562、2879） |

含圖片的各項在加入 `updateCopyColor` 之後量測（2026-12-14），同一次重跑的不含圖片套用中位數為 249 ms，與先前的 227 ms 落在同一範圍。複製量到程式呼叫 `navigator.clipboard.writeText` 為止，不含瀏覽器寫入系統剪貼簿的時間。

1000 個實例時仍在 2 秒左右，但增長略高於線性；實例數再往上時，套用會明顯超過 2 秒。

**存檔大小**（2026-12-14，commit `32e9c5103`，同上環境）：以「檔案 → 另存新檔」存成 .beam，量下載的檔案大小。

| 內容 | 一般物件（未轉換） | 1 個實例 | 200 個實例 | 200 個一般群組（同內容，沒有定義） |
|---|---|---|---|---|
| 50 個矩形 | — | — | 1883 KB | 1857 KB |
| 3 張 2000×2000 JPEG（共 5.1 MB，放成 300×300） | 5254 KB | 5311 KB | 未完成 | — |

- 矩形：200 個實例比同內容的 200 個一般群組只多 26 KB（1.4%），多出來的是定義與實例屬性；每個實例約 9.3 KB，和一般群組相同。
- 圖片：轉成 Symbol 後多 57 KB。存 200 個實例時瀏覽器記憶體持續增加，測試中止，原因未查（見第 10 節）。測試用的圖片加了雜訊，比一般照片難壓縮，偏大。

## 8. 上線計畫：PR 拆分

1. **模型與單一圖層實例**：
   - 先驗證 5.2 節。
   - 轉換、選取、物件面板、解除連結，以及同一分頁的貼上／複製一份／陣列語意。
   - 跨分頁貼上實例暫時貼為一般群組，之後改為比照插入（已隨 V2 實作）。
   - `removeUnusedDefs` 豁免、sanitize、存檔與開檔完整往返、復原、params label 跳過 `<defs>`。
   - 以簡易對話框提供「此檔案」清單（S12）。
2. **編輯模式（桌面版與網頁版）**：暫存與還原、undo 堆疊暫存、允許清單、TopBar、雙擊進入、套用／取消、離開確認、進度條、效能實測。
3. **圖層操作與可變文字**：刪除、改名、合併、移到其他圖層的 hook，可變文字 offset，切片時解除連結。
4. **常用庫（桌面版）**：
   - 檔案儲存與索引、抽屜（此檔案＋常用庫）。
   - 插入與衝突處理（5.11 節 A、B）。跨分頁貼上原列在這裡，實際隨 V2 一起完成。
   - 常用庫編輯分頁、加入常用庫。
   - Symbol 檔、zip、資料夾的匯入匯出，以及檔案選單項目。
5. **常用庫（網頁版）**：IndexedDB、BroadcastChannel、persist 與提醒、常用庫編輯頁、資料夾匯入。

V2（已實作，2026-12-14，`symbol-p5`）：
- 跨圖層實例：轉換、套用、插入、貼上、圖層操作都以部件處理；選取與鎖定沿用跨圖層群組（#1085），見 5.1、5.4、5.7 節。原列的「群組限制」也由 #1085 解決。
- 跨分頁貼上比照插入（S2、6.2 節）。
- 內雕文件停用 Symbol（5.12 節）。

實際出貨方式（2026-12-15）：上面的 PR 1–5 與 V2 合成單一 PR #1092（分支 `feat/symbol`，squash merge），閱讀順序寫在 PR 描述。開發期的本機分支 `symbol-p1`…`symbol-p5` 只是備份，不另開 PR。

每個 PR 都要更新本 PRD 的狀態列。

## 9. 待決事項

1. ~~網頁版 V1 範圍~~：編輯模式隨 PR 2 兩個平台同時支援；網頁版常用庫在 PR 5（2026-12-09）。
2. 0 圖層／跟隨圖層的部件：V1 不做，保留 `data-symbol-slot`；後續是否支援待定。
3. ~~舊版相容~~：接受舊版存檔後連結消失、圖案保留（2026-12-08）。
4. ~~複製語意~~：複製實例會產生同一個 symbol 的新實例；貼上時以目標檔案中最新的定義為準（2026-12-09）。
5. ~~基準點~~：建立時取 bbox 中心，之後固定（2026-12-08）。
6. Symbol 檔副檔名：暫定 `.bsym`，PR 4 前確認不與常見軟體衝突。
7. ~~資料夾匯入~~：單一 symbol 檔、zip、資料夾三種來源都支援，自動判斷（2026-12-09）。
8. ~~常用 symbol 中的文字保持為可編輯文字~~；其他電腦缺字型時，比照開檔時的替代方式處理（2026-12-09）。
9. ~~從常用庫插入時的圖層名稱衝突~~：使用畫布圖層或建立加後綴的新圖層；之後可移到偏好設定（5.11 節 A，2026-12-09）。
10. ~~從常用庫插入時的 symbol 名稱衝突~~：詢問取代檔案中的 symbol，或加後綴兩者都保留（2026-12-08）。
11. ~~刪除圖層~~：確認後，從定義與實例中移除該圖層的內容，並在提示中標出會清空的 symbol（2026-12-09）。
12. ~~命名~~：見 1.1 節專有名詞（2026-12-09）。
13. ~~編輯方式~~：同一分頁的編輯模式，暫時移除其他物件；常用庫的 symbol 在新分頁編輯（2026-12-09）。
14. ~~常用庫入口~~：左側面板抽屜；檔案選單只放匯入匯出（2026-12-08）。
15. ~~偏好設定~~：A、B、C 放在偏好設定「編輯器 > Symbol」小節（文字與效能之間），可選總是詢問或固定選項；D、E 暫不做（2026-12-10）。
16. ~~跨分頁貼上~~：比照從常用庫插入，總是依定義的圖層（2026-12-09）。
17. ~~實例移到其他圖層~~：詢問維持在原圖層或改寫定義（5.11 節 C，2026-12-09）。
18. ~~跨圖層實例~~：V2；V1 預留資料模型（2026-12-09）。V2 與 V1 一起實作，部件以跨圖層群組的共用 id 連結（2026-12-14）。
19. ~~Offset~~：V1 不支援實例的 Offset，主因是匯入的 SVG 無法 offset（2026-12-09）。
20. ~~重置 Beam Studio~~：不影響常用庫（2026-12-09）。
21. ~~圖示與畫布標記~~：抽屜按鈕與實例動作的圖示已自繪定案，不另外經過設計（2026-12-15，1.2 節）。抽屜佔位縮圖與基準點十字仍是暫代。
22. 已有實例的 2D 文件切換成內雕時，實例怎麼處理：目前沒有特別處理，需要驗證後決定（解除連結，或保留讓切回 2D 後仍可用）。
23. 部件在同圖層 `<g>` 中、定義又新增圖層時的已知限制（4.1 節 S3）：是否值得處理（例如重建時把新部件也包進對應的群組），待使用回饋。
24. ~~包在一般群組裡的實例被帶到定義以外的圖層~~：貼上時整個群組回到實例所屬的圖層；移到圖層時群組內的實例納入 5.11 節 C（S2、S7，2026-12-15）。
25. ~~可變文字 offset 的介面~~：編輯模式標示「偏移（定義）」，實例的物件面板加上「偏移（實例）」（5.8 節，2026-12-15）。

## 10. 風險與後續

- **5.2 節的繞道**：假設群組只帶旋轉的程式，可能量錯縮放後的實例（bbox、輸出）。對策：PR 1 先驗證，每個使用端都加測試；退路見 5.2 節。
- **既有 `<symbol>` 相關程式**：可能會遍歷 defs 中所有 `symbol`（點陣替身重繪、`switchImageSymbolForAll`、`getRealSymbol`），這些都必須跳過 `[data-symbol-def]`。PR 1 時全部搜尋並測試。
- **編輯模式的允許清單**：新增的快捷鍵或選單項目若沒有列入清單，編輯模式中會被停用。這是安全的預設，但要在清單旁加註說明，提醒新增功能時決定是否允許。
- **編輯模式中使用 `document` 全域查詢的程式**：被暫存的節點不在 DOM 中，以 id 查找它們的程式會找不到。編輯期間存檔、輸出等已停用；PR 2 時搜尋 `getElementById`／`querySelector` 的使用端，確認允許清單內的功能不受影響。
- **檔案大小**：同步複本會讓每個實例都複製一份內容，檔案大小和同數量的一般群組相當（第 7 節：200 個矩形實例多 1.4%）。含大圖的 symbol 有 200 個實例時，存檔的記憶體持續增加而未完成，原因未查；可能是 .beam 為每個圖片元素各寫一份原圖。下一步用約 1000×1000、300 KB 的圖片，先測 10–20 個實例的增長，再讀存檔程式確認。
- **跨分頁貼上的剪貼簿大小**：定義含大圖時，剪貼簿文字會變大（圖片以 data URI 內嵌）。既有的 `imageData` 已有同樣的情形。
- **兩個分頁同時編輯同一個常用 symbol**：沒有鎖定，後套用的覆蓋先套用的，不提示。名稱以常用庫當下的為準、被刪除的會重新寫入（S10）。要避免覆蓋需要在開啟編輯時記錄版本並在寫回時比對，V1 不做。
- **從其他機型插入時的圖層調整不在復原裡**：`toggleModuleAfterWorkareaChange`、`postPresetChange` 會檢查所有圖層且不產生歷史指令。新建立的圖層在復原時整個移除，既有圖層本來就符合目前機型，所以沒有需要復原的變更；常用庫編輯分頁的新文件沒有歷史。
- ~~**輸出前的文字轉路徑會掃到定義**~~（已修，2026-12-15）：`convertAllTextToPath`（`helpers/path/convertToPath.ts`）收集 `#svg_defs text`，原本是為了匯入 SVG 的 `<symbol>`，也會轉換 Symbol 定義裡的文字。開著字型替換時，會為畫布上看不到的定義文字跳出替換詢問（定義沒有實例、或實例都在隱藏圖層時也會），按取消會中止整個送出；有實例時同一段文字多問一次。改為排除 `symbol[data-symbol-def]` 內的文字；匯入 SVG 的文字照舊轉換（實例內的 `<use>` 仍指向匯入的 symbol）。匯入 SVG 的 `<use>` 在隱藏圖層時仍會被詢問，是 main 既有的行為，不在本功能範圍。`convertClipPath` 也掃 `#svg_defs`，但定義內的元素都被 `checkParent` 跳過，無害，不修改。
- **`updateImageDisplay` 的跳過判斷無效（既有問題，未修）**：`helpers/image/updateImageDisplay.ts` 以 `getAttributeNS(NS.XLINK, 'xlink:href')` 判斷顯示圖已是最新，永遠拿到 null，所以全 app 每次為圖片更新顏色都會重算顯示圖（例如變更圖層顏色、移動到其他圖層）。Symbol 以 `symbolDef/updateCopyColor.ts` 繞過，不改共用檔案。直接修正需要先盤點呼叫端：有些地方可能依賴每次重算，例如調整門檻值或切換全彩後要重產顯示圖。另開工作處理。
- **後續項目**：實例局部覆寫、保持連結的常用 symbol、巢狀 symbol、跟隨圖層的部件、基準點設定介面、編輯模式中顯示畫布參考內容。

## 11. 測試計畫

對應 4.1 節。

- **單元測試（Jest，加 `--runInBand`）**：
  - `symbolDef` 的轉換、套用、解除連結與各圖層重建，含跨圖層實例的部件同步（`syncInstanceParts`、`placeInstance`、`linkInstanceParts`）
  - 重新計算的繞道：移動、縮放、旋轉實例時，子物件不變
  - `removeUnusedDefs` 豁免；定義內 `<use>` 引用的匯入 SVG symbol 不被刪除
  - 6.1 節所有屬性的 sanitize 往返
  - 貼上與陣列語意：同一分頁、跨分頁（`symbolDef/clipboard.ts`：附帶 symbol 檔、加入缺少的定義、取消時貼為一般群組）、目標已有同 id 定義、複製後編輯再貼上、跨圖層實例的部件共用新 id 並補齊部件，含可變文字 offset
  - 編輯模式：進入後畫布只剩定義內容；取消後 DOM 與 undo 堆疊和進入前相同；套用後主堆疊只多一個指令，復原後回到進入前狀態
  - 編輯模式允許清單：被停用的快捷鍵與選單不動作；離開編輯模式後全部恢復
  - 圖層刪除（部分與清空）、改名、合併（串接同名定義圖層群組）、移到其他圖層的 hook
  - 內雕文件：轉換檢查回傳 `inner_engraving`、`canConvertToSymbol` 為 false、貼上的實例變成一般群組
  - 選取：暫時群組剛好是一個實例的全部部件時為 `symbol_instance`（`getSelectedInstanceParts`）
  - 解散的優先順序（外層跨圖層群組 → 實例解除連結 → 解除後的部件群組）；定義內容不帶跨圖層群組 id
  - Symbol 檔讀寫與三種匯入來源的判斷
  - 常用庫索引重建與變更通知
- **整合測試（手動）**：
  - 在 Beambox II 文件上驗證 S1–S7、S12–S14（桌面版與網頁版），含跨圖層實例
  - 兩個分頁（網頁版：兩個瀏覽器分頁）間複製貼上實例，含名稱與圖層衝突、取消詢問
  - 編輯模式中關閉分頁、關閉 app、網頁重新整理的離開確認，含「symbol 與檔案都有變更時分開詢問」
  - 編輯模式中修改圖層顏色後套用、復原、取消（S5）
  - 解除連結：Actions 按鈕、編輯選單、快捷鍵可用；物件面板解散按鈕與右鍵選單「解散群組」停用（和 `<use>` 相同）
  - 套用與進出編輯模式的效能數字（第 7 節）
  - 縮放加旋轉後的實例，輸出到 Swiftray 與路徑預覽
- **常用庫**：
  - 兩個已開分頁間驗證 S8–S11（抽屜更新）
  - 匯出後在第二台電腦匯入；匯入 zip 與解壓縮後的資料夾
  - 插入到有圖層名稱與 symbol 名稱衝突的畫布
  - 重置 Beam Studio 後常用庫仍在
- **跨畫布回歸測試**：S12 使用兩個畫布驗證同名及缺少圖層、重複插入、編輯套用、復原與重做。另以 Chrome 確認取消選取後外框可見。
  - 2026-12-16 已在 Chrome 網頁版驗證。畫布一的無填色路徑轉成元件後，從「此檔案」插入畫布二，取消選取後仍顯示 `#333333` 外框。復原與重做會一起移除及還原新增圖層和實例。再次插入共用畫布二圖層，編輯套用後切回畫布一仍看得到原實例。
- **回歸測試**：4.2 節表格，以及 recalculate、clipboard、圖層 helper、sanitize、shortcuts、undoManager、ActionsPanel、ObjectPanel 的既有 Jest 測試。
