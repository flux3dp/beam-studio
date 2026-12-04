# PRD: HEXA G 參數測試（測試人員獨立操作的參數量測流程）

| | |
|---|---|
| **Status** | 2026-12-04 M1 已實作（Beam Studio `f7628ca9f`、`becd9b6a2`、`d70f3e9e3`）：單元測試與型別檢查通過，**還沒在 App 裡開過、也沒上機**。M2～M4 未做 |
| **Author** | EstherFu |
| **Created** | 2026-12-03 |
| **Target product** | HEXA G（`fhx2galvo`），CO₂ 振鏡與 MOPA 振鏡；Beam Studio 桌面版 |
| **Owner area** | `packages/core/src/web/app/components/dialogs/ParameterTest/`（新增，FullWindowPanel）；機器選單；控制連線的 SP100 讀值；swiftray fcode 匯出（M3） |
| **Related code** | `packages/core/src/web/app/components/dialogs/ParameterTest/`（`index.tsx`、`Overview.tsx`、`RunCoupon.tsx`、`Judge.tsx`、`ParamSheet.tsx`、`store.ts`、`persistence.ts`、`machine.ts`、`runFlow.ts`、`generateCoupon.ts`、`utils/`）、`packages/core/src/web/app/widgets/FullWindowPanel/`、`packages/core/src/web/app/components/beambox/TopBar/useMenuData.ts`、`apps/app/src/node/menu-manager.ts`、`packages/core/src/web/app/actions/beambox/menuDeviceActions.tsx`、`packages/core/src/web/app/components/dialogs/MaterialTestGeneratorPanel/`、`packages/core/src/web/helpers/device-master.ts`、`packages/core/src/web/helpers/api/control.ts`、`packages/core/src/web/helpers/layer/layer-config-helper.ts`、`packages/core/public/js/lib/svgeditor/sanitize.js`、`packages/core/src/web/app/constants/galvo-dev-settings.ts` |
| **External repos** | `swiftray`（`dev/hx2-galvo-blend`）：`src/toolpath_exporter/toolpath-exporter-fcode.cpp`（`applyGalvoLayerParams`、`parseParam`）、`src/parser/my_qsvg_handler_qt6.cpp`、`src/layer.{h,cpp}` |
| **Companion PRD** | `docs/prd/hexa-ii-galvo/galvo-seam-kpass-walk.md`（接縫策略）、`docs/prd/hexa-ii-galvo/galvo-dot-jitter.md`（全幅抖動）、`docs/prd/hexa-ii-galvo/hexa-g-galvo-calibration.md`（畸變校正，本功能只檢查不校正） |
| **Mockup** | https://claude.ai/artifact/8E6aQY7Q52LCfsEvqzK9SP （五張畫面；不放進 repo） |
| **Playground** | `~/dev/hx2-galvo-tests/cam/`（`focus.py`、`sp100_scan.py`、`move_shot2.py`：對焦、多點量測、移動拍照的做法）、`~/dev/hx2-galvo-tests/fc/test140.py`（場鏡均勻性試片） |

---

## 1. Summary

在機器選單加一個「參數測試」面板（蓋在編輯器上的 FullWindowPanel），讓測試人員在沒有 AI 輔助、不需要判斷機器狀況的前提下，對一台機器的每個「振鏡頭 × 材料」依固定順序打試片、選出最好的格子，累積成一份完整的參數表（圖層參數、進階參數、前置檢查結果）。每張試片都走同一套五步流程，對焦、定位、高度核對與機器相機拍照由工具自動完成並記錄；異常一律停止並回報。

## 2. Background & current state

- HEXA G 的參數分三類：畸變（校正流程處理）、進階參數（開發設定面板 `constants/galvo-dev-settings.ts`，66 個欄位）、圖層參數。目前都由研發手動測，測試腳本在 repo 外（`~/dev/hx2-galvo-tests`）。
- 先前有一個獨立工具 `tools/hexa_g_qa/`（未納入版控）。負責人的評語：多出不需要的概念（批次、授權記錄）、流程不清楚、與機器的連線不夠自動。本功能不沿用它的程式，只沿用判讀規則（缺讀不補值、分段保留）。
- 2026-12-03 用不鏽鋼＋MOPA 手動走過一次，暴露出流程必須內建的檢查：
  - 平台不在對焦高度時，機器相機換算的位置偏了十幾 mm → 定位前一定要先對焦。
  - 改 MOPA 對焦距離後平台高度沒有改變（HAL 沒有把新值同步給主板）→ 工作開始後要核對實際高度。
  - 第一個 list 不出光 → 每張試片第一格是犧牲格。
  - 機器相機拍不鏽鋼全是反光 → 判讀照片另外由人用手機拍。
- 現有可用的能力：
  - 外框：`widgets/FullWindowPanel/`（`FullWindowPanel`、`Sider`、`Header`、`BackButton`），`dialogs/PrintAndCut/PrintAndCut.tsx` 是先例；以 `actions/dialog-controller.ts` 的 `addDialogComponent` 開啟。
  - 匯出綁在畫布上：`actions/beambox/export-funcs-swiftray.ts` 的 `fetchTaskCodeSwiftray` 從 `svgCanvas` 取 SVG，並在畫布上做文字轉外框、圖片解析度、圖層標註等前處理。獨立的 hash 頁面（`router.tsx`）沒有畫布，所以沒有採用獨立頁面（見待決定 8）。
  - 機器選單：應用程式內選單在 `TopBar/useMenuData.ts`，原生選單在 `apps/app/src/node/menu-manager.ts` 的 `buildDeviceMenu`，動作集中在 `actions/beambox/menuDeviceActions.tsx`（以 `IDeviceInfo` 為參數，例如 `GALVO_CO2_SETTINGS`）。
  - 機器操作：`device-master.ts` 有 `enterRawMode`、`rawHome`、`rawMove`、`rawAutoFocus`（`control.ts` 對 fcode v2 機型送 `M137P179Q1`）、`rawMeasureHeight`、`connectCamera`／`takeOnePicture`、`uploadToDirectory`、`goFromFile`、`getReport`、`getDeviceSetting`。
  - **沒有**的能力：raw mode 內讀 SP100 距離串流（`M136P305Q1`／`M136P309Q1` 後機器主動推送 `[SP100:n=3,x=…,y=…,z=…,d=1838,s=0,t=30]`）。Beam Studio 內搜尋不到對應程式，要新增。
  - 試片：材質測試產生器（`MaterialTestGeneratorPanel/index.tsx` 的 `generateBlocks`）每格一個圖層：`createLayer`、`writeDataLayer`、`svgCanvas.addSvgElementFromJson`，整批包在一個 `history.BatchCommand` 裡，`unapply()` 即可移除。打點的格子是 `data-shading="true"` 的圖片（`BLACK_PIXEL_PNG`）。
  - swiftray 的圖層是反向處理的（`toolpath-exporter-fcode.cpp` 以 `layers.crbegin()` 走訪），最後建立的圖層最先雕刻。這一點是讀程式得到的，沒有上機確認。
  - 振鏡頭打不到整個床面：檔案座標加上機器的 `toolhead_shift` 才是噴嘴座標（這台 CO₂ 是 (96.28, −12.66)、MOPA 是 (243, −1)），檔案座標又不能是負的。
  - 圖層屬性傳到 swiftray 的路徑有先例：`galvoTiling` 是 `layer-config-helper.ts` 的 `data-galvoTiling`，在 `sanitize.js` 白名單內，swiftray 於 `my_qsvg_handler_qt6.cpp` 讀入 `Layer`。
  - swiftray 每個圖層開始時在 `applyGalvoLayerParams()` 從整份工作的 `config_.galvo_params` 複製一份再套圖層的功率、頻率、脈寬；MOPA 圖層在同一處關閉起點補償、結尾略過、短段停留與 list 結尾等待。

## 3. Goals & non-goals

- 目標
  - 測試人員只做四件事：照檢查清單準備、把板子對齊相機畫面上的外框並選一個乾淨的格子、用手機拍一張照片、選格子判讀。
  - 其餘由工具完成並記錄：試片產生、對焦、定位、板面高度量測、上傳與執行、高度核對、機器相機拍照、選擇換算成參數值。
  - 每張試片記錄開始與結束時間、對焦距離（中心與四角）、工作時的平台高度與讀值。
  - 產出一份「機器 × 頭 × 材料」的參數表，可匯出成圖層參數預設與開發設定。
  - 涵蓋 CO₂ 與 MOPA，以及目前的完整參數（第 7.3 節的 12 項測試）。
- 不做
  - 畸變校正本身（只檢查，沒通過就交給校正流程）。
  - 自動判讀照片選格子（CO₂ 色階的相機量測除外，沿用既有做法時另議）。
  - 逐 tile 的高度補償、場鏡不均的補償。
  - 讓測試人員排除機器異常。
  - Web 版（需要本機檔案儲存與長時間的機器控制連線）。
  - 多台機器同時測試。

## 4. Scenarios

1. 測試人員從「選單 › 機器 › HX2 › 參數測試」開啟面板（畫布有內容時先詢問是否存檔，然後清空），新增「CO₂ 振鏡 × 密集板 3 mm」，照階段表由上往下做。每一項按「開始」，走五步，打完選格子，回到總覽。
2. 對焦後讀值沒回到目標：畫面顯示「對焦失敗」與目標、實際讀值，測試人員按「重試對焦」；仍失敗就按「停止並回報」。
3. 工作開始後工具讀到平台高度和模組焦距不符：工作中止，這張試片標記無效，畫面只剩「拍照並記錄」「通知負責人」。
4. 板子上預計的格位有舊的雕刻，或某一排對焦都不過：測試人員在床面照片上直接點選另一個格子（不必一格一格往下試）；也可以把格子標成「不使用」。沒有可用的格子時提示換板。
5. 測試人員看不出哪一格最好：按「分不出來」，該項標成待覆核，後面的測試照常進行。
6. 負責人決定解析度不測：在該項按「跳過並使用固定值」，填 500 DPI；參數表標成「跳過」。
7. 負責人打開記錄，看待覆核與無效的試片（照片、讀值、時間），改選或要求重打，最後匯出參數。
8. MOPA 的記錄：階段表沒有起點補償與結尾處理兩項，多一項「頻率 × 脈寬」。

## 5. Acceptance criteria

入口：連上 HEXA G → 頂部選單 › 機器 › 該機器 › 參數測試。

| # | 操作 | 預期結果 | 邊界情況 |
|---|---|---|---|
| A1 | 機型為 `fhx2galvo` 的機器選單 | 出現「參數測試」；其他機型沒有 | 原生選單與應用程式內選單一致 |
| A2 | 點「參數測試」 | 選取該機器並確認狀態 → 畫布有未存檔內容時先詢問 → 清空畫布、工作區切成該機型 → 開啟全視窗面板，標題帶機器名稱；「回到 Beam Studio」關閉面板 | 詢問時按取消：不開啟、畫布不動。機器連不上：不開啟（M1；離線看記錄留待後續） |
| A3 | 新增記錄 | 填振鏡頭、材料（名稱、厚度）、板子的寬高；工具讀機器的模組偏移，算出「板子左上角要放在床面座標 X、Y」並顯示在總覽與檢查清單 | 同頭同材料的記錄已存在：直接開啟既有的。讀不到模組偏移或對焦距離：顯示原因、不新增。（M1：頭的預設值固定是 CO₂，尚未讀機器上裝的模組） |
| A4 | 總覽 | 依階段列出該頭適用的測試與狀態（未開始／已選／待覆核／無效／跳過／未解鎖／尚未提供） | MOPA 不列 2-2、2-3；CO₂ 不列 1-2。還沒有試片的項目顯示「尚未提供」，不擋住後面的階段 |
| A5 | 某項按「開始」→ 第 1 步 | 檢查清單（上蓋已打開、板子放在左上角附近、光源與水冷、床面淨空）全部打勾才可繼續 | — |
| A6 | 第 2 步：確認位置 | 工具確認機器閒置與模組相符、讀模組偏移與對焦距離、歸零（龍門停在原點，不另外移開）、退出 raw mode，接著門蓋相機的床面正視圖約每秒更新一次（離開這一步就停止並切回雷射頭相機）。畫面上畫出：板子應在的外框（實線）、可用的格子（虛線藍框）、選定的格子（填滿藍色，內含試片的小框）、已用（灰）與不使用（斜線）的格子。測試人員邊看畫面邊對齊板子；點任何沒有試片的格子就改選那一格；板子左上角的床面座標 X、Y 可以直接改（外框跟著動）。「已對齊、格子乾淨，開始對焦與執行」「這一格不使用」「換了新板子」「停止並回報」 | 機器回報的是另一顆振鏡頭：停止。沒有門蓋相機的校正資料，或連續 3 張取不到畫面：顯示原因並停止更新，可按「重新連接相機」，或改用外框示意與床面座標，流程照常。按開始時機器回報上蓋還開著：留在這一步並提示關蓋 |
| A7 | 對焦後讀值與目標差超過 0.15 mm | 顯示「對焦失敗」、目標與實際讀值，提供「重試對焦」「換一個格子」「停止並回報」 | 重試不限次數；每次都記錄讀值。任何步驟的錯誤都以文字顯示原因（機器連線回傳的物件由 `utils/describeError.ts` 轉成文字，不會出現 [object Object]） |
| A8 | 第 3 步：對焦與量測（自動） | 歸零 → 在選定格位的中心對焦 → 讀四角距離 → 通過就直接產生試片並執行（不再另外問一次） | 對焦失敗：重試、換一個格子（回到第 2 步，機器維持 raw mode，下一次對焦不必再歸零）或停止。四角高低差超過上限：換一個格子、墊平後重新對焦、仍要繼續（會記錄）或停止。（試片跨區塊的檢查 M1 未做：試片 47.5 × 40 mm，小於兩種場鏡） |
| A9 | 第 4 步（自動） | 產生試片檔、上傳、開始；工作執行滿 8 秒後每秒讀平台 Z，連續兩次相同時與「對焦時的 Z −（模組對焦距離 − 183.6）」比較 | 差超過 0.2 mm：中止工作、標記無效並顯示應下降與實際下降的量。工作太短來不及比較：結束時再比一次 |
| A10 | 工作中機器回報錯誤、暫停、連線中斷 | 中止（不重試）、標記無效，畫面只有「拍照並記錄」「通知負責人」 | 中止指令本身失敗：顯示「請到機器前確認」 |
| A11 | 第 5 步 | 機器相機自動拍曝光 1500 與 300 各一張並存檔；要求上傳手機照片一張 | M1：沒有手機照片也能進判讀（判讀畫面顯示「沒有照片」）；手動調曝光重拍未做 |
| A12 | 判讀 | 點格子選「最好」（單選）與「可接受」（複選），勾不行的原因；顯示工具換算的值與範圍；可按「分不出來」 | 犧牲格不能選；可接受的格子不相連時分段保存，不合併成一個範圍 |
| A13 | 最好或可接受的格子在試片邊緣 | 提示哪個參數往哪個方向可能超出試片 | M1 只提示；一鍵加打延伸試片、參數上下限的判斷未接上 |
| A14 | 任一項按「跳過並使用固定值」 | 要求填值；狀態為「跳過」，後續測試以該值為固定值 | 可改回「測試」 |
| A15 | 參數表 | 每個參數列出值、可接受範圍、來源試片、狀態；點來源可看到照片、選擇、時間、對焦距離 | 未測的顯示「沿用」與參考起始值 |
| A16 | 匯出 | 「存成圖層參數預設」：點陣與線各存一個預設，可在圖層面板套用；「套用到開發設定」：把量到的 `galvo_` 參數寫進這台電腦的開發設定；整份記錄是一個可搬移的資料夾 | 同名的舊預設被取代。沒有可存的參數時顯示提示。（有待覆核或無效項目時的匯出前提示未做；開發設定改成直接套用，不另外產生檔案） |
| A17 | 關掉面板或 Beam Studio 後重開 | 記錄、照片、格位記帳都還在，可從中斷的那一項繼續；打完還沒判讀的試片在總覽顯示「判讀」 | 上一張試片停在執行中：應標記為無效（M1 未做，該試片會留著沒有結果） |
| A18 | 階段 2 的試片（逐圖層覆寫） | 一份工作裡每一格用不同的進階參數值；用路徑預覽或解碼 fcode 可看到每格的值不同 | 圖層沒有覆寫值時，輸出與改動前逐位元相同 |

## 6. Must not change

| 共用檔案／函式 | 呼叫者 — 必須維持的行為 |
|---|---|
| 編輯器畫布與文件（進入面板時 `svgEditor.clearScene()`、`changeWorkarea()`、`enable-galvo-mopa` 設為開） | 使用者的文件 — 進入前一定先經過未存檔詢問；取消就什麼都不動。產生試片時加到畫布的圖層在匯出後全部移除，不留在復原紀錄裡 |
| `actions/beambox/export-funcs.ts` 的 `getFcode()` | 所有匯出 — 只呼叫、不修改 |
| `TopBar/useMenuData.ts`、`apps/app/src/node/menu-manager.ts` | 所有機型的機器選單 — 既有項目的順序、顯示條件不變；新項目只在 `fhx2galvo` 出現 |
| `menuDeviceActions.tsx` | 既有動作不變；只新增 `PARAMETER_TEST` |
| `interfaces/ILang.ts`、`app/lang/*.ts` | 所有語系 — 只多一個鍵 `topbar.menu.parameter_test`（非中文語系暫填英文） |
| `helpers/api/control.ts`（新增 `rawReadSp100`、`getI2cSensorReport`、`rawIsQuiet`） | 既有 raw 指令（`rawAutoFocus`、`rawMove`、`rawMeasureHeight` 等）的呼叫者 — 行為與逾時不變。`device-master.ts` 沒有修改：面板經 `getControl()` 取得連線後以 `addTask` 排入這些函式 |
| `MaterialTestGeneratorPanel/`（`constants.ts`、`TextSetting.ts`） | 材質測試產生器對話框 — 沒有修改；本功能只引用它的黑色像素圖與標籤的功率／速度設定，畫格子的程式是自己的一份（`generateCoupon.ts`） |
| swiftray `Layer`、SVG 解析（新增 `data-galvoOverrides`） | 所有工作 — 沒有這個屬性的圖層行為不變。Beam Studio 的 `layer-config-helper.ts`、`sanitize.js` 沒有修改 |
| `stores/storageStore` 的 `galvo-dev-settings`（「套用到開發設定」會寫入） | 開發設定面板與所有 HEXA G 匯出 — 只在使用者按下按鈕時寫入量到的鍵，其他欄位不動 |
| `galvo-dev-settings.ts` | 開發設定面板 — 欄位、預設與送出不變；本功能只讀欄位定義與目前的值，匯入檔沿用面板既有的格式 |
| `helpers/api/control.ts` 的 `getDeviceSetting`／`setDeviceSetting`／`deleteDeviceSetting`（2026-12-04：raw mode 下改成直接拒絕，不送出） | 所有讀寫機器設定的地方 — raw mode 以外送出的指令與回傳不變（`control.spec.ts`）；raw mode 下原本會把 `config …` 送給運動控制器，現在丟出錯誤 |
| swiftray `applyGalvoLayerParams()`、`parseParam()` | 所有振鏡工作 — 圖層沒有覆寫值時輸出逐位元相同；MOPA 圖層關閉起點／結尾處理的行為不變（覆寫也不能打開） |
| swiftray SVG 解析（`my_qsvg_handler_qt6.cpp`） | 所有工作 — 不認得的新屬性被忽略時不影響舊檔 |

## 7. Design

### 7.1 入口與面板

- 機器選單新增一項（`fhx2galvo` 才有），動作是 `showParameterTest(device)`：選取機器、確認狀態、未存檔詢問、清空畫布、`changeWorkarea(device.model)`、開啟面板。所有記錄綁定這台機器。
- 外框是 FullWindowPanel，蓋在編輯器上（待決定 8）。原因：試片要走產品的匯出流程，而匯出綁在編輯器的畫布上。拆除時移除 `dialogs/ParameterTest/`、選單項目、`PARAMETER_TEST` 動作與語系鍵即可；`control.ts` 的兩個函式可留可拆。
- 面板四個畫面：總覽（左側記錄清單＋階段表）、打一張試片（五步）、判讀、參數表。畫面見 Mockup（Mockup 畫的是獨立頁面，內容相同）。
- 畫面用語：稱使用者為「你」或「測試人員」。文字直接寫在元件裡（內部工具，之後會拆除），只有選單項目進語系檔。

### 7.2 打一張試片的五步

| 步 | 誰做 | 內容 | 通過條件 | 不通過時 |
|---|---|---|---|---|
| 1 檢查清單 | 人 | 上蓋已打開、板子放在左上角附近、光源與水冷、床面淨空 | 全部打勾 | 不能繼續 |
| 2 確認位置 | 人＋工具 | 工具：確認閒置與模組 → 讀模組偏移與對焦距離 → 歸零（龍門停在原點）→ 門蓋相機畫面每秒更新。人：把板子對齊外框、點選乾淨的格子、關上蓋並開抽氣 | 按「已對齊、格子乾淨」；機器回報上蓋已關 | 改選格子／這一格不使用／換新板子／重新連接相機。沒有床面畫面時依座標放板子 |
| 3 對焦與量測 | 工具 | 歸零（從第 2 步回來時已在 raw mode 就不再歸零）→ 移到格位中心對焦 → 讀四角距離（離格位邊緣 5 mm，只量一次；選「仍要繼續」沿用同一組讀值）→ 通過後直接進第 4 步。距離感測器的串流只在讀值時開啟：對焦後的讀值、四角量測各自結束時關閉，並確認線上不再有讀值才算關掉（關閉指令曾在串流中回 `error:2`；最多重送 5 次，仍關不掉就停止）。第 4 步的高度核對讀的是工作中的 `get_i2c_sensor_report`（`z_pos`），不使用這個串流 | 對焦後讀值與目標差 ≤ 0.15 mm；四角高低差 ≤ 0.5 mm（CO₂）／0.3 mm（MOPA） | 對焦失敗：重試、換一個格子或停止。高低差超過：換一個格子或墊平，可選「仍要繼續」並記錄 |
| 4 執行 | 工具 | 上傳、開始、監看；開始後讀 Z 與距離核對高度；結束後等排煙 | 高度差 ≤ 0.2 mm；工作正常結束 | 中止、標記無效 |
| 5 拍照 | 工具＋人 | 機器相機曝光 1500、300 各一張（可手動調重拍）；人上傳手機照片一張 | 三張都有 | 可稍後補手機照片 |

- 移動的每一步都等到位才進行下一步：送出移動後等預估時間，查詢狀態為 Idle 且座標等於目標，再等 1 秒才量測或拍照（`sp100_scan.py` 的做法）。
- 多點量測在同一次 raw mode 內完成（進入一次、退出一次）。
- 機器操作集中在 `machine.ts` 的 `MachineApi` 介面（實作用 `device-master.ts` 既有的函式加上 `control.ts` 新增的兩個）；流程在 `runFlow.ts`，只認介面，所以單元測試以假的機器跑。
- 對焦：關串流 → `M137P179Q1` → 等 Z 連續 1 秒不變 → 開量測光與串流 → 讀 5 筆取中位數。
- 拍照：龍門移到讓目標落在相機視野中央（視野是龍門位置的 x −180～0、y 0～145 mm），設定魚眼參數與範圍後取 10 px/mm 的正視圖；換曝光後丟掉第一張。
- 工作時的 Z 讀的是 `play get get_i2c_sensor_report` 的 `z_pos`（工作執行中也讀得到）。
- 異常一律停止，不自動重試；例外只有對焦（由人決定重試）。

### 7.3 測試項目

| 編號 | 測試 | 適用 | 試片變動的東西 | 測試人員輸入 | 輸出 |
|---|---|---|---|---|---|
| 0-1 | 畸變檢查片 | CO₂、MOPA | 固定圖樣（刻度與四段標線） | 卡尺量四段長度 | 通過／需重新校正 |
| 0-2 | 場鏡均勻性 | CO₂、MOPA | 3 × 3 小色塊，各用場鏡不同位置打（`test140.py` 的做法） | 9 格是否一致、哪幾格不同 | 通過／回報工程 |
| 1-1 | 點陣：功率 × 打點時間 | CO₂、MOPA | 功率 6 階 × 打點時間 5 階 | 最好、可接受、原因 | 圖層：功率、打點時間 |
| 1-2 | 頻率 × 脈寬 | MOPA | 頻率 × 脈寬 | 同上 | 圖層：頻率、脈寬 |
| 1-3 | 線與填滿：功率 × 速度（可選：不擋住階段 2；但 2-1 沿用它的功率與速度，沒有它的結果時 2-1 不能開始） | CO₂、MOPA | 功率 × 速度 | 同上 | 圖層：功率、速度 |
| 1-4 | 解析度 | CO₂、MOPA | 3～4 種解析度 | 最好的一格 | 文件：解析度 |
| 2-1 | 關光延遲（拖尾） | CO₂、MOPA | 關光延遲由小到大 | 第一個沒有拖尾的格子 | `galvo_laser_off_delay`（必要時 `galvo_laser_on_delay`） |
| 2-2 | 起點補償 | CO₂ | 補打點數 × 停頓時間 | 每列第一個段首不淡的格子 | `galvo_start_comp`、`_idle`、`_gain`、`_max` |
| 2-3 | 結尾處理 | CO₂ | 結尾略過點數、短段停留倍數 | 段尾不深、無淡痕的格子 | `galvo_end_skip_dots`、`galvo_short_run_off_factor`、`galvo_list_end_wait` |
| 3-1 | 灰階階梯 | CO₂、MOPA | 0～100 % 共 11 階 | 第一個看得出的階、最後一個分得出的階 | `galvo_tone_curve`、`galvo_tone_min`、`galvo_tone_max`、`galvo_threshold` |
| 4-1 | 接縫候選比較 | CO₂、MOPA | 同一張圖跨 2 × 2 區塊，每個候選一份工作 | 最看不出接縫的一組；縫／重疊／色差 | `galvo_strategy`、`galvo_passes`、`galvo_pass_directions`、`galvo_vseam_blend`、`galvo_hseam_blend`、漫步與錯開、`galvo_dot_jitter`、區塊大小 |
| 5-1 | 驗收 | CO₂、MOPA | 一張實際圖片，整組參數 | 可以交付／不行＋原因 | 確認後的參數表 |

- 順序固定，前一階段完成（已選、待覆核或跳過）才解鎖下一階段；4-1 另需 0-1、0-2 通過。
- 每一項都可以「跳過並使用固定值」，不限制誰可以跳過。
- 起始值來自參考參數：CO₂ 取其他 CO₂ 機器的材料預設，MOPA 取 Promark MOPA 的材料預設，再依本機已知的修正調整範圍。
- 4-1 的起始參考（負責人 2026-12-03）：
  - CO₂＋木板：K4＋漫步，不開隨機分配與全幅抖動（這兩項當時還沒有，屬於沒測過）。
  - MOPA（黑紙、不鏽鋼）：K4＋漫步＋隨機分配（`galvo_vseam_blend` 2、`galvo_hseam_blend` 1）＋全幅抖動 0.05～0.07 mm＋色調曲線 linear。不鏽鋼的值只供參考，需重測。
  - 候選以起始參考為中心，每組只改一項。
- 每張試片共通：格子編號印在試片上（欄是字母、列是數字）；左上角另有一個 2 mm 的暖機方塊，不屬於任何格子、不判讀，用來吸收「工作的第一個 list 不出光」。它放在最後建立的圖層，依 swiftray 的走訪順序會最先雕刻（未上機確認）。方向由暖機方塊在左上角來辨認。
- 1-1 的試片（M1）：每格 6 mm、間隔 1.5 mm，6 欄 × 5 列共 47.5 × 40 mm；每格一個圖層，內容是 100% 的打點圖片。起始範圍暫定：CO₂ 功率 20～70 %、打點時間 40～120 µs；MOPA 功率 20～80 %、打點時間 20～200 µs（`constants.ts` 的 `DOT_GRID_AXES`）。

### 7.4 階段 2 的逐圖層覆寫

2026-12-04 已實作（swiftray `4a1e178`；Beam Studio 面板端同日），未匯出驗證。

- swiftray：圖層的 `data-galvoOverrides`（JSON 物件，鍵沿用工作參數的鍵）由 SVG 解析讀入 `Layer`（`my_qsvg_handler_qt6.cpp`、`layer.{h,cpp}` 的 `galvoOverrides()`）。`applyGalvoLayerParams()` 在複製 `config_.galvo_params` 之後、MOPA 的關閉規則之前呼叫 `applyGalvoLayerOverrides()`（新檔 `generators/galvo-layer-overrides.{h,cpp}`）。它只讀物件裡有的鍵，夾值方式和 `parseParam()` 相同；`parseParam()` 本身沒有改動。
- 可覆寫的鍵：`galvo_laser_on_delay`、`galvo_laser_off_delay`、`galvo_start_comp`、`galvo_start_comp_idle`／`_gain`（成對，不合就整組不套用）、`galvo_start_comp_max`、`galvo_end_skip_dots`、`galvo_end_skip_min_run`、`galvo_end_skip_visit`、`galvo_short_run_off_factor`、`galvo_list_end_wait`。其他鍵（跳躍延遲、接縫、分塊、色調等）不讀，記在 log。
- 沒有這個屬性的圖層不會呼叫覆寫函式，輸出與之前相同。
- Beam Studio：試片產生器（`generateCoupon.ts`）把每格 `galvo_` 開頭的值直接寫成該格圖層的 `data-galvoOverrides`。這個屬性只存在於試片畫在畫布上的那段時間，所以沒有加進 `layer-config-helper.ts`，也沒有加進 `sanitize.js` 白名單（不會存檔）。
- 2-1 用這個機制，而且是點陣（2026-12-04 改；原本規劃成線段、沿用 1-3）：每格是打點的方塊，橫軸關光延遲 50～400、縱軸開光延遲 −680～−100，沿用 1-1 選出的功率與打點時間（MOPA 另帶頻率、脈寬）。依據是 test63：關光延遲不夠時，每一列離開的那一側留下約 3 mm 拖尾，400 目視乾淨，開光延遲當時看不出影響。格子間距加大到 4 mm（一般是 1.5），讓拖尾不會蓋到隔壁格，所以每軸最多 6 格。1-3 因此不再被任何測試需要。2-2、2-3 見下方。
- 2-0 跳躍延遲（2026-12-04 已實作，未執行）：每顆點都付這段時間，改了之後起點補償表與短段關光倍數都要重量，所以排在 2-1～2-3 之前。它是整份工作的設定、只在工作開始時套用一次，不能逐圖層覆寫，所以試片的**每一列是一份工作**：縱軸跳躍延遲（最短）50、100、150、200 µs，橫軸關光延遲 50、100、200、400 µs（逐圖層覆寫），點陣方塊、間距 4 mm。對焦一次後各列依序匯出、上傳、執行，每份都核對平台高度；預估與實際時間是各份的總和。最長值不小於最短值（寫入時自動抬高）。MOPA 的 30 與 100 在 12/01 只量過一次工時相同，**不能當成沒有影響**（也可能是設定沒有生效），兩種頭都要測。
- 試片匯出用的工作設定（2026-12-04 改）：匯出時把這台電腦的開發設定整份暫時換成這張試片自己的一組，匯出後還原（`exportPresets.ts` 的 `couponDevSettings`）。由低到高：
  1. 匯出程式（swiftray）自己的預設：沒有被下面任何一層提到的鍵。
  2. 測試預設（`constants.ts` 的 `TEST_DEFAULTS`）：色階 linear、密度 0～1、起點補償關、長段結尾略過 0 顆、短段關光等待 0 倍。swiftray 對這幾項的預設是 CO₂、80 µs、密集板上量出來的結果，不適合當成其他材料的起點。list 結尾等待（2000 µs）不在測試範圍內，維持 swiftray 預設。
  3. 記錄沿用的開發設定（`TestRecord.devBase`）：新增記錄時勾選「沿用這台電腦的開發設定」才有，當下複製進記錄；之後改開發設定不影響這份記錄。沒有這個欄位的舊記錄仍讀當下的開發設定。
  4. 記錄已量到的 `galvo_*` 參數。密度上下限（3-1）只套用在驗收圖片（5-1）：其他試片的黑色一律打滿。
  5. 這份工作自己的值（2-0 每一列的跳躍延遲），再上面是各格的圖層覆寫。
- 圖層共用值：1-4 選出的解析度和它的打點時間是一組，1-2、2-x、3-1、5-1 都帶著這個解析度；還沒有 1-4 的結果時用偏好設定的雕刻解析度。
- 每張試片記下匯出時的設定（`Coupon.settings`）：全部生效的開發設定（這一版 Beam Studio 記載的 swiftray 預設＋實際送出的值）、實際送出的鍵、圖層共用值。判讀畫面的「這張試片使用的設定」可展開查看。
- 參數表列出完整參數：上半是各測試的產出（未測的顯示目前生效的值與來源），下半「不在測試範圍內」列出其餘圖層預設與目前拼接策略用得到的所有開發設定欄位，值是驗收圖片匯出時生效的值，來源標成測試結果／沿用開發設定／測試預設／匯出程式預設。「套用到開發設定」寫入的仍只有量到的值。
- 2-2 起點補償（CO₂，已實作未執行）：橫軸補償量 0、0.5、1、1.5、2 倍，縱軸欠量上限 300、400、480、600 µs。補償表本身是兩串數字、不能當成一軸，所以 swiftray 加了只給圖層用的 `galvo_start_comp_gain_scale`（`80ce015`）：把生效的補償表每一項乘上這個倍數。選出的倍數在套用到開發設定時換成「預設表 × 倍數」的補償表。
- 2-3 結尾處理（CO₂，已實作未執行）：橫軸長段結尾略過 0、1、2、3、4、6 顆，縱軸短段關光等待倍數 0、2.5、5、7.5。
- 2-2、2-3 的格子是「梳狀圖樣」：上段是整格長的段、中段是 1 mm 的段隔 1 mm、下段是 0.3 mm 的段隔 0.3 mm，每一段都從空檔開始、結束在空檔，看段首是否偏淡、段尾是否變深或留痕。圖樣是我設計的，還沒上機看過是否看得出差別。
- 3-1 灰階階梯（已實作未執行）：12 格，灰度 5～100 %（每格的灰度＝欄值＋列值）。判讀選兩格：第一個看得出顏色的格子 → 密度下限，最後一個還分得出比前一格深的格子 → 密度上限（`ladderToParameters`）。色階曲線需要逐階量深淺，這一版沒有量測方法，維持 linear。
- 5-1 驗收（已實作未執行）：測試人員選一張圖，縮放到 50 mm 內，用記錄裡全部的參數打；判讀只答「可以交付」或「不行＋原因」（不行會標成待覆核），不產生參數。
- 尚未提供：0-1 畸變（要量 80 mm 標線，超過一個格位，判讀是填卡尺數字）、0-2 場鏡均勻性（每一小塊要指定用場鏡的哪個位置打，畫布匯出做不到，之前是直接產生 fcode）、4-1 接縫（圖要跨區塊，一個候選就要 2 × 2 個格位，候選是整組設定而不是一個數值）。
- 振鏡雕刻延遲（mark delay）、轉角延遲（polygon delay）不測：兩者每個 list 開頭都會寫入，但作用在雕刻線段（mark）之後與線段之間；點陣的每顆點是「跳躍＋定點出光」，沒有雕刻線段。佐證是 MOPA 每顆點實測耗時 ≈ 打點時間＋關光延遲＋約 30～60 µs，沒有多出 100 µs。控制卡對定點出光是否完全不套用，沒有直接驗證過。線與二值化圖（1-3 那一類）才需要它們。
- 色階（階段 3）是效果優化，標成可選，不擋住階段 4、5。3-1 的產出是密度上下限。沒有 3-1 的結果時用 0／1／linear（見上方的測試預設）。原因是 swiftray 預設的曲線把全黑對到 0.935 的密度，試片的黑格會少打 6.5 % 的點。
- 工作時間：每張試片記錄匯出時的預估時間（`run.estimatedS`）與實際耗時（`run.actualS`，從監看到「執行中」到結束，每秒看一次）。兩者差超過 10 % 而且超過 30 秒時，判讀畫面的「換算結果與記錄」標示「預估時間不符」。
- 階段 4 不用覆寫：每個候選各出一份工作，由工具依序排在相鄰格位。

### 7.5 板面位置與格位

- 板子不能放在床面左上角：檔案座標不能是負的，而床面位置 = 檔案座標 + 模組偏移（`toolhead_shift`），所以振鏡頭打得到的範圍從偏移之後開始。新增記錄時算出預設的板子左上角：X = max(0, 偏移 X) + 10、Y = max(0, 偏移 Y) + 5（這台 CO₂ 是 (106.3, 5)、MOPA 是 (253, 5)），存在記錄的 `board.origin`。這只是預設值，不是極限：偏移 Y 是負的（CO₂ −12.66），振鏡實際打得到 Y < 0；Y 的下限其實由距離感測器決定（感測器在龍門線下方 2.5 mm、量測點在板內 10 mm，所以板子上緣最高到 Y = −7.5）。第 2 步可以直接改 X、Y，下限是 X ≥ 偏移 X − 5、Y ≥ max(偏移 Y − 5, −7.5)。
- 板面扣掉四周 5 mm 後切成 60 × 60 mm 的格位，由左到右、由上到下編號並記帳（已用、不使用）。預設選下一個空的格子，測試人員可以在第 2 步改選任何沒有試片的格子（包含標成不使用的）。試片放在格位正中央。
- 試片的數值可以調整（2026-12-04）：在第 1、2 步，兩軸的數值可以直接改（逗號或空白分開，每軸最多 7 個，自動由小到大排列），也可以點格子取消不打（明知太強或太弱的組合）。同一項測試的下一張試片從上一張的數值與取消的格子開始。取消的格子留在記錄裡（`cells[].skipped`），判讀畫面顯示「沒打」、不能選，換算範圍時視為不可接受。
- 雕刻順序由弱到強：每格的強度是它在兩軸上的名次總和（速度是越快越弱），最弱的先打、最強的最後，材料撐不住時可以在打到之前中止。暖機方塊用最弱一格的參數。做法是把圖層依「強到弱」建立（swiftray 最後建立的圖層最先雕刻，未上機確認）。
- 第 1 步的「板子未移動，跳過拍照」：這次開啟 App 期間，同一份記錄的同一片板子拍過床面畫面時出現；不要求「上蓋已打開」那一項，第 2 步直接顯示上次的畫面（不歸零、不開相機），可按「重新拍攝」。
- 判讀的照片：點任何照片可以放大（可縮放、拖曳）。機器照片預設只顯示試片範圍加 8 mm 邊界，可切換成完整照片；裁切位置來自記錄裡的試片位置（`coupon.area`）與照片位置（`photos.machine[].origin`、`dpmm`），舊記錄沒有這些欄位時顯示完整照片。雷射頭相機的正視圖只有平台在對焦高度時才準，MOPA 工作後平台低 17.6 mm，裁切可能偏移（未上機確認）。
- 每張試片佔一格；4-1 的大圖佔多格（未做）。
- 換板時按「換了新板子」填大小，記帳歸零，位置不變。
- 這取代「從照片找空白處」的判斷；人只確認框內是否乾淨。
- 測試人員怎麼把板子放到指定的床面座標，M1 沒有輔助（待決定 11）。

### 7.6 記錄與匯出

- 每台機器、每個「頭 × 材料」一個資料夾：`<文件>/Beam Studio/parameter-test/<機器 uuid>/<記錄 id>/`。內容：`record.json`、每張試片的 fcode（`<試片 id>.fc`）、機器相機照片（`<試片 id>-machine-<曝光>.jpg`）、手機照片（`<試片 id>-phone.<副檔名>`）。每格的參數、自動檢查讀值、選擇都在 `record.json` 裡。
- 匯出三種：圖層參數預設、開發設定檔、整份記錄資料夾。

## 8. Data contracts

```text
記錄檔 record.json（每個「機器 × 頭 × 材料」一份；型別在 ParameterTest/types.ts）
  version            1
  id                 'co2-20261204093000' | 'mopa-…'
  createdAt          ISO 8601
  machine            { uuid, name, model }
  head               'GALVO_CO2' | 'GALVO_MOPA'
  material           { name, thicknessMm }
  board              { index, widthMm, heightMm, origin: { x, y }（板子左上角，噴嘴座標 mm）,
                       slots: [{ n, state: 'free'|'used'|'skipped', couponId? }] }
  tests              { [testId]: { state: 'todo'|'chosen'|'review'|'invalid'|'skipped', fixedValues?, coupons: [couponId] } }
                     （「未解鎖」「尚未提供」不存，由 utils/status.ts 算出）
  coupons            { [couponId]: Coupon }
  parameters         { [key]: { value, ranges?: [[lo, hi], ...], source: couponId | 'fixed' } }
                     （每次變動後由 tests 與 coupons 重新算出）

Coupon               id = '<testId>-b<板子序號>s<格位>'
  testId, slot, colKey, rowKey, cells: [{ id: 'C3', values: { [key]: number } }]
  startedAt, finishedAt                         ISO 8601
  focus              { targetMm, centerMm, cornersMm: [左上, 右上, 左下, 右下], zAtFocus, attempts: [{ at, readingMm }] }
  run                { expectedDropMm, zAtWork?, readingAtWorkMm?, state: 'done'|'aborted', abortReason? }
  photos             { machine: [{ file, exposure }], phone: file | null }
  judgement          { best: cellId | null, acceptable: [cellId], reasons: [string], unsure: boolean, note? }

Beam Studio → swiftray（SVG 圖層屬性）
  data-galvoOverrides   JSON 物件；鍵為開發設定的鍵（限 7.4 的範圍），值為數字或布林
```

## 9. Rollout

| 階段 | 內容 | 目的 |
|---|---|---|
| M1 流程確認版 | 入口、面板、記錄與格位、五步流程（含 SP100 讀值、高度核對、拍照）、判讀、參數表；測試只有 1-1。**已實作，未在 App 與機器上執行** | 負責人確認流程 |
| M2 | CO₂ 其餘項目：0-1、0-2、1-3、1-4、3-1、4-1、5-1；跳過；匯出。**2026-12-04 已實作（未執行）**：1-3（線：功率 × 速度）、1-4（解析度 × 打點時間，沿用 1-1 選出的功率）、MOPA 的 1-2（頻率 × 脈寬）、跳過、存成圖層參數預設、重開後未完成的試片標記無效、新增記錄時預設機器上裝的頭。**未做**：0-1、0-2、3-1、4-1、5-1、開發設定檔匯出 | CO₂ 完整 |
| M3 | 逐圖層覆寫（swiftray＋Beam Studio），2-1～2-3。**2026-12-04 已實作（未匯出驗證）**：swiftray 的覆寫與回歸測試、2-1、把量到的進階參數套用到開發設定。**未做**：2-2、2-3 的試片 | 進階參數 |
| M4 交付版 | MOPA：1-2、適用規則、金屬材料的拍照規則；參考起始值 | 交給測試人員 |

MOPA 交付前要先解決或繞過的機器問題：場鏡內顏色不均（0-2 會擋下 4-1）、對焦距離設定不同步（第 4 步的高度核對會擋下）、第一個 list 不出光（犧牲格）。

## 10. Open decisions

1. 對焦與高度的門檻值（0.15、0.2、0.3、0.5 mm）是依 2026-12-03 的觀察暫定的，需要 CO₂ 上實測後調整。
2. ~~記錄存放位置~~ 2026-12-04（實作時定）：固定在 `<文件>/Beam Studio/parameter-test/`，不讓使用者選。
3. 3-1 色階在 CO₂ 上是否沿用「相機前後照自動量」（先前的 lut 做法），或一律由人選階。
4. 0-1 畸變檢查的容許誤差與圖樣（卡尺量測）。
5. 每個測試的格數與範圍、格位大小的預設值。
6. ~~階段 2、4 是否逐圖層覆寫~~ 2026-12-03：階段 2 覆寫、階段 4 每個候選一份工作。
7. ~~跳過測試是否限制~~ 2026-12-03：不限制。
8. ~~頁面外框~~ 2026-12-03：先定為獨立頁面；實作時發現匯出流程綁在編輯器畫布上，獨立頁面沒有畫布，同日改為 FullWindowPanel 蓋在編輯器上（負責人選定）。
9. ~~2-1 是否對 MOPA 開放~~ 2026-12-03：開放；2-2、2-3 只有 CO₂。
10. ~~照片~~ 2026-12-03：機器相機曝光 1500 與 300（可手動調）各一張＋手機一張。
11. 測試人員怎麼把板子放到指定的床面座標：用機器相機顯示十字讓人對齊板角，或做固定的定位治具。
12. 機器回報的振鏡頭名稱（`head_type`）在各版韌體的格式；確認後把「認不得就放行」改成明確比對。
13. 沒有手機照片時是否擋住判讀（金屬材料一定要）。
14. 試片格子的內容：目前是整格 100% 打點；是否加一段 50% 的區域。

## 11. Risks & follow-ups

- 長時間佔用機器的控制連線，和監控畫面、相機預覽、背景工作可能衝突；需要沿用既有的連線仲裁（見 background-tasks 的做法），並在面板開啟期間停用會動機器的背景功能。**M1 沒有處理。**
- 進入面板會清空畫布並切換工作區；雖然先經過未存檔詢問，仍是會動到使用者文件的操作。
- M1 還沒驗證、第一次執行最可能出問題的地方：試片匯出（圖層、標籤的位置與大小、暖機方塊是否最先打）；機器相機照片上的框位置；板子位置的換算（MOPA 的模組偏移套用方式只在 12/03 的一次測試中大致吻合，偏了約 3 mm）；產生試片時跳出的匯出進度視窗與面板的層級。
- 機器相機的定位只在對焦高度下準確；流程已固定「先對焦再拍」，但板子很厚或墊高時仍需確認。
- 測試人員可以跳過任何項目，難判讀的項目可能被跳掉；參數表以「跳過」明確標示，由負責人覆核。
- 逐圖層覆寫讓一份工作有多組進階參數，路徑預覽與時間預估要確認仍然正確。
- MOPA 在金屬上的判讀受光線與角度影響大，手機照片的拍法需要一份圖示說明。
- 記錄只存在本機，沒有備份；交付時要說明資料夾位置。

## 12. Test plan

2026-12-04（負責人）：這個面板是早期開發用的工具，M2～M4 在面板內新增的功能不另外寫單元測試，靠手動與上機驗證；M1 已有的 spec 保留。動到共用程式的部分（M3 的 swiftray 逐圖層覆寫、圖層屬性與 `sanitize.js`、選單、`control.ts`）要寫回歸測試，確保舊功能不變。

| 對應 | 測試 | 狀態 |
|---|---|---|
| A1 | `TopBar/useMenuData.spec.ts`（回歸）：只有 `fhx2galvo` 有「參數測試」，HEXA G 原有的項目都還在。原生選單（`menu-manager.ts`）沒有測試環境，未測 | 已有，通過 |
| A2 | 手動開面板確認清空畫布與未存檔詢問 | 未做 |
| A3、A4、A14、A15 | `store.spec.ts`（新增與重複、格位、判讀寫入參數、無效與重打、跳過與改回、照片與對焦記錄、從磁碟載入）、`utils/status.spec.ts`（適用規則、尚未提供、狀態） | 已有，通過 |
| A6、A7、A9、A10 | `runFlow.spec.ts`，機器以假的 `MachineApi` 取代：先檢查再移動、對焦門檻且不自動重試、四角量測與各頭上限、高度相符／不符中止／Z 還在動不判定／工作太短在結束時檢查／機器自行停止 | 已有，通過 |
| A6（讀值） | `helpers/api/control.spec.ts`：`rawReadSp100`（正常、失敗讀值、切斷或黏在一起的行、非 raw 模式）、`getI2cSensorReport`、`rawIsQuiet`（安靜、仍有串流、非 raw 模式） | 已有，通過 |
| A8、7.5 | `utils/slots.spec.ts`（切格位、編號、依序使用與跳過、板子位置）、`runFlow.spec.ts` 的試片位置換算 | 已有，通過；大圖佔多格未做 |
| A12、A13 | `utils/judgement.spec.ts`（單一範圍、不在同列同欄的格子不擴大範圍、分段、分不出來、邊緣）、`utils/coupon.spec.ts`（格子編號與版面） | 已有，通過 |
| A17 | 重開後停在執行中的試片標記無效 | 未做 |
| A16 | 匯出檔可被圖層預設與開發設定面板匯入（單元測試＋手動） | M2 |
| A18 | swiftray `tests/test_galvo_layer_overrides.h`（回歸）：空物件不改任何值、只改有給的鍵、每個可覆寫的鍵、夾值、起點表成對、工作層級的鍵被忽略並回報。離線建置執行（`~/dev/hx2-galvo-tests/sw/run_gtest_layer_overrides.cpp`），改到的四個原始檔以實際的編譯參數做過語法檢查 | 已有，通過 |
| A18（整體） | 實際匯出後解碼 fcode，確認每格的前置指令符合該格的值、MOPA 圖層覆寫起點補償仍為關閉、沒有覆寫的工作逐位元相同 | 未做（需要建置 swiftray） |
| `machine.ts`、`generateCoupon.ts`、畫面元件 | 直接操作機器與畫布，沒有單元測試；靠下面的手動與上機測試 | 未做 |
| 手動（App） | 開面板 → 新增記錄 → 產生 1-1 試片並在路徑預覽確認：30 格各自的功率與打點時間、標籤位置、暖機方塊最先打 | 未做 |
| 上機 | M1：CO₂＋密集板走完 1-1，故意製造對焦失敗、跳過格位、中途中止各一次；M4：MOPA＋黑紙走完全部項目 | 未做 |
