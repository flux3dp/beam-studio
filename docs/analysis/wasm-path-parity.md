# WebAssembly 與桌面 Swiftray 的雕刻、切割路徑比對

> 以下保留初期研究與當時的測試條件。最新的建置與驗證結果見 [WASM 2.3.0 範本與列印驗證](wasm-template-verification.md)。

**網頁版和桌面版共用一個「路徑」入口。** 同一份平面向量圖稿，使用共用 C++ 路徑函式後，五份圖稿各測有、無速度限制，共 10 組。WASM 與桌面工作檔解出的每段移動，包括切割方向、分段、順序、重複、空移、回原點與速度，10 組都在容差內。兩者經同一個預覽器計算，時間一致到小數第六位。網頁版受支援的圖稿直接在「路徑」顯示 WASM 結果，使用者無須另外選擇引擎。

**仍須保留桌面工作檔流程。** WASM 回傳播放用的座標與狀態，`prepareTask` 得到 `task: null`。桌面回傳可解析的 FCode，包含任務資訊與記錄位置。依工作檔切片、匯出或發送時須取得真正的任務資料。以下比對未發送任務，也未連接硬體。

## 混合雕刻與切割實測

開啟「前處理引擎 2.0」，在未連接機器的瀏覽器中載入混合雕刻與切割回歸檔，選擇「預覽 → 路徑」。原本遇到填色就會拒絕整份圖稿。現在先雕刻上層複合路徑，再切下層六片箱板。填色路徑本身有同色描邊，但沒有重複切割。原檔與擷取的座標留在本機，未放進版本庫。

同一檔案取出 SVG 交給本機已安裝的 Swiftray，透過 Beam Studio 的 `parseFcode` 解出參照。瀏覽器使用同一個 Beambox 工作區、中等解析度和分區雕刻。量測來自編輯器收到的實際播放資料。

| 不含靜止狀態 | 實際移動段數 | 桌面 mm | 瀏覽器 mm |
| --- | ---: | ---: | ---: |
| 雕刻 | 3,160 | 3,646.199903 | 3,646.199903 |
| 切割 | 192 | 1,996.665271 | 1,996.665335 |
| 空移 | 4,276 | 8,092.719726 | 8,092.719741 |

共 7,628 段的類型、起訖座標、順序、方向與速度在 0.0001 mm 或 mm/s 容差內相符。最大座標差 0.000014 mm。兩區分別 269 與 184 趟，因高度重疊而跨 352 個不同的 Y 座標。雕刻 20 mm/s、切割 6 mm/s、空移 125 mm/s，最後回原點。桌面 8,346 筆與網頁 8,332 筆原始記錄的差異是靜止狀態。相同播放程式分別估時 875.834747 與 875.834759 秒，桌面工作檔記載 873.595520 秒。

另以一張 32 × 20 灰階 PNG 在相同比例比較。二值門檻 128、網點和 PWM 各得到 22、100、396 個有效區間，518 組起訖點及出光值相符。測試涵蓋這三種設定，並未涵蓋任意旋轉縮放或所有機型。

共用程式位於 Swiftray 的 `src/toolpath_exporter/raster-utils.{h,cpp}`。填色、透明度、二值化、網點、分區、前後留白和逐行掃描共用 C++。桌面仍負責寫入加工檔和裝置參數。網頁端預覽支援一般平面工作區的實色路徑及內嵌 PNG，5、10、20 點/mm，畫布上限 6,710 萬像素。遇到需硬體校正、特殊紋理、超過上限或其他不支援內容，保留整份工作給原有流程。

## 版本與範圍

| 項目 | 實際比對對象 |
| --- | --- |
| 桌面 | macOS 27.0 arm64，已安裝 Beam Studio 2.7.4-beta 內建的 Swiftray 1.5.0，`getInfo` 回報 Qt 6.7.2 |
| 瀏覽器 | 獨立 Chrome 159.0.8154.58，以本機檔案載入應用程式的 ES module Worker、Emscripten loader 與 WASM |
| 初版 | `da1d28f5edbd706f1b89`，單純依扁平路徑端點排序 |
| 共用版 | `1dad2953d3dfcd617696`，WASM 2.2.0，WASM SHA-256 `9bac91418324599af3829eac088189f6566ef416453e15ada686b02c45fedd41`，`localVectors.ts` SHA-256 前 12 碼 `9e60dda7c5bd` |
| 另驗共用原始碼 | Swiftray 1.5.2 工作區 `6490d18` 上的未提交變更，原生 Qt 6.7.2。這組測試獨立編譯原始碼，未替換已安裝的 1.5.0 服務 |

測試從完成前處理的工作 SVG 開始。根元素寬高與 `viewBox` 都是 4000 × 3750，每毫米 10 個畫布單位。機型 `fbb1b`，工作區 400 × 375 mm，平面、一般雷射圖層、GA 開啟，無過切。空移 7500 mm/min（125 mm/s）。對照組省略限速，正式限速組使用 Beambox 的 `vsc=true`、`vsl=1200` mm/min（20 mm/s）、`min_speed=0.5`。限速組傳給 `collectLayers` 的 `speedLimit` 已除以 60。參數對照 [工作區常數](../../packages/core/src/web/app/constants/workarea-constants.ts#L120)與 [SVG 解析參數](../../packages/core/src/web/helpers/api/svg-laser-parser.ts#L322)。

## 共用版的實測結果

表中距離採桌面工作檔解出的移動，四捨五入至 0.001 mm。有、無限速兩組的幾何相同。有效切割段排除靜止時的開關狀態。每組共 163 段。

| 圖稿 | 切割段 | 切割 mm | 空移 mm | 輪廓最大取樣差 mm | 桌面 FCx0001 位元組 |
| --- | ---: | ---: | ---: | ---: | ---: |
| `rectangle` 單一矩形 | 4 | 260.000 | 72.111 | 0 | 368 |
| `nested` 外框與內孔 | 8 | 400.000 | 344.837 | 0.000009 | 471 |
| `curve` 平移後的三次貝茲與橢圓弧 | 128 | 189.830 | 124.579 | 0.000004 | 1980 |
| `layers` 兩層、上層兩輪 | 20 | 304.000 | 448.244 | 0 | 793 |
| `lines` 三條開放線段 | 3 | 86.000 | 239.556 | 0 | 452 |

- `nested` 的 SVG 先列外框。兩邊實際都先到內孔 (140.1, 100.1) mm，再到外框 (119.9, 79.9) mm，最後回 (0, 0)。此例使用已套用 0.2 mm 切縫補償的座標。
- `layers` 兩邊都先走 B 層的兩個矩形，整層重複一次，再走 A 層一次。正式限速下 B 從 32 降到 20 mm/s，A 維持 12 mm/s。
- `lines` 首段原稿從右往左，兩邊皆改從 (20, 30) 走往 (50, 30) mm。正式限速下從 24 降到 20 mm/s。

### 預覽時間與工作檔時間

`nativeTime` 是桌面 `convert(fcode)` 回傳的 `timeCost`。`previewSeconds` 是兩邊分別交給 [GcodePreview](../../packages/core/src/web/helpers/path-preview/draw-commands/GcodePreview.js) 算出的 `(g0TimeReal + g1TimeReal) × 60`。兩者都是估時，未量測實機加工時間。下表單位為秒。

| 圖稿 | 未限速工作檔 | 未限速預覽，兩端相同 | 正式限速工作檔 | 正式限速預覽，兩端相同 |
| --- | ---: | ---: | ---: | ---: |
| `rectangle` | 13.695045 | 13.698618 | 13.695045 | 13.698618 |
| `nested` | 22.961494 | 22.981181 | 22.961494 | 22.981181 |
| `curve` | 10.609141 | 10.573705 | 10.609141 | 10.573705 |
| `layers` | 18.481163 | 18.678243 | 22.324665 | 22.543090 |
| `lines` | 5.728367 | 5.713503 | 6.446635 | 6.431418 |

這批最大差距為 `layers` 限速組 0.218425 秒。[PathPreview](../../packages/core/src/web/app/components/beambox/PathPreview/PathPreview.tsx) 有工作檔時間時會用它調整播放時間比例。純 WASM 預覽沒有該數值。不能由軌跡相同推定工作檔估時也完全相等。

## 初版有哪些差異

初版未限速時只有 3/5 份的有向切割段及速度相符，正式限速時只剩 1/5。連空移一起算，兩組都是 0/5。以下結果使用相同的桌面輸出及工作 SVG。

| 現象 | 初版結果 | 共用版處理 |
| --- | --- | --- |
| 內孔順序 | 先外框再內孔，兩邊切割總長都為 400 mm，單看總長會漏掉 | `PathUtils::sortAndPreprocessPolygons` 先處理子輪廓 |
| 曲線 | 271 段，桌面 128 段，最大取樣差 0.011406 mm | 在圖層解析度呼叫 `appendLaserPath`，再轉換為毫米 |
| 空移 | 五份都少了回原點，例如矩形空移 36.056 mm | [Worker](../../packages/core/src/web/assets/assets/svg-preprocessing/worker.mjs#L40) 為本次平面預覽加上回原點的移動 |
| 限速 | B 層與開放線段仍為 32、24 mm/s | [圖層收集](../../packages/core/src/web/app/components/beambox/PathPreview/localVectors.ts)傳入 mm/s，`PathUtils::vectorSpeed` 套用上限 |

在 Swiftray 工作區，`src/toolpath_exporter/factories/laser-path.cpp` 和 `src/svg_preprocessor/divider.cpp` 都呼叫 `src/toolpath_exporter/path-utils.{h,cpp}` 的 `appendLaserPath`、`prepareLaserPaths`、`walkLaserPaths`。桌面工廠仍負責機器輸出。WASM `planLayer` 略去原地開關並輸出座標，Worker 再依圖層重複播放。

## 如何重跑

[compare-paths.mjs](../../tools/svg-preprocessing/compare-paths.mjs) 用 Node.js 24、已安裝的 esbuild、Playwright、Chrome 執行。可用 `CHROME_PATH` 指定瀏覽器。從 Beam Studio 根目錄執行。每次 `--output` 必須是尚未存在的新目錄。瀏覽器測試攔截本機來源並提供檔案，無須啟動開發伺服器。

**優先重播。** 若先前保存了 `inputs.json` 及 `desktop.json`，以下指令完全不開啟桌面 WebSocket。把 `base` 指向保存這兩組資料的目錄。腳本依快取選擇限速組並核對圖稿及參數的 SHA-256，若輸入已改變就中止。

```bash
base=/path/to/saved/captures
run=$(mktemp -d)
for group in reference vsl; do
  node tools/svg-preprocessing/compare-paths.mjs --check \
    --replay "$base/$group" --output "$run/$group" || break
done
```

**只有缺少基準時才需重新擷取。** 在 macOS 使用已啟動且閒置的本機 Swiftray。服務的解析畫布在多個連線間共用，擷取前須確認沒有使用者作業。工具會檢查前景應用及本機連線流量，無法鎖住其他客戶端。只呼叫 `127.0.0.1:6611` 的 `getInfo`、`/parser loadSVG`、`/parser convert`，不啟停服務、不探索設備。

```bash
base=$(mktemp -d)
node tools/svg-preprocessing/compare-paths.mjs --capture --output "$base/reference"
node tools/svg-preprocessing/compare-paths.mjs --capture --vsl --output "$base/vsl"
```

每組會輸出各案例的原始 SVG、GCode、FCode，及 `inputs.json`、`desktop.json`、`traces.json`、`summary.json`。擷取檔留在測試目錄，未加入原始碼庫。GCode 僅供人工檢查。正式比對讀取 [prepareTask](../../packages/core/src/web/app/components/beambox/PathPreview/prepareTask.ts) 解析 FCode 的 `task.chunks`，再用相同函式載入 WASM `simulation.records`。兩邊每筆 9 個欄位，轉回 Y 軸向下的毫米座標，以到達點判斷移動狀態。

- `sameAllMoves` 逐段核對等長序列、切割或空移狀態、起訖 XY 與速度。容差為每軸 0.0001 mm、速度 0.0001 mm/s。`samePassStarts` 另核對每段重新開光的位置與次數。
- `deviation` 對每條有效切割線以不超過 0.1 mm 的間距取樣，找另一邊最近的線段距離，再取兩個方向的最大值。取樣距離僅供診斷，無法單獨判定順序或重複次數。
- `--check` 會在寫完報表後檢查上述兩項序列判定、兩份預覽時間差不超過 0.001 秒，以及只有 FCode 有工作檔資料。任一項失敗就以非零狀態結束。
- 此測試使用真實的 `collectLayers`、`simulate` 和 `prepareTask`。測試包省略未被呼叫的編輯器相依項目，未操作視窗，也未涵蓋從原始匯入檔到工作 SVG 的編輯器流程。

## 原生共用函式與尚未涵蓋的情況

另以 AppleClang 17、[Qt 官方 macOS 6.7.2 套件](https://download.qt.io/online/qtsdkrepository/mac_x64/desktop/qt6_672/Updates.xml)的 QtCore、QtGui 標頭及已安裝 Swiftray 的同版 frameworks 獨立編譯 `path-utils.cpp`、`ga-path-solver.cpp`。由五例手工建立等價的 `QPainterPath` 或 `QPolygonF`，按相同圖層順序組合重複輪次，原生 GA 的 163 段有向切割線與桌面限速組一致，最大端點差約 0.00000863 mm。這項測試不經 SVG parser，也不負責回原點與工作檔。

在 Swiftray `tests/test_path_utils.h` 和 `tests/test_raster_utils.h` 另加入回歸案例。使用該專案指定的 Google Test 版本獨立執行 19 項全數通過。涵蓋 GA 與 greedy 的巢狀順序、深度限制、裁切與偏移、過切、開放線方向、曲線，靜止開關與速度上限。另測分區、換向、孔洞、透明度、PWM 與前後留白。未執行整套桌面 GUI 測試。

這十組對照只涵蓋小型平面向量。WASM 在單層超過 512 個多邊形時會改用 greedy，另有巢狀深度、記錄總數限制。大量圖稿、旋轉軸、跨模組及特殊原點仍須另測。填色與點陣案例見文首。即使 XY 相同，本批播放記錄的啟用值是 1，桌面解碼為 100，且靜止開關記錄會被略過。功率、控制指令、機器工作檔與實機行為均不在本次相符結論內。
