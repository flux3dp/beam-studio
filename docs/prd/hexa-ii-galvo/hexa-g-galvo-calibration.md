# PRD: HEXA G 振鏡場鏡校正（打圖樣 → 拍照 → 解算 → 套用 → 拼接驗證）

| | |
|---|---|
| **Status** | Implemented (unverified on hardware)，2026-10-28。PR A（BeamOS `paths` + `mb_exec`）、PR B/D（Beam Studio）、PR C（fluxghost）已寫完並通過單元測試；整條閉環尚未上機，目的是一口氣在實機驗證「用雷射頭相機取代平台掃描機」是否可行。**2026-11-20 審查拍照／拼接與 L 框出光方式，改動規劃在 §7.12，尚未實作。2026-11-27 本輪畸變校正的測試條件見 §7.13。** |
| **Author** | EstherFu |
| **Created** | 2026-10-28 |
| **Target product** | Beam Studio（desktop + web），機型 `fhx2galvo`（HEXA G） |
| **Owner area** | 機器工作流程 / 振鏡設定（`components/dialogs/promark/`）、裝置通訊（`helpers/device/`、`helpers/api/control.ts`）、相機（`actions/camera/preview-helper/`、`helpers/api/camera.ts`、`helpers/api/open-cv.ts`） |
| **Related code** | 振鏡直接驅動：`packages/core/src/web/helpers/device/galvoExec.ts`；串聯／解聯：`packages/core/src/web/helpers/device/galvoLaserMode.ts`；對話框：`packages/core/src/web/app/components/dialogs/promark/GalvoSettings.tsx`、`GalvoManualBlock.tsx`；控制通道：`packages/core/src/web/helpers/api/control.ts`、`packages/core/src/web/helpers/device-master.ts`、`packages/core/src/web/interfaces/IControlSocket.d.ts`；模組偏移：`packages/core/src/web/helpers/device/moduleOffsets.ts`；龍門行程：`packages/core/src/web/helpers/device/gantryTravelRange.ts`、`galvoHeadConnection.ts`；區域拍照：`packages/core/src/web/app/actions/camera/preview-helper/RegionPreviewMixin.ts`、`Bb2Hx2PreviewManager.ts`、`packages/core/src/web/helpers/api/camera.ts`；拍照流程先例：`packages/core/src/web/app/components/dialogs/PrintAndCut/utils/align/`（`previewSession.ts`、`capture.ts`、`refineMarkPatches.ts`）；opencv 客戶端：`packages/core/src/web/helpers/api/open-cv.ts` |
| **External repos** | `BeamOS_NX_backend`：`fluxmonitor/controller/tasks/galvo_exec.py`（新增 `paths` op）、`control_task.py`（已有 `MB:` 直通，不改）；協定 `docs/agents/HX2_GALVO_PROTOCOL.md`。`fluxghost`：`fluxghost/api/camera.py` + `utils/camera/perspective.py`（高解析度重映射）、`fluxghost/api/opencv.py`（新增 `solve_galvo_coupon`）；改完要跑 `uv run python tools/ws_smoke.py`。`swiftray`：本 PRD 不改，§12 的 tile 順序變更才會動到 |
| **Companion doc** | 工廠流程原稿 `~/Desktop/correction.html`（「HX2 場鏡校正操作流程」，2026-10-27），不進 repo。圖樣規格（§7.2）與解算方法（§7.8）由它轉寫 |

---

## 1. Summary

工廠目前用一份 Python 腳本加平台掃描機做 HEXA G 的場鏡畸變校正：振鏡在深色紙上打 9×9 格點 coupon，噴嘴在周圍打 8 個 L 當尺規，掃描後解算出場的 X／Y 尺度、正交度與殘差，再調卡上的八項 manual 修正值。最終目標是振鏡 tile 之間可以完全貼合拼接：110 場鏡打一個 100 的方框、龍門 X 右移 100 再打一個、Y 下移 100 再打一個，邊要共線。

這份 PRD 把整條流程搬進 Beam Studio，一次做完五個階段，在實機驗證最終結果是否可行：

- **A 打圖樣**：振鏡打 coupon、噴嘴打 L 框，與工廠流程逐筆相同。
- **B 拍照**：用雷射頭相機分格拍 coupon 區域，拼成一張床座標 mm 的影像。
- **C 解算**：fluxghost 新端點照工廠文件的方法算出尺度、正交度、殘差。
- **D 套用**：畫面顯示結果，建議新的 scaleX / scaleY，一鍵套到畫面上的振鏡參數，再打一張驗證。
- **E 拼接驗證**：三個 100 mm 方框配龍門移動，檢查最終目標。

開發期間全部放在「振鏡設定（CO2 振鏡）」對話框的一個 dev 區塊裡，需 `fhx2galvo-dev` 旗標。正式版傾向改成像相機校正、模組校正那樣的獨立分步驟彈窗（決策 6，體驗後定）。

**最大的未知數在 B**：雷射頭相機實測只有 5 到 7 px/mm，平台掃描機是 23.6 px/mm（§2.3）。所以 B 不是單張全幅照，而是分格近拍、只留每格中央、以高於原生的 px/mm 重映射後拼接；能不能用，由 C 裡 L 框的自我檢查（擬合 RMS < 0.5 mm）直接判定。

## 2. Background & current state

### 2.1 工廠流程（correction.html）

一輪：準備（切光路、量平整度、對焦）→ 雕刻（coupon + L 框）→ 平台掃描 600 dpi → 解算 → 更新八項 manual 修正，回到第 1 步再打一張驗證。本 PRD 涵蓋雕刻、掃描、解算、更新四段，準備段不在範圍（§3）。

### 2.2 Beam Studio 與機器端已有的東西

- **直接驅動振鏡卡**：`galvoExec.ts` 透過 control_task 的 `galvo_exec` 送 JSON，機器端 `galvo_exec.py:build_records()` 展開成 BSL list。目前只有 `goto`、`frame`、`dot` 三種 op。每次都帶完整 optics（15 個鍵），所以可以用畫面上的參數試打而不存檔（`toGalvoOptics`，`galvoExec.ts:28`）。
- **串聯／解聯**：`galvoLaserMode.ts` 的 `connectGalvoHead` / `disconnectGalvoHead` / `ensureGalvoHeadDisconnected`。機器端 `control_task.py:609` 的 `galvo_mode` 會歸零、過床、串聯、`$HX`、釋放馬達，再設 `M136P259Q10`、`M136P174`、`M136P310Q1`、`M136P311Q1`；限位已到位時跳過機械動作只重送授權位元。**它不碰氣閥 `M136P312` 也不開泵 `M136P3`**。
- **主板直通**：`control_task.py:700` 接受 `MB:<gcode>` 直送主板，但主板的回覆走 `_send_to_handler`，在 TCP 介面（fluxghost 連機器用的就是 TCP）整個被丟掉（`control_task.py:798-820`），所以 Beam Studio 送了也收不到回覆。本 PRD 因此在 control_task 加了 `mb_exec <gcode>`（§7.5b）：送一行、用既有 `running` / `last_result` 機制等主板 ok，結果由 `get_result` 讀回。`MB:` 直通本身不動。
- **Raw 模式**：`control.ts` 有 `rawHome`、`rawMove({x,y,f})`（11 處呼叫）、`rawSetLaser({on,s})`、`M136P173/174` 的雷射模式指令（`control.ts:1626`）、`rawSetAirPump`、`rawLooseMotor`。`rawMove` 不帶 S。
- **模組偏移**：振鏡場心相對噴嘴就是 `toolhead_shift`，對話框開啟時用 `getModuleOffsets({ module })` 讀進來（`GalvoSettings.tsx:301`），每顆頭各一組；預設值在 `moduleOffsets.ts:40-42`，CO2 與 MOPA 目前都是 `[0, 0]` 佔位（TODO 待確認）。`field.offsetX/Y` 在 HEXA G 固定為 0（`galvoConfig.ts:16`）。
- **兩顆振鏡頭**：對話框依模組開啟（`showGalvoSettings(device, module)`，`menuDeviceActions.tsx:359,362`），整份 state 與每個指令都帶 `module`。差異只有四處：串聯模式 `connectGalvoHead(module)` 對應 `galvo_mode` / `mopa_mode`（`galvoLaserMode.ts:19-20`；`mopa_mode` 送 `M136P259Q11` 與 `M136P310Q0`，且機器未偵測到 MOPA 頭時回 `error: not a mopa head`，`control_task.py:646-657`）；`galvo_exec` 的 `head` 帶模組 id 12 / 13，脈衝由 `galvo_exec.py:pulse_for` 依頭別決定（MOPA 25 kHz、350 ns，功率直接給卡）；機器上的設定鍵 `galvo_co2` / `galvo_mopa`（`galvoConfig.ts:59-60`）；軸向預設 CO2 `invertX = invertY = true`、MOPA 全 `false`（`galvoConfig.ts:72-73`）。龍門行程 `getGantryTravelRange(model)` 是兩顆頭邊界的聯集（`module-boundary.ts:27-28`，CO2 右扣 50、MOPA 右扣 100，皆為佔位），不分模組。
- **龍門行程**：`gantryTravelRange.ts` 已把機器報的 `galvo_work_range` X 扣掉 30 mm；`getGalvoHeadConnectedFeedrate()` 給串聯時的龍門速度上限。
- **區域拍照**：`RegionPreviewMixin.regionPreviewAtPoint(x, y)` 把頭移到 `getPreviewPosition` 算出的位置、`getPhotoAfterMoveTo` 拍一張、`preprocessImage` 後畫到預覽底圖。Print and Cut 的 `previewSession.ts`（`ensureRegionPreview`）、`capture.ts`、`refineMarkPatches.ts` 是「在指定點拍照並取回影像」的現成寫法；`refineMarkPatches` 的註解說明了為什麼要把相機對準目標再拍：區域預覽的精度在影像中央最高。
- **fluxghost 影像處理**：相機端點 `require_frame` 回傳的是已做魚眼與透視校正的影像，輸出比例由 `utils/camera/constants.py` 的 `DPMM = 5` 決定（`perspective.py:107`），也就是 5 px/mm。opencv 端點只有 `upload` / `sharpen` / `detect_blobs` / `image_contour`；camera-calibration 端點有 `remap_image`（只去畸變、不做透視）。沒有任何格點或仿射解算。
- **校正圖樣的先例**：相機校正用 `deviceMaster.doHexaGCalibration()` 上傳固定 fcode 由噴嘴打點；模組校正對振鏡頭仍是 TODO（`ModuleCalibration.tsx:83`）。

### 2.3 相機解析度（2026-10-28 實測反推）

`LaserHeadFisheyeCalibration.tsx` 的 `HEXA_G_IMAGE_POINTS` 是真機校正照片上的像素座標（補邊後 5600×4200 座標系，原生 3264×2448）。校正圖樣 x 跨 220 mm、y 跨 100 mm：

| 位置 | 實際距離 | 像素跨距 | 解析度 |
|---|---|---|---|
| 近排 y = 200 | 220 mm | 1543 px | 7.0 px/mm |
| 遠排 y = 300 | 220 mm | 1195 px | 5.4 px/mm |
| 縱向 | 100 mm | 約 500 px | 5.0 px/mm |
| 平台掃描機 | 600 dpi | | 23.6 px/mm |

0.3 至 0.5 mm 寬的刻痕只剩 1.5 到 3.5 px。工廠文件靠溝壁幾何中點、6.5–11 mm 連通區塊的做法，單張全幅照片做不到，所以 B 階段分格近拍。而 fluxghost 預設 5 px/mm 的重映射會再丟掉一半資訊，所以 B 需要更高 DPMM 的重映射（§7.6）。

### 2.4 為什麼 coupon 不走 swiftray 出 fcode

coupon 含 roll 後跨 ±53.39 mm，超過 `galvo_block` 預設 100×100，會被切成多個 block，接縫誤差會混進量測。`galvo_exec` 沒有分塊，整張 coupon 在同一個龍門站位打完。

## 3. Goals & non-goals

**Goals**

1. A：一鍵打出工廠流程的振鏡 coupon 與 8 個 L，筆畫方向、roll、順序與文件一致；coupon 套用畫面上的參數，不需先存檔。
2. B：一鍵用雷射頭相機拍完 coupon 與 L 框區域，拼成床座標影像，使用者看得到拼接結果。
3. C：fluxghost 解算出 scale_x、scale_y、skew、仿射殘差、原始誤差、validation 誤差、L 框比例尺與自我檢查、振鏡場心在 L 框中的位置。
4. D：結果顯示在對話框內；一鍵套用建議的 scaleX / scaleY 到畫面參數；輪次歷史留在對話框內供比對（建議值每輪只用當輪量測，按比例換算，§7.9）。
5. E：一鍵打三個 100 mm 方框配龍門移動，給最終目標一個直接檢查。
6. 每顆按鈕自理串聯／解聯與相機模式，使用者不需要記順序。
7. 龍門往負方向移動的 backlash 補償，用旗標 gate 住。
8. CO2 振鏡與 MOPA 振鏡走同一條流程、同一套程式；差異只在對話框傳進來的 `module`：串聯模式、`head` id 與脈衝、設定鍵、預設模組偏移與軸向。

**Non-goals**

- 平整度量測、對焦（SP100、Z 軸）、振鏡 X/Y offset 的能量平衡。工廠流程的「準備」段，之後另開。
- 9×9 網格表（`set_gridcor`）：bsl 沒有實作，工廠文件也列為未完成。另開 `galvo-grid-correction.md`（2026-11-03）。
- 正式版的分步驟彈窗、i18n（dev 區塊沿用未翻譯慣例）。
- swiftray 的 tile 順序變更。
- 解算的第二種做法「原始影像上找特徵、逐點經相機模型映射」，只在 §12 當 B 失敗時的備案。

## 4. Scenarios

**S1 完整一輪**：工程師放一張 ≥ 180×180 mm 深色紙，開振鏡設定，填場心落點，依序按「打 coupon」「打 L 框」「拍照」「解算」。畫面顯示 L 框自我檢查通過、node 81 個、scale_x / scale_y / skew 與殘差。按「套用建議」，畫面上的 scale 改了，換一張紙再按「打 coupon」開始第二輪。

**S2 試參數不存檔**：改畫面上的 scale / bulge / skew / trapezoid，不按儲存，直接按「打 coupon」，打出來的是改過的參數。按儲存才留在機器。

**S3 掃描機交叉驗證**：S1 打完的紙拿去平台掃描機跑工廠腳本，數字應與 Beam Studio 解算一致到工廠文件的量測雜訊等級（0.012 mm）加相機誤差；差異就是相機路徑的誤差。

**S4 拼接驗證**：修正值收斂後按「拼接驗證」，三個 100 方框打完，目視或拿尺看三條共用邊是否共線。

**S5 中途失敗**：coupon 途中卡回 `fail`、授權讀回不是封閉域、拍照被 ESC 取消、解算回 L 框自我檢查不過，畫面各自跳錯並說明這張紙作廢或哪一格沒拍到；氣泵關閉、相機模式結束；頭的串聯狀態維持當下。

## 5. Acceptance criteria

**AC1 入口**：`localStorage['fhx2galvo-dev'] = 'true'` 且文件機型為 HEXA G 時，振鏡設定的 CO2 振鏡與 MOPA 振鏡兩個對話框都出現「校正（dev）」區塊，內容與操作完全相同；旗標關閉時都不出現。區塊內每個動作都用對話框的 `module`，不寫死 `GALVO_CO2`。MOPA 對話框在機器未裝 MOPA 頭時，按任何振鏡按鈕都在串聯那步得到機器回的 `error: not a mopa head` 並跳錯，不會打到 CO2 頭。

**AC2 場心落點與站位**：X、Y 兩個輸入（床座標 mm，Y 向下），預設 100 / 100。唯讀顯示「龍門站位 = 落點 − 模組偏移」，模組偏移是**這個對話框那顆頭**的 `toolhead_shift`（CO2 與 MOPA 各自一組，所以同一個落點在兩個對話框算出的站位不同）。站位超出 `getGantryTravelRange` 時 A 與 E 的按鈕停用並顯示原因。

**AC3 打 coupon**：依 §7.3 執行；紙上有 §7.2 全部 102 個特徵；用工廠解算跑，node 81 個、L 頂點 ≥ 6、identity 可判方向。卡回 `fail`、授權讀回不符、站位移動失敗時跳錯誤並指出失敗的步驟。

**AC4 打 L 框**：依 §7.4 執行；打 8 個 L，頂點在場心落點 ±70 的方框上，角上兩臂朝中心、邊中點在自己所在軸上那一臂朝 +；預設一趟，趟數 n 時每趟前 `$H`。

**AC5 拍照**：依 §7.6 執行；進度顯示 i/n；ESC 可取消，取消在當前那格拍完後生效；完成後對話框內顯示拼接影像縮圖，影像為 20 px/mm、覆蓋場心落點 ±90 mm，並列出被行程擋住而偏離瞄準點或整格留白的格子（不中止）；相機傳回的影像尺寸不是格寬 × 20 px/mm 時整次失敗並說明是 fluxghost 太舊。拍完後每個階段的影像都留在執行 fluxghost 那台電腦的 `~/Downloads/fluxghost-frames/<時間>/`：原始 JPEG、校正後的 remap、各格裁下的 patch、拼接圖與 capture.json；對話框顯示該資料夾。

**AC6 解算**：依 §7.8 執行；成功時顯示 §7.9 的全部輸出量；L 框自我檢查不過時顯示「尺規無效」與原因（頂點數、跨距、RMS），不顯示尺度數字。

**AC7 套用建議**：按下後畫面上的 x.scale、y.scale 變成 §7.9 的建議值，其他六項不動；輪次歷史表多一列；對話框關閉不儲存時機器上的 `galvo_co2` / `galvo_mopa`（依對話框模組）不變。

**AC8 拼接驗證**：依 §7.10 執行；三個方框左上角分別在場心落點 + (−50, −50)、(+50, −50)、(+50, +50)；第二個方框左邊與第一個右邊重合、第三個上邊與第二個下邊重合。

**AC9 串聯與相機模式自理**：五顆按鈕以任意順序按，都不需要先按 Connect / Disconnect 或開預覽；進行中互斥（共用 `pending`）。

**AC10 backlash 旗標**：`fixBacklash` 開啟時，任何讓龍門在某軸往負方向的定位動作先走到「目標 − 5 mm」再正向走到目標；關閉時直接走。旗標在區塊內有勾選框，存本機。

**AC11 既有行為**：Mark / Preview / Move / Dot / Connect / Disconnect 的 payload 不變；相機預覽（`require_frame` 不帶選項）的輸出影像不變。

**AC12 一輪時間**：A 到 D 不含換紙，串聯／解聯各一次，在 10 分鐘內。

## 6. Must not change

| 共用檔案 | 改動 | 呼叫者 — 必須維持的行為 |
|---|---|---|
| `helpers/api/control.ts` `rawMove` | 新增可選 `s` | `camera/common/moveLaserHead.ts`、`LaserHeadFisheyeCalibration.tsx` 的預覽外框、`SolvePnP.tsx`，共 11 處 — 不傳 `s` 時送出字串逐字相同 |
| `helpers/api/control.ts` | 新增 `controlTaskMainboard`（送 `mb_exec <gcode>`） | `setGalvoLaserMode` / `galvoExec` / `galvoStop` / `getControlTaskResult` / `stopControlTask` 不受影響；`useWaitAnyResponse` 配對邏輯不改 |
| `helpers/api/swiftray-control.ts` | 新增 `controlTaskMainboard` 丟出不支援 | Promark 經 swiftray 的流程不受影響 |
| `interfaces/IControlSocket.d.ts` | 新增方法宣告 | 兩個實作都補 |
| `helpers/device-master.ts` | 新增 `controlTaskMainboard` 轉呼叫 | 其他 galvo 轉呼叫（`:1175-1190`）不變 |
| `helpers/device/galvoExec.ts` | 新增 `galvoPaths`、`mainboardLine`、`awaitControlTaskResult`（`awaitGalvoResult` 改為包它）；`galvoFrame` 新增可選 `size` | `GalvoSettings.tsx` 的 `galvoFrame` / `galvoGoto` / `galvoDot` payload 逐鍵相同（不傳 `size` 時 rect 仍是整個 workarea）；`galvoLaserMode.ts` 的 `resetGalvoGoto` 不變 |
| `helpers/api/camera.ts` | `sendOneShot` / `oneShot` 新增第二參數 `dpmm` | `getLiveStreamSource` 的輪詢、`device-master.takeOnePicture` 不傳時送 `require_frame` / `require_frame l` 原字串 |
| `helpers/device-master.ts` | `TakePictureOptions` 加 `dpmm`，`takeOnePicture` 透傳給 `oneShot` | `Bb2Hx2PreviewManager.ts:347`、`Beamo2PreviewManager.ts:254,264`、`AdorPreviewManager.ts:88` 與所有 `takeOnePicture()` 呼叫 — 不傳時行為不變 |
| `actions/camera/preview-helper/BasePreviewManager.tsx` | `getPhotoAfterMoveTo(x, y, opts?)` 透傳 `opts` 給 `getPhotoFromMachine` | `RegionPreviewMixin.regionPreviewAtPoint`、`BeamPreviewManager.ts:236`、`retakeContourPreview.ts:119`、`DiodeCalibration`、`CameraCalibration` 三步 — 不傳時行為不變 |
| `actions/beambox/preview-mode-controller.ts` `getPhotoAfterMoveTo` | 多一個可選 `opts` 透傳 | 既有六處呼叫者不傳 — 行為不變 |
| `interfaces/PreviewManager.d.ts` | `getPhotoAfterMoveTo` 簽名加可選 `opts` | 實作它的 manager 都只多一個可選參數 |
| `helpers/api/open-cv.ts` | 新增 `solveGalvoCoupon` | `detectBlobs` / `imageContour` / `sharpen` 與 `need_upload` 重送流程不變；Print and Cut 不受影響 |
| `components/dialogs/promark/GalvoSettings.tsx` | 加入新區塊、`GalvoAction` 多五個值 | 既有六個 handler、`run()` 的狀態檢查、關閉時 `releaseGalvoControl` 不變 |
| fluxghost `api/camera.py` `require_frame` | 新選項 `d<dpmm>` | `require_frame` / `require_frame l` 的輸出與現在逐位元組相同（`preview_downsample`、低解析度路徑不改） |
| fluxghost `utils/camera/perspective.py` `apply_perspective_points_transform` | 新 kwarg `dpmm=DPMM` | 所有既有呼叫者不傳 → 輸出不變 |
| fluxghost `api/fisheye_camera_mixin.py` `handle_fisheye_image` | 新 kwarg `dpmm=DPMM`：v1 參數轉給 `apply_perspective_points_transform(dpmm=)`，v2/3/4（HEXA 用的 V4）轉給 `corner_detection/apply_points.py` 既有的 `perspective_pixel_per_mm=` | 不傳時兩條路徑輸出不變；v2 的 150 px padding 是像素單位，不隨 dpmm 縮放 |
| fluxghost `api/opencv.py` | 新增 `solve_galvo_coupon` | 既有四個指令不變；`cmd_mapping` 只加不改 |
| BeamOS `galvo_exec.py` `build_records` | 新增 `paths` 分支；`estimate_ms` 計入 ENABLE/DISABLE 的 moDelay（本檔送 0，估值不變） | `goto` / `frame` / `dot` 與 `_prologue` 不變（測試有 snapshot） |
| BeamOS `control_task.py` | 新增 `mb_exec` 指令與 `mb_exec_lines` 狀態；`on_mainboard_message` 在 mb_exec 進行中先交給它 | `galvo_mode` / `mopa_mode` / `default_mode` / `galvo_exec` / `get_result` / `stop` / `MB:` 直通不變；非 mb_exec 時主板訊息走原路 |
| `interfaces/IStorage.d.ts` | 新增 `'galvo-fix-backlash'?: boolean` | 其他鍵不變 |

不碰：`galvoLaserMode.ts`、`galvoConfig.ts`、`moduleOffsets.ts`、`gantryTravelRange.ts`、`galvo-dev-settings.ts`（backlash 旗標不放這裡，見 §7.11）、`RegionPreviewMixin.ts`、Print and Cut 的任何檔案（只引用 `previewSession.ts`）。

新增檔案（不在上表）：`helpers/device/galvoCoupon.ts`（+spec）、`helpers/device/galvoCalibration/{backlash,mark,capture,captureGrid,solve}.ts`（backlash / captureGrid / solve 有 spec）、`components/dialogs/promark/GalvoCalibrationBlock.tsx`；BeamOS `fluxmonitor/controller/tasks/mb_exec.py`（+tests）。

## 7. Design

### 7.1 UI：「校正（dev）」區塊

放在 `GalvoManualBlock` 之後，同樣的 `blockStyles.block` + `full-row`，標題「Calibration (dev)」。由上到下：

- 場心落點 X / Y（`UnitInput`，mm，預設 100 / 100）；唯讀一行 `Gantry station: (x, y)`，超出行程時紅字並停用 A、E 的按鈕。
- 第一列按鈕：**Mark coupon**（功率、速度沿用上方「標記參數」，說明註明建議 25% / 500 mm/s）、**Mark 100 mm square**（邊長隨場鏡：110 → 100、90 → 80、70 → 60，§7.2.1；同一站位、同一組標記參數，打 stitch test 的第一個方框，讓 ±50 的邊和 coupon 在同一張紙上直接量到；決策 31）、**Mark L frame**（旁邊 Power % 預設 3、Passes 預設 2）。
- 第二列：**Capture**、**Solve**、**Apply suggestion**。Solve 要有拍完的影像才啟用，Apply 要有解算結果才啟用。
- 第三列：**Stitch test**（用標記參數的功率、速度）。
- 「Fix backlash」勾選框，預設開。
- 結果區：拼接影像縮圖（可點開大圖）、解算輸出表（§7.9）、輪次歷史表（輪次、送出的 scaleX / scaleY、量到的 scale_x / scale_y / skew / 殘差 RMS）。
- `GalvoAction` 新增 `'coupon' | 'square' | 'lframe' | 'capture' | 'solve' | 'stitch'`，全部走既有 `run(action, label, body)`；區塊是 `GalvoCalibrationBlock.tsx`，由 `GalvoSettings` 傳入 `run`、`pending`、`config`、`offsets`、`parameters` 與 `onApplyScales`。進行中的步驟文字顯示在按鈕列下方。
- 區塊從對話框 props 拿 `module`、`offsets`、`config`，不自己讀機器；串聯、`galvoPaths`、`galvoFrame`、建議值、輪次歷史全部以這個 `module` 為準。MOPA 對話框的區塊與 CO2 的是同一個元件，沒有分支 UI。建議標記參數的說明文字依模組顯示（CO2 25% / 500 mm/s；MOPA 待實測，決策 12）。

### 7.2 圖樣規格（由工廠文件轉寫）

座標為振鏡場座標 mm，場心為原點，+X 向右、+Y 向下，與 `galvoExec.ts` 慣例一致；軸向鏡像由卡上的 invert 旗標處理（決策 1：用 Beam Studio 的預設，CO2 invertX = invertY = true、MOPA 全 false，`galvoConfig.ts:72-73`），所以同一份路徑在 MOPA 頭打出來是 CO2 的兩軸鏡像。產生器不因頭別改變輸出；C 階段用畫面上的 invert 旗標當方向初值，identity 小環確認。pitch 11，fWorkSize 110。

| 特徵 | 數量 | 中心 | 形狀與筆畫 |
|---|---|---|---|
| node | 81 | x、y 各取 {−44, −33, …, +44} | 圓 r 1.25：36 邊形，從圓的 −Y 端起，第一段朝 +X。四臂：左 (−4.5, 0)→(−2.0, 0)、右 (+2.0, 0)→(+4.5, 0)、上 (0, −4.5)→(0, −2.0)、下 (0, +2.0)→(0, +4.5)，一律朝 +X 或 +Y 打 |
| discovery | 12 | (±49.5, ±49.5)、(±5.5, ±49.5)、(±49.5, ±5.5) | X 形四臂，從 r 1.5 到 3.5。(1,1) 對角線上的兩臂朝 (+,+) 打，(1,−1) 對角線上的朝 (+,−) 打 |
| validation | 8 | (±5.5, ±5.5)、(±27.5, ±27.5) | 只有圓 r 1.25 |
| identity | 1 | (−44, −51) | 圓 r 0.5 |

**roll**：每一筆前後各加 2 mm 關光段，沿該筆自己的方向。圓的起點與終點切線都是 +X。

**順序**：node 從 y = −44 那列開始一列一列蛇行，偶數列 −X→+X、奇數列反向 → discovery → validation → identity → 最後 jump 回 (0, 0)。

**極值**（110 場鏡）：49.5 + 3.5/√2 + 2/√2 = 53.39 mm，在 ±55 內；其他場鏡見 §7.2.1，產生器的 spec 對每個場鏡斷言。

產生器 `helpers/device/galvoCoupon.ts` 匯出 `buildCouponPaths(field): GalvoPoint[][]`（純函式，折線不含 roll，roll 由機器端 `lead_mm` 加）、`couponLayout(field)`（格點數、每個特徵的種類與中心、identity 位置，給 C 階段當期望座標）、`galvoBlockMm(field)`（方框與拼接測試的邊長）、`buildLFrameMarks(center)`（8 個 L 的 X 臂端 → 頂點 → Y 臂端），以及各尺寸常數。`field` 是振鏡設定畫面上的場鏡大小（`config.workarea`）。

#### 7.2.1 70／90 場鏡的版面（2026-11-25，已實作未上機）

上表是 110 場鏡的工廠版面，最遠到 53.39 mm，70（±35）與 90（±45）場鏡放不下。較小的場鏡**不縮小圖樣，只減少格點**：pitch 11、圓與臂的大小都不變，因為解算器與相機（5–7 px/mm，§2.3）認的是這個大小的圓與臂。

| 場鏡 | 格點 | node 範圍 | discovery | validation | identity | 極值（含 roll） | 方框／拼接步距 |
|---|---|---|---|---|---|---|---|
| 110 | 9×9 | ±44 | ±49.5、±5.5 | ±5.5、±27.5 | (−44, −51) | 53.39 | 100 |
| 90 | 7×7 | ±33 | ±38.5、±5.5 | ±5.5、±16.5 | (−33, −42) | 42.5 | 80 |
| 70 | 5×5 | ±22 | ±27.5、±5.5 | ±5.5、±16.5 | (−22, −32) | 32.5 | 60 |

- 格點數是「整張 coupon 含 roll 仍在場內」的最大奇數（`COUPON_GRID_BY_FIELD`）。discovery 在最外圈 node 外半個 pitch；第二組 validation 在 5.5 + 11 × ⌊(n − 1) / 4⌋。
- 方框與拼接測試的邊長是 swiftray 對該場鏡的分塊大小（`get_galvo_block_size`）：場鏡 − 10。
- identity 在第一個 node 正上方、方框外側。110 維持工廠的 (−44, −51)，離方框邊 1 mm，環與方框只隔 0.5 mm，合成圖上兩者會連在一起，解算器退回用 invert 旗標判方向（110 既有行為，沒有改）。70／90 沒有工廠版面要遵守，改放在方框外 2 mm，合成圖上打了方框仍認得出 identity。
- L 框不變（half 70、臂 8），所以紙張大小、拍照範圍、解算器找 L 的方式都與 110 相同。
- 解算器本來就吃 `pitch`／`grid`／`identity`／`validation` 參數；fluxghost 只改了 `locate_coupon`（載入照片時用）的 coupon 範圍，從寫死的 49.5 + 2.2 改成 `grid × pitch / 2 + 2.2`。
- 結果列的「Nodes found」分母與紅字門檻（86 %）跟著格點數。

沒有改、要留意的地方：

- 修正表（`grid_field`）仍涵蓋整個場，但 node 只到 ±22（70）或 ±33（90），外插比例比 110 大：70 場鏡有 37 % 的半徑靠三次式外插（110 是 20 %）。邊緣的修正值要用方框與拼接測試實際量過才能信。
- 建議 scale 按比例換算（§7.9），不依賴場鏡或頭別的斜率常數，70／90 同樣適用。

### 7.3 A-1「打 coupon」序列

全程留在 control_task。

1. `connectGalvoHead(module)`：CO2 走 `galvo_mode`、MOPA 走 `mopa_mode`，兩者的機械串聯動作相同，只差雷射選擇與啟用位元。已串聯時機器只重送授權位元，這同時處理工廠文件的「sleep 會清掉授權」。MOPA 頭未安裝時這步就失敗，後面不執行。
2. 站位移動：`mainboardLine('G1F<cap>X<sx>Y<sy>')`（經 `controlTaskMainboard` 送 `mb_exec`，§7.5b），`cap` 取 `getGalvoHeadConnectedFeedrate()`；再送 `M137P0`，它在前一個移動完成後才回 ok（協定 §10）。`fixBacklash` 開啟時依 §7.11 先過衝；串聯後龍門位置未知，所以兩軸都過衝。站位超出 `getGantryTravelRange` 時在串聯前就拒絕。
3. 氣：`M136P312Q2`、`M136P3Q1000`（決策 3 未定，預設開，常數 `COUPON_AIR_ASSIST`；MOPA 頭是否共用同一個 galvo 氣閥見決策 12，先照 CO2 做）。
4. `galvoPaths({ config, module, power, speed, paths: buildCouponPaths() })` → `awaitGalvoResult`。payload 的 `head` 就是 `module`（12 / 13），機器端 `pulse_for` 依此選 CO2 或 MOPA 脈衝，Beam Studio 不另外處理功率換算。
5. 授權讀回：`mainboardLine('M136P311')` 拿到主板在 ok 之前回報的 `Open laser: …, Enclosed laser: …`，Enclosed 不是 on/1/enabled 之類就丟錯「這張紙作廢」。確切字串待實機看一次（§13）。
6. `M136P4`、`M136P312Q3`。4、5 任一失敗也要走到這步。
7. 頭維持串聯、龍門留在站位。

### 7.4 A-2「打 L 框」序列

1. `ensureGalvoHeadDisconnected(model, { onSlow })`，沿用「解聯中」進度提示。
2. `enterRawMode` → `rawHome` → `rawStartLineCheckMode` → 依序 `rawGcode` 送 `M136P173`、`M136P259Q15`、`M136P310Q0`、`M136P311Q1`（CO2 工作出光的四條，與 player 開 CO2 工作相同順序，韌體確認；見 §11 決策 17）→ `rawGcode('M136P312Q1')`（吹氣只給噴嘴；coupon 收尾會把閥留在兩路都開的 `Q3`，2026-11-30 補）→ `rawSetAirPump(true)` → `rawSetLaser({ dynamic: true, on: true, s: 0 })`（`M4S0`，2026-11-30 起，見 §7.12.1；原為 `M3S0`：工廠腳本用 `M4`，差別只在加減速期間的功率是否隨速度變，L 臂 8 mm 在 F1200 下可忽略，先用既有 API。**2026-11-20 審查：這個判斷要改，見 §7.12.1**）。
3. 以場心落點 C 為中心，8 個頂點 V = C + {(±70, ±70), (0, ±70), (±70, 0)}，臂長 8。每個 L：`rawMove({ f: 6000, s: 0, ...X 臂末端 })` → `rawMove({ f: 1200, s: S, ...V })` → `rawMove({ f: 1200, s: S, ...Y 臂末端 })`。S = power% × 1000（決策 2）。角上的 L 兩臂朝中心；邊中點的 L 在自己所在軸上那一臂一律朝 +，另一臂朝中心，例如 (0, +70) 是 X 臂 +8、Y 臂 −8。這個不對稱是刻意的，不要改。S0 的定位移動在 `fixBacklash` 開啟時依 §7.11 過衝。
4. 每個 L 一筆：從第一臂末端外側 4 mm 的引入點開始出光，經臂端、頂點、另一臂端，到該臂末端外側 4 mm 的引出點才關光。控制器改雷射功率時會把龍門停下來，光束停在紙上就燒出 3–4 mm 的團；引入／引出把這兩團移到臂外，解算器只取臂上離頂點 2–6.5 mm 的那段，不受影響。雕刻速度由對話框「Feed」指定，預設 3000 mm/min：實機 0.1 % 功率在 1200 mm/min 仍切穿並留下焦痕暈，切穿本身無妨（縫就是尺），焦痕越少越好。
5. 第一趟的第一個 L 在切之前先暖機：在自己的引入線上，於引入點與臂端外 1 mm 之間來回 `warmUpRounds` 次（對話框「Warm-up」，10 次約 60 mm；2026-11-30 改預設 0，見決策 40），結束在引入點，再照常切這個 L。暖機只燒引入線本來就會燒的那 3 mm，不在環內新增痕跡（決策 40）。
6. 每趟前 `rawHome`，共 `passes` 趟；預設 1 趟。實機第二趟落在第一趟旁邊 1 到 3 mm，只多出每個 L 的鬼影。
7. `rawSetLaser({ on: false })` → `M136P311Q0`、`M136P174` → `rawSetAirPump(false)` → `M136P312Q3` → `rawEndLineCheckMode` → `rawLooseMotor` → `endSubTask`。任何失敗都在 finally 做這段，每步各自 catch。8 個 L 的三個點有任何一個超出行程就在解聯前拒絕。

### 7.5 機器端：`galvo_exec.py` 新增 `op: "paths"`

```
args: {
  head, optics, power, speed, jump_speed?,   # 既有
  op: "paths",
  paths: [[[x, y], ...], ...],               # 每條至少 2 點，場座標 mm
  lead_mm: 2.0                               # 可省略，預設 2
}
```

展開（每條折線 P0…Pn，d0 = 首段單位向量，dn = 末段單位向量）：

```
JUMP_ABS   P0 − lead·d0
DISABLE_LASER 0
MARK_ABS   P0
ENABLE_LASER 0
MARK_ABS   P1 … Pn
DISABLE_LASER 0
MARK_ABS   Pn + lead·dn
```

全部折線後 `JUMP_ABS 0 0`，再接既有尾端 `DISABLE_LASER`。前導沿用 `_prologue`。preview 分支與 `frame` 相同：逐點 jump、不 arm。機器端不知道 coupon，只收折線。

### 7.5b 機器端：`control_task.py` 新增 `mb_exec <gcode>`

`MB:` 直通在 TCP 上沒有回覆（§2.2），所以加一個有回覆的版本。契約：

- 請求 `mb_exec <一行 gcode>`，不含換行；送主板時補 `\n`。空行或多行回 `fail BAD_ARGS`。
- 立即回覆 `ok`（已送出）、`error busy running`（序列或 galvo 在跑）、`error: not a galvo model`。
- 完成由 `get_result` 輪詢：`wait` → 主板 ok 後 `ok <ok 之前的其他行以 | 接起來>`（沒有就是 `ok`）；主板 `error…` / `ALARM…` → `fail <那一行>`，不斷線、不送 `\x18`。
- 實作走既有 `_start_mode` / `on_mainboard_ok` / `last_result`，期間 `running` 為真；`stop` 可中止。純邏輯在 `mb_exec.py`（`parse_line` / `reply`），有單元測試；`control_task.py` 的接線只過 `py_compile`，要上機驗（§13）。

Beam Studio 端 `galvoExec.mainboardLine(gcode, action)` 把「送 mb_exec → 等 get_result ok → 取 ok 後面的文字」包成一個呼叫。

### 7.6 B「拍照」序列

目標：一張床座標 mm、20 px/mm 的拼接影像，覆蓋 C ± 90 mm（含 L 框與外緣），每個像素來自某張照片的中央區域。

1. `ensureGalvoHeadDisconnected`。相機在雷射頭上，頭串聯時可以拍但要降速，而且 L 框之後本來就是解聯狀態。
2. `ensureRegionPreview`（引用 Print and Cut 的 `previewSession.ts`，內含 `ensurePreviewMode`），用 `previewModeController.previewManager` 的 `getPreviewPosition` 與 `getPhotoAfterMoveTo`。
3. 拍照格：以 C 為中心，間距 `CAPTURE_PITCH_MM = 40`，覆蓋 C ± 90 → 每軸 5 點（C − 80 … C + 80），共 25 張，蛇行。每一格：
   - 瞄準點：HEXA II 頭相機斜看噴嘴左側（區域預覽格 `hx2GalvoPerspectiveGridWide` 是頭的 x −180..0、y 0..145，2026-11-05 之前是 −260..0），畫面靠近頭那一側解析度最高、校正最準，遠側最斜。所以不是把該格放在照片正中央，而是放在離格子靠頭那一邊 `CAPTURE_AIM_INSET_MM = 60` mm 處（y 取格子中線）：`captureGrid.ts` 的 `captureAim(grid)`；對話框有「Aim inset」欄位可以不重 build 就掃不同值。
   - 龍門位置：`planTile(point, grid, travel)` = 該格 − 瞄準點，只用 `getGantryTravelRange` 夾在行程內（**不用** `getPreviewPosition` 的夾法：預覽為了把整張照片留在床內，會把相機推到該格右邊 130 mm 以上，左半場每一格的 patch 都落到畫面最斜的遠側）。被夾住的量是 `shift`，該格在照片裡的位置就是瞄準點像素 `anchor` − shift。
   - `getPhotoAfterMoveTo(cx, cy, { dpmm: 20 })` 取回 20 px/mm 的透視校正影像（§7.7）；影像是整個格子的重映射，尺寸必須等於格寬 × 20（`expectedPhotoSize`），差超過 2 px 就整次失敗並指出是 fluxghost 太舊，因為 5 px/mm 的舊影像拼起來尺度差四倍、L 一定找不到。
   - 從 anchor − shift 處裁 `PATCH_MM = 50` 見方（`patchSource(shift, photo, { anchor })`；間距 40 所以相鄰格各重疊 5 mm），`drawImage` 到離屏 canvas 上該格的床座標位置。超出照片的部分留白；偏離瞄準點超過 5 mm 或整格不在照片內時以 `onWarning` 回報、對話框列出，不中止（§11 決策 18）。後貼的蓋前貼的。
   - 進度 i/25，ESC 設取消旗標，當前格完成後停。每格的龍門位置、shift、anchor、裁切矩形都記下來，拍完連同拼接圖送 fluxghost `save_galvo_capture` 留底（§7.7）。
4. 離屏 canvas 3600×3600 轉 PNG blob，存對話框 state；縮圖顯示在結果區。
5. `endPreviewMode`。

`CAPTURE_PITCH_MM` / `PATCH_MM` / `CAPTURE_HALF_SPAN_MM` 是 `galvoCalibration/captureGrid.ts` 的常數，拍照點數由它們算出（每側 ⌈(90 − 25)/40⌉ = 2，共 5×5）；實機若發現 50 mm 的中央區域仍不夠平，改小間距即可，拍照張數跟著變。

### 7.7 fluxghost：高解析度重映射 `require_frame d<dpmm>`

`api/camera.py` 的 `require_frame` 目前接受無參數或 `l`。新增 `d<dpmm>`（例如 `d20`，須為正整數，壞參數視同無參數）：這一張影像走 `handle_fisheye_image(dpmm=20)`，v1 參數轉給 `apply_perspective_points_transform(dpmm=)`（`unit_length = dpmm * 10`），v2/3/4 轉給 `apply_points(perspective_pixel_per_mm=)`，輸出尺寸同比例放大。不傳時維持 `DPMM = 5`。20 px/mm 高於原生 5 到 7 px/mm，沒有多出資訊，但不再把原生資訊砍掉一半，而且讓 C 的門檻值（連通區塊大小、環半徑）可以用固定的 mm 轉 px。

Beam Studio 端：`camera.ts` 的 `oneShot(useLowResolution, dpmm)` 送 `require_frame d20`（`dpmm` 優先於低解析度旗標）；`device-master.takeOnePicture({ dpmm })` → `BasePreviewManager.getPhotoFromMachine(opts)` → `getPhotoAfterMoveTo(x, y, opts)` 一路透傳。`preview_downsample` 的 OOM 重試路徑不動：20 px/mm 的全幅輸出約 3200×2000（160×100 mm 視野），與現在的 5 px/mm 相比大 16 倍，記憶體要在實機確認，必要時 B 階段改成只要求 fluxghost 回傳 patch 區域（加 `crop` 參數）。

留底：每一張 `d<dpmm>` 影像 fluxghost 都存在執行它那台電腦的 `~/Downloads/fluxghost-frames/<YYYYmmdd-HHMMSS>/`（`utils/camera/frame_dump.py`）：`NN-raw.jpg` 是機器送來的原始 bytes（含 EXIF 旗標、未校正）、`NN-remap-20ppm.jpg` 是送回 Beam Studio 的校正影像；一次相機連線一個資料夾，一般預覽不存。`FLUXGHOST_FRAME_DUMP=0` 關閉、`FLUXGHOST_FRAME_DUMP_DIR` 改位置。Beam Studio 拍完後把拼接圖與每格的紀錄送 opencv 端點的 `save_galvo_capture <len> <json>`，fluxghost 寫進同一個資料夾：`stitched.png`、`capture.json`（center、grid、aim inset、每格的 point／camera／shift／anchor／rect、警告），並依 rect 從存下的 remap 裁出 `NN-patch.png`——就是拼進去的那些像素。三個階段並排，可以直接檢查 L 與 node 在哪一階段還認得出來、原始圖能不能直接用。失敗（舊 fluxghost、關閉留底）只記 console，不影響拍照。

### 7.8 C「解算」：fluxghost `solve_galvo_coupon`

新增在 `api/opencv.py`，一次性指令，與 `detect_blobs` 同一種收圖方式。

```
→ solve_galvo_coupon <file_length> <json_params>
← {"status": "continue"}
→ <binary PNG>
← {"status": "ok", ...結果 JSON（§7.9）}  或  {"status": "fail", "info": "RULER_INVALID" | "GRID_INVALID", "reason": "..."}
```

`json_params`：

```
{
  "px_per_mm": 20,                       // 名義比例，實際由 L 框決定
  "pitch": 11, "grid": 9,
  "node_r": 1.25, "arm": [2.0, 4.5],
  "discovery": [[49.5,49.5], ...],        // 12 個
  "validation": [[5.5,5.5], ...],         // 8 個
  "identity": [-44, -51], "identity_r": 0.5,
  "l_frame": {"half": 70, "arm": 8},
  "expected_center_px": [1800, 1800],     // C 在影像中的位置
  "invert": [true, true],                 // 畫面上的 field.invertX / invertY，方向初值
  "thresholds": {"galvo_green": 150, "l_frame": [[200, "any"], [160, "red"], ...]},
  "annotate": true
}
```

演算法照工廠文件，含它標明「不要」的做法（每條都在真實掃描上算錯過）：

1. **分離兩種刻痕**：振鏡刻痕用綠色通道 > `galvo_green` 當遮罩；L 框依序試 `thresholds.l_frame` 的「亮度門檻＋非振鏡刻痕」組合，取第一組通過尺規自我檢查的。
2. **尺規（L 框）**：先用**引導式偵測**（`guided`，預設開）：每個 L 的位置與兩臂方向是已知的（§7.4 的版面），在每個名義頂點附近用「細線反應」（top-hat + black-hat，核 1／1.5／2 mm，不分亮線暗線——切穿的縫依打光是亮線、暗線或一亮一暗兩壁）沿臂的中段（離頂點 2–6.5 mm，避開沒切到的轉角與筆畫末端的灼痕團）取橫向投影峰值找臂，擬合直線取交點，再以找到的頂點重取一次。尺規模型可選 `ruler_model`：`affine`（拼接圖、掃描）或 `projective`（手持拍攝的平面照片是一個 homography）或 `auto`。`locate: true` 時先從 node 環（近方形且有洞的振鏡元件）的中位數與環間距估出中心與 px/mm，掃 0.8–1.2 倍取引導式找到最多頂點者，給來源不明的照片用。引導式失敗才退回工廠的門檻遮罩：找 6.5–11 mm（× px_per_mm）的連通區塊，兩臂各擬合一條直線，交點當頂點；轉角沒切到或臂端灼痕把 L 切成兩個「臂」元件（長 4.5–11 mm、厚 ≤ 3 mm）時，各自擬合直線後配對：兩線交點離兩臂各一端 ≤ 2.5 mm、另一端 5–11.5 mm 遠，就是一個頂點。門檻序列的每一組可以帶第三個值 `tophat_mm`：先用該直徑的 top-hat 濾掉局部背景，門檻變成「高出周圍多少」而不是絕對亮度（相機拼接圖的 L 只高出背景 30–60，而背景本身逐格差這麼多），比核寬的灼痕糊團也跟背景一起消失。得到溝槽幾何中心（不要用強度重心：掃描機側光讓橫向溝槽一壁亮一壁暗，重心偏 0.87 px；相機也有自己的照明偏差）。頂點分進 3×3 格得名義座標 −70／0／+70，最小平方擬合 px = A·mm + b，每 mm 像素數是 A 兩欄的長度，X、Y 各一個。每次只剔除殘差最大的一個頂點，直到殘差 ≤ 0.5 mm，最少留 6 個。**自我檢查**：頂點最大跨距在 197.99 mm 的 2% 內、擬合 RMS < 0.5 mm；不過就回 `RULER_INVALID`，不算尺度。
3. **node 中心**：用徑向分布找環（不要用填洞判斷：筆畫不一定閉合，曾一次丟掉 81 個裡的 53 個）。用兩兩向量建格子、依方向分群（不要依長度：兩軸尺度不同時長度窗會把半格對角的 validation 圓包進來）。用 identity 小環定方向：找 (−44, −44) 是哪一角、哪個格子軸對應 Y，小環在角落外側 7/11 格。每個 node 在預測位置用橢圓擬合求中心（兩軸尺度不同時圓會變橢圓，不完整的環取重心會偏）。
4. **仿射擬合**：p = 像素 ÷ 各軸 px/mm。對指令座標 c 做最小平方 p_k = L c_k + t，L = R U（QR 分解，R 旋轉、U 上三角且對角為正）。scale_x = U11、scale_y = √(U12² + U22²)、skew = atan2(U12, U22)。R 與 t 是紙的姿勢，拿掉。
5. **validation**：8 個不進擬合的圓，分別用「只有仿射」與「仿射＋雙線性內插」預測，報內插誤差。
6. **場心位置**：另外保留 L 框完整的 px→mm 轉換，算振鏡原點在 L 框座標系中的位置，這就是「場心相對噴嘴」的量測值，與 `toolhead_shift` 比對。
7. `annotate` 為真時，JSON 之後再送一張標註圖（偵測到的頂點、node、殘差向量）。

實作（`fluxghost/utils/camera/galvo_coupon.py`）與上面的差異：L 框搜尋限制在以 `expected_center_px` 為中心、切比雪夫距離 59–82 mm 的環狀 ROI 內（相機能不能靠顏色分離未知，所以加幾何限制），用到的頂點 < 8 且尺規原點與宣告中心差 > 2 mm 時以尺規原點重搜一次；node 像素用完整的 `A⁻¹(px − b)` 轉成 L 框 mm，不是各軸除以 px/mm，所以拼接影像本身的旋轉與非等向比例不會混進 skew；建不出 9×9 格或 node < 6 回 `GRID_INVALID`。`invert` 的語意是：`[true, true]`（CO2 預設）時 +X 沿影像 +x、+Y 沿 +y，旗標不同則鏡像該軸，只在找不到 identity 小環時使用（決策 14）。

合成測試：用 §7.2 的幾何在 Python 端渲染一張 20 px/mm、已知仿射（例如 scale 1.02 / 0.98、skew 0.3°、旋轉 5°）的影像，解算要回到 0.1% 與 0.02° 內；這個測試不需要實機，也是 `ws_smoke` 的一個案例。

### 7.9 C 的輸出與 D「套用建議」

| 輸出量 | 定義 | 畫面顯示 |
|---|---|---|
| `ruler` | px/mm X、Y；用到的頂點數；擬合 RMS | 自我檢查通過／不過 |
| `nodes_found` | 81 個裡找到幾個 | 少於 70 顯示警告 |
| `scale_x`, `scale_y` | 實際 mm ÷ 指令 mm | 1.0000 代表尺度正確 |
| `skew_deg` | 兩軸夾角偏離 90° | 正交度 |
| `affine_rms`, `affine_max` | (p − Lc − t) 轉回振鏡座標 | 非線性畸變 |
| `raw_rms`, `raw_max` | (p − t) 轉回後減 c，保留尺度與 skew | 打點離指令位置多遠 |
| `validation_affine`, `validation_bilinear` | 8 個驗證圓的誤差 | 內插誤差 |
| `field_center_mm` | 振鏡原點在 L 框座標系的位置 | 與這顆頭的 toolhead_shift 的差 |
| `rotation_deg`、`mirrored`、`orientation` | 振鏡軸相對 L 框的角度（對應 `field.angle`）；det L < 0；方向判定來源（identity / invert）與是否符合 invert 先驗 | 實作多回的，表外 |

**建議值**：

- 兩軸都按比例：scaleX_new = scaleX_old ÷ scale_x，scaleY_new = scaleY_old ÷ scale_y（2026-11-30 起，決策 41）。假設打出的尺寸與卡上 scale 成正比；本地有留量測的每一輪都吻合到該步修正量的約 10 %（CO2 110：+1.17 % 的改動量到 +1.06 %、+2.56 % 量到 +2.66 %；MOPA 90：77.01 → 80.53 預測 0.9998、實測 1.0038），所以每輪剩下前一輪誤差的約十分之一。
- 原本的做法（2026-10-28 至 11-30）：X 用工廠文件的固定斜率 0.007753，Y 第一輪借用、之後用最近兩輪的割線。不再採用，理由見決策 41。
- 其他六項不自動建議，顯示 skew 與殘差讓人判斷；旋轉放 `field.angle`，paralleX/Y 只修剪切（文件：資料決定不了兩者各自是多少，只有差是物理量）。

「Apply suggestion」把 x.scale、y.scale 寫到對話框 `config` state（不是機器）；輪次歷史在 Solve 時多一列，`sent` 記的是按「Mark coupon」當下畫面上的 scale（不是 Solve 當下的）。使用者按儲存才寫機器。建議值的純函式是 `galvoCalibration/solve.ts` 的 `suggestScales`，割線斜率只在 0.001–0.1 之間才採用，否則退回借用。

### 7.10 E「拼接驗證」序列

1. `connectGalvoHead(module)`。
2. 三個站位：站位₀ = 落點 − 模組偏移 + (0, 0)、站位₁ = + (100, 0)、站位₂ = + (100, 100)。每個：`mainboardLine` G1 移到站位（§7.11 過衝，第一站兩軸都過衝、之後只過衝往負走的軸）→ `M137P0` → `galvoFrame({ size: 100 })` → `awaitGalvoResult`。三個站位有任何一個超出行程就停用按鈕。
3. 氣與授權讀回同 §7.3。
4. 結果：第一個方框左上角在 C + (−50, −50)，第二個在 C + (50, −50)，第三個在 C + (50, 50)；共用邊重合即通過。本階段用目視或尺量，相機量測列為後續（決策 11）。

### 7.11 backlash 補償旗標 `fixBacklash`

龍門往返相同距離可能有微小位置差。規則：任何**定位**動作（雷射關），若目標在某軸比目前位置小，先走到該軸「目標 − 5 mm」（不低於行程下限），再往正方向走到目標。套用在 §7.3 步驟 2、§7.4 步驟 3 的 S0 移動、§7.10 的站位移動；出光中的 L 臂方向由圖樣決定，不補償；B 階段的相機移動由預覽管理器負責，不補償。

存放：本機 storage 鍵 `galvo-fix-backlash`，預設 `true`，區塊內勾選框。不放進 `galvo-dev-settings.ts`，因為那裡每個鍵都會送進 fcode 給 swiftray。swiftray 的 tile 順序讀同一個鍵（2026-11-02）：匯出時 `svg-laser-parser.ts` 把它送成 `galvo_fix_backlash`（swiftray 預設 `true`）。開：每列一律由左到右，列內第一個真的有內容的 tile 停靠前，龍門先走到「整批 tile 最左欄再往左一欄」（不低於行程左界），只是龍門移動、不開 galvo list；關：舊的蛇行。正式版若機構確認不需要，旗標與程式一起移除。

### 7.12 2026-11-20 審查：L 框出光方式、拍照與拼接（規劃，未實作）

起因是使用者的三項實機經驗：(1) 25 張照片的曝光、陰影明顯不同，拼接效果不好；(2) 照片邊緣模糊、偏移仍然嚴重，希望以畫面中最可信的位置為準、往外信心下降、多張合併；(3) 噴嘴出光時移動有延遲，出現過「出光並停留」，有危險，希望至少每個 L 一口氣送完、不逐行確認。三項都成立。以下依建議的實作順序。

**相機的實際精度**（2026-11-18～20 用同一顆雷射頭相機做色階與定位時量到的，補充 §2.3）：

| 項目 | 數值 |
|---|---|
| 視野 | 龍門位置往左 180 mm、往下 145 mm（`hx2GalvoPerspectiveGridWide`） |
| 解析度 | 約 7 px/mm；20 px/mm 的重映射是內插，沒有多出資訊 |
| 位置誤差，視野中央 | 估計 0.2–0.5 mm（沒有專門量過） |
| 位置誤差，視野邊緣 | 幾 mm；離校正區遠的一側比例約 0.97，100 mm 差 3 mm |
| 最模糊處讀一條邊 | ±5 mm |
| 亮度，單張照片 | 約 ±3 L*，來自光線不均 |
| 亮度，除以同位置的空白照 | 明顯較好（色階測試 test67 的做法），沒有量化 |

#### 7.12.1 L 框：改 M4，每個 L 一次送完

**現況**（`galvoCalibration/mark.ts:301-311`）：每個點一筆 `deviceMaster.rawMove`，而且 `await` 到 line check 的確認（`control.ts:346` `useRawLineCheckCommand`，等 `LN<n> 0`）才送下一筆。出光用 `rawSetLaser({ on: true, s: 0 })`，也就是 `M3`。

**問題**

- 每兩筆之間要走一趟「機器 → fluxghost → Beam Studio → 機器」。下一筆到達之前控制器的移動佇列是空的，龍門減速到停，而這時光是開著的。
- 韌體若沿用 grbl 的雷射模式定義，`M3` 是固定功率，龍門停了光還在；`M4` 會隨速度降到 0。工廠腳本用的是 `M4`。§7.4 當初認為兩者差別可忽略，那只在龍門不會中途停下時才成立。
- §11 決策 25 把「筆畫起訖處的灼痕團」歸因於控制器改功率時會停下。更可能的原因就是逐筆等確認造成的佇列見底；引入／引出只是把團移到臂外。

**改法**

1. 出光改 `M4`：`rawSetLaser` 加一個模式參數（預設仍是 `M3`，其他呼叫者不變），L 框傳動態模式。即使指令延遲，龍門停下時也不出光。**2026-11-30 已做**（`rawSetLaser({ dynamic })`）。
2. 每個 L 的五筆（引入點 → 臂端 → 頂點 → 臂端 → 引出點）連續送出，最後才等確認。行號照編，只是不逐筆等。定位移動（S0）與 backlash 進場維持逐筆。
3. 引出點那一筆之後補一筆 `S0`，不依賴下一個 L 的定位移動來關光。**2026-11-30 已做**（`rawGcode('S0')`）。

**要先確認**：fluxghost 的 raw 通道與韌體能不能連續收多行（一次寫入多行，或連續多次寫入而不等回覆）；行號錯位時（`ERL`）整個 L 要如何重送而不重複出光。若韌體不接受，退路是只做第 1、3 項。

#### 7.12.2 拍照：固定曝光、backlash 進場、確認停穩

**現況**（`galvoCalibration/capture.ts`、`BasePreviewManager.tsx:221` `getPhotoAfterMoveTo`）

- 沒有設定曝光，用的是相機當下的狀態。
- 移動是單純的 `rawMove`，沒有 backlash 進場。拍照點蛇行，奇數列往右到位、偶數列往左到位，相鄰兩列之間差一個 backlash 的量。coupon 與 L 框的移動都有做 §7.11，拍照漏了。
- 移動後等一個依距離估計的時間就拍，沒有確認畫面已經停穩、也沒有確認拿到的是移動後的畫面。

**改法**

1. 開始前把相機設為手動曝光並讀回確認，整輪不變，結束後還原原值（`helpers/device/camera/cameraExposure.ts` 既有的讀寫）。曝光值是對話框上的欄位，預設用相機目前的值。
2. 每個拍照點依 §7.11 進場（`approachPoints`），`fixBacklash` 關閉時不做。
3. 每個點連拍到「連續兩張縮圖的平均差低於門檻」才採用最後一張，最多 8 張；超過就以 `onWarning` 回報該格、仍採用最後一張。門檻與張數是常數。

#### 7.12.3 拼接：亮度場校正與羽化

**現況**：每張只裁瞄準點周圍 50 mm 見方，`drawImage` 直接貼，後貼的蓋掉先貼的。

**為什麼陰影不一致**：光源和遮擋都跟著雷射頭走。同一個板面位置在每張照片裡亮度不同，但同一個**畫面位置**的亮暗在每張照片裡幾乎相同。

**改法**

1. **亮度場**：25 張照片在畫面座標上逐像素取中位數（先縮到約 2 px/mm 再放大，平滑且省記憶體）。紙面大部分是空白，中位數就是該畫面位置的亮度與陰影分布。每張除以它、再乘回整體平均亮度。
2. **羽化**：patch 邊緣 5 mm 的重疊帶做線性權重混合，不再硬蓋。
3. 原始照片、亮度場、校正後的照片都照 §7.7 留底，方便離線比較。

這一步不動解算器；`solve_galvo_coupon` 收到的仍是一張 20 px/mm 的拼接圖。解算器的 L 框偵測已經用 top-hat 去掉局部背景，所以這一步主要改善的是 node 的綠色通道門檻（背景逐格差 35–52，§11 決策 23）與人眼判讀。

#### 7.12.4 多張照片合併：在特徵層做，並解出相機的殘差

**現況浪費了大部分資料**：每張照片涵蓋 180 × 145 mm，只用 50 × 50 mm。拍攝間距 40 mm 時，板面上每個點平均出現在十幾張照片裡。

**不對像素取平均**：邊緣實測有幾 mm 的偏移，L 的縫只有約 0.2 mm 寬，錯位的影像疊起來會變成鬼影或糊掉。

**做法**（即 §12 風險第一項寫的備案「在原始影像上找特徵」，加上多視角）

1. 每張照片各自找特徵（node 中心、L 的頂點），得到「畫面座標 → 該特徵」的量測；用該張的龍門位置換成板面 mm。
2. 同一個特徵在 N 張照片裡有 N 個量測。以畫面位置的信心加權合併，並剔除離群值；每個特徵附帶一個離散度，就是它的量測誤差。
3. **相機殘差表**：同一個特徵落在不同畫面位置時量到的座標差，就是相機在那些畫面位置的殘餘畸變（龍門位置當作可信）。把殘差擬合成畫面座標的低階多項式（或一張粗網格），先修正再合併。邊緣的偏移因此是被修掉，而不只是被降低權重。
4. **信心權重由資料決定**：殘差表上殘差最小的畫面位置就是最可信的地方，權重隨殘差增加而下降。使用者的經驗是右上偏中間最好；目前瞄準點是離右緣 60 mm、上下置中（`CAPTURE_AIM_INSET_MM`）。算出來之後用實測結果取代這個常數。
5. 合併後的特徵座標直接進 §7.8 第 3 步之後的擬合；拼接圖只留作人看的標註底圖。

**代價與驗證順序**：解算器要改成吃多張照片與各自的龍門位置（fluxghost `galvo_coupon.py`），工程比前三項大。先用 7.12.2～7.12.3 留底的 25 張原始照片離線做一次，和同一張紙的掃描機結果（§10 第 5 步的基準）比較 scale、skew、affine_rms；有明顯改善才做進流程。

#### 7.12.5 離線試驗（2026-11-20，用留底的照片）

腳本在 playground `~/dev/hx2-galvo-tests/cam/analysis/`：`stitch_feather.py`（用 25 張重映射照片與 `capture.json` 重做四種拼接：現行硬貼、羽化、亮度場＋羽化、整張畫面加權平均；「現行硬貼」與 app 存的 `stitched.png` 逐像素相同）、`stitch_offsets.py`（相鄰兩格對同一塊板面的錯位，30 mm 視窗互相關）。輸出圖在 `~/dev/hx2-galvo-tests/cam/out/stitch-trial/`。

| 拍照紀錄 | 相鄰格錯位（中位數／90 百分位／最大） | 羽化的結果 |
|---|---|---|
| `20261029-142637`（黑紙） | 1.11／1.65／4.15 mm | **變差**：重疊帶裡每個 node 變成兩個錯開約 1 mm 的影子 |
| `20261104-185003`（白紙） | 0.20／3.22／4.00 mm | 乾淨，沒有疊影；邊界的亮度階梯變成漸層 |

結論，並據此修正 7.12.2～7.12.4：

1. **羽化的前提是對位。** 錯位 1 mm 時羽化把「邊界上一條錯開的線」變成「10 mm 帶內全部疊影」，對解算比硬貼更糟。所以羽化要排在對位改善之後，並且要有保護：重疊帶互相關量到的錯位超過 0.3 mm 的邊界不羽化，維持硬貼並回報。
2. **10/29 那組的錯位是系統性的，不是隨機的。** 右鄰一律約 +1.1 mm（X），下鄰約 −0.6 到 −1.4 mm（Y），相當於重映射在 40 mm 上有約 3% 的比例誤差，和 7.12 開頭表上的 0.97 一致。這是相機校正參數的問題（11/04 那組重新校正過，降到 0.2 mm），也正是 7.12.4 的殘差表可以修掉的那一種。
3. **11/04 那組有 3 處 3–4 mm 的錯位**（4.00 是搜尋範圍上限，實際可能更大）。其餘都在 0.2 mm 內，所以不是相機參數；最可能是拍到移動還沒完成的畫面。這是 7.12.2「確認停穩」的直接證據。
4. **亮度不一致的主因是逐張的曝光不同，不是固定的亮度場。** 「逐像素取中位數再除掉」在 11/04 那組沒有消掉格與格之間的亮度差，還把 node 圖樣印進了背景（圖樣在畫面上佔的比例不夠低，中位數去不掉）。黑紙那組畫面上有一條固定的反光帶，亮度場對它有效，但那一帶已經過曝、除了也救不回來。所以 7.12.3 的做法改成：**固定曝光是必要條件**（7.12.2 第 1 項）；亮度場改用一張「同曝光、空白紙」的參考照片取得，而不是從這 25 張估計；沒有參考照片時只做「每張依重疊區背景亮度配一個增益」。
5. **整張畫面加權平均**在對位好的那組得到最均勻、沒有疊影的結果，在對位差的那組則全糊。它和 7.12.4 的特徵層合併是同一個方向；對位修好之後，像素層的平均可以當作人看的底圖。

### 7.13 本輪畸變校正測試（2026-11-27）

- **範圍**：用 coupon 與噴嘴 L 框量測振鏡對噴嘴座標系的畸變。場內殘差供診斷，不套用振鏡 `fieldCorrection`，也不驗證加工用的 tile 拼接策略。
- **模組**：開發測試沒有指定模組時，使用 CO₂ 振鏡。L 框一律由噴嘴打標。
- **試片預設**：coupon 功率 **30%**、速度 **1000 mm/s**；L 框功率 **0.1%**、進給 **3000 mm/min**，一趟。這是本輪測試條件。後續修改校正 UI 時統一速度顯示單位，依各控制介面換算（L 框 3000 mm/min = 50 mm/s）。
- **實機基線**：首次打標前，從同一台測試機讀回雷射頭相機的 `fisheye_params.json`、測試頭的完整振鏡設定（CO₂ 為 `galvo_co2`，含場鏡、軸向、角度、場內位移與畸變係數），以及 `toolhead_shift` 裡該模組的 X/Y 位移。保留機器識別與讀取時間。既有的 `cam/fetch_params.py` 與 `cam/get_config.py` 可讀回原始值；缺值或讀取失敗要標記，避免把 UI 的回退預設或舊量測當成這輪起始值。

#### 候選流程的離線驗證

- `tools/galvo_calibration/replay.py` 讀 `Capture` 已經留下的 `capture.json`、各張完整的 remap 影像及 `stitched.png`。每張照片先獨立量測環中心與 L 頂點，由拍照站位和透視格換成床座標，再按畫面位置與辨識品質合併重複觀測。輸出現行拼接圖解算、候選方法的尺度／角度／場心／殘差、各點的觀測數和分散度。可另給同一張試片的平板掃描作比較。這階段沿用 Capture 的重映射，測試移除像素硬貼帶來的影響；原始 JPEG 投影和相機殘差模型留到有同輪相機參數時驗證。
- **半張 A4 候選版面**：紙上放 coupon 與右中、右下、下中三個 L，固定木板保留其餘五個。位置都以同一個場心為基準。110 場鏡的 coupon 含引入／引出約到 ±53.39 mm，紙上 L 的最大 X/Y 為 +70 mm。木板 L 的筆畫最近到 x 或 y = −58 mm（含 4 mm 引入／引出）。紙張上緣與左緣可從約 −56.5 mm 開始試擺，先確認實機包絡、裝夾重現性，以及紙面與木板標記是否近乎同高。
- **驗證**：先用已留底的八點試片比較全 8 點與「左上 5 點擬合、右下 3 點保留驗證」；同紙資料只能驗證取點幾何。混材上機後用同樣的留出測試，比較斜向拍攝造成的平面高度偏差及重裝後的座標重現性。三個紙上點剛好能解出仿射，沒有擬合殘差可做自我檢查。缺少足夠觀測時回報缺點，保留先前設定。
- **離線結果**（2026-11-27）：`20261029-150837` 的現行法回 `GRID_INVALID`；逐張法取得 81 個 node 與 8 個 L，但全八點尺規 RMS 0.64 mm，五點擬合的右下三點盲測 RMS 1.41 mm、最大 1.99 mm。這組仍不通過初篩；要驗證半張 A4 加木板的精度，還需新試片與同輪實機基線。
- **改動範圍**：新增獨立離線腳本，讀既有留底格式，直接重用 fluxghost 解算函式。Beam Studio 與 fluxghost 的既有呼叫者及產出格式照舊。

## 8. Data contracts

- **Beam Studio → 機器（control_task）**：`galvo_exec <json>`，新 op `paths`（§7.5）；`mb_exec <gcode>` 立即回 `ok` / `error busy running` / `fail BAD_ARGS`，完成走 `get_result`，回 `ok[ <lines>]` 或 `fail <line>`（§7.5b）；`get_result` 語意不變。
- **機器 → 卡**：list opcode 照 `HX2_GALVO_PROTOCOL.md` §4.2，不新增 opcode。
- **Beam Studio → fluxghost camera**：`require_frame d<dpmm>`（§7.7）。
- **Beam Studio → fluxghost opencv**：`solve_galvo_coupon <file_length> <json_params>`（§7.8），回 JSON，`annotate` 時再一張二進位 JPEG。兩個新字串都進 `cmd_mapping`，不改既有字串。
- **Beam Studio 內部**：`galvoPaths` payload 鍵 `head`（模組 id 12 / 13）、`op`、`optics`、`paths`、`lead_mm`、`power`、`speed`；`rawMove` 新增 `s?: number`（行尾 `S<整數>`）；`takeOnePicture({ dpmm? })` / `getPhotoAfterMoveTo(x, y, { dpmm? })`；`solveGalvoCoupon(blob, params)` 回 `{ result, annotated }`。
- **對話框 state**：`captured: { blob, originMm: [x, y], pxPerMm: 20 } | null`、`solved: SolveResult | null`、`rounds: Array<{ sent: {scaleX, scaleY}, measured: {scale_x, scale_y, skew_deg, affine_rms} }>`。不持久化。

## 9. Performance / packaging

- coupon 指令量：node 70 筆、discovery 28、validation 42、identity 42，合計約 6,390 筆加前導；在 bsl `MAX_BUFFER_LIST_SIZE = 10000` 內，但比 `frame` 大兩個數量級，`control_task._bsl_write` 的 EAGAIN 處理（`control_task.py:458-480`）要實機確認。
- 執行時間：coupon 約 10 秒；L 框兩趟約 1 分鐘；拍照 25 張每張含移動約 5 秒共約 2 分鐘；解算在 3600×3600 影像上預估 5 秒內；串聯／解聯各數十秒。整輪在 AC12 的 10 分鐘內。
- 記憶體：fluxghost 20 px/mm 全幅重映射約 3200×2000×3 = 19 MB 一張，連續 25 張要確認沒有累積；Beam Studio 離屏 canvas 3600×3600 約 52 MB，拍完轉 PNG 後釋放。
- 不新增打包內容；標註圖不存檔。

## 10. Rollout (PR plan)

1. **PR A（BeamOS_NX_backend，分支 `promark-updates`）**：✅ `9085072` `paths` op + `tests/controller/tasks/test_galvo_exec.py`（19 個）；✅ `aa55972` `mb_exec` + `mb_exec.py` + `test_mb_exec.py`（12 個）。`docs/api/galvo-control.md` 已補。未 push。
2. **PR B（beam-studio，A + E）**：✅ 與 PR D 合在同一個 commit（兩者共用 `GalvoCalibrationBlock`）。
3. **PR C（fluxghost，分支 `dev/hx2-g`）**：✅ `86bdf50` `require_frame d<dpmm>`（+ `tests/usage/test_camera_dpmm.py`）；✅ `f2411b9` `solve_galvo_coupon`（`utils/camera/galvo_coupon.py`、合成渲染器 `tests/usage/galvo_coupon_synth.py`、9 個測試、`ws_smoke` 兩個案例，`ALL PASS`）。合成影像的誤差：scale 1e-5、skew 3e-4°、affine_rms 0.003 mm，單張 0.1–0.2 s。未 push。
4. **PR D（beam-studio，B + C + D）**：✅ 同上。
5. 實機驗證順序：PR A+B 打一張紙 → 送掃描機跑工廠腳本（S3 的基準）→ PR C+D 拍照解算 → 比對 → 決定相機路徑是否成立（決策 8）→ 迭代到收斂 → 拼接驗證。
6. 體驗後決定決策 6，再決定正式版 UI 的 PRD 要擴寫本份還是另開。
7. **PR E（beam-studio，§7.12.1）**：L 框改 `M4`、每個 L 一次送完。`M4` 與補 `S0` 已實作（2026-11-30，未上機）；一次送完未實作，先確認 raw 通道能否連續收多行。
8. **PR F（beam-studio，§7.12.2～7.12.3）**：拍照固定曝光、backlash 進場、確認停穩、亮度場校正、羽化。未實作。不動 fluxghost 的解算器。
9. **PR G（fluxghost + beam-studio，§7.12.4）**：多張照片的特徵層合併與相機殘差表。先離線驗證，再決定做不做（決策 38）。

## 11. Open decisions

1. ~~軸向：工廠文件的量測是 invert 全 false、x_offset 3.0；Beam Studio 的 CO2 預設是 invertX/Y = true、offset 0~~ — **2026-10-28 定案：用 Beam Studio 版本**。identity 小環讓解算仍能判斷方向。
2. ~~L 框 S 值上限：S = 功率% × 控制器 $30，Beam Studio 沒有讀 $30 的流程~~ — **2026-10-28 定案：先假設 1000，實測後再定；最終版大概率不開放用戶自訂**。
3. 氣泵：工廠文件說沒泵就沒氣，但現有振鏡 Mark 流程沒有開氣。預設在 §7.3 開 `M136P312Q2` + `M136P3Q1000`。待確認閥的預設狀態、打紙是否需要氣。
4. ~~站位預設值~~ — **2026-10-28 定案：場心落點預設 100 / 100**。
5. ~~是否只打 coupon~~ — **2026-10-28 定案：coupon 與 L 框都做，各自獨立按鈕，各自處理串聯／解聯**。
6. 正式版 UI：開發期放振鏡設定；正式版傾向沿用相機校正、模組校正的獨立分步驟彈窗。體驗 dev 版後決定。
7. backlash 過衝量 5 mm 與旗標是否進正式版：待機構確認。
8. 拍照路徑：先做「高 DPMM 重映射 + 中央 patch 拼接」（§7.6）；L 框自我檢查過不了時，改成「原始影像找特徵、逐點經相機模型映射到床座標」（§12）。由 S3 的比對結果決定。
9. ~~scaleY 斜率：第一輪借 scaleX 的 0.007753，之後用割線~~（2026-11-30 由決策 41 取代：兩軸都按比例）。
10. 相機門檻值：工廠的綠色通道 > 150 與 L 框門檻序列是掃描機的；相機的白平衡與曝光不同，`thresholds` 先開成參數，實機拍一張後定預設值。曝光是否要固定（`v4l2` exposure）一併看。
11. 拼接驗證的量測：目視／尺量先行；若要相機量，拍兩條共用邊各一張 20 px/mm 近拍，量邊的偏移即可，用 §7.8 的直線擬合就能做。
12. MOPA 頭的三個未知數：氣閥 `M136P312Q2` 是否也供 MOPA 頭、打紙的建議功率與速度、scaleX 斜率是否與 CO2 的 0.007753 相近（2026-11-30：不相近，兩輪量到 X 1.35 %、Y 1.46 %／單位，接近比例；見決策 41）。流程不因此分支，實測後只改常數與說明文字。預設模組偏移 `moduleOffsets.ts:40-42` 兩顆頭都還是佔位，§7.8 第 6 步量到的 `field_center_mm` 可回填。
13. `M136P311` 無 Q 的回報字串：文件寫 `Open laser: …, Enclosed laser: …`，值的寫法未知；目前接受 on / 1 / en… / true / high 開頭，實機看一次後收緊。
14. `invert` 先驗的語意（§7.8）與 20 px/mm 全幅重映射的記憶體：第一張實機 coupon 確認；identity 小環找得到時先驗不會用到。
15. ~~相機 EXIF 方向旗標~~（2026-10-29 決定）：HEXA II Galvo 頭的相機倒裝，機器端只在 JPEG 加 EXIF Orientation=3 不轉像素（`fluxmonitor/hal/camera/orientation.py`）。fluxghost 原本只有預覽路徑套 `exif_transpose`，`camera-calibration` / `camera-transform` / `opencv` 都解到倒轉的像素，相機校正算出的 k/d/rvec/tvec 與預覽不相容。改為所有讀相機像素的端點都走 `utils/camera/general.py` 的 `open_frame`（fluxghost `e26a188`）。在此之前在這顆頭上做的相機校正參數要重做（主點鏡像）。
16. ~~`galvo_exec paths` 的 payload 大小~~（2026-10-29 決定）：coupon 的 JSON 有 66,440 bytes，而 control_task 是 binary mode，每個 recv（≤ 4096、走網路約 1400 bytes）就當一條指令，所以第一段回 `fail BAD_JSON`、其餘段變成垃圾指令並可能吃掉下一條 `mb_exec`，讓收尾卡到逾時。新增裝置端 `chunk_begin <total> <piece>` 分段協定（BeamOS `chunked.py`、`docs/api/galvo-control.md` §2），Beam Studio `control.ts` 的 `galvoExec` 超過 1024 字元時自動分段，每段等 ok。沒有改成多個 list：一張 coupon 仍是一次 TRYLOCK、一份 list。
17. ~~L 框不出光~~（2026-10-29 決定）：第一次實機 Mark L 有移動沒出光。原序列只送 `M136P173`；CO2 從噴嘴出光還需要 `M136P259Q15`、`M136P310Q0`、`M136P311Q1`（韌體確認）。`default_mode` 雖然會送這三條，但頭已停妥時整段跳過，而且離開 control_task 時裝置送 `\x18` 重置主板，所以 raw 模式一律自己送四條，收尾送 `M136P311Q0`、`M136P174`。新增 `deviceMaster.rawGcode(line)`（line-check 感知）。
18. ~~拍照格被相機行程夾住時中止~~（2026-10-29 決定）：實機上有一格被夾超過 5 mm 就整段中止，後面無法進行。改為照片中心到哪就從哪裁 patch，裁不到的留白、記警告不中止，先把整條流程跑完再決定雷射頭相機夠不夠。
19. ~~拍照位置離雕刻區太遠、patch 來自畫面最斜處~~（2026-10-29 決定）：實機第一次完整拍照，25 格 L 頂點全部 0 個。原做法把每格放在照片正中央，而預覽的 `getPreviewPosition` 又會為了讓整張照片留在床內把相機再往右推，左半場的格子都裁自畫面最遠、最斜的一側。改為：瞄準點放在靠頭那一側 60 mm 處（`captureAim`，對話框可調）、龍門只夾行程不夾床（`planTile`），並檢查回傳影像尺寸等於格寬 × 20 px/mm（舊 fluxghost 回 5 px/mm 影像時尺度差四倍，L 必然找不到）。瞄準點該放哪沒有量測依據，是實機觀察「靠頭那邊比較準」；用 Aim inset 掃過再定。
20. ~~每個階段的影像沒有留底~~（2026-10-29 決定）：fluxghost 把每張 `d<dpmm>` 影像的原始 JPEG 與校正後影像存到 `~/Downloads/fluxghost-frames/<時間>/`，Beam Studio 拍完把拼接圖與每格紀錄送 `save_galvo_capture`，fluxghost 再依紀錄裁出每格 patch（§7.7）。方便逐階段看 L 與 node 的辨識狀況，也看原始圖能不能直接拿來用（§12 風險「改走原始影像」）。
21. ~~第二輪 L 框又不出光~~（2026-10-29 決定，待驗）：第一輪（剛從 default_mode 退出）有出光，第二輪（頭已停妥、直接進 raw）動了但似乎沒出光。差別是第一輪結束時送了 `M136P174` 把 24 V 關掉，第二輪的 `M136P173` 緊接著 `M136P311Q1`，軌可能還沒起來。改為：四條指令在歸零**之前**送（和工作一樣，transient list 在最前面），歸零後用 `M136P311` 讀回 enclosed laser 狀態，是 off 就等 1 s 重送一次，還是 off 就報錯不切；讀不到欄位只記 console。五條指令的回覆都印在 console，第二輪再不出光把那幾行貼回來。
22. ~~L 框刻痕品質~~（2026-10-29 決定）：留底的照片顯示 8 個 L 的細線其實又亮又清楚、位置與規劃一致（不鏡像、差 1–2 mm 在量測範圍內），但（a）前三個 L（上排）整個是寬而淡的糊痕沒有細線，（b）其餘 L 旁邊各有一條偏 1–3 mm 的淡鬼影（第二趟），（c）每筆起訖處有 3–4 mm 的灼痕團。改為一趟、第一趟前先在尺規環外暖機 60 mm（§7.4）。灼痕團與斷角由解算器的臂配對吸收（決策 23）。紙的上緣也要貼平：上排 L 離紙邊只有 8 mm。
23. ~~解算器只認一整個 L 元件、用絕對亮度門檻~~（2026-10-29 決定）：拼接圖上大多數 L 在轉角處斷開成兩個 7.7×1.2 mm 的臂元件，絕對門檻又被逐格變化的背景（35–52）吃掉。加上臂配對與 `tophat_mm` 門檻（§7.8），在合成測試（斷角、背景漸層 120 之下 L 只高 60）都還原出 8 個頂點。今天這張因上排 3 個 L 沒有細線，最多只到 4 個，仍不可解；要重打 L 框再拍。
24. 2026-10-29 的參數紀錄（使用者提供）。共同設定：110 mm 場鏡、區域偏移 (−3, 0)、角度 −0.3°、Invert X/Y 開、桶形 0.936 / 1.029、傾斜 1.004 / 1、梯形 1 / 1。
    - 第一輪：模組偏移 (96.78, 0)（Y 漏設）、scale 86.613 / 78。相機拼接解出場心 (−0.71, −12.55)。
    - 第二輪：模組 Y 偏移改 −12.98，其餘同。相機拼接場心 (−0.55, 0.25)、手機 (−0.47, 0.28)、掃描 (−0.65, 0.53)；掃描 scale 0.9921 / 0.9844、skew 0.25°。
    - 第三輪：scale 87.63 / 80.0 的白紙，但解出 0.9912 / 0.9852 與第二輪相同，新值沒有生效（決策 29）。
    - 第四輪（2026-10-29 18:45 白紙掃描）：scale 87.63 / 80.0 生效。解出 scale 1.0022 / 1.0110、skew 0.06°、場心 (−0.57, 0.15)。兩輪割線：X 每 1 單位 +1.03 %（工廠值 0.78 %）、Y 每 1 單位 +1.31 %。下一輪建議 scale 87.42 / 79.16，其餘不動。
    - 這兩輪驗證了場心的符號：量到的場心偏離 = 真實模組偏移 − 設定值。第一輪推得真實 Y 偏移 −12.55，第二輪推得 −12.45，一致；X 則是 96.78 − 0.65 = 96.13。等尺度收斂後把模組偏移改成 (96.13, −12.45)。
25. ~~噴嘴切穿、筆畫起訖處灼痕團~~（2026-10-29 決定）：噴嘴在這種紙上 0.1 % 也切穿，切穿不是問題（縫就是尺），焦痕暈才是；速度改由對話框指定、預設 3000。起訖處的團是控制器為了改功率停下龍門時光束停在紙上燒的，無法「同時出光同時動」；改成每個 L 從臂外 4 mm 的引入點出光、到臂外 4 mm 的引出點才關光，團移到臂外（§7.4）。
26. ~~L 框只能用亮度遮罩、只能用拼接圖~~（2026-10-29 決定）：兩次實機拼接圖與一張手機照片顯示，L 是切穿的縫，依打光亮暗不定，加上焦痕暈與第二趟鬼影，任何門檻都湊不到 6 個頂點。改為引導式偵測優先（§7.8），兩張拼接圖都解出來（round 1 場心 (−0.7, −12.6)——漏設的模組 Y 偏移；round 2 (−0.6, 0.3)；scale 0.991/0.985 與 0.994/0.987；affine RMS 0.44 mm，是相機接縫錯位的量）。手機照片：8 個 L 都找到，仿射尺規 RMS 0.82 mm 不過，是透視；加 `ruler_model: auto` 的投影尺規與 `locate` 自動定位後可解，對話框加「Load photograph」。手機照片能用的前提：紙平、鏡頭盡量正對，精度上限由手機鏡頭畸變決定；它是相機校正調準前的替代路徑，不是正式路徑。
27. ~~掃描圖怎麼進解算~~（2026-10-29 決定）：600 dpi 掃描（PDF 內嵌 4960×7014，px/mm = 23.62）可以直接丟進「Load photograph」。紙在掃描機上的方向不定，解算器加 `rotate: auto`：四個方向各用引導式偵測試一次，取 identity 環落在版面位置、振鏡軸與尺規差 < 45° 的那個；掃描的 node 環多處斷線，自動定位改成把振鏡標記閉運算成一塊、取含標記最多的那塊當 coupon。實測 10 秒解出：8 個頂點、尺規 RMS 0.18 mm、尺規量到 23.53 px/mm（與掃描機標稱差 0.4 %）、驗證殘差 0.03 mm、scale 0.9921 / 0.9844、skew 0.25°、場心 (−0.65, 0.53)。相機拼接圖 0.9939 / 0.9872 與它差 0.2–0.3 %，手機 0.9804 / 0.9756 差 1.2 %。掃描機是目前的基準，相機路徑要以它為對照把校正調到同一量級。
28. ~~暖機線~~（2026-10-29 決定）：第三輪前使用者決定拿掉暖機線，直接打 L；上排 L 糊掉的原因由引入／引出與白紙的結果再判斷。
29. 第三輪白紙（2026-10-29）：白紙上 L 是乾淨的黑線（切穿後露出掃描機蓋子的對比），振鏡標記反而只有 8% 對比。解算器加 `polarity: auto`（背景亮就反相）、`galvo_green: auto`（門檻取紙面中位數到第 99 百分位的四分之一，不被黑 L 拉高）、定位改用小元件密度。掃描 1 秒解出：8 個 L、尺規 RMS 0.19、驗證 0.023 mm、81 node、仿射殘差 0.18 mm。**但 scale 0.9912 / 0.9852 與第二輪 0.9921 / 0.9844 幾乎相同**：卡上 scale 改成 87.63 / 80 應該各帶來 +0.8% / +1.6%，量不到，表示打這張 coupon 時新值沒有生效，待查（畫面上的值有沒有在按 Mark coupon 時生效、console 的 `galvo_exec` optics 內容）。

30. 第四輪白紙（2026-10-29）：功率開高，node 環的內盤有 8 處整片脫落、L 旁有噴嘴鬼影，解算器仍 5 秒解出：8 個 L（尺規 RMS 0.19 mm，23.60 / 23.55 px/mm）、81 node、仿射殘差 0.19、驗證環 0.031 mm、identity 距版面位置 0.27 mm；紙在掃描機上轉了 90°，`rotate: auto` 轉回 270°。scale **1.0022 / 1.0110**：相對第二輪（0.9917 / 0.9848，兩張掃描平均）X +1.05 %、Y +2.62 %，與卡上 +1.017 / +2 的改動成比例，證實第三輪只是沒生效。skew 0.25° → 0.06°、rotation −0.21°。場心 (−0.57, 0.15)：X 與前兩輪一致（真實模組 X 偏移 ≈ 96.2），Y 比上輪的 0.53 少 0.4 mm，L 框改引入／引出與速度 3000 後第一次量，再看一輪。下一輪只改 scale：X 87.63 − 0.0022 / 0.0103 = 87.42，Y 80 − 0.0110 / 0.0131 = 79.16（用兩輪割線，不用工廠固定斜率）。標註圖 `~/Downloads/fluxghost-frames/1845/scan1-annotated.jpg`。

31. 三輪收斂計畫（2026-10-30，使用者只給三次驗證機會）。依 EzCad2 手冊 §10（金橙子，桶形／平行四邊形／梯形係數預設 1.0、範圍 0.875–1.125；桶形 X 管左右兩邊的弧度、梯形管上下邊長不一致、平行四邊形管剪切）把卡上八項對應到每軸四個基底：scale（x）、平行四邊形（y）、梯形（x·y）、桶形（x·y²），Y 軸對稱。用三張掃描（第二輪黑、第二輪白、第四輪白）的 81 個 node 各自做三次多項式擬合，結果三張一致：
    - 桶形 X/Y 殘差 −0.01 到 −0.05 mm@44：**已歸零，0.936 / 1.029 不動**。梯形 X −0.02 到 +0.05：**不動**。剪切 −0.01 到 +0.08 mm：**平行四邊形 1.004 / 1 不動**。
    - 梯形 Y +0.12 到 +0.17 mm@角落：真實、要修；單位與正負未知。
    - 旋轉 −0.19 到 −0.23°（angle 設 −0.3）：要修；正負未知。
    - X³ / Y³ 各 +0.49 / +0.55 mm@44：三張一樣，是 f-theta 枕形，八項參數沒有任何一項能修（工廠文件同一結論：八項極限 RMS 0.29，要進 0.03 得寫 9×9 網格表）。
    - 它決定 scale 的取法：最小平方（格子內 RMS 0.19，但 100 方框的邊落在 ±50.4 / ±50.9）或邊準（±50 剛好，格子中段 ±29 mm 處短 0.27 / 0.32 mm）。最終驗收是方框邊重合，**採邊準**；三張掃描外插到 ±50 得到 X 86.89 / 86.82 / 86.71、Y 78.54 / 78.63 / 78.62。
    - 第 1 輪（靈敏度＋scale）：scale **86.85 / 78.60**；angle −0.3 → **−0.52**；梯形 Y 1 → **1.0035**；模組偏移 (96.78, −12.98) → **(96.21, −12.83)**（場心 = 真實 − 設定，第四輪量到 (−0.57, 0.15)）；其餘不動。angle 與梯形 Y 兩項不論正負對不對，這一輪都量得出單位與正負（對了殘差歸零，錯了殘差翻倍），不浪費。
    - 第 2 輪：用第 1 輪量到的增益把 angle、梯形 Y 算到位，scale 依 ±50 邊實測微調，模組偏移依場心微調。
    - 第 3 輪：確認，數字即為最終參數。
    - 每輪同一張紙除 coupon 外再打一個 100 mm 方框（以場心為中心）：解算器在第四輪掃描上疊畫 100 方框後所有結果不變，方框邊讓 ±50 直接量到而不靠外插。
    - 業界參考：LightBurn 的做法是九點量測後再獨立校 X/Y scale，和這裡「形狀項先、scale 以驗收尺寸為準」同一精神。

32. 收斂第 1 輪（2026-10-30，`~/Downloads/fluxghost-frames/1030-1718/掃描.jpeg`）。實際送出：scale 86.85 / 78.6、angle −0.52、梯形 X / Y 1 / **1.004**（UI 只到小數第三位，不是計畫的 1.0035）、模組偏移 (96.21, −12.83)，其餘不動，同紙打了 100 mm 方框。
    - 方框上邊（Y = −50）穿過 identity 小環（−44, −51），identity 找不到，方向改由 invert 推；紙是正放的，0° 解是對的。但 `rotate: auto` 在沒有 identity 時四個方向都會跑完才退回 0°，分析腳本攔截「最後一次」的擬合拿到 270° 的節點、X/Y 對調，第一次判讀錯誤；以 `rotate: none` 重算後節點、影像、方框三者一致。之後掃描一律正放（identity 在左上）。
    - 旋轉 −0.22° → **−0.43°**：angle 往負改方向錯了，增益 0.94°/°，歸零在 angle ≈ **−0.06**。
    - 梯形 Y 1 → 1.004：高度隨 X 變的項（dy∝xy）0.116 → 0.110，**沒動**；寬度隨 Y 變的項（dx∝xy）−0.02 → +0.03，動了約 +0.045（雜訊 ±0.04）。所以梯形 Y 管的是「上下邊長不一致」，要修的「左右邊高不一致」要靠梯形 X，正負與增益第 2 輪量。
    - 方框直接量：寬 99.65 mm、高 99.40 mm（左 99.12、右 99.69，就是 dy∝xy 那一項），邊平直度 0.02–0.03 mm。scale 以方框為準，用兩輪的割線（X 0.724、Y 0.813 mm 邊位移／單位）：X 86.85 → **87.09**，Y 78.6 → **78.97**。
    - 場心 (0.13, 0.36) → 真實模組偏移 (96.34, −12.47)；與前兩次掃描（96.13, −12.45）、（96.21, −12.83）平均 **(96.23, −12.58)**，散布 ±0.2 mm 是 L 框（龍門）的重現性。
    - 桶形、平行四邊形殘差仍在雜訊內，不動。X³ / Y³ 0.48 / 0.54 mm 與前三張相同。
    - 第 2 輪：scale 87.09 / 78.97、angle −0.06、梯形 X **0.994**（量正負與增益）、梯形 Y 1.002（前後兩次的中點，dx∝xy 預期歸零）、模組偏移 (96.23, −12.58)，其餘不動。

33. 收斂第 2 輪（2026-10-30，`~/Downloads/fluxghost-frames/1030-1748/掃描.jpeg`）。送出：scale 87.09 / 78.97、angle −0.06、梯形 X / Y 0.994 / 1.002、模組偏移 (96.23, −12.58)。
    - 先 Solve 失敗（RULER_INVALID，0 個 L）：掃描右緣有約 200 px 的掃描機陰影，73 個小雜點擠在窄條裡，密度比 coupon 高，定位落到右下角。`locate_coupon` 改為忽略影像外圍 6 % 的小元件（fluxghost `01abc26`，含回歸測試，修前失敗、修後通過）；這張 0.8 秒解出，前四張掃描結果不變。
    - 旋轉 −0.43° → +0.13°。三輪迴歸：每 1° angle 轉 1.22°，歸零在 angle ≈ **−0.15**（L 框尺規的雜訊約 ±0.08°）。
    - 梯形 X 1 → 0.994：**寬度隨 Y 變（dx∝xy）+0.03 → +0.18 mm**，增益約 −27 mm／單位；高度隨 X 變（dy∝xy）+0.11 → +0.17，可能也受一點影響（約 −9 mm／單位，接近雜訊）。方框直接量：寬上 99.54、下 100.31，高左 99.77、右 100.42。結論：梯形 X 管 dx∝xy，梯形 Y 在 +0.004 的步幅下對兩項都看不出作用。
    - dy∝xy 在五張掃描都是 +0.11 到 +0.17 mm，包括轉 270° 掃的那張，所以是振鏡本身，不是掃描機。
    - scale：node 外插 ±50 邊在 49.98 / 49.99，方框中線寬 99.95、高 100.10，兩者平均差 0.05 mm 內。
    - 場心 (0.16, −0.23) → 真實模組偏移 (96.39, −12.81)。四次掃描：X 96.13 / 96.21 / 96.34 / 96.39，Y −12.45 / −12.83 / −12.47 / −12.81，取平均 **(96.27, −12.64)**，散布 ±0.2 mm 是 L 框（龍門）的重現性。
    - 第 3 輪（最後一次驗證）：scale **87.13 / 78.95**、angle **−0.15**、梯形 X **1.001**（把 dx∝xy 歸零）、梯形 Y **1.025**（大步幅確認它有沒有作用、正負與增益）、模組偏移 **(96.27, −12.64)**，桶形、平行四邊形不動。最終參數由第 3 輪的量測線性推算，梯形 Y 的最終值沒有再驗證一次的機會；若它仍無作用，dy∝xy 約 0.15 mm 留作殘差，要靠 9×9 網格表。

34. 收斂第 3 輪與最終參數（2026-10-30，`~/Downloads/fluxghost-frames/1030-1801/掃描.jpeg`）。送出：scale 87.13 / 78.95、angle −0.15、梯形 X / Y 1.001 / 1.025、模組偏移 (96.27, −12.64)。
    - 梯形 Y 1.002 → 1.025：高度隨 X 變（dy∝xy）+0.17 → −0.58 mm（方框高左 101.22、右 99.02），有作用、過頭、方向對。寬度隨 Y 變（dx∝xy）回到 +0.01。
    - 六張掃描一起迴歸：dx∝xy = +0.009 − 27.7·(梯形X−1) + 1.2·(梯形Y−1)，dy∝xy = +0.165 − 10.0·(梯形X−1) − 28.9·(梯形Y−1)，殘差 0.024 / 0.032 mm（雜訊級）。兩個參數各管一軸、增益對稱；第 1 輪看起來沒反應是那張 +0.06 的雜訊。兩項同時歸零在 1.0006 / 1.0055。
    - 旋轉對 angle 四點迴歸：rotation = 1.175·angle + 0.159，殘差 0.033°，歸零在 −0.135。
    - ±50 邊（node 外插）49.99 / 49.97；方框寬 99.97。方框高與 node 在 Y 上每輪差 −0.18 到 +0.25 mm、正負不定，以 node 為準。
    - 模組偏移五次估計 X 96.13–96.39、Y −12.45 到 −12.83，平均 (96.28, −12.66)，標準差 0.09 / 0.17 mm。
    - **最終參數**：scale **87.14 / 79.00**、桶形 **0.93648 / 1.02886**、平行四邊形 **1.00413 / 1**、梯形 **1.001 / 1.005**、angle **−0.14**、區域偏移 (−3, 0)、Invert X/Y 開、field 110、模組偏移 **(96.28, −12.66)**。都在已量過的範圍內插，預測殘差：旋轉 < 0.01°、兩個梯形項 ≤ 0.02 mm、±50 邊 ≤ 0.02 mm、場心 ±0.2 mm（龍門重現性）。
    - 八項修不到的：f-theta 三次項 X³ / Y³ 0.46 / 0.48 mm@44（六張一致），±50 邊對準時場中段 ±29 mm 處短約 0.3 mm；要再進一步得寫 9×9 網格表。node 量到的 skew 0.06–0.20°，但方框四角的直角誤差只有 0.02–0.06°，平行四邊形不動。

35. ~~L 框出光改 `M4`~~（§7.12.1，2026-11-30 決定：改）：要韌體確認 `M4` 在這台機器的 raw 模式下確實是隨速度調功率、停下時為 0。2026-11-20 提出，待確認。2026-11-30 查主機板原始碼（`Ador_STM32F4_grblHAL` `galvo-merge-bb2` `0dd986a`，grbl 子模組 `9424e87`）：HX2 的編譯設定 `DEFAULT_LASER_MODE=1`（`platformio.ini:308`），CO2 的 PWM spindle `cap.laser = On`（`Src/driver.c:3945`）；雷射模式下 `M4` 設 `is_rpm_rate_adjusted`，功率隨當下速度變（`grbl/gcode.c:3002`），每段移動結束時把 PWM 關掉（`grbl/stepper.c:459`）。`M3` 沒有這段，停下時維持 S。剩下要在機器上確認 `$32` 沒被改成非雷射模式。機器讀回 `$32=1`（使用者 2026-11-30），確認是雷射模式。
36. 每個 L 一次送完（§7.12.1）：fluxghost raw 通道與韌體能否連續收多行、`ERL` 時如何重送。不行的話只做 `M4` 與補 `S0`。
37. 拍照用的曝光值（§7.12.2）：沿用相機目前的值，還是訂一個校正專用的固定值？紙的顏色（牛皮紙／白紙，決策 29）會影響最佳值。
38. 多張照片的特徵層合併（§7.12.4）要不要做進流程：等離線驗證和掃描機基準的比較結果。
39. 瞄準點（`CAPTURE_AIM_INSET_MM` = 60、上下置中）是否改到使用者觀察到的「右上偏中間」：等 §7.12.4 的殘差表，用實測決定，不先改常數。
40. ~~L 框前幾個 L 的殘影~~（2026-11-30 決定）：黑紙、0.1 % 時前四個 L 有明顯殘影，與決策 22 的前三個糊痕相同（玻璃管頭幾筆不穩），決策 28 拿掉暖機後復發。改在第一個 L 的引入線上暖機（§7.4 步驟 5），不在環外打東西；同時把吹氣切到噴嘴（`M136P312Q1`）。2026-11-30 上機：殘影仍在但輕很多，L 從切穿變成白線；推測主要來自吹氣，暖機預設改 0（欄位保留）。
41. ~~scale 建議值的換算~~（2026-11-30 決定：每輪都按比例）。工廠斜率 0.007753 的出處是 `correction.html`「scaleX 的換算」：「在 fWorkSize 110 下量了三個點（不修正、87.0、89.0）」。三點之一「不修正」是 identity grid 模式，不是某個 scaleX 值，放不上同一條線；各點的量測值也沒有留下，無法重算；同文件的「歸零值約 86.5」若照比例應是 1/86.5 ≈ 0.0116。本地有量測的資料：CO2 兩輪割線 X 1.03 %、Y 1.31 %／單位（決策 30），CO2 方框約 1.25 %（決策 32→33），MOPA 90 兩輪 X 1.35 %、Y 1.46 %（2026-11-30 手機照片經 AprilTag 拉正），全部在比例（1/scale）的 ±10 % 內，沒有一組接近 0.78 %。割線也不用：收斂後每輪只改 0.1–0.2 單位，分子分母都是雜訊等級的差，斜率可能差數倍。

## 12. Risks & follow-ups

**待修（2026-10-30 記錄，下週處理）**

- ~~按 Solve 後區塊整個崩掉：`TypeError: value.toFixed is not a function`（`GalvoCalibrationBlock.tsx` 驗證環那一列）。`solve.ts` 的 `SolveResult` 把 `validation_affine` / `validation_bilinear` 寫成 `number`，fluxghost 實際回傳 `{rms, max, count}`（`galvo_coupon.py` 的結果組裝）。改型別並在表格取 `.rms` / `.max`，加一個用真實回傳形狀的 spec。~~ 2026-11-30 已修：型別改為 `SolveValidation`，表格用 `formatValidation`；數字一律經 `formatSolverNumber`，非數字顯示「—」而不是丟例外。`solve.spec.ts` 用真實回傳形狀測。
- 100 mm 方框的上邊壓到 identity 小環，identity 找不到。正放掃描仍可解（invert 推方向），但轉過的掃描會失去方向依據。修法二選一：方框改打 98 mm，或解算時先把方框的四條長直線從振鏡遮罩裡扣掉。

**本 PRD 的風險**

- **拼接圖的亮度與錯位（2026-11-20）**：實機上 25 張照片的曝光與陰影不一致、邊緣模糊且偏移，原因與對策在 §7.12.2～7.12.4；拍照的移動沒有做 backlash 進場也是錯位來源之一。
- **L 框出光時龍門停下（2026-11-20，安全）**：實機出現過「出光並停留」，原因與對策在 §7.12.1。改好之前打 L 框時要有人在旁邊。2026-11-30 改為 `M4` 並在每個 L 後補 `S0`，停下時不出光；每個 L 仍逐筆等確認（決策 36），上機確認前仍維持有人在旁。
- **相機精度不夠**（最大）：原生 5 到 7 px/mm，加上魚眼與透視校正的殘差。拼接影像的誤差有兩種來源：每格內的局部殘差（patch 只取 50 mm 中央以壓低）與格與格之間的相對位置誤差（由龍門定位精度決定，與最終目標「振鏡對齊龍門 mm」反而是同一個參考）。L 框自我檢查是判準。備案：在原始影像上找特徵，用 fluxghost 既有的 `calculate_regional_perspective_points` 逐點映射，不做影像重採樣；代價是解算要重寫成點集版本。
- **修正值無法一次到位**：八項只有 scaleX 有公式；工廠紀錄三輪才收斂。流程設計成迭代，但每輪要換紙、重打、重拍，約 10 分鐘。
- **scale 的中性值**：工廠文件實測 scaleX 歸零值約 86.5，Beam Studio 預設 100 會放大約 10%；第一輪的 coupon 會比較大，仍在卡的指令範圍內，但靠近 110 場鏡的可用邊緣。
- list 一次送 6,400 筆的 socket 行為、串聯狀態下 `MB:` G1 在 `RELEASE_MOTOR` 之後的行為、20 px/mm 連拍 25 張的記憶體，三項都要實機看。
- **coupon 邊緣較淡**（2026-10-29 實機觀察）：第一張 coupon 靠近場域邊緣的 node 比中央淡，與先前打框時看到的一致。先記錄；是否要對邊緣補功率（例如依半徑加權的 power）或接受，等解算的 nodes_found 與 affine_rms 看過再決定。
- **相機校正參數的方向**：本流程的 B「拍照」用預覽路徑（`open_frame` 後上正），所以裝置上的 `fisheye_params.json` 必須是 `open_frame` 之後校的；舊參數會讓拼接影像整張偏掉，L 框自我檢查會先擋下（§11 決策 15）。
- 授權在長時間閒置後掉落：每顆振鏡按鈕都先 `connectGalvoHead`，已串聯時成本只有幾個 M-code。

**後續階段（本 PRD 不含）**

| 項目 | 現況 | 缺口 |
|---|---|---|
| 振鏡 X/Y offset（能量平衡） | `field.offsetX/Y` 已隨 optics 送卡 | 沒有感測器，只能給操作按鈕由人判斷；改 offset 會移動場心，必須排在場鏡校正前 |
| 雷射頭相機校正 | `LaserHeadFisheyeCalibration` 已有 `fhx2galvo` profile | ChArUco 步驟不移動龍門；HEXA G 頭馬達鎖死，要改成解聯後移到工作範圍中心、由使用者搬棋盤格，並改指引文字 |
| 對焦 | 韌體有 `M136P304` 讀 SP100、`M137P184Q` 手動 Z；`rawMoveZRel` 已有 | 本 PRD 的 `controlTaskMainboard` 讓打線、移 Z、讀 SP100 可在同一 session 內做；對焦基準值每種場鏡各存一份 |
| 原始場（identity grid） | bsl 無 `set_gridcor` | 第一輪用目前 manual 值起算；9×9 網格表不進 v1，見 `galvo-grid-correction.md` |
| 機台常數 | 站位、SP100 偏移無存放處 | 場心相對噴嘴 = `toolhead_shift`，§7.8 第 6 步會量出來，可回填模組偏移 |
| swiftray tile 順序 | ~~蛇行~~ 已改一律由左到右並退回一格，讀 `galvo-fix-backlash`（2026-11-02，swiftray `dev/hx2-galvo-blend`） | 未上機實測；Y 方向（換層後回到第一列是 −Y）尚未處理 |

## 13. Test plan

**單元測試（jest，`--runInBand`，只跑受影響路徑）**

- `galvoCoupon.spec.ts`：折線數 81×5 + 12×4 + 8 + 1 = 462；順序（第一條是 (−44, −44) 的圓、蛇行方向、最後一條是 identity）；圓第一段朝 +X、起點在 −Y 端；臂方向規則；含 roll 後 |x|、|y| ≤ 53.4；`couponFeatures` 數量 102。70／90 場鏡（§7.2.1）：格點數 5／7、各特徵位置、validation 不與 node 或 discovery 重疊、identity 在方框外 2 mm、含 roll 後在場內。`solve.spec.ts`：70 場鏡送出 `grid: 5`、`identity: [-22, -32]`。fluxghost `test_galvo_coupon.py`：合成的 70／90 coupon 加方框，node 全找到、方向來自 identity、scale／skew／rotation 回到真值；`locate` 找得到 70 的 coupon。
- `galvoExec.spec.ts`：`galvoPaths` payload；既有 `galvoFrame` / `galvoGoto` / `galvoDot` snapshot 不變。
- `control.spec.ts`：`rawMove` 不傳 `s` 字串不變、傳 `s` 時行尾 `S<s>`；`controlTaskMainboard` 非 control_task 模式丟 `CONTROL_SOCKET_MODE_ERROR`。
- `camera.spec.ts`：`getPhotoFromMachine()` 送 `require_frame`，`{ dpmm: 20 }` 送 `require_frame d20`。
- 拍照拼接的純函式 spec：25 個拍照點的座標與順序；patch 貼圖的床座標 → canvas px 換算；超出行程 5 mm 的判定。
- `open-cv.spec.ts`：`solveGalvoCoupon` 的指令字串與 `fail` 轉成錯誤。
- 建議值的純函式 spec：兩軸各自 送出值 ÷ 實測值；量測為 null 時不給建議；以 2026-11-30 MOPA 第二輪的實測重現 80.23 / 73.45。
- `GalvoSettings` spec：旗標決定區塊顯示，CO2 與 MOPA 兩個 `module` 都顯示；站位超出行程時按鈕停用；Solve / Apply 的啟用條件；以 `GALVO_MOPA` 開啟時 `connectGalvoHead`、`galvoPaths`、`galvoFrame` 收到的 `module` 都是 MOPA，站位用 MOPA 的偏移算。
- BeamOS：`galvo_exec` 的 `paths` 展開、lead 方向、preview 分支不含 `ENABLE_LASER`。
- fluxghost：合成 coupon 影像的解算回到已知仿射（§7.8）；`RULER_INVALID` 路徑；`require_frame d20` 輸出尺寸；`ws_smoke` 全綠。

- §7.12（實作時補）：`rawSetLaser` 動態模式送 `M4`、預設仍送 `M3`；L 框每個 L 的五筆連續送出且最後補 `S0`；拍照點的 backlash 進場順序；停穩判定（兩張一致才採用、超過上限時回報）；亮度場（均勻照明的合成照片校正後不變、帶固定陰影的合成照片校正後變平）；羽化權重在重疊帶相加為 1。

**實機**

- §7.12.1：打一輪 L 框，確認頂點與臂上沒有灼痕團、過程中沒有停住出光；刻意拔掉網路線一次，確認龍門停下時不出光。
- §7.12.2～7.12.3：同一張紙用改動前後各拍一次，比較拼接圖背景的均勻度與 `solve_galvo_coupon` 的尺規 RMS、nodes_found。

- `mb_exec`：`mb_exec M136P311` 的 `get_result` 要帶到狀態行；`mb_exec G1…` + `mb_exec M137P0` 要等到移動完成；主板 error 時回 `fail <line>` 且連線不斷。串聯後（`RELEASE_MOTOR` 之後）`G1` 是否會動要先看。

- AC3、AC4：打一張送掃描機跑工廠腳本，node 81 / L 頂點 ≥ 6 / 方向可判。這張也是 S3 的基準。
- AC5：拍完看縮圖，25 格都有內容、L 框 8 個都在。
- AC6：解算與掃描機結果比對 scale_x / scale_y / skew；差異記進 §11 決策 8。
- AC7：套用後重打一輪，scale_x 往 1 靠近；三輪內 affine_rms 到 0.3 mm 等級（工廠八項 manual 的極限是 0.29）。
- AC1、AC3（MOPA）：換到 MOPA 振鏡對話框跑同一輪，coupon 是 CO2 那張的兩軸鏡像，解算方向可判；未裝 MOPA 頭時第一步就收到 `error: not a mopa head`。
- AC8：拼接驗證目視共線；若有尺，量三條共用邊的偏移。
- AC9：五顆按鈕打亂順序各做一次。
- AC10：旗標開關各打一次 L 框，比較頂點位置差。
- S5：中途送 `M136P311Q0` 確認錯誤訊息與關氣；拍照中按 ESC 確認在當格後停止並結束預覽模式。
