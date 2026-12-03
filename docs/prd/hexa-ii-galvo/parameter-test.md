# PRD: HEXA G 參數測試（測試人員獨立操作的參數量測流程）

| | |
|---|---|
| **Status** | 2026-12-03 草案，流程與畫面已和負責人確認，尚未實作 |
| **Author** | EstherFu |
| **Created** | 2026-12-03 |
| **Target product** | HEXA G（`fhx2galvo`），CO₂ 振鏡與 MOPA 振鏡；Beam Studio 桌面版 |
| **Owner area** | 新頁面 `packages/core/src/web/app/pages/ParameterTest/`（新增）；機器選單；材質測試產生器；swiftray fcode 匯出 |
| **Related code** | `packages/core/src/web/app/router.tsx`、`packages/core/src/web/app/components/beambox/TopBar/useMenuData.ts`、`apps/app/src/node/menu-manager.ts`、`packages/core/src/web/app/actions/beambox/menuDeviceActions.tsx`、`packages/core/src/web/app/components/dialogs/MaterialTestGeneratorPanel/`、`packages/core/src/web/helpers/device-master.ts`、`packages/core/src/web/helpers/api/control.ts`、`packages/core/src/web/helpers/layer/layer-config-helper.ts`、`packages/core/public/js/lib/svgeditor/sanitize.js`、`packages/core/src/web/app/constants/galvo-dev-settings.ts` |
| **External repos** | `swiftray`（`dev/hx2-galvo-blend`）：`src/toolpath_exporter/toolpath-exporter-fcode.cpp`（`applyGalvoLayerParams`、`parseParam`）、`src/parser/my_qsvg_handler_qt6.cpp`、`src/layer.{h,cpp}` |
| **Companion PRD** | `docs/prd/hexa-ii-galvo/galvo-seam-kpass-walk.md`（接縫策略）、`docs/prd/hexa-ii-galvo/galvo-dot-jitter.md`（全幅抖動）、`docs/prd/hexa-ii-galvo/hexa-g-galvo-calibration.md`（畸變校正，本功能只檢查不校正） |
| **Mockup** | https://claude.ai/artifact/8E6aQY7Q52LCfsEvqzK9SP （五張畫面；不放進 repo） |
| **Playground** | `~/dev/hx2-galvo-tests/cam/`（`focus.py`、`sp100_scan.py`、`move_shot2.py`：對焦、多點量測、移動拍照的做法）、`~/dev/hx2-galvo-tests/fc/test140.py`（場鏡均勻性試片） |

---

## 1. Summary

在機器選單加一個「參數測試」頁面，讓測試人員在沒有 AI 輔助、不需要判斷機器狀況的前提下，對一台機器的每個「振鏡頭 × 材料」依固定順序打試片、選出最好的格子，累積成一份完整的參數表（圖層參數、進階參數、前置檢查結果）。每張試片都走同一套五步流程，對焦、定位、高度核對與機器相機拍照由工具自動完成並記錄；異常一律停止並回報。

## 2. Background & current state

- HEXA G 的參數分三類：畸變（校正流程處理）、進階參數（開發設定面板 `constants/galvo-dev-settings.ts`，66 個欄位）、圖層參數。目前都由研發手動測，測試腳本在 repo 外（`~/dev/hx2-galvo-tests`）。
- 先前有一個獨立工具 `tools/hexa_g_qa/`（未納入版控）。負責人的評語：多出不需要的概念（批次、授權記錄）、流程不清楚、與機器的連線不夠自動。本功能不沿用它的程式，只沿用判讀規則（缺讀不補值、分段保留）。
- 2026-12-03 用不鏽鋼＋MOPA 手動走過一次，暴露出流程必須內建的檢查：
  - 平台不在對焦高度時，機器相機換算的位置偏了十幾 mm → 定位前一定要先對焦。
  - 改 MOPA 對焦距離後平台高度沒有改變（HAL 沒有把新值同步給主板）→ 工作開始後要核對實際高度。
  - 第一個 list 不出光 → 每張試片第一格是犧牲格。
  - 機器相機拍不鏽鋼全是反光 → 判讀照片另外由人用手機拍。
- 現有可用的能力：
  - 路由：`router.tsx` 以 hash 路由掛載頁面（`/studio/beambox`、`/studio/welcome`、`/initialize/connect/*`）。`pages/Welcome.tsx` 是「獨立頁面仍顯示分頁列」的先例（引用 `components/beambox/TopBar/tabs/Tabs`）。
  - 機器選單：應用程式內選單在 `TopBar/useMenuData.ts`，原生選單在 `apps/app/src/node/menu-manager.ts` 的 `buildDeviceMenu`，動作集中在 `actions/beambox/menuDeviceActions.tsx`（以 `IDeviceInfo` 為參數，例如 `GALVO_CO2_SETTINGS`）。
  - 機器操作：`device-master.ts` 有 `enterRawMode`、`rawHome`、`rawMove`、`rawAutoFocus`（`control.ts` 對 fcode v2 機型送 `M137P179Q1`）、`rawMeasureHeight`、`connectCamera`／`takeOnePicture`、`uploadToDirectory`、`goFromFile`、`getReport`、`getDeviceSetting`。
  - **沒有**的能力：raw mode 內讀 SP100 距離串流（`M136P305Q1`／`M136P309Q1` 後機器主動推送 `[SP100:n=3,x=…,y=…,z=…,d=1838,s=0,t=30]`）。Beam Studio 內搜尋不到對應程式，要新增。
  - 試片：材質測試產生器（`MaterialTestGeneratorPanel/`）依參數組合產生方格，每個組合一個圖層（`generateSvgInfo.ts`），已支援 HEXA G 的打點時間軸（`TableSetting.ts` 的 `galvoTableParams`）。
  - 圖層屬性傳到 swiftray 的路徑有先例：`galvoTiling` 是 `layer-config-helper.ts` 的 `data-galvoTiling`，在 `sanitize.js` 白名單內，swiftray 於 `my_qsvg_handler_qt6.cpp` 讀入 `Layer`。
  - swiftray 每個圖層開始時在 `applyGalvoLayerParams()` 從整份工作的 `config_.galvo_params` 複製一份再套圖層的功率、頻率、脈寬；MOPA 圖層在同一處關閉起點補償、結尾略過、短段停留與 list 結尾等待。

## 3. Goals & non-goals

- 目標
  - 測試人員只做四件事：照檢查清單準備、回答「框裡乾淨嗎」、用手機拍一張照片、選格子。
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

1. 測試人員從「選單 › 機器 › HX2 › 參數測試」開啟頁面，新增「CO₂ 振鏡 × 密集板 3 mm」，照階段表由上往下做。每一項按「開始」，走五步，打完選格子，回到總覽。
2. 對焦後讀值沒回到目標：畫面顯示「對焦失敗」與目標、實際讀值，測試人員按「重試對焦」；仍失敗就按「停止並回報」。
3. 工作開始後工具讀到平台高度和模組焦距不符：工作中止，這張試片標記無效，畫面只剩「拍照並記錄」「通知負責人」。
4. 板子上預計的格位有舊的雕刻：測試人員按「跳過這一格」，工具換下一格；格位用完時提示換板。
5. 測試人員看不出哪一格最好：按「分不出來」，該項標成待覆核，後面的測試照常進行。
6. 負責人決定解析度不測：在該項按「跳過並使用固定值」，填 500 DPI；參數表標成「跳過」。
7. 負責人打開記錄，看待覆核與無效的試片（照片、讀值、時間），改選或要求重打，最後匯出參數。
8. MOPA 的記錄：階段表沒有起點補償與結尾處理兩項，多一項「頻率 × 脈寬」。

## 5. Acceptance criteria

入口：連上 HEXA G → 頂部選單 › 機器 › 該機器 › 參數測試。

| # | 操作 | 預期結果 | 邊界情況 |
|---|---|---|---|
| A1 | 機型為 `fhx2galvo` 的機器選單 | 出現「參數測試」；其他機型沒有 | 原生選單與應用程式內選單一致 |
| A2 | 點「參數測試」 | 目前分頁切到獨立頁面 `#/studio/parameter-test`，分頁列仍在；頁面標題帶機器名稱 | 機器離線：頁面可開、可看記錄，所有會動機器的按鈕停用並說明原因 |
| A3 | 新增記錄 | 只填振鏡頭與材料（名稱、厚度）；頭的預設值是機器目前裝的模組 | 同名記錄已存在：提示並開啟既有的 |
| A4 | 總覽 | 依階段列出該頭適用的測試與狀態（未開始／已選／待覆核／無效／跳過／未解鎖） | MOPA 不列 2-2、2-3；CO₂ 不列 1-2 |
| A5 | 某項按「開始」→ 第 1 步 | 檢查清單全部打勾才可繼續 | — |
| A6 | 第 2 步（自動） | 依序：確認機器閒置與模組相符 → 在格位中心對焦 → 讀中心與四角距離 → 拍機器相機照片。每一步顯示結果 | 讀到的模組和記錄不符：停止 |
| A7 | 對焦後讀值與目標差超過 0.15 mm | 顯示「對焦失敗」、目標與實際讀值，提供「重試對焦」「停止並回報」 | 重試不限次數；每次都記錄讀值 |
| A8 | 第 3 步 | 相機預覽上框出這張試片的位置與格位編號；「框裡是乾淨的，上傳並開始」「跳過這一格」「換了新板子」 | 試片超出板子或跨區塊：不能開始，顯示原因 |
| A9 | 第 4 步（自動） | 上傳、開始；工作開始後讀平台 Z 與距離，與「對焦 Z −（模組焦距 − 噴嘴焦距）」比較 | 差超過 0.2 mm：中止工作、標記無效 |
| A10 | 工作中機器回報錯誤、暫停、連線中斷 | 中止（不重試）、標記無效，畫面只有「拍照並記錄」「通知負責人」 | 中止指令本身失敗：顯示「請到機器前確認」 |
| A11 | 第 5 步 | 機器相機自動拍曝光 1500 與 300 各一張，可手動調曝光重拍；要求上傳手機照片一張 | 沒有手機照片不能送出判讀（可按「稍後補」，狀態為待補照片） |
| A12 | 判讀 | 點格子選「最好」（單選）與「可接受」（複選），勾不行的原因；顯示工具換算的值與範圍；可按「分不出來」 | 犧牲格不能選；可接受的格子不相連時分段保存，不合併成一個範圍 |
| A13 | 最好或可接受的格子在試片邊緣 | 提示並可一鍵加打「往外延伸」的試片 | 已達參數上下限：不提示 |
| A14 | 任一項按「跳過並使用固定值」 | 要求填值；狀態為「跳過」，後續測試以該值為固定值 | 可改回「測試」 |
| A15 | 參數表 | 每個參數列出值、可接受範圍、來源試片、狀態；點來源可看到照片、選擇、時間、對焦距離 | 未測的顯示「沿用」與參考起始值 |
| A16 | 匯出 | 圖層參數預設可在 Beam Studio 圖層面板套用；開發設定檔可在開發設定面板匯入；整份記錄是一個可搬移的資料夾 | 有待覆核或無效的項目時，匯出前提示 |
| A17 | 關掉頁面或 Beam Studio 後重開 | 記錄、照片、格位記帳都還在，可從中斷的那一項繼續 | 上一張試片停在執行中：標記為無效 |
| A18 | 階段 2 的試片（逐圖層覆寫） | 一份工作裡每一格用不同的進階參數值；用路徑預覽或解碼 fcode 可看到每格的值不同 | 圖層沒有覆寫值時，輸出與改動前逐位元相同 |

## 6. Must not change

| 共用檔案／函式 | 呼叫者 — 必須維持的行為 |
|---|---|
| `router.tsx` | 既有路由 — 路徑與行為不變；只多一條 `/studio/parameter-test` |
| `TopBar/useMenuData.ts`、`apps/app/src/node/menu-manager.ts` | 所有機型的機器選單 — 既有項目的順序、顯示條件不變；新項目只在 `fhx2galvo` 出現 |
| `menuDeviceActions.tsx` | 既有動作不變；只新增一個動作 |
| `device-master.ts`／`control.ts`（新增 SP100 讀值與多點量測） | 既有 raw 指令（`rawAutoFocus`、`rawMove`、`rawMeasureHeight` 等）的呼叫者 — 行為與逾時不變 |
| `MaterialTestGeneratorPanel/`（`generateSvgInfo.ts`、`TableSetting.ts`） | 材質測試產生器對話框 — 所有機型產生的內容不變；本功能呼叫它的產生函式，新增的選項（編號、方向記號、犧牲格、進階參數軸）預設關閉 |
| `layer-config-helper.ts`、`sanitize.js`（新增圖層屬性） | 所有讀寫圖層設定的地方 — 既有屬性不變；新屬性未設定時不寫入 SVG |
| `galvo-dev-settings.ts` | 開發設定面板 — 欄位、預設與送出不變；本功能只讀欄位定義與目前的值，匯入檔沿用面板既有的格式 |
| swiftray `applyGalvoLayerParams()`、`parseParam()` | 所有振鏡工作 — 圖層沒有覆寫值時輸出逐位元相同；MOPA 圖層關閉起點／結尾處理的行為不變（覆寫也不能打開） |
| swiftray SVG 解析（`my_qsvg_handler_qt6.cpp`） | 所有工作 — 不認得的新屬性被忽略時不影響舊檔 |

## 7. Design

### 7.1 入口與頁面

- 機器選單新增一項（`fhx2galvo` 才有），動作是把目前分頁導向 `#/studio/parameter-test?uuid=<uuid>`。所有記錄綁定這台機器。
- 獨立頁面、保留分頁列（比照 `pages/Welcome.tsx`）。不放在編輯器內，之後要拆除時只需移除路由、選單項目與 `pages/ParameterTest/`。
- 頁面三個狀態：總覽（記錄清單＋階段表）、打一張試片（五步）、判讀；另有參數表。畫面見 Mockup。
- 畫面用語：稱使用者為「你」或「測試人員」。

### 7.2 打一張試片的五步

| 步 | 誰做 | 內容 | 通過條件 | 不通過時 |
|---|---|---|---|---|
| 1 檢查清單 | 人 | 板子靠左上角、光源與水冷、抽氣、蓋子 | 全部打勾 | 不能繼續 |
| 2 對焦與定位 | 工具 | 確認閒置與模組 → 歸零（距上次操作久或座標為 0,0 時）→ 移到格位中心對焦 → 讀中心與四角距離 → 移到拍照位置拍照 | 對焦後讀值與目標差 ≤ 0.15 mm；四角高低差 ≤ 0.5 mm（CO₂）／0.3 mm（MOPA） | 對焦失敗：重試或停止。高低差超過：提示換位置或墊平，可選「仍要繼續」並記錄 |
| 3 確認位置 | 人 | 看預覽上的框，回答是否乾淨 | 按「乾淨」 | 跳過這一格／換新板子 |
| 4 執行 | 工具 | 上傳、開始、監看；開始後讀 Z 與距離核對高度；結束後等排煙 | 高度差 ≤ 0.2 mm；工作正常結束 | 中止、標記無效 |
| 5 拍照 | 工具＋人 | 機器相機曝光 1500、300 各一張（可手動調重拍）；人上傳手機照片一張 | 三張都有 | 可稍後補手機照片 |

- 移動的每一步都等到位才進行下一步：送出移動後等預估時間，查詢狀態為 Idle 且座標等於目標，再等 1 秒才量測或拍照（`sp100_scan.py` 的做法）。
- 多點量測在同一次 raw mode 內完成（進入一次、退出一次）。
- 所有機器操作用 `device-master.ts` 既有的函式；新增「讀 SP100 串流」與「多點量測」兩個函式。
- 異常一律停止，不自動重試；例外只有對焦（由人決定重試）。

### 7.3 測試項目

| 編號 | 測試 | 適用 | 試片變動的東西 | 測試人員輸入 | 輸出 |
|---|---|---|---|---|---|
| 0-1 | 畸變檢查片 | CO₂、MOPA | 固定圖樣（刻度與四段標線） | 卡尺量四段長度 | 通過／需重新校正 |
| 0-2 | 場鏡均勻性 | CO₂、MOPA | 3 × 3 小色塊，各用場鏡不同位置打（`test140.py` 的做法） | 9 格是否一致、哪幾格不同 | 通過／回報工程 |
| 1-1 | 點陣：功率 × 打點時間 | CO₂、MOPA | 功率 6 階 × 打點時間 5 階 | 最好、可接受、原因 | 圖層：功率、打點時間 |
| 1-2 | 頻率 × 脈寬 | MOPA | 頻率 × 脈寬 | 同上 | 圖層：頻率、脈寬 |
| 1-3 | 線與填滿：功率 × 速度 | CO₂、MOPA | 功率 × 速度 | 同上 | 圖層：功率、速度 |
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
- 每張試片共通：格子編號與方向記號印在試片上；第一格是犧牲格。

### 7.4 階段 2 的逐圖層覆寫

- 圖層新增一個屬性（暫名 `data-galvoOverrides`，JSON 物件，鍵沿用開發設定的鍵），加入 `layer-config-helper.ts` 與 `sanitize.js` 白名單。只有本功能的試片產生器會寫入，圖層面板不顯示。
- swiftray：SVG 解析讀入 `Layer`；`applyGalvoLayerParams()` 在複製 `config_.galvo_params` 之後、套用 MOPA 的關閉規則之前，套用圖層的覆寫值。解析沿用 `parseParam()` 處理同一批鍵的程式（抽成共用函式）。
- 可覆寫的範圍限於 `GalvoParams` 內的欄位（關光／開光延遲、起點補償、結尾略過、短段停留、list 結尾等待）。跳躍延遲只在工作開始時套用一次，不能逐圖層；接縫與分塊相關的設定不在範圍內。
- 階段 4 不用覆寫：每個候選各出一份工作，由工具依序排在相鄰格位。

### 7.5 板面格位

- 板子靠左上角放。新板子登記長寬後，工具把板面切成固定大小的格位，依序使用並記帳（已用、跳過）。
- 每張試片佔一格；4-1 的大圖佔多格。
- 換板時按「換了新板子」，記帳歸零。
- 這取代「從照片找空白處」的判斷；人只確認框內是否乾淨。

### 7.6 記錄與匯出

- 每台機器、每個「頭 × 材料」一個資料夾，存在電腦上（位置見待決定 2）。內容：記錄檔（JSON）、每張試片的 fcode 與參數對照表、自動檢查讀值、照片、選擇。
- 匯出三種：圖層參數預設、開發設定檔、整份記錄資料夾。

## 8. Data contracts

```text
記錄檔 record.json（每個「機器 × 頭 × 材料」一份）
  version            1
  machine            { uuid, name, model }
  head               'GALVO_CO2' | 'GALVO_MOPA'
  material           { name, thicknessMm }
  board              { index, widthMm, heightMm, slots: [{ n, state: 'used'|'skipped'|'free', couponId? }] }
  tests              { [testId]: { state: 'todo'|'chosen'|'review'|'invalid'|'skipped'|'locked', fixedValue?, coupons: [couponId] } }
  coupons            { [couponId]: Coupon }
  parameters         { [key]: { value, range?: [[lo, hi], ...], source: couponId | 'reference' | 'fixed' } }

Coupon
  testId, slot, fcodeFile, cells: [{ id: 'C3', values: { [key]: number }, sacrificial? }]
  startedAt, finishedAt                         ISO 8601
  focus              { targetMm, centerMm, cornersMm: [4], zAtFocus, attempts: [{ at, readingMm }] }
  run                { zAtWork, readingAtWorkMm, expectedDropMm, state: 'done'|'aborted', abortReason? }
  photos             { machine: [{ file, exposure }], phone: file | null }
  judgement          { best: cellId | null, acceptable: [cellId], reasons: [string], unsure: boolean, note? }

Beam Studio → swiftray（SVG 圖層屬性）
  data-galvoOverrides   JSON 物件；鍵為開發設定的鍵（限 7.4 的範圍），值為數字或布林
```

## 9. Rollout

| 階段 | 內容 | 目的 |
|---|---|---|
| M1 流程確認版 | 入口、頁面、記錄與格位、五步流程（含 SP100 讀值、高度核對、拍照）、判讀、參數表；測試只有 CO₂ 的 1-1 | 負責人確認流程 |
| M2 | CO₂ 其餘項目：0-1、0-2、1-3、1-4、3-1、4-1、5-1；跳過；匯出 | CO₂ 完整 |
| M3 | 逐圖層覆寫（swiftray＋Beam Studio），2-1～2-3 | 進階參數 |
| M4 交付版 | MOPA：1-2、適用規則、金屬材料的拍照規則；參考起始值 | 交給測試人員 |

MOPA 交付前要先解決或繞過的機器問題：場鏡內顏色不均（0-2 會擋下 4-1）、對焦距離設定不同步（第 4 步的高度核對會擋下）、第一個 list 不出光（犧牲格）。

## 10. Open decisions

1. 對焦與高度的門檻值（0.15、0.2、0.3、0.5 mm）是依 2026-12-03 的觀察暫定的，需要 CO₂ 上實測後調整。
2. 記錄存放位置：使用者文件夾下的固定資料夾，或讓使用者選。
3. 3-1 色階在 CO₂ 上是否沿用「相機前後照自動量」（先前的 lut 做法），或一律由人選階。
4. 0-1 畸變檢查的容許誤差與圖樣（卡尺量測）。
5. 每個測試的格數與範圍、格位大小的預設值。
6. ~~階段 2、4 是否逐圖層覆寫~~ 2026-12-03：階段 2 覆寫、階段 4 每個候選一份工作。
7. ~~跳過測試是否限制~~ 2026-12-03：不限制。
8. ~~頁面外框~~ 2026-12-03：獨立頁面並保留分頁列，方便之後拆除。
9. ~~2-1 是否對 MOPA 開放~~ 2026-12-03：開放；2-2、2-3 只有 CO₂。
10. ~~照片~~ 2026-12-03：機器相機曝光 1500 與 300（可手動調）各一張＋手機一張。

## 11. Risks & follow-ups

- 長時間佔用機器的控制連線，和監控畫面、相機預覽、背景工作可能衝突；需要沿用既有的連線仲裁（見 background-tasks 的做法），並在頁面開啟期間停用會動機器的背景功能。
- 機器相機的定位只在對焦高度下準確；流程已固定「先對焦再拍」，但板子很厚或墊高時仍需確認。
- 測試人員可以跳過任何項目，難判讀的項目可能被跳掉；參數表以「跳過」明確標示，由負責人覆核。
- 逐圖層覆寫讓一份工作有多組進階參數，路徑預覽與時間預估要確認仍然正確。
- MOPA 在金屬上的判讀受光線與角度影響大，手機照片的拍法需要一份圖示說明。
- 記錄只存在本機，沒有備份；交付時要說明資料夾位置。

## 12. Test plan

| 對應 | 測試 |
|---|---|
| A1、A2 | 選單 spec（`fhx2galvo` 才有；其他機型的選單快照不變）；手動開頁面確認分頁列 |
| A3、A4、A14、A15、A17 | 記錄 store 的單元測試：新增、狀態轉換、解鎖規則、跳過與改回、適用規則（CO₂／MOPA）、重開後還原 |
| A6、A7、A9、A10 | 流程狀態機的單元測試，機器操作以假的 device-master 取代：對焦成功／失敗重試、高度不符中止、錯誤與斷線中止、模組不符停止 |
| A8、7.5 | 格位記帳的單元測試：依序使用、跳過、換板、大圖佔多格、超出板子 |
| A12、A13 | 判讀換算的單元測試：單一範圍、分段範圍、邊緣延伸、犧牲格、分不出來 |
| A16 | 匯出檔可被圖層預設與開發設定面板匯入（單元測試＋手動） |
| A18 | swiftray：沒有覆寫時輸出逐位元相同；有覆寫時解碼 fcode，每個圖層的前置指令與點列符合該格的值；MOPA 圖層覆寫起點補償仍為關閉 |
| 上機 | M1：CO₂＋密集板走完 1-1，故意製造對焦失敗、跳過格位、中途中止各一次；M4：MOPA＋黑紙走完全部項目 |
