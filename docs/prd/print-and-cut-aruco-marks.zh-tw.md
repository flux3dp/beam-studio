# PRD：Print and Cut — ArUco 定位標記

本文件為 `print-and-cut-aruco-marks.md` 的中文翻譯；英文版為準，程式識別字維持英文。

| | |
|---|---|
| **Status** | 已上線 — 圓點與定位方塊（ArUco）兩種標記；已在 beamo II 全幅照與 beamo 分區掃描上找到。待確認：其他機型的解碼率、相對於圓點的重複精度（§9），以及 §10 的後續項目 |
| **Author** | Software team（與 Claude Code） |
| **Created** | 2026-12-09 |
| **Target product** | Beam Studio 桌面版與網頁版（網頁版需要支援 `detect_tags` 的 fluxghost） |
| **Owner area** | Print and Cut 對話框、fluxghost `/ws/opencv` |
| **Related code** | `packages/core/src/web/app/components/dialogs/PrintAndCut/`（`constants.ts`、`store.ts`、`utils/layout.ts`、`utils/markSvg.ts`、`utils/exportPdf.ts`、`CanvasManager.ts`、`utils/markBase.ts`、`utils/align/detectMarks.ts`、`utils/align/smartMarkSweep.ts`、`utils/align/refineMarkPatches.ts`、`steps/StepPaper.tsx`）、`packages/core/src/web/helpers/api/open-cv.ts`、`packages/core/src/web/helpers/device/promark/calibration-tags.ts`、`packages/core/src/web/app/svgedit/autoAlign/imageContourDetection.ts` |
| **External repos** | `../fluxghost` #132（`fluxghost/api/opencv.py`、`fluxghost/utils/camera/auto_pnp.py`、`docs/api/opencv.md`、`tools/ws_smoke.py`） |
| **Depends on** | beam-studio #1086（標記底色存在 app storage，`utils/markBase.ts`） |

---

## 1. 摘要

Print and Cut 靠四個黑色圓點找出印好的紙張，排版的每個角落外側各一個。圓點本身沒有身分：相機看到的只是「一個大小差不多的深色圓形色塊」，床面上任何長得像的東西（螺絲孔、圖稿裡的深色點、透明材料底下的蜂巢格）都是候選。擬合因此必須嘗試色塊與標記的每一種對應，而且標記矩形是 180° 對稱的，方向只能用猜的。

本 PRD 新增第二種標記類型 **ArUco tag**（DICT_4X4_50，id 0–3），每張紙可各自選擇。tag 的位元圖樣解不出來就會被拒絕，而且它會回報自己是紙張的哪一個角，所以誤判和猜方向這兩個問題都消失。四個 tag 的圖形已經存在於 repo 中（Promark 相機校正用），原樣沿用。

圓點維持為預設。底色設定（#1086）對兩種標記都適用。

已定案的決策（2026-12-09）：只做 ArUco，不做 AprilTag；先用 12 mm 的 tag；底色共用；底色先以獨立 PR 出貨。

---

## 2. 背景與現況

### 2.1 目前的標記

- 尺寸：`MARK_DIAMETER_MM = 6` 的圓點，底下是 `MARK_BASE_DIAMETER_MM = 12` 的底色圓盤（`constants.ts:38-47`）。
- 位置：`computeMarkPositions`（`utils/layout.ts:103`）在格線外框的每個角落外側放一個標記，偏移 `markBaseRadiusPx`，順序為左上、右上、左下、右下。
- 紙張：`getContentBBox`（`utils/layout.ts:149`）把排版在每個標記周圍外擴 `markBaseRadiusPx`；當這個範圍加上 `PRINT_MARGIN_MM` 放不進紙張時，`StepPaper.tsx:48` 顯示 `paper_too_small` 警告。
- 繪製：有兩處各自畫出相同的兩個圓 — `utils/exportPdf.ts:80-84`（PDF）與 `CanvasManager.setMarks`（`CanvasManager.ts:246`，預覽）。
- 底色：`utils/markBase.ts` 從 app storage（`pnc-mark-base`）讀取 `{ color, enabled }`；底色關閉時 `getMarkBaseColor()` 回傳 null。

### 2.2 目前的偵測

- `detectMarkBlobs`（`utils/align/detectMarks.ts:24`）把影像送給 fluxghost 的 `detect_blobs`，面積範圍為印刷圓點面積的 0.7–1.3 倍，`min_circularity: 0.7`。
- `findAlignment`（`detectMarks.ts:84`）對色塊的每個 4 元子集、預期標記的每種排列都試一次（最多 C(20,4) × 24 次 Kabsch 擬合），保留在容許誤差內的擬合，選旋轉最小的。
- `smartMarkSweep.ts`（分區預覽機型）用沒有標籤的色塊建立假設：一對距離符合某對預期標記的色塊，或單一色塊假設為某個標記且旋轉接近 0°，再用指定位置的拍攝來確認。
- `refineMarkPatches.ts` 以每個標記為中心重拍一張，只保留 `REFINE_PATCH_SIZE_PX` 大小的方塊（`constants.ts:54`，12 mm）。

### 2.3 已經存在的 ArUco 零件

- `helpers/device/promark/calibration-tags.ts`：`TAG_PATHS` 存有 DICT_4X4_50 的 id 0–3，是以格為單位的 SVG path（`TAG_CELLS = 6`：4 × 4 資料格加一格邊框）。path 涵蓋的是 tag 的**黑色**格。id 的順序左上、右上、左下、右下（`CORNER_IDS`，第 21 行）與 `computeMarkPositions` 回傳的順序相同。
- fluxghost `auto_pnp.detect_tags(img, k, d, is_fisheye)`（`utils/camera/auto_pnp.py:65`）：Promark 校正用的 ArUco 偵測。無法直接使用：它預期的是**反相**的 tag（在黑卡上雕出亮色，`detectInvertedMarker = True`）、原始相機影像，並用 `k` / `d` 對角點做去畸變。Print and Cut 印的是正常（淺底黑色）的 tag，搜尋的是已經校正過的預覽影像。它唯一的呼叫者是 `cmd_auto_pnp_tags`（`api/camera_calibration.py:435`）。
- fluxghost `/ws/opencv`（`api/opencv.py`）已有一次性的 `detect_blobs` 與 `image_contour` 指令；`open-cv.ts` 有對應的 client 方法與 `checkOpenCvSupport`（第 253 行），後者用 1 × 1 的影像探測指令是否存在。

---

## 3. 目標與非目標

**目標**

1. 每張紙各自的標記類型，`dot`（預設）或 `aruco`，在列印前選擇，並隨紙張設定一起記住。
2. 用現有的 `TAG_PATHS` 把 ArUco tag 印進 PDF、畫在預覽中。
3. 相機對位依 id 配對 tag：不需搜尋對應、不需猜方向、沒有誤判的色塊。
4. 底色設定對兩種類型都照常運作。
5. 舊版後端平順降級：選項無法使用，圓點照常運作。

**非目標**

- AprilTag 或其他字典。
- 更動偏移校正流程（`calibration/`）：游標尺校正紙維持圓點。
- 用 tag 的四個角做更好的擬合，或用它的姿態輔助掃描（見 §10）。
- 讓使用者調整 tag 尺寸。
- 更動圓點偵測。

---

## 4. 情境

1. **用 tag 列印。** 床面或材料會產生假圓點的使用者，選擇 ArUco，匯出、列印、對位。
2. **重複執行。** 完成後存檔；重新開啟並選擇 *Continue to Alignment*，以當初列印時的標記類型對位已印好的紙。
3. **舊檔案。** 本功能之前存的 `.beam` 以圓點繼續。
4. **舊版後端。** 網頁版搭配沒有 `detect_tags` 的 fluxghost 時，無法選擇 ArUco。
5. **紙張轉了 180°。** 使用 tag 時，紙張會依實際擺放的方向對位。

### 4.1 驗收條件

**S1 — 用 tag 列印**

- 操作：在有 UV Print 圖層的檔案開啟 Print and Cut → 步驟 2（紙張）→ 把 *Mark type* 設為 ArUco → 步驟 3 → 匯出 PDF。
- 完成條件：
  - 步驟 2 的預覽顯示四個 tag，id 0–3 分別在左上、右上、左下、右下，每個寬 12 mm，黑色邊框完整。
  - PDF 以 100 % 列印後，每個 tag 量起來是 12 mm（± 0.2 mm），用一般的 ArUco 偵測器（DICT_4X4_50）都能解出預期的 id。
  - 步驟 4 的 *Align* 找到四個標記，疊圖落在拍到的紙張上，誤差在現有的容許誤差讀數之內。
- 邊界情況：
  - 切換類型會改變標記佔用的範圍：固定紙張尺寸時，`paper_too_small` 警告會相應出現或消失；選 *fit* 時紙張會變大。
  - 底色關閉：tag 列印時沒有底色方塊。底色開啟並選了顏色：每個 tag 底下有該顏色的方塊，步驟 3 的預覽也是同一個顏色。
  - 底色比門檻暗時，顯示和圓點相同的警告。
  - 格線複製：仍然是整個格線周圍四個 tag，不是每份一組。

**S2 — 重複執行**

- 操作：Finish、存檔、重新開啟、*Continue to Alignment*。
- 完成條件：繼續畫面畫的是 tag（不是圓點），對位搜尋的也是 tag。
- 邊界情況：使用者沒有改其他東西；沿用存檔時凍結的 `markPositions`。

**S3 — 舊檔案**

- 操作：開啟本功能之前完成的 `.beam`，*Continue to Alignment*。
- 完成條件：畫的和搜尋的都是圓點；沒有錯誤。

**S4 — 舊版後端**

- 操作：網頁版搭配沒有 `detect_tags` 的 fluxghost，開啟步驟 2。
- 完成條件：ArUco 選項停用，並提示需要更新後端；圓點照常運作。
- 邊界情況：以 tag 存檔的檔案在這種後端上繼續 → 對位失敗時的訊息指出是後端的問題，而不是籠統的「找不到標記」。

**S5 — 轉向的紙張**

- 操作：用 tag 列印，把紙張轉 180° 放置，Align。
- 完成條件：疊圖跟著紙張轉 180°。（用圓點時同樣的擺法會擬合在約 0°，切割位置是錯的；這個行為不變。）

**偵測失敗（所有類型）**

- 找到的預期 id 少於四個：對位失敗，行為與目前的「找不到標記」相同，log 記錄看到了哪些 id。
- 某個預期 id 出現不只一次（每張紙印的都是同一組四個 id，床面上留著裁下的邊角或上一張紙就會這樣）：每個 id 各取一個的每種選法，都對印刷的矩形擬合一次。剛好只有一種選法在容許誤差內就對位；沒有，或不只一種（兩張完整的紙，或多出來的方塊落在紙張自己那個方塊的容許誤差內），則同樣失敗。全圖搜尋與分區掃描遵循同一條規則。

---

## 5. 不可變動的行為

| 共用檔案 / 函式 | 呼叫者 — 必須維持的行為 |
|---|---|
| fluxghost `auto_pnp.detect_tags` | `cmd_auto_pnp_tags`（`api/camera_calibration.py:435`）— Promark 校正影像得到相同的 tag、相同的去畸變角點、相同的 rejected 數量 |
| fluxghost `api/opencv.py` `cmd_mapping` | `upload`、`sharpen`、`detect_blobs`、`image_contour` — 名稱、參數與回覆不變 |
| `helpers/api/open-cv.ts` | 銳化對話框 — upload / sharpen 流程不變；`computeContourPathD` — `imageContour` 不變；`detectMarkBlobs` — `detectBlobs` 不變；`PrintAndCut/index.tsx:32`、`calibration/index.tsx:21` — `checkOpenCvSupport('imageContour')` 探測不變 |
| `helpers/device/promark/calibration-tags.ts` | `PromarkTagFigure.tsx`、`buildTagScene`、`pairTags` — 只讀取，檔案不修改 |
| `interfaces/ILang.ts` + 23 個語言檔 | 只新增 key |
| `ResumeConfig`（`.beam` miscData `pnc`） | 本功能之前存的檔案 — 以圓點繼續；結構只多一個有預設值的欄位 |
| `markType: 'dot'` 的 Print and Cut | 所有既有流程 — 標記位置、PDF、預覽、偵測範圍、掃描、精修方塊尺寸與容許誤差都和現在相同 |
| `svgedit/autoAlign/imageContourDetection.ts`（新增 `setPaused`） | `autoAlign/index.ts` — 吸附物件照舊讀取 `contours` / `isEnabled()`；在 Print and Cut 對話框之外，預覽批次結束、預覽被清除、或偏好設定被打開時，偵測仍會執行。對話框佔用 store 期間不執行；放開時補跑一次，而且只在預覽有變動時才跑 |
| `PrintAndCut/store.ts` 的 `init` / `initFromConfig` / `reset` | 每個對話框入口（全新執行、繼續、偏移校正）— 進入時暫停，`reset` 時恢復；對話框若沒有 reset，吸附物件就拿不到新的輪廓 |
| `calibration/`（偏移校正） | `exportCalibrationPdf.ts`、`alignByCamera({ applyCalibration: false })` — 游標尺校正紙維持 6 mm 圓點與圓點偵測 |

---

## 6. 設計

### 6.1 標記幾何

| | 圓點 | ArUco |
|---|---|---|
| 標記 | 6 mm 圓盤 | 12 mm 方形 tag（6 格 × 2 mm） |
| 底色（佔用範圍） | 12 mm 圓盤 | 16 mm 方形（每邊一格留白） |
| 佔用範圍的一半 | 6 mm | 8 mm |
| 參考點（`markPositions`） | 圓心 | tag 中心 |

留白不是可有可無的：偵測器靠黑色邊框與周圍的對比找出 tag。不論有沒有印底色，這個範圍都會保留，圖稿和紙張邊緣因此不會碰到邊框。

`constants.ts` 新增一個查詢函式，所有為了排版而讀 `markBaseRadiusPx` 的地方都改讀它：

```ts
export type MarkType = 'aruco' | 'dot';
/** Half of the footprint a mark reserves on the sheet, in canvas px */
export const getMarkHalfSizePx = (markType: MarkType): number => ...
```

使用者：`computeMarkPositions` 與 `getContentBBox`（`utils/layout.ts`）、`zoomToMarks`（`CanvasManager.ts:238`）、`smartMarkSweep.ts:178-192` 的工作範圍邊界與分區包含檢查、`REFINE_PATCH_SIZE_PX`（`refineMarkPatches.ts`，目前 12 mm；tag 需要完整的 16 mm 佔用範圍再加餘裕 — 24 mm）。

### 6.2 狀態

`markType: MarkType` 放在 `SheetSetupState`（`store.ts:74`），預設 `'dot'`。這樣它就自動進入 `ResumeConfig`，而 `initFromConfig` 的 `{ ...initialState, ...config }` 讓舊的設定以 `'dot'` 繼續。

和底色不同，標記類型屬於紙張：印好的紙只能用和紙上圖樣相符的偵測器對位。所以它隨檔案儲存，不放在 app storage。

`setMarkType` 經過 `withFullBBox`，因為佔用範圍會移動標記。

### 6.3 繪製

用一個 builder 取代兩處手寫的圓形：

```ts
/** SVG markup of a sheet's marks (base, then mark), in canvas px */
export const buildMarksSvg = (marks: MarkPosition[], markType: MarkType, baseColor: null | string): string
```

- dot：現有的兩個 `<circle>`。
- aruco：可有可無的底色 `<rect>`（16 mm），再加 `<path d={TAG_PATHS[index]} fill="#000">`，transform 為 `translate(cx - 6 mm, cy - 6 mm) scale(2 mm)`。白色格不畫：它們露出的是底色，或是紙。

`exportPdf.ts` 嵌入這個字串；`CanvasManager.setMarks` 把它指定給 `marksGroup.innerHTML`。標記的 index 就是 tag 的 id。

白色格露出底色，代表深色底色降低 tag 對比的方式和圓點完全相同，所以現有的亮度警告不需要改。

### 6.4 UI

*Mark type* 這一列放在**步驟 2（紙張）**，不放在步驟 3 的底色開關旁邊：類型會改變佔用範圍，而紙張放不放得下的警告在步驟 2。在步驟 3 才改，可能讓排版超出使用者已經確認過的紙張。

選項顯示為 *Dot* 與 *Coded Square*（zh-tw 圓點 / 定位方塊）：「ArUco」對沒接觸過的使用者沒有意義，所以名稱直接說明它的外觀和用途。

定位方塊選項由 `checkOpenCvSupport('detectTags')` 決定是否啟用，在步驟 2 掛載時探測。已經以 tag 存檔的紙張，在沒有這個指令的後端上仍保持選取，繼續時不會悄悄變成圓點。

### 6.5 fluxghost：`detect_tags`

`/ws/opencv` 上新的一次性指令，上傳流程與 `detect_blobs` 相同：

```
→ detect_tags 152833 {"tag_size": 120}
← {"status": "continue"}
→ <binary>
← {"status": "ok", "tags": [{"id": 0, "corners": [[x, y], [x, y], [x, y], [x, y]]}, ...]}
```

- 影像解碼方式同 `detect_blobs`（PIL → RGB → BGR）。字典 DICT_4X4_50、正常極性、`CORNER_REFINE_SUBPIX`、不做去畸變：角點以上傳影像自己的 px 表示，從 tag 自己的左上角開始順時針排列。
- 可選的 json 參數：`tag_size`，tag 在上傳影像中的邊長（px）。有它時，自適應二值化的視窗分三次從一格跑到三格。OpenCV 的預設值（3 / 13 / 23 px）比 120 px tag 的一格（20 px）還小：在 beamo II 的精修影像上，兩個 tag 斑駁的黑色被打散，找不到四邊形；加上 `tag_size` 後同一張影像四個都找得到，縮小到 0.35 倍也一樣。
- 找到的每個 tag 都回傳，重複的 id 也包含在內；篩選是 client 的工作（與 `auto_pnp.detect_tags` 相同的約定）。
- 實作：把偵測器呼叫從 `auto_pnp.detect_tags` 拆成一個回傳原始角點的 helper，以極性和忽略邊距為參數；`auto_pnp.detect_tags` 保持原本的簽章，在上面加去畸變。Promark 的 `TAG_IGNORED_MARGIN = 0.33` 是為了雕刻的燒灼擴散而設，不沿用：列印的 tag 使用 OpenCV 的預設值。

### 6.6 beam-studio：偵測與配對

`open-cv.ts`：`detectTags(blob, { tag_size })` 以及 `ProbeableCommand` 中的 `'detectTags'`；三個上傳指令共用一個私有的 `uploadCommand`。

`utils/align/detectMarks.ts`：

- `detectMarkPoints(blob, ratio, markType)` → `DetectedMark[]`（`Point` 加上可選的 `id`），兩種類型共用。tag：`tag_size = TAG_SIZE_MM × dpmm × ratio`，id 大於 3 的捨棄，中心 = 四個角的平均（預覽影像已校正，所以平均就是中心）。
- 依 id 配對：預期標記 *i* ↔ tag id *i*。四個都剛好出現一次 → 呼叫一次 `fitRigidTransform`，以相同的容許誤差檢查。缺少某個 id → 不擬合。某個 id 出現不只一次 → 每個 id 各取一個的每種選法都擬合一次（最多 `MAX_TAG_CHOICES` 種），只有它是唯一在容許誤差內的擬合時才算數。`detectedCount` 是看到的預期 id 數量。
- `detectFromBackground` 依 `markType` 分支；回傳型別（`MarkSearch`）不變，所以 `capture.ts` 和 `alignByCamera.ts` 除了把類型往下傳之外不需要新的分支。

`smartMarkSweep.ts`：假設機制保留。使用 tag 時每個點都帶著自己的標記 index，所以成對鎖定只考慮兩個 id 所指的那一對，單點錨定則略過它的優先順序清單。旋轉限制（`MAX_SMART_ANGLE_RAD`）不再套用於依 id 配對的擬合。假設會挑選落在預測位置的那個方塊；當掃描看過同一個 id 兩次（`hasRepeatedId`）時，只有在 `findAlignment` 對所有看到的點也認定只有一種選法的情況下，才回傳它確認的標記。

tag 必須完整才解得出來，而在小的分區（beamo：約 45 mm）上它常常橫跨兩張。使用 tag 時，每張分區會連同相鄰分區已經貼上的部分一起搜尋，範圍是一個 tag 的寬度（`2 × markReachPx`）；圓點維持只搜尋分區本身，被分區邊緣切到的色塊照舊被濾掉。

掃描一次貼上一張分區，吸附物件的偵測把每一張都當成一個完成的批次（每張跳一次「偵測物件中」的提示）。對話框開啟期間，store 會暫停它（§5）。

`alignLog`：`run` 記錄 `markType`；`detect` 記錄看到的 id。

---

## 7. 資料約定

- **`.beam` miscData `pnc`**（`ResumeConfig`）：`+ markType: 'aruco' | 'dot'`。沒有此欄位 = `'dot'`。
- **fluxghost `/ws/opencv`**：`+ detect_tags <file_length> [<json_params>]`（`tag_size`，可選）→ `{status: 'ok', tags: [{id: number, corners: [[number, number] × 4]}]}`。文件在 `../fluxghost/docs/api/opencv.md`；由 `tools/ws_smoke.py` 涵蓋。
- **Tag ↔ 標記對應**：id 0 左上、1 右上、2 左下、3 右下 — 即 `markPositions` 的 index。固定不變；印好的紙依賴它。
- **i18n**：`print_and_cut.mark_type`、`mark_type_dot`、`mark_type_aruco`、`mark_type_unsupported`、`alignment.refine_failed`、`alignment.duplicate_marks`（有不只一組 tag 符合時，取代 `detect_failed` 顯示）。

---

## 8. 上線 — PR 計畫

1. **fluxghost #132** — 帶 `tag_size` 的 `detect_tags` 指令、共用的 `find_tags` helper、`docs/api/opencv.md`、以產生的 tag 紙張做的 `ws_smoke.py` 檢查。它的發行版本決定最低後端版本。
2. **beam-studio** — 一個 PR，逐 commit 審查：依標記類型排版、繪製與步驟 2 的選項、偵測與 id 配對、`tag_size`、外擴的分區搜尋、暫停物件偵測、skill 更新（`.agents/skills/print-and-cut/SKILL.md`）。

---

## 9. 未決事項

1. **Tag 尺寸。** 12 mm（一格 2 mm）。2026-12-10 量測：beamo II 全幅照與 beamo 分區掃描都找到四個 tag（在 10 px/mm 下 tag 寬約 119–120 px）。仍待確認：各支援機型在分區預覽，以及全幅照的床面角落的解碼率。如果全幅照失敗，就加大 tag，或依靠現有的雙模式退回分區掃描。
2. ~~**選項放在哪裡。**~~ 步驟 2（§6.4），名稱為 *Coded Square* / 定位方塊（2026-12-10）。
3. **記住上次的標記類型。** 提議：不記 — 每次全新執行都預設 `dot`。總是需要 tag 的使用者每次都得選；若有人要求，把上次的選擇存進 app storage（像底色一樣）是個小的後續項目。
4. **中心或角點。** 提議：以四個 tag 的中心擬合，讓容許誤差與擬合讀數對兩種類型的意義相同。12 mm 的 tag 中心是否和色塊質心一樣可重複，尚未量測；在宣稱 ArUco 精度相同之前，先和偏移校正的重複精度比較。
5. ~~**偵測器參數。**~~ 二值化視窗跟著 `tag_size`（§6.5，2026-12-10）；預設值失敗的方向和原本預期的相反：對 120 px 的 tag 來說是太小，不是太大。Promark 的格邊距（`perspectiveRemoveIgnoredMarginPerCell = 0.33`）刻意不沿用（2026-12-10 同意）：它補償的是燒灼擴散，而在 2 mm 的格上會剩下太少像素可讀。`find_tags` 保留它作為參數；如果印表機的墨水暈染降低了解碼率，這是第一個該試的東西。

---

## 10. 風險與後續

- **特徵比圓點小。** 2 mm 的格是圓點直徑的三分之一。會暈染的印表機，或印在有紋理材料上的 UV 列印，可能讓格子糊在一起。圓點仍是備案，選項中也這樣說明。
- **透明材料放在深色床面上且底色關閉。** 白色格變成床面的顏色，tag 解不出來。底色預設開啟；不打算另加防護。
- **後續：由單一 tag 取得姿態。** 一個 tag 的角點就能給出位置和旋轉，可以在第一張掃描分區之後就定出其他所有標記。不在本次範圍：掃描在兩個標記之後就已經能鎖定。
- **後續：16 點擬合。** 使用所有角點能進一步平均相機雜訊；但會改變殘差的意義，需要另外檢討容許誤差。
- **後續：偏移校正紙上使用 tag。**
- **第二次偵測失敗不再顯示為完美擬合。** 精修方塊重拍之後會再偵測一次標記；如果失敗，`alignByCamera` 退回第一次的結果。以前會回報成功且誤差為 0（找到的標記對自己擬合）；在 beamo II 加入 `tag_size` 之前出現過，四個 tag 在方塊中丟了兩個。現在 store 的 `isRefineFailed` 會在對位步驟顯示警告，略過成功提示，讀數顯示的是那次被拒絕的重新偵測。圓點同樣適用。略過精修的機型，讀數仍然是 0。
- **在沒有 `detect_tags` 的後端上繼續 tag 紙張**：`alignByCamera` 先探測指令，顯示 `mark_type_unsupported`，而不是讓相機跑完才得到「找不到標記」。
- **儲存的 Print and Cut 偏移會讓疊圖離開照片，這是設計上的行為。** 它顯示的是雷射會落在哪裡。在把偏移存在 app storage 的機型（beamo）上，過期的值看起來和偵測錯誤一模一樣：四個標記偏移量完全相同；`calibration-offset` 這筆 log 可以分辨兩者。
- **後續：半像素慣例（兩種標記類型，不屬於本功能）。** 測試 tag 時量到兩個固定偏移，都來自把 OpenCV 的像素中心座標和從像素角落起算的畫布混用。兩者方向相反，必須在獨立的 PR 中一起修：
  - *標記偵測*：`detectMarkPoints`（`utils/align/detectMarks.ts`）把 fluxghost 回傳的中心直接當畫布座標用，所以每個標記都比影像顯示的位置偏左上 0.5 px（10 px/mm 下為 0.05 mm）。畫在第 200–320 像素的 tag，回報的中心是 259.5。
  - *魚眼攤平*：`build_grid_map`（fluxghost `utils/camera/corner_detection/apply_points.py`）把床面位置 x mm 放在輸出像素 index x × 5，而預覽從畫布 (0, 0) 畫這張影像，所以魚眼機型的全幅與分區預覽大約偏右下 0.1 mm。以合成的針孔相機與面積取樣的方塊量測：x 方向 +0.08 mm、y 方向 +0.10 mm，尺寸不變。未以真實的魚眼參數量測。預覽是以相機位置為中心的照片的機型（beamo、Beambox）不受影響：它們的相機校正會吸收固定偏移。
  - 在魚眼機型上兩者部分抵銷（約偏右下 0.05 mm）；只修偵測會讓它加倍。Print and Cut 偏移校正與手動調整的相機偏移都會吸收目前存在的偏移，所以修正會讓每台已校正的機器偏移相同的量，需要在發行說明中請使用者重新校正。在 beamo 的紙張上把疊圖移動 0.05 mm 幾乎看不出來（2026-12-10），所以留待獨立的 PR。

---

## 11. 測試計畫

對應 §4.1。

- **單元測試（beam-studio）**：各標記類型的 `computeMarkPositions` / `getContentBBox`；各類型與底色狀態的 `buildMarksSvg`；id 配對（四個都有、缺一個、多出一個不相干的、兩個都符合、兩張完整的紙、忽略外來的 id、180° 擺放）；`initFromConfig` 搭配沒有 `markType` 的設定；現有的圓點測試不變。
- **fluxghost**：`ws_smoke.py` — 含 tag 0–3 的產生影像回傳四個 id，角點誤差在 1 px 內；沒有 tag 的影像回傳空清單；`ALL PASS`。Promark 的 `auto_pnp_tags` fixture 在拆出 helper 前後輸出相同。
- **手動**：在一台分區預覽機型與一台全幅機型上跑 S1–S5；用尺檢查列印尺寸；底色開 / 關 / 灰；格線 2 × 2；紙張 *fit* 以及剛好放得下的 A4。
- **決策 1 的硬體矩陣**：各機型與預覽模式下 12 mm tag 的解碼率，量測後記錄在本 PRD。
