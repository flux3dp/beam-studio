# PRD：Promark UV 與內雕 Phase 2

| | |
|---|---|
| **Status** | Beam Studio 已於 2026-11-02 合併 Phase 2（#1041）。2026-10-22 的實作與驗收紀錄如下。P2-2 3D 多選已實作（框選除外，手勢待定）；P2-3 照片轉 3D 的 Beam Studio、Swiftray、flux-id 已實作（flux-id 只做了靜態檢查，§11）；P2-4 填充水平面已實作；P2-5、P2-7 已完成。以上都待上機確認 |
| **Author** | EstherFu（整理：Claude） |
| **Created** | 2026-10-19 |
| **Target product** | Beam Studio 桌面版（Promark `fpm1` UV） |
| **Owner area** | 內雕 3D 畫布；Swiftray 內雕切片 |
| **Related code** | 多選：`svgedit/selection/SelectionManager.ts`、`app/stores/stlStore.ts`、`components/beambox/InnerEngraving/`、`RightPanel/DimensionPanel/DimensionPanelStl.tsx`、`RightPanel/ActionsPanelStl.tsx`；照片轉 3D：`app/svgedit/stl/{photoPointCloudGenerator,photoPointCloud,pointCloud}.ts`、`RightPanel/OptionsBlocks/ThreeDOptions.tsx`、`helpers/api/ai-image-process.ts`、`helpers/image-edit.ts`；圖層參數：`helpers/layer/layer-config-helper.ts`、`RightPanel/ConfigPanel/getInnerEngravingBlocks.ts`、`app/constants/presets.ts`；匯出：`helpers/api/svg-laser-parser.ts` |
| **Companion PRD** | [`phase1.md`](phase1.md)（Phase 1，已實作）；[`../promark-lens-profiles.md`](../promark-lens-profiles.md)（多組場鏡參數，原 P2-1，獨立開發） |
| **External repos** | Swiftray（Phase 1 branch `codex/promark-3d-inner-carving-pr`）：Z 分桶、端面填充、點間距過濾。flux-id：照片轉 3D API。Replicate：去背、Depth Anything V3 Mono |
| **Playground** | `/Users/software/dev/tools_cp/replicate-3d-compare`（照片轉 3D 參數測試頁，`index.html` + `NOTES.md`） |

（以下路徑除非以 `packages/`、`Swiftray`、`flux-id`、`replicate-3d-compare` 開頭，否則都相對於 `packages/core/src/web/`。行號以 Phase 1 branch `promark-3d-inner-carving` 的 `6a0198f56` 與 Swiftray `c7c8f90` 為準。）

---

## 1. Summary

Phase 2 有七個新項目，加上 Phase 1 延續下來的三項。原本的 P2-1 多組場鏡參數適用所有 Promark 雷射源，移到獨立的 [`promark-lens-profiles.md`](../promark-lens-profiles.md)，編號保留不重排：

| # | 項目 | 涉及 | 來源 |
|---|---|---|---|
| ~~P2-1~~ | ~~同一台機器保存多組場鏡參數~~ → 移到 [`promark-lens-profiles.md`](../promark-lens-profiles.md)（2026-10-19） | — | 新增（併入原 P2-6「UV 70mm 場域大小」） |
| P2-2 | **3D 多選** | Beam Studio | 原 P2-1 |
| P2-3 | **2D 照片轉 3D 點雲**（可選去背 + Depth Anything V3 Mono，扣點 0.06）。Beam Studio、Swiftray、flux-id 已實作（2026-10-22） | Beam Studio、flux-id、Swiftray | 原 P2-2 |
| P2-4 | 輪廓打線「**填充水平面**」，已實作（2026-10-22） | Beam Studio、Swiftray | 原 P2-7 |
| P2-5 | ~~三個頻率超出規格的預設參數重測~~ 已完成（2026-10-22）：維持 40kHz；PLA 加每行停留 | Beam Studio | 原 P2-8 |
| P2-6 | 打散掃描順序效果測試 | 測試 | 原 P2-4 的一部分 |
| P2-7 | ~~`machine_z_bucket` 調整~~ 已完成：預設 0.01mm（Phase 1，`af385ca`）；打線切片不分桶（2026-10-22，Swiftray `2b8a787`） | Beam Studio、Swiftray | 新增 |
| P2-8 | 點雲檔案直接匯入（PLY / GLB / BSPC） | Beam Studio | 原 P2-3 |
| P2-9 | 3D 材質測試、每行停留轉正式功能（每行停留與打散掃描順序已開放給 UV 一般使用者，2026-10-22） | Beam Studio | 原 P2-4 其餘 |
| P2-10 | 球體 / 圓柱材料轉正式功能（**不在 Phase 2 release**） | Beam Studio | 原 P2-5 |
| P2-11 | ~~UV 70mm 場域 70 / 75 的差異~~ 2026-11-03：移除 70 → 75 的改寫，UV 70mm 直接送 70 | Beam Studio | 原 P2-6；2026-10-20 從多組場鏡 PRD 移回 |

P2-8～P2-10 除了已開放的每行停留，維持 Phase 1 的狀態（uvDev 擋著），等上機結果再排。P2-10 已確認不在 Phase 2 release（2026-10-19）：相關程式與文件保持原樣、不刪除，等之後有時間上機測試實際效果再決定。

---

## 2. Background & current state

### 2.1 Phase 1 留下的 dev 功能

- 照片轉點雲：`ThreeDOptions.tsx:23-53` 的「Generate Test Point Cloud」，只在 `isUvDev()` 對照片平面顯示。`generatePhotoPointCloud` 以灰階當深度（`z = (255 − gray) × 層間距`），格距是點間距；`applyPhotoPointCloud` 把物件改成 `kind: 'point-cloud'`，原圖保留，BSPC 存在 .beam block 7。
- Replicate 範例匯入已在 `274b6b0ac` 移除。
- `machine_z_bucket`：只有 `isUvDev()` + fpm1 UV 時從 localStorage 讀，前端下限 0.001（`svg-laser-parser.ts:47-51`、`362-394`）。Swiftray 預設 0.01、下限 0.001（`toolpath-exporter.h:42-43`，`af385ca`）。
- 每行停留（`data-fillDwellTime`）與打散掃描順序（`data-fillInterleave`）：Phase 1 只在 `isUvDev()` 顯示（進階設定、2D 材質測試）；2026-10-22 起 Promark UV 一般使用者可用（§6.5）；2026-11-20 起進階設定對 Desktop / MOPA 也開放（2D 材質測試仍只有 UV）。

### 2.2 照片轉 3D 測試頁（replicate-3d-compare）

- 深度模型：`vufinder/depth-anything-v3-mono`，輸出 float32 深度 + `alpha_mask` + `sky_mask`（`data.js:140-148`）。每次 < US$0.01，冷啟動排隊 20 秒～2 分鐘（`NOTES.md:169`）。
- 測試頁不呼叫 Replicate、也不輸出點資料；去背圖是另外用既有去背功能做的。所有後處理都在瀏覽器（`index.html`）：
  1. 深度取 1–99% 百分位正規化，反轉，乘上 `reliefDepthRatio` 0.22 × 寬度（以寬 100mm 計，最深 22mm）。
  2. 邊緣處理 `edgeCleanField`（可選）。
  3. Dither：縮到 dither 寬、轉灰階、銳化（unsharp mask）、反相、誤差擴散，黑點成為點。
  4. 投影：每個點用 Catmull-Rom 取深度，遮罩邊緣退回雙線性（`projectDither`）；開了邊緣處理改用 `edgeDither`，在陡坡補點。
- 參數分成三類（詳見 §6.2.2）：改變點資料的、只影響顯示的、寫死的常數。

---

## 3. Goals & non-goals

### 3.1 Goals

- 3D 物件可以多選並整體編輯。
- 使用者匯入照片後，一個按鈕就能轉成可內雕的點雲，參數可以事後調整、不重複扣點。
- 輪廓打線的物件可以把水平面填滿。
- 縮短打點工作的 Z 移動時間，不影響打線。

### 3.2 Non-goals

- 網頁版。
- 場鏡參數相關功能：見 [`promark-lens-profiles.md`](../promark-lens-profiles.md)。
- 照片轉 3D 的多視角融合（測試頁的 `multiviewDither`）。
- 3D 對齊與分佈（§10 #9）。

---

## 4. Scenarios & acceptance criteria

### P2-2 3D 多選

- 操作：內雕模式下 Shift + 點物件加入或移除選取；Ctrl / Cmd + A 全選（未鎖定、可見圖層的物件）；貼上多個物件後它們一起被選取。
- 結果：
  - 每個物件有自己的外框，另有整體外框（聯集）與一個 gizmo，gizmo 在整體外框中心。
  - 平移、旋轉、等比縮放、翻轉以整體為單位，一次 undo 整組還原。旋轉依 2D 慣例以整體外框中心為軸（§6.1）。
  - 尺寸面板顯示整體外框的中心與尺寸；尺寸強制等比；旋轉只有「±」相對輸入（沒有共同的絕對角度，數值欄空白且停用）；翻轉以整體中心鏡射；沒有重置與鎖定比例按鈕。
  - 「置中到可雕區」、「填滿可雕區」以整體外框計算。
  - 物件面板只顯示 3D 尺寸與 3D 動作；來源物件的 2D 動作與選項不顯示；2D 的對齊、群組、布林按鈕不出現。標題顯示「多個物件」，不帶圖層名稱。
  - 圖層面板選取所有選中物件所在的圖層（去重）。
- 邊界：
  - Shift + 點已選取的物件：從選取移除；移到只剩一個時回到單選的面板與 gizmo；全部移除等於取消選取。
  - Shift + 點空白處：和不按 Shift 相同，取消選取（其他手勢不變，見 §10 #9）。
  - 非等比縮放不支援（有旋轉的物件會產生 shear）：gizmo 拉單軸時，以變化最大的軸當作三軸共同倍率。
  - 選取中有物件的圖層被鎖定或隱藏：gizmo 不顯示，外框保留。
  - 只有照片平面（厚度 0）時，Z 尺寸停用。
  - 刪除、複製貼上、方向鍵移動、移到其他圖層、undo / redo 在多選下都要正確同步 3D 畫布（手動測試）。
  - 群組選單與快捷鍵在多選時停用（`canGroup` 為 false）。
  - 對齊與分佈不做（§10 #9）。
  - 旋轉後每個物件的新位置與角度已用頂點驗算（§12）；UI 手感由 EstherFu 上機確認，確認後再對實際操作做一次驗算。

### P2-3 照片轉 3D

- 操作：內雕模式匯入照片 → 物件動作面板出現「轉 3D」→ 按下 → 確認視窗設定【是否去背】與【銳化】（強度、半徑），顯示扣點 → 確認。
- 結果：
  - 等待時顯示進度（§6.2.4），完成後照片平面變成點雲（勾選去背時只保留主體），畫布上看得到立體點。
  - 轉換後可以調整深度（Z 軸厚度）與銳化，點間距沿用圖層參數（§6.2.2 的「轉換後可調」）；調整後重新計算點雲，**不再扣點**，計算期間顯示「更新中」（§6.2.6）。
  - 收邊以物件寬度的百分比設定，預設 0%（2026-11-02 由 4% 改為 0）、範圍 0–10%，轉換後在物件面板調整；算點雲時換算成當時世界寬度的 mm，所以縮放後重算外觀不變（2026-10-30 開放並改為百分比，§10 #10）。
  - 存檔重開後仍能調整參數，不需重新呼叫後端。
  - 送出工作時點雲一起送出，Swiftray 略過過近的點（§6.2.5）。
  - 改了圖層點間距或物件的 X / Y 尺寸後，點雲以新的點格重算：3D 畫布掛載期間監聽圖層的點間距屬性與物件尺寸，變動停下約 0.5 秒後重算（併入造成它的那一步 undo），不限物件面板是否開著；送出工作前仍一定重算（§6.2.7）。改 Z 尺寸只縮放浮雕，不重算。
- 邊界：
  - 未登入：先要求登入。點數不足：顯示點數不足並提供購買連結。
  - 後端失敗、逾時：提示錯誤，不扣點、照片維持原狀。
  - 原圖已有透明背景（超過 1% 的像素不是全不透明）時，「是否去背」預設不勾（§6.2.3）；不去背且原圖沒有透明區域時，整張圖都會轉成點雲。
  - 點格（物件寬 / 點間距 × 物件高 / 點間距）超過 1200 萬格：按「轉 3D」時就擋下，不扣點，提示加大點間距或縮小物件。算出來超過 300 萬點：提示同樣的內容，已取得的深度在這次開啟期間保留，改點間距或尺寸後再按「轉 3D」不會再扣點。
  - 深度幾乎沒有變化、或沒有點落在照片上（全黑、全透明）：提示錯誤，照片維持原狀。
  - 重新計算期間繼續調整參數：只算最後一次的值，不會排隊跑多次。
  - undo 一次回到轉換前的照片平面。
  - 已轉換的物件不再顯示「轉 3D」。

### P2-4 填充水平面

依需求規格（2026-10-19）：

- 操作：輪廓打線的圖層打開「填充水平面」，出現「填充間隔」(mm)。
- 結果：
  - 關閉時與現有結果完全相同，填充間隔欄位隱藏。
  - 開啟時保留原本的輪廓路徑，另外產生頂面與底面的填充；填充範圍依模型實際幾何計算；填充內縮、不重複雕刻輪廓。
  - 填充間隔只影響端面填充；關閉後再開，恢復原本的值。
- 邊界：
  - 預設值與範圍沿用現有填充功能：0.01mm，0.0001–100mm（§6.3）。
  - 中空或有孔的端面不填孔。
  - 階梯形物件中間的水平面也算端面（朝上或朝下、傾斜不超過 1° 的面都算，§10 #14）。兩個 shell 貼在一起的交界（例如多個 body 匯出的 STL）不算。
  - 比半個層距還薄的板子（例如層距 1 mm、厚 0.4 mm；傾斜不超過 1° 也一樣），上下兩面合成一個填充，不會互相抵消（2026-11-02 review 前會整片沒有填充）。比層距 5% 還薄的板子視為貼合。
  - 只有打線模式顯示；點模式的圖層即使帶著這個參數也不填。
  - 不是預設參數的一部分：切換開關或改間隔不會讓圖層變成自訂參數，套用其他預設參數也保留端面設定。

### P2-5 預設參數重測

- 三組原本超出規格的預設參數確認維持 40kHz，不改頻率。
- PLA（`pla_engraving`）需要每行停留 50000µs。
- 操作：UV 平面文件的圖層先選 PLA，再選其他預設參數，打開進階設定。
- 結果：先選 PLA 時「每行停留」開啟、50000µs；換成其他預設參數後關閉。再手動打開時，時間回到 50000µs（關閉以負值保留上次的時間）。

### P2-6 打散掃描順序測試

- 同一材料、同一圖案，分別以開 / 關「打散掃描順序」（`data-fillInterleave`）雕刻，比較局部過深與總工時，結果記錄在 §11。
- 2026-10-22 起此選項與每行停留已開放給 UV 一般使用者（進階設定 > 填充設定）。2026-11-20 起 Desktop / MOPA 的進階設定也顯示這兩項（已於 #1062 實作）：Swiftray 處理這兩個參數時只看是否為 Promark（`toolpath-exporter.cpp` 的 `is_promark_`），不檢查光源，打散在三種光源實測都有效。

### P2-7 `machine_z_bucket`

- Phase 1 已完成：Swiftray 預設改為 0.01mm（`af385ca`），前端覆寫仍只在 uvDev。
- 2026-10-22：打線切片不再分桶，每層用自己的機器 Z（§6.6）。結果：打點的 Z 移動次數不變；打線的每層 Z 與 bucket 大小無關。

### P2-11 UV 70mm 場域 70 / 75

2026-11-03：移除 `getPromarkFieldWorksize`，`deviceMaster.setField` 直接送呼叫端給的工作範圍。

- 操作：Promark UV、工作範圍 70mm，開啟 Promark 設定按「套用」，或連線初始化、Framing、送出工作。
- 結果：送給後端 `setField` 的 worksize 是 70，不是 75；200mm 送 200；Desktop / MOPA 不變。
- 邊界：
  - 結果和「目前開啟的文件」無關（原本只有開著 `fpm1` UV 文件才會改成 75）。
  - 既有以 75 校正的參數（含多組場鏡的各組）不做換算，數值原樣送出；只有實驗機受影響，手動把縮放 × 70 / 75（§10 #20）。

---

## 5. Must not change（回歸合約）

| 共用檔案 / 函式 | 呼叫端 — 必須維持的行為 |
|---|---|
| `ActionsPanel` 圖片動作 | 2D 模式的去背、描圖等按鈕不變 |
| `SelectionManager`（`setSelectedElements`、`addToSelection`、`tempGroupSelectedElements`） | 2D 模式的多選、tempGroup 不變；內雕模式改為平的多選清單、不建 tempGroup |
| `selectedElementStore`（`setSelectedElement`、`getDerivedData`） | 新增 `selectedElements` 與 nodeType `stl_multi`，只有「全部是已載入的 3D 物件且超過一個」時才是 `stl_multi`；其他 nodeType 的判斷不變 |
| `canvasEvents.setSelectedElement`、`svg-editor.ts` `updateContextPanel` | 多傳整份選取清單；2D 的 `selectedElement`（第一個或 tempGroup）不變 |
| `svg-editor.ts` Ctrl / Cmd + A | 2D 不變；內雕模式原本略過，改為全選 |
| `ObjectPanel`、`ElementTitle` | 2D 與單一 3D 物件的面板不變；`stl_multi` 走多選 3D 面板 |
| `ActionsPanelStl`（`id` → `ids`）；`transform.ts` 的 `moveObjectCenterTo` / `fitObjectTo` 移到 `groupTransform.ts` 的 `moveObjectsCenterTo` / `fitObjectsTo` | 單一物件的置中、填滿結果與原本相同；多了只對單一未轉換照片平面出現的「轉 3D」，沒有可雕區時也能按 |
| `stlStore.selectedId` → `selectedIds` | 單選時行為不變 |
| `StlMesh` | 單選時 gizmo 與外框不變；多選時只留外框 |
| Swiftray `outputLayerFillGcode`（多了 `interval_mm` 參數，預設 0） | 2D 填充呼叫端不帶參數，間隔仍是圖層的 `fillInterval`，路徑不變 |
| Swiftray `outputLayerStlGcode` | 打線物件由下往上的順序與 Phase 1 相同；打點仍依 `machine_z_bucket` 分桶，Z 移動次數不變；打線切片改用各自的機器 Z；端面填充只在 `data-stl-fill-caps="1"` 時出現 |
| Swiftray `ToolpathExporter::moveStlFocusZ`（目標對齊到整數個 Z pulse，1/1600 mm） | 每次 STL Z move 至少 1 pulse；對齊到同一個 pulse 的打點桶與切片合成一次移動，其餘 Z 順序不變（2026-11-02 review：切片不分桶後可能和點桶只差 0.0001 mm） |
| Swiftray `BSLMotionController::handleGcode` Z move | 四捨五入後 0 pulse 的 Z move 不送 `lcs_set_axis_move`，距離留到下一次；其他 Z／A 移動、時間估算不變 |
| Swiftray 點雲（`StlPlacement::GeometryKind::PointCloud`） | 多了過近點過濾；照片平面（photo）、mesh 打點不過濾 |
| Swiftray 圖層解析（`my_qsvg_handler_qt6.cpp`、`Layer`） | 只多讀 `data-stl-fill-caps`、`data-stl-cap-interval`，其他圖層參數不變 |
| `layer-config-helper.ts`（`innerEngravingConfigKeys`、`innerEngravingDefaults`、`booleanConfig`、`timeRelatedConfigs`）、`ILayerConfig`、`paramsLabel.ts` | 新增 `stlFillCaps`、`stlCapInterval`，一樣只在內雕模式寫入；不在 `presetRelatedConfigs`；2D 圖層不帶 |
| `ConfigPanel`、`getInnerEngravingBlocks` | 打線模式多了填充水平面開關與間隔；點模式、2D 圖層面板不變 |
| `sanitize.js` | `g` 清單加 `data-stl-fill-caps`、`data-stl-cap-interval`；`image` 清單加 `data-stl-depth*` |
| `ai-image-process.ts`（`processImageWithAi` 拆出共用的 `sendAiRequest`，新增 `processImageWithAiJson`） | 去背、AI 放大的登入、點數、提醒、錯誤處理與回傳 PNG 不變 |
| `beam-file-helper.ts`（block 8）、`helpers/file/export/utils/beam.ts`、`stl/sources.ts` | 沒有照片轉 3D 物件的檔案 bytes 不變（header 多一個 0 長度欄位除外）；block 7 不再是最後一個區塊，舊版讀到 block 8 時停止，點雲仍完整 |
| `stlStore`（`depthSource`）、`stl/clipboard.ts` | 其他 3D 物件的複製貼上不變；照片轉 3D 物件貼上後帶著深度 |
| `photoPointCloud.ts` `applyPhotoPointCloud`（多了 `depthSource`、`transform` 選項） | uvDev 測試點雲的呼叫不帶這兩個選項，行為不變 |
| `photoPointCloudGenerator.ts`（`loadRasterData` 改為 export） | 測試點雲產生不變 |
| `getPointCloudObjects.ts` | 送出前先重算過期的照片轉 3D 點雲；其他點雲的 payload 不變 |
| `export-funcs-swiftray.ts` 取點雲失敗的處理 | 仍還原畫布、關進度條、不送出；多了錯誤提示（照片轉 3D 點雲重算失敗時才會發生，2026-11-02） |
| `undoManager.appendCommandToLast`、`IUndoManager`（`expectedElement` 可傳陣列，任一個在上一步裡就合併） | `extrusionSource.ts`、`importStl` 傳單一元素，行為不變 |
| `ThreeDOptions.tsx` | uvDev 的測試點雲按鈕不變；照片轉 3D 物件改顯示 `PhotoTo3dOptions` |
| `OptionsPanel.tsx` | 照片轉 3D 物件（有 `data-stl-depth`）顯示 `ThreeDOptions`、不顯示點陣圖選項；uvDev 測試點雲與其他點雲仍沒有選項（2026-10-30 補：原本點雲一律不顯示選項，`PhotoTo3dOptions` 從未出現過） |
| `presets.ts` | 頻率、速度等既有值不變；只有 `fpm1_2_5` 加上 `fillDwellTime`（PLA 50000，其他 -50000 = 關閉）。其他機型的預設參數不變 |
| `AdvancedSettingModal.tsx` | 每行停留與打散掃描順序在 Promark 三種光源都顯示（原本是 uvDev，2026-10-22 改為只有 UV，2026-11-20 起 Desktop / MOPA 也有）；預設都是關閉，Desktop / MOPA 既有檔案的輸出不變；頻率仍只有 UV 顯示 |
| `MaterialTestGeneratorPanel/TableSetting.ts` | UV 2D 材質測試多了每行停留與打散掃描順序兩欄（原本是 uvDev）；內雕與其他雷射源的表格不變 |
| `deviceMaster.setField`（移除 `getPromarkFieldWorksize`，2026-11-03） | 所有呼叫端（`dialogs/promark/PromarkSettings.tsx`、`pages/InitializeMachine/Promark/PromarkSettings.tsx`、`device/framing.ts`、`device/promark/cached-task-lens.ts`、`device/promark/apply-lens-profile.ts`）— 送出的 worksize 就是傳入的工作範圍；除了 UV 70mm 由 75 改為 70，其他雷射源與工作範圍的值不變 |

實作時隨 diff 補齊（2026-10-22 已對照 P2-2～P2-7 的 diff）。

---

## 6. Design

### 6.1 P2-2 3D 多選

- 不建立 tempGroup：內雕模式下多選只保留一份平的 `selectedElements`（`SelectionManager`）。搬進 tempGroup 會讓投影離開所在圖層，而每個 3D 物件的顏色、鎖定、顯示都讀自圖層。
- 選取同步：`stlStore.selectedIds`（`string[]`）與 svgedit 的選取由 `InnerEngraving/utils/selection.ts` 雙向同步：`selectStlObjects` / `selectStlObject` / `toggleStlObjectSelection`（Shift + 點）寫兩邊並選取物件所在圖層；`InnerEngravingCanvas` 依 `selectedElementStore.selectedElements` 回寫 `selectedIds`。
- `selectedElementStore` 新增 `selectedElements` 與 nodeType `stl_multi`（全部是已載入的 3D 物件且超過一個），`canGroup` 為 false；`ObjectPanel` 讓它走 `DimensionPanelStlMulti` 與 `ActionsPanelStl`。
- 整體 transform（`InnerEngraving/utils/groupTransform.ts`）：
  - `transformInGroup(transform, pivot, delta)`：delta 為平移 t、旋轉 Q、等比倍率 s、鏡射 M（對某個世界軸），對每個點 `p' = pivot + t + Q·s·M·(p − pivot)`。物件矩陣是 `T(position)·R·S·F·T(−centre)`，所以 `position' = pivot + t + Q·s·M·(position − pivot)`、`R' = Q·M·R·M`、`scale' = s·scale`、鏡射軸的 `flip` 取反（M·M = I、對角矩陣可交換）。
  - 旋轉（2026-10-22 決定依 2D 慣例）：pivot = 整體外框（所有物件 world AABB 的聯集）的中心。`R'` 用 `toEulerXYZ` 分解回 Euler XYZ：three.js 的 `Euler.setFromRotationMatrix` 在 |sin y| > 0.9999999 時把 Z 設為 0，Y 接近 ±90° 時每次會轉偏最多約 0.03°，所以改用沒有門檻的公式，只在 cos y 確實為 0 時退回。
  - 沒有旋轉時角度原樣保留；只有鏡射時用精確公式（鏡射軸的角度不變、另兩軸取負），避免面板數字經過矩陣來回轉換而跳動。
  - `applyGroupTransform(objects, delta, pivot?)`：所有變更經 `setTransform(..., { parentCmd })` 收進一個 `BatchCommand`。
  - `moveObjectsCenterTo`、`fitObjectsTo`：以整體外框計算；單一物件的結果與原本的 `moveObjectCenterTo` / `fitObjectTo` 相同。
- gizmo（`GroupTransformControls.tsx`）：掛在整體外框中心的代理 group 上，拖曳時把代理的位移、旋轉、倍率當作 delta（`getGroupDragTransforms`），每幀寫 store 與投影 rect（不進 history）；放開時 `commitGroupDrag` 以拖曳開始時的 transform 為舊值，記一個 undo 步驟。縮放時以變化最大的軸當三軸倍率（`getUniformFactor`）。整體外框用 `Box3Helper` 畫。
- 尺寸面板（`DimensionPanelStlMulti.tsx`）：位置、尺寸是整體外框的；尺寸改任一軸都換成等比倍率；旋轉只收相對角度，繞世界軸、以外框中心為軸；翻轉以外框中心鏡射。
- 框選：手勢待定（§10 #9），尚未實作。

### 6.2 P2-3 照片轉 3D

#### 6.2.1 流程

```
匯入照片（照片平面）
 → 物件動作面板「轉 3D」（ActionsPanelStl，照片平面且尚未轉換時顯示）；轉成點雲後動作面板只留 3D 操作（置中、填滿），原本點陣圖的動作（去背、描圖等）全部不顯示（2026-11-02）
 → 確認視窗：是否去背、銳化強度 / 半徑；扣點（沿用 processImageWithAi 的點數檢查與 ai_credit_reminder）
 → flux-id API：（去背）+ Depth Anything V3 Mono（伺服器端呼叫 Replicate）；不去背時跳過去背 API
 → 回傳：去背圖（有去背時）+ 深度圖
 → 前端：正規化、dither、投影、邊緣處理 → BSPC，applyPhotoPointCloud
 → 存檔：去背圖、深度圖、點雲一起存
 → 送出：pointCloudObjects 一起送 Swiftray；Swiftray 略過過近的點
```

#### 6.2.2 參數分工

後端回傳**深度圖本身**（而非算好的點雲），前端計算點雲。理由：dither、銳化、收邊都在測試頁的瀏覽器裡跑得動（邊緣處理約 0.2 秒），使用者改參數不需要再呼叫後端、不重複扣點。

依 2026-10-19 的決定：送後端前在 Beam Studio 設定是否去背與銳化；轉換後可調的有深度、銳化與收邊（收邊原本用 uvDev 擋住，2026-10-30 開放）；測試頁其他參數一律用固定值。

| 類別 | 參數（測試頁名稱） | 建議 |
|---|---|---|
| **後端固定** | 模型 DA3 Mono、`alpha_blend_onto: white` | flux-id 端寫死 |
| **送出前設定** | 是否去背 | 確認視窗；決定後端要不要呼叫去背 API，轉換後不能改（要重新轉換、重新扣點） |
| **送出前設定，轉換後可調** | 銳化強度（預設 1.0）、半徑（預設 4.0） | 確認視窗設定初始值，轉換後在物件面板調整；純前端計算，不需重新呼叫後端 |
| **轉換後可調** | 深度（= Z 軸厚度，mm） | 物件面板，即 3D 物件的 Z 尺寸 |
| **沿用圖層** | 點間距（取代 Dither 寬） | 圖層既有的 `stlPointSpacing` |
| **轉換後可調** | 收邊 | 物件寬的百分比，預設 0%（2026-11-02 由 4% 改）、範圍 0–10%（§10 #10）；~~只在 `isUvDev()` 顯示~~ 2026-10-30 開放 |
| **前端固定** | 演算法 Floyd–Steinberg、Dither 投影、邊緣處理「只清輪廓」、反轉深度「依模型」（DA3 為反轉）、深度 1–99% 百分位正規化 | 寫死，不開放 |
| **不需要** | 上色、2D 色階、點大小、格子、同步視角（只影響測試頁顯示）；網格密度（只影響 relief mesh，不影響 DA3 dither）；PNG 精度（只影響 PNG 深度模型，DA3 是 JSON / float） | 不實作 |

- **點間距取代 Dither 寬**：目前設定「寬 3200」在測試頁的 100mm 寬上等於 0.031mm，正好是內雕打點的點間距 0.03mm（`k9_crystal_contour_dot`）。改用圖層的點間距（`stlPointSpacing`），dither 寬 = 物件寬 / 點間距，和其他內雕物件一致。點數會很多（測試 3 在寬 3200 約 97 萬點），要有上限與警告（§10 #11）。
- **深度 = Z 軸厚度**：測試頁寫死 `reliefDepthRatio` 0.22（寬 100mm 時最深 22mm）。正式版直接用物件的 Z 尺寸：轉換時以正規化深度 0～1 產生點雲，Z 厚度就是 3D 物件的 Z 尺寸，在尺寸面板編輯（`DimensionPanelStl`），不需重新計算點雲。上限是材料高度扣安全邊距；預設值沿用寬度 × 0.22，再受上限限制。
- **銳化只影響點的疏密，不影響深度**：測試頁的銳化是 unsharp mask（原圖 +（原圖 − 模糊）× 強度），作用在「縮到 dither 網格、反相之前」的灰階上（`index.html:1376-1414`）。灰階經 Floyd–Steinberg 轉成「哪些格子打點」，所以銳化只改變點在 XY 的分布：亮暗交界兩側的疏密對比變大、細節更明顯。每個點的 Z 是之後投影時另外從深度圖取的（`projectDither`），和銳化無關。半徑以 dither 點為單位（Gaussian σ），點間距 0.03mm 時半徑 4 約等於 0.12mm。強度 0 = 關閉。
- **銳化 1.0、半徑 4.0**：沿用目前設定當預設。
- **收邊**：測試頁只有一個參數 `edgeRound`（0–10mm，四分之一圓弧收邊的半徑），只有 4mm 測試過（`NOTES.md:345-386`）。uvDev 下建議預設 **4mm（以寬 100mm 為準，即物件寬的 4%）**，範圍 0–10mm；收邊只作用在透明遮罩的輪廓上，不去背且原圖沒有透明區域時只作用在圖片外框。正式值要上機比較 0 / 2 / 4 / 6mm 後決定（§10 #10）。收邊會增加點數（測試 6、7 只清輪廓 + 收邊 4mm 分別多 18%、13%）。
- 測試頁的邊緣處理常數（`EDGE_STEEP` 2.5、`EDGE_REACH` 6、`EDGE_FRINGE` 4、`EDGE_BAND` 10、`EDGE_ISLAND` 0.15%、`EDGE_ROUND_T` 4/√17，`index.html:1664-1673`）照搬寫死。這些是以像素計的，換成以點間距計要再確認。2026-10-30 另加邊緣處理的常數（`EDGE_DROP_JUMP` 8%、`EDGE_SMOOTH_MAX` 8%、`EDGE_SMOOTH_BANDS` 16，§10 #22），以浮雕深度的比例計；作用寬度就是收邊的百分比。`EDGE_ROUND_T`（四分之一圓）已不用。

#### 6.2.3 確認視窗

- 沿用 `processImageWithAi` 的流程：未登入要求登入、點數不足顯示購買。確認視窗本身已列出扣點與餘額（照 AI 放大的 `UpscaleModal`），所以不再跳 `ai_credit_reminder`。
- 選項：
  - **是否去背**：預設依原圖判斷，原圖有透明像素（alpha < 255 的比例超過 1%，`PhotoTo3dModal/index.tsx` `hasTransparentBackground`）時預設不勾，否則預設勾選。去背結果是之後所有遮罩、收邊的依據，轉換後不能改。
  - **銳化強度、半徑**：預設 1.0 / 4.0，轉換後仍可在物件面板調整。
- 不去背時扣點是否減少（去背目前是 0.02，`REMOVE_BACKGROUND_COST`）見 §10 #17。
- 背景畫在圖裡、但不是透明的原圖（例如 `NOTES.md:259` 的棋盤格背景）判斷不出來，會預設勾選去背，這是預期行為。

#### 6.2.4 等待期間

- 實作（2026-10-22）：`openSteppingProgress`，依經過時間對 60 秒的預估推進、停在 95%（同 AI Upscale）。去背與深度是同一個請求，前端分不出階段，所以只有一段文字「產生深度中，第一次使用可能需要排隊 1–2 分鐘」。逾時 4.5 分鐘（伺服器 gunicorn / nginx 是 300 秒；去背加冷啟動要放得下）。

#### 6.2.5 資料與後端

- **flux-id**（2026-10-22 實作，branch `feat/photo-to-3d`，`PhotoTo3D` in `fluxid/apps/api/views/replicate_api.py`）：`POST /api/photo-to-3d`，同步，照 `ReplicateImageView`（`fluxid/apps/api/views/replicate_api.py`）的登入、點數檢查與錯誤處理。資料格式見 §7。
  - 輸入 multipart：`image`（原圖）、`remove_background`（`'1'` / `'0'`）。
  - 有去背時先跑 `RemoveBackground` 的同一個模型（`men1scus/birefnet:f74986db…`），再把去背圖送 DA3 Mono（`vufinder/depth-anything-v3-mono:2dad523…`，輸入 `images: [圖]`（schema 的影像欄位是陣列，一張圖對應一個輸出 JSON；2026-10-29 送 `image` 被 422 `images is required` 退回後修正；data URL 要標 `image/png` 等真實 MIME，cog 會照 MIME 命名暫存檔，`application/octet-stream` 變成 `file.bin`，模型以副檔名挑輸入會回 `No valid image files found in the input!`）、`processing_resolution: match_input`、`alpha_blend_onto: white`、`to_base64`，照測試頁 2026-10-14 的設定）。
  - DA3 的輸出 JSON 約 22MB（含一份 RGB 影像），伺服器只取深度與遮罩（`alpha_mask > 0` 且非 `sky_mask`），去掉 RGB，回傳約 1.4MP 照片 9MB 左右的 JSON。
  - 照片長邊上限 1536px，兩邊都做：Beam Studio 上傳前先縮（`photoTo3d/downscalePhoto.ts`，PNG 保留透明；畫布上的照片不動，深度是按位置取樣的；去背時伺服器回來的去背圖也只有縮圖大小，`restoreCutOut.ts` 把它的透明度套回原尺寸照片再取代畫布上的圖，抖色仍用原圖細節），flux-id `PhotoTo3D` 再用 Pillow 縮一次當保險。2026-11-05 實測 11MP（3836×2884）照片：DA3 forward pass 只要 3 秒，但輸出 JSON 177MB，寫檔上傳就花 50–85 秒、$0.05–0.08（L40S 只算 predict time），而且 log 出現 `The resolution is over 4K, restoring default value`（Replicate 上這個 cog 包裝的警告，原始碼不公開；DA3 本身 `process_res` 預設 504，推測 `match_input` 在 4K 以上被改回預設，未經證實）；輸出大小約 16MB/MP，回傳 Beam Studio 每像素 5 bytes。
  - 兩個模型都成功才 `use_credit` 0.06；任一步失敗不扣點（與現有 API 相同，先檢查餘額、成功後才扣）。
  - 原本 `ReplicateImageView` 的重試迴圈抽成 `run_replicate`，去背、AI 放大照用。2026-11-05 改成 `replicate.predictions.create` 後自己 polling（每 2 秒），不再用 `replicate.run` 的 `Prefer: wait`：那個模式 server 最多 hold 60 秒、client 的 read timeout 只有 60.5 秒，模型 60 秒還在跑就常常收到 `The read operation timed out`，但 prediction 其實照樣跑完；舊的 retry 又把 timeout 當失敗重開一筆新 prediction，一次請求付了三次深度模型的錢還回傳錯誤。現在 polling 中斷只重讀同一筆，只有 create 本身失敗才重試（合計 3 次），一次請求的兩個模型共用 240 秒 deadline，超過就 cancel。重送一律留在 flux-id，Beam Studio 不重送。
  - 讀取 DA3 輸出（`read_depth_output`）時，不假設輸出的巢狀結構：在所有檔案裡找 `.json`，也接受直接是 tensor 的 dict。
- **.beam**：block 8 `depthSource`，id → BSDM 二進位（深度 float32 + 遮罩 uint8，`photoTo3d/depthSource.ts`），寫在 block 7 之後、永遠最後；舊版讀到它時停止，點雲（block 7）仍完整。去背圖不另存：去背後照片本身就換成去背圖（和影像動作的去背一樣，`origImage` + `xlink:href`），隨 block 2 存。
- **Swiftray 過近的點**（2026-10-22，Swiftray `b598726`）：點雲物件在準備階段、變換之後做 3D 過濾（`stl::removeClosePoints`，hash grid），距離小於圖層點間距 0.5 倍（`kPointCloudMinDistanceRatio`）的點丟掉，依輸入順序保留先出現的。在準備階段而不是 `flushBucket` 裡做，是為了跨 Z 桶也能比較。照片平面（photo）與 mesh 打點不過濾。

#### 6.2.6 轉換後重新計算

- 深度不需要重算：深度就是物件的 Z 尺寸，走既有的 `setTransform`（Z 方向縮放），點的 XY 分布不變，和其他 3D 物件改尺寸一樣即時。
- 需要重算的情況：改銳化、點間距（圖層）、收邊，要重跑 dither 與投影。
- 預估耗時（待量測，§8）：點間距 0.03mm、寬 100mm 約 3300 × 3300 格、百萬點級。測試頁的經驗是邊緣處理約 0.2 秒；dither 與投影在主執行緒跑可能到數百毫秒以上，加上 BSPC 編碼與 three.js 重建 geometry。
- 為了不讓 Beam Studio 卡頓：
  - dither、投影、BSPC 編碼放進 Web Worker，主執行緒只換 geometry。
  - 數值輸入放開或輸入完成才重算（測試頁也是放開滑桿才重算，`index.html:3286`），計算中再改值時取消舊的計算，只算最後一次。
  - 計算中在物件上與物件面板顯示「更新中」（超過約 300ms 才出現，避免閃爍）；畫布維持顯示舊的點雲，算完才替換。
  - 重算結果與參數變更合成一個 undo 步驟（`undoManager.appendCommandToLast`）。
- 送出工作前若仍在計算，等計算完成再送出，或提示「點雲更新中」。

#### 6.2.7 實作（2026-10-22）

- `app/svgedit/stl/photoTo3d/`：
  - `depthSource.ts`：BSDM 格式、`depthSourceFromApi`。
  - `dither.ts`：照片縮放到點格（比照片粗時取平均、比照片細時雙線性）、unsharp mask、Floyd–Steinberg。點格比照片細是常態：60mm 寬、點間距 0.03mm 是 2000 格，照片通常只有約 1000 像素寬。
  - `depthField.ts`：1–99% 百分位、Catmull-Rom 取樣（遮罩邊退回雙線性）、只清輪廓的邊緣處理、背景點移除與沿輪廓平滑（收邊，§10 #22）、補點投影（不補牆）。距離都以物件的世界尺寸（mm）計，坡度門檻與尺寸無關。
  - `generate.ts`：串起上面三步，上限 300 萬點、1200 萬格（`MAX_PHOTO_TO_3D_POINTS`、`MAX_PHOTO_TO_3D_CELLS`）。
  - `photoTo3d.worker.ts` + `runPhotoTo3d.ts`：在 Web Worker 計算；同一個物件再開一個計算時，終止舊的 worker（只算最後一次）。
  - `index.ts`：`convertPhotoTo3d`、`updatePhotoTo3d`、`isPhotoTo3dStale`、`refreshStalePhotoTo3d`、`watchStalePhotoTo3d`、`usePhotoTo3dBusy`。
- 轉換（`convertPhotoTo3d`）：
  - 可能失敗的步驟（深度、去背圖、點雲）都先算完，最後才改照片，所以失敗時照片原封不動。
  - 一個 undo 步驟包含：去背圖、`data-stl-depth*` 屬性、`applyPhotoPointCloud`（`kind: 'point-cloud'`、`depthSource`、新的 transform）。
  - 浮雕厚度：世界寬度 × 0.22，上限可雕區高度；Z 位置移到讓整個浮雕落在可雕區內。點雲的 local Z 以照片平面為中心（−厚度/2 ～ +厚度/2），Z scale 設為 1。
  - 收邊：存百分比（`data-stl-depth-round-percent`），預設 0（2026-11-02 由 4 改）；`computeCloud` 換算成世界寬度 × % 的 mm 交給演算法（~~存 mm、一般使用者 0、uvDev 才有~~ 2026-10-30 開放並改為百分比）。
  - 付費取得、但還沒變成點雲的深度（例如點數過多）留在記憶體，以元素 id + 原圖為鍵，同一次開啟期間再按「轉 3D」不會重新呼叫 API。
- 重算（`updatePhotoTo3d`）：從 `depthSource` 重跑 worker，不呼叫 API。
  - 物件面板（`PhotoTo3dOptions`）改參數：獨立一個 undo 步驟。
  - 點格過期（`data-stl-depth-grid` 和目前的「世界寬 / 點間距, 世界高 / 點間距」不同）：`InnerEngravingCanvas` 掛載時啟動 `watchStalePhotoTo3d`，用 MutationObserver 監聽 `#svgcontent` 底下的 `data-stl-point-spacing`（含 preset、undo、開檔），並訂閱 `stlStore` 的物件變動；停下 0.5 秒後把每個過期的點雲重算，`appendCommandToLast` 併進造成它的那一步（期望元素是照片和它的圖層 `<g>`：尺寸記在照片上、點間距記在圖層上；2026-11-02 review 前只比照片，點間距的重算會另成一步，undo 一次只退點雲），計算中的物件等它算完再看。算不出來的點格（點數過多）只提示一次，點間距或尺寸再改之前不重試（2026-10-30 實測原本會無限跳出提示），點雲維持過期、送出前再試一次。每個物件只套用最新一次計算，且算完時輸入（轉換標記、銳化／收邊、厚度、縮放、點間距、深度資料）必須沒變；計算中按了 undo 或又開始新的計算，結果丟棄、不動 history（2026-11-02 review：原本晚到的結果會把已 undo 回照片的物件再變成點雲並清掉 redo）。物件面板送出所有欄位目前的值，連續改兩欄不會漏掉前一個。送出時 `getPointCloudObjects` 先等所有計算結束，再重算過期點雲，不記 history；重算失敗會中止送出並提示，不再送出舊點雲（2026-11-02 review）。點雲只由屬性、尺寸、圖層決定，undo 之後再送出會再算一次，結果一致。~~原本由 `PhotoTo3dOptions` 在面板開著時做~~ 2026-10-30 改到畫布（§10 #17）。
- 量測（純 Node，test 6 去背版 1036×1372，世界寬 60mm、點間距 0.03mm、銳化 1 / 4）：
  - 結果 198 萬點（dither 點 145 萬）。
  - 耗時：dither 0.7s、銳化 0.5s、邊緣處理 0.4s、投影 0.6s，合計約 2.5s。
  - Jest（jsdom + ts-jest）裡約慢 50 倍，只能拿來測正確性。

### 6.3 P2-4 填充水平面

- **圖層參數**（2026-10-22 實作）：開關 `stlFillCaps`（`data-stl-fill-caps`），間隔另開 `stlCapInterval`（`data-stl-cap-interval`，預設 `DEFAULT_CAP_INTERVAL` 0.01mm，範圍 `CAP_INTERVAL_LIMIT` 0.0001–100mm，同 2D 填充間隔），兩者都已加進 `sanitize.js` 的 `g` 清單（§10 #15）。
- **顯示位置**：圖層面板打線模式下，層間距之後（`FillCapsBlock`，間隔欄只在開啟或多選混合時出現，`getInnerEngravingBlocks` 的 `fillCaps` / `capInterval`）。
- **不是預設參數**：不在 `presetRelatedConfigs`，切換不會把圖層的預設參數名稱改成自訂。
- **Swiftray**：
  - 切片：`Slicer::sliceAt`（`stl-utils.cpp:1306-1398`）會跳過平躺的三角形，所以現在沒有端面。
  - 找端面的兩種方式：
    - (a) 相鄰切片相減：第 k 層頂面 = 內部(k) − 內部(k+1)，底面 = 內部(k) − 內部(k−1)。缺點是斜面每層都會留下一圈細環，等於把斜面也填了。
    - (b) 用法向量接近 ±Z 的三角形投影到 XY。只會填真的水平面。
    - 採用 (b)（Swiftray `75bc5ce`）：`Slicer::capFaces` 取傾斜不超過 1°（`kCapMaxTiltDeg`）的三角形，Z 相差半個層距以內的併成同一面（Z 取面積加權平均），用 Clipper 合併。朝上與朝下的面重疊處（兩個 shell 貼在一起）以 XOR 抵消；只比較同一個平面上的面（平面在參考點的高度相差不到層距 5%；2026-11-02 review，Swiftray `9fcb94c` 先改成比 Z 範圍，傾斜薄板仍會抵消，`b057c15` 再改為比平面），原本半個層距內一律比較，薄板上下面會被當成接觸而全部抵消。合併面分批進行並先依位置排序，三角形順序打亂也能及時取消；點雲過濾也接上進度與取消。
  - 填充：沿用 `outputLayerFillGcode`，多一個 `interval_mm` 參數。每個端面以 `PlaneRef::cap` 加進打線的 ladder，落在自己的機器 Z，`flushBucket` 先打該 Z 的切片輪廓再填端面。
    - 進度：STL 輸出時 `progress_increment_scale_` 為 0，填充內的進度回報不影響 STL 自己的進度。
    - 速度、功率：用圖層的。
    - 填充角度、雙向、交叉、打散順序、每行停留：用圖層的 2D 填充設定，Promark UV 的熱處理選項一樣生效。
  - 不重複雕刻輪廓：填充區域往內縮半個填充間隔（`ClipperOffset`），比兩倍內縮還窄的區域消失。
  - 驗證：`tests/test_stl_utils.h` 的方塊、帶孔框、兩個 shell 疊成的階梯、傾斜 0.5° 與 30° 的方塊。本機沒有 gtest，以替身 header 實際編譯跑過；Swiftray 本體只做語法編譯檢查（本機 Qt 6.7.2 與 macOS 26 SDK 不相容，無法完整建置）。

### 6.4 P2-5 預設參數

- 程式裡目前沒有超出 30–200kHz 的 UV 預設參數；`3c2be3287` 把量測值低於 40kHz 的改成 40。2026-10-22 確認那三組維持 40kHz，頻率不改。
- PLA 每行停留：`applyPreset`（`helpers/layer/layer-config-helper.ts`）對預設參數沒寫的 key 會保留圖層原值（`fillDwellTime` 不在 `forcedKeys`），所以只在 PLA 寫 50000 時，先選 PLA 再選別組仍會留著 50000。因此每組 `fpm1_2_5` 都寫 `fillDwellTime`：PLA 50000，其他 -50000（負值 = 關閉，和 `getDefaultConfig` 的預設相同，再打開時回到 50000）。`presets.spec.ts` 檢查這個規則。

### 6.5 P2-6 打散掃描順序

- Swiftray 不限機型，只要圖層有 `data-fillInterleave` 就生效（`toolpath-exporter.cpp:66-103`、`1443-1452`）；只作用在 2D 填充，不作用在 STL。
- 前端：進階設定（`AdvancedSettingModal.tsx`）的打散掃描順序與每行停留改用 `useIsPromarkUV()` 判斷，不再看 uvDev；2D 材質測試（`TableSetting.ts`）同樣改為 UV 就有。2026-11-20 起進階設定的這兩項不再判斷光源，Promark 都顯示。

### 6.6 P2-7 `machine_z_bucket`

- 原本 bucket **同時套用到打點與打線**：打線的每層切片也放進 `buckets[bucketKey(machineZ(z))]`。bucket 大於層距（約 0.04 / 折射率 ≈ 0.027mm）時，相鄰的切片會被合併到同一個 Z，失去深度解析度。
- 2026-10-22 已改（Swiftray `2b8a787`）：打線切片不分桶，每層用自己的機器 Z；打點仍用 bucket。
  - 實作上 bucket map 的 key 改成以 0.0001mm（產生器的 Z 精度，`kStlZPrecisionMm`）為單位：打點落在所屬 bucket 的 Z，打線落在自己的 Z，同一個 map 由下往上輸出。
  - 「下一個幾何」可能是會往下捨入到 bucket 的點，所以可以輸出的範圍取 bucket 與精確 Z 兩者較小的。
- 打點時 Z 移動次數 ≈ min(不同 Z 的數量, Z 範圍 / bucket)，每次約 50ms 加上移動時間（`Swiftray src/constants.h:65`、`src/promark_timing.h:55-70`）。0.001 → 0.01 理論上 Z 移動次數最多減少 10 倍；代價是同一桶的點最多有 0.01mm 的焦點誤差。
- 預設值：Phase 1 已改為 0.01mm（Swiftray `af385ca`）；前端的 localStorage 覆寫維持 uvDev。

### 6.7 P2-11 UV 70mm 場域 70 / 75

- 原本 `setField` 依「目前開啟的文件」判斷是否為 UV，UV 70mm 送 75（`getPromarkFieldWorksize`）；開著其他機型的文件連線時會送 70，同一台機器的場域因此會隨開啟的文件改變。
- 2026-11-03：移除 `getPromarkFieldWorksize`，`deviceMaster.setField` 不再讀 `documentStore` 與雷射源，直接送傳入的 worksize。
- 要確認 UV 能否直接用 70；若改成 70，既有以 75 校正的參數要轉換（例如 scale × 75 / 70）或重新校正。
- 多組場鏡（[`promark-lens-profiles.md`](../promark-lens-profiles.md)）之後，worksize 應依組別的雷射源與工作範圍決定，不再依目前開啟的文件；多組場鏡的 PR 維持現狀，由本項處理。

---

## 7. Data contracts

| 位置 | 欄位 | 說明 |
|---|---|---|
| 圖層 `data-stl-fill-caps` | `'1'` / 無 | P2-4；`sanitize.js` 的 `g` 清單；Swiftray `Layer::stlFillCaps` |
| 圖層 `data-stl-cap-interval` | mm，<= 0 用預設 0.01 | P2-4；Swiftray `kDefaultStlCapIntervalMm` |
| .beam block 8 `depthSource` | id → BSDM v1：`BSDM`、版本 u8、保留 3 bytes、寬 u32、高 u32、深度 float32 LE × 寬 × 高、遮罩 u8 × 寬 × 高 | P2-3，`photoTo3d/depthSource.ts` |
| 照片 `<image>` 的 `data-stl-depth` | BSDM 版本 | P2-3，有此屬性才是照片轉 3D 物件 |
| `data-stl-depth-sharpen` / `-radius` / `-round-percent` | 銳化強度、半徑（點）、收邊（物件寬的 %） | P2-3，物件參數；收邊 2026-10-30 從 `-round`（mm）改名，不做相容（只有 uvDev 檔案存過） |
| `data-stl-depth-thickness` | mm | 浮雕的 local 厚度（Z scale 之前） |
| `data-stl-depth-grid` | `欄,列` | 點雲計算時的點格，用來判斷是否過期 |
| `POST /api/photo-to-3d`（flux-id） | 輸入 multipart `image`、`remove_background`；成功回 `{status: 'ok', width, height, depth: base64 float32 LE（距離，越大越遠）, mask: base64 uint8（1 = 主體）, image: base64 PNG（有去背時）或 null}`；失敗回既有的 `{status: 'error', info, message}` | Beam Studio `processImageWithAiJson`、`depthSourceFromApi` 依此實作 |
| Swiftray `-machine-z-bucket` | mm | P2-7，預設 0.01（Phase 1 已改）；只作用在打點 |
| `fpm1_2_5` 預設參數 `fillDwellTime` | µs，負值 = 關閉 | P2-5，PLA 50000，其他 -50000 |

---

## 8. Performance

- P2-3：點數與點間距平方成反比。實測（§6.2.7）：60mm 寬、點間距 0.03mm 約 200 萬點，純 Node 計算約 2.5 秒；BSPC 約 24MB。3D 顯示與 Swiftray 工時仍待上機量測。
- P2-3 重新計算（§6.2.6）：計算在 Worker，主執行緒只做 BSPC 編碼與換 geometry；上機確認操作畫布不卡。

---

## 9. Rollout — PR plan

Phase 2 branch：`promark-3d-inner-carving-phase2`（從 Phase 1 branch 切出；Phase 1 合併到 main 後改以 main 為基底，用 merge 同步）。

和多組場鏡參數（[`promark-lens-profiles.md`](../promark-lens-profiles.md)）互相獨立：兩邊都依賴 Phase 1，但沒有共用檔案，可以各自開 PR、不分先後合併。多組場鏡在 branch `promark-lens-profiles`（`98845f705`）。

| # | 內容 | Repo |
|---|---|---|
| PR-B | P2-2 3D 多選 | Beam Studio |
| PR-C | P2-3 照片轉 3D | Beam Studio、flux-id、Swiftray（過近點過濾） |
| PR-D | P2-4 填充水平面 | Beam Studio、Swiftray |
| PR-E | P2-5 預設參數、每行停留與打散掃描順序開放 | Beam Studio |

---

## 10. Open decisions

**P2-1 多組場鏡參數**
- #1–#7 移到 [`promark-lens-profiles.md`](../promark-lens-profiles.md) §10（2026-10-19），本表其餘編號不變。

**P2-2 3D 多選**
8. ~~多選時的旋轉~~ 2026-10-22：依 2D 慣例以整體中心旋轉，EstherFu 上機確認手感；UI 確認後必須逐一驗算新角度與位置（§6.1、§12）。~~填充開關~~ 不適用：Phase 1 起 3D 物件的加厚輪廓是圖層參數，物件面板沒有填充開關。
9. ~~框選、3D 對齊與分佈~~ 2026-10-22：框選要做，對齊與分佈不做。2026-10-22：Shift + 點物件改為加入 / 移除選取，其他手勢不變。框選的觸發手勢待定：左鍵拖曳空白處是旋轉視角，Shift / Ctrl / Cmd + 左鍵拖曳是 OrbitControls 內建的平移。

**P2-3 照片轉 3D**
10. ~~收邊預設值~~ 2026-10-19 決定收邊用 uvDev 擋住，一般使用者固定 0；uvDev 下預設物件寬的 4%（2026-10-22 已實作）。2026-10-30 EstherFu 決定直接開放，不再 gate，並改成以物件寬度的百分比設定（預設 4%、範圍 0–10%，存 `data-stl-depth-round-percent`，算的時候換算成 mm），縮放後重算外觀不變；同一個百分比控制背景點移除與沿輪廓平滑的寬度（#22），0 兩者都關；0 / 2 / 4 / 6mm 的上機比較（100mm 寬即 0 / 2 / 4 / 6%）仍可做來調整預設值。2026-11-02 EstherFu 決定預設改為 0（預設不處理邊緣，需要時再調）。
11. 點數上限與過近點門檻：**暫定（2026-10-22，依建議值實作，待確認）**：上限 300 萬點、1200 萬格（實測 60mm、0.03mm 約 200 萬點）；Swiftray 丟掉距離小於點間距 0.5 倍的點（3D 距離，跨 Z 桶）。上限是否合適要看上機的顯示與工時。
12. ~~可調參數放物件還是圖層？~~ 2026-10-19：點間距沿用圖層，深度（Z 軸厚度）與銳化放物件。
13. ~~確認視窗要不要提供選項？~~ 2026-10-19：提供「是否去背」與「銳化強度、半徑」，其他參數固定。是否加上去背結果預覽仍待定（2026-10-22 未做）。
17. ~~改圖層點間距後點雲何時重算？~~ 2026-10-30：維持前端重算。原本只在 `PhotoTo3dOptions` 面板開著時做，但點間距是在圖層分頁改的，面板沒掛載，點雲要等送出算圖回來才變（EstherFu 2026-10-29 實測）。曾考慮改成顯示不變、或固定以最細間距算一份由 Swiftray 疏化，後者點數撞上限且距離過濾會壓縮 dither 的明暗對比，不採用。改為 3D 畫布掛載期間監聽圖層點間距與物件尺寸（`watchStalePhotoTo3d`）。

**P2-4 填充水平面**
14. 「端面」的定義：**暫定（2026-10-22，依建議值實作，待確認）**：以法向量判斷，傾斜不超過 1° 的朝上或朝下面都算，所以階梯形物件中間的水平面也算；兩個 shell 貼合處不算（§6.3）。2026-10-29：定義不變，功能改名為「填充水平面」（en `Fill Horizontal Faces`，23 種語言同步），提示補上階梯形物件中間平面的說明，避免「上下端面」被理解成只有最頂與最底兩面；參數名 `stlFillCaps` / `data-stl-fill-caps` 不變。
15. 填充間隔：**暫定（2026-10-22，依建議值實作，待確認）**：另開 `stlCapInterval`（只影響端面，符合規格「關閉後再開恢復原本的值」），開關與間隔都放圖層；不屬於預設參數。

**P2-5**
16. ~~要重測的是哪三組預設參數？~~ 2026-10-22：三組維持 40kHz；另外 PLA 加每行停留 50000µs，其他 UV 平面預設參數寫入關閉值（§6.4）。

**P2-3 照片轉 3D（續）**
17. 不去背時扣點是否減少（例如 0.06 → 0.04）？flux-id 端怎麼區分計價？**暫定**：Beam Studio 一律以 0.06 檢查與顯示（`PHOTO_TO_3D_COST`），實際扣多少由 flux-id 決定。
18. 「是否去背」的預設：**暫定（2026-10-22，依建議值實作，待確認）**：依原圖自動判斷，超過 1% 的像素不是全不透明就預設不勾。
19. 重新計算的「更新中」提示：**暫定（2026-10-22，依建議值實作，待確認）**：只放物件面板（超過 300ms 才出現），畫布保留舊點雲直到算完；沒有可取消的進度視窗（純 Node 實測約 2.5 秒）。
22. 邊緣處理（收邊參數）：**暫定（2026-10-30 第三版，門檻待上機確認）**。EstherFu 實測收邊後輪廓一圈深淺不一，且去背保留但深度判為背景的孤立點沒有消失。前兩版（把邊緣帶抬到周圍最近表面、再改成抬到邊緣帶自己的平均）都會讓整片邊緣改成同一個 Z，10% 時和相鄰的內部斷開；而且「移除」只把深度標成無效，`liftDots` 對無效深度的點一律放到最遠平面（Z 0），所以孤立點反而變多（實測 10% 時 test-6 多出 19k、test-7 多出 24k 個最遠平面點）。第三版依 EstherFu 的定義拆成兩件事，同一個百分比控制寬度，0 兩者都關：
    - **移除**（`cleanDepthEdges` 第 3 步，在 fringe 之前）：從內往外，把內側表面以不超過 EDGE_STEEP 的坡度帶向輪廓；落後它超過浮雕深度 8%（`EDGE_DROP_JUMP`）的像素是去背留下的背景，移除，內側都已移除的像素也移除。不改任何 Z。
    - **收邊**（第 6 步，取代原本的四分之一圓）：每個像素往「與輪廓同距離的邊緣帶平均」移動（沿輪廓平均，不取內部，所以不會被內部往前拉），輪廓上完全移動、往內漸弱到邊緣帶內緣，保持和內部連續；最多移動浮雕深度 8%（`EDGE_SMOOTH_MAX`），外半圈落後超過這個量的移除。邊緣帶依距離分成最多 16 段計算（`EDGE_SMOOTH_BANDS`）。
    - 被移除的像素記在 `DepthField.drop`，`liftDots` 直接略過這些點，不再放到最遠平面。
    - 實測（60mm 寬、深 13.2mm，輪廓上相鄰像素的 Z 差 p90）：test-6 0.036→0.015mm（4%）、test-7 0.040→0.015、test-8 0.082→0.036；輪廓 Z 中位數維持原本水平（不再被拉到底或抬到內部前面）；移除 0–1.7k 像素（4%）、1.4k–8k（10%）。清理耗時 4% 約 +0.2–0.5 秒、10% 約 +0.2–0.8 秒（Node，在 worker 內）。8 段比 16 段快約 40%，但邊緣會被往前帶一點，所以用 16。
21. ~~flux-id `/api/photo-to-3d`~~ 2026-10-22 實作（branch `feat/photo-to-3d`）。依指示沒有開 docker、沒有跑測試，只做靜態檢查（ruff、py_compile、逐行對照）。仍待確認：DA3 的輸入欄位名稱（`processing_resolution`、`alpha_blend_onto`、`to_base64`）與輸出的檔案結構要對 Replicate 的 schema；`tests_photo_to_3d.py` 要用本機 MySQL 跑一次。

**P2-11**
20. ~~UV 70mm 改用 70 之後，既有以 75 校正的參數用換算，還是要求重新校正？~~ 2026-11-03：以 75 校正過的只有實驗機，程式不做換算也不提示。實驗機手動調整：振鏡 X / Y 縮放 × 70 / 75（≈ 0.9333），其餘參數先不變，再打標準圖形確認。

---

## 11. Risks & follow-ups

- **照片轉 3D 的點數**：百萬點級的點雲對前端顯示與 Swiftray 工時都是壓力；前端計算已量測（§6.2.7），顯示與工時待上機。
- **照片轉 3D 尚未端到端驗證**：flux-id API 只做了靜態檢查（§10 #21），DA3 的輸入、輸出結構若和推測不同，`read_depth_output` 會回 `API_ERROR`、不扣點。整條流程要上機驗證。
- **付費取得但未用掉的深度只留在記憶體**：點數過多時保留深度供重試，但關閉 Beam Studio 後就沒了。
- **收邊只測過 4mm**，而且是在寬 100mm 的條件下，其他尺寸要以比例換算。
- **端面填充的能量累積**：端面填充的密度遠高於輪廓，可能在內雕材料中造成裂痕，要上機測試間隔下限。
- **Z 分桶 0.01mm**：同一桶的點有最多 0.01mm 的焦點誤差，細節是否可接受要上機比較。
- **測試結果紀錄**：P2-6、P2-7 的上機結果記錄在本節。

---

## 12. Test plan

- **單元測試**：
  - P2-2：`SelectionManager.spec`（內雕多選不建 tempGroup）、`selectedElementStore.spec`（`stl_multi`）、`InnerEngraving/utils/selection.spec`（同步、Shift + 點、圖層）、`ObjectPanel.spec`（多選面板）、`DimensionPanelStlMulti.spec`。
  - P2-2 旋轉驗算（`groupTransform.spec`）：對含 flip、非等比 scale、多軸旋轉、接近萬向鎖的物件，比較變換後網格八個角的世界座標與直接套用 delta 矩陣的結果（相對容差 1e-6）；涵蓋面板的旋轉、縮放、翻轉、組合，gizmo 拖曳的位移、旋轉、縮放，六次 60° 轉回原位，以及 undo 一步還原。
  - P2-5：`presets.spec.ts`（只有 PLA 開每行停留）、`layer-config-helper.spec.ts`（PLA 之後套其他預設參數會關閉）、`AdvancedSettingModal.spec.tsx`（Promark 三種光源都顯示）、`TableSetting.spec.ts`（UV 材質測試有兩欄）。
  - P2-3（已寫）：
    - `photoTo3d/algorithm.spec`：BSDM 讀寫、API 回應解碼、dither（亮處打點、去背處不打、比照片細的點格）、百分位、取樣器、近處抬高、透明處無效、背景點移除（且點不再落到最遠平面）、緩坡邊緣保留、沿輪廓平滑（往內漸弱）、上限。
    - `photoTo3d/index.spec`：
      - 轉換：扣點參數、浮雕厚度與 Z 位置、world → local、屬性、一個 undo 步驟。
      - 去背：照片換成去背圖。
      - 失敗：照片不變，重試不再扣點。
      - 過期判斷；重算的三種 history 模式；送出前重算。
    - `PhotoTo3dModal.spec`：選項、去背預設、重試、點數不足、登入、點格上限。
    - `PhotoTo3dOptions.spec`：顯示、提交、更新中延遲。`OptionsPanel.spec`：照片轉 3D 物件顯示 3D 選項、不顯示點陣圖選項。
    - `photoTo3d/index.spec`「while the canvas watches」：點間距屬性變動後 0.5 秒重算並併入前一步、其他屬性不觸發、停止監聽後不觸發；算不出來的點格只提示一次、換點格再試；尺寸變動也重算、計算中的物件等算完再重算。
    - `ActionsPanelStl.spec`、`ThreeDOptions.spec`、`ai-image-process.spec`（JSON 版本）、`beam-file-helper.spec`（block 8）。
  - P2-4（已寫）：`getInnerEngravingBlocks.spec`（顯示規則）、`FillCapsBlock.spec`（寫入、不改預設參數名稱）。
- **Swiftray**（`tests/test_stl_utils.h`，已寫）：
  - 端面：方塊內縮、帶孔、兩個 shell 貼合、傾斜 0.5° 與 30°。
  - 過近點過濾。
  - 打線不分桶只做語法編譯檢查，沒有單元測試：`outputLayerStlGcode` 需要整個 exporter。
- **flux-id**（`fluxid/apps/api/tests_photo_to_3d.py`，已寫、未執行）：以 `unittest.mock.patch` 換掉 `replicate.run`，涵蓋：
  - 去背 / 不去背各呼叫哪些模型。
  - 遮罩合成（alpha 與 sky）。
  - 只在成功後扣點，任一步失敗不扣；點數不足、沒有圖、未登入時都不呼叫模型。
- **手動測試**：§4 的每個情境；Desktop / MOPA 跑一次 §5 的回歸合約。
- **硬體測試**：
  - 照片轉 3D 實際雕刻，比較收邊 0 / 2 / 4 / 6mm。
  - 填充水平面的方塊、圓柱，以及不同填充間隔。
  - PLA 每行停留 50000µs 的成品。
  - UV 70mm 以 worksize 70 校正並打標準圖形（例如 60mm 方格），確認尺寸正確；再用改版前以 75 校正的參數打一次，確認 §10 #20 的影響。
  - 打散掃描順序開 / 關的熱累積。
