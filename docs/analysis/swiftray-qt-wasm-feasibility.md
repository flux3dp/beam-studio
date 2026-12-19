# Swiftray 處理層能否用 Qt for WebAssembly 動態載入？

> **歷史評估**　文中套件大小、載入時間與限制來自原型。後續已實作 [SVG 前處理與 Web 路徑預覽](../prd/svg-preprocessing-v2.md)，路徑比對見[實測紀錄](wasm-path-parity.md)。

評估日期 2026-12-12。範圍為 Beam Studio Web 的檔案處理與預覽，未修改產品、連機或執行加工。本文區分原始碼查證、文末的小型實驗，以及尚待驗證的工程推估。

## 決策摘要

**前端按需載入已通過小型瀏覽器實驗。** Qt 6.12.1 搭配 Emscripten 5.0.5 可執行 Swiftray 原版路徑排序程式，以及另一個使用 Qt 公開 `QSvgRenderer` 的渲染實驗。完整 Swiftray 私有 SVG 解析器和工作檔轉換仍待移植。兩個測試版本的 WASM 加載入程式經 gzip 壓縮，各約 1.88 MB、3.20 MB。在模擬 10 Mbps 連線下，首次呼叫中位數分別為 1.93 秒、3.19 秒。

**建議下一步先做一條受限的 Web 路徑預覽流程。** 沿用 Beam Studio 已準備好的工作場景，選定單一非 Promark 機型、純向量、文字已轉輪廓、無旋轉及特殊模組。在第一次預覽時才載入單執行緒 Worker，回傳 G-code 供既有預覽器顯示，另取估時。保留原引擎，先做離線比對。第一個決策點是能否把真實工作場景送進無 UI 的解析器，得到跟原生相同的圖層和幾何。

| 評估問題 | 判斷 | 實際門檻 |
|---|---|---|
| 能否按需要載入 Qt/C++ 程式？ | 可行，適合獨立演算法 | Emscripten 模組工廠、固定版本的 Qt 靜態庫、Worker 與資產快取。實測範圍見文末 |
| 能否沿用 Swiftray 做網頁預覽、估時、輸出？ | 有條件可行，工程量中高 | 拆 UI 和全域狀態，選定 BVG 解析策略，移植 exporter 及必要的圖像演算法，分別驗收各機型和檔案格式 |
| 能否直接取代 FluxSVG 的 SVG 匯入分層？ | **不能直接替換** | 輸入、分層規則與回傳資料都不同。若目標只有匯入，優先做[原有匯入契約的 JS／WASM 方案](./fluxsvg-browser-feasibility.md) |
| 能否因此移除桌面 daemon 和 FLUXGhost？ | 不列入這條路線 | 瀏覽器無法直接承接本機 WebSocket server、原生硬體 SDK 與其他裝置服務。影像分割也有獨立執行環境 |

## 1. 比對基準

| 查證項目 | 結果與依據 |
|---|---|
| 本機 Swiftray | `../swiftray` 的 `develop` 為 [34924c8f，bx-2.7.0](https://github.com/flux3dp/swiftray/blob/34924c8f675e71e762a91ccb55712320d102bb2c/CMakeLists.txt#L5)，1.4.9。官方 [bx-2.7.4](https://github.com/flux3dp/swiftray/blob/e8ea1befe50ff4652f73a1e0e5dca2b107ce53ac/CMakeLists.txt#L5) 是 1.5.1 |
| 本文 Swiftray 原始碼 | 以下 `S/` 均指官方 [develop 的 6490d180，1.5.2](https://github.com/flux3dp/swiftray/blob/6490d180c67c83c7a0a0f17a62551a26c9256712/CMakeLists.txt#L1-L26) 版 `src/`。以 GitHub 逐檔查證，未更新本機 checkout。檢查本機及官方建置入口、預設分支關鍵字與遠端分支／標籤，未找到可直接取用的 Swiftray WASM target 或發行包。其他未公開實驗未知 |
| Beam Studio | 以下 `B/` 指 [ad574573，2.7.5-alpha](https://github.com/flux3dp/beam-studio/blob/ad5745739b182a102eff6f41f73e3cb34913f352/apps/app/package.json#L1-L5) 的 `packages/core/src/web/`。[macOS CI](https://github.com/flux3dp/beam-studio/blob/ad5745739b182a102eff6f41f73e3cb34913f352/.github/workflows/app.cd.mac.yml#L138-L191) 從 S3 下載 1.5.2。`app-2.7.4-beta` 同一份 workflow 固定 1.5.1。CI 版號無法證明二進位檔來自哪一個 commit |
| 本機安裝包 | `/Applications/Beam Studio.app/Contents/Resources/backend/Swiftray.app/Contents/Info.plist` 的兩個版本欄位均為 1.5.0。內含 QtCore framework 6.7.2，`otool -L` 可見 Qt Quick、Widgets、SVG、SerialPort、OpenCV 4.10 等連結。這是套件資訊，未向執行中的服務查詢版本。`S/server/swiftray-server.cpp:380–392` 的 `getInfo` 另取編譯期版本 |
| 實驗用程式 | [ga-path-solver.cpp](https://github.com/flux3dp/swiftray/blob/6490d180c67c83c7a0a0f17a62551a26c9256712/src/toolpath_exporter/ga-path-solver.cpp#L157-L223) 與 [標頭](https://github.com/flux3dp/swiftray/blob/6490d180c67c83c7a0a0f17a62551a26c9256712/src/toolpath_exporter/ga-path-solver.h#L1-L27) 在上述三個 Swiftray 版本的 Git blob 逐一相同，分別為 `b3e7ad6a6f226388c9e07bd3966b1401b117da88` 和 `b72cd5e212a531e6139215e173623a4be864930b`。這個結論只限兩檔 |

## 2. Web 真正要接的介面

### 從畫布到預覽

1. **選引擎。** `B/helpers/api/swiftray-client.ts:751–771` 的 `checkSwiftray` 排除 Web 與 Linux。`B/app/actions/beambox/export-funcs.ts:599–612` 要求 `hasSwiftray`、WebSocket 已開啟，且符合 Promark、使用者偏好或裝置來源條件，其餘走原 `fetchTaskCode`。`:617–635,670–720` 的估時、匯出、取 G-code 等走這個選擇器，`getFcodeFromSvgString` 仍直接用原解析流程。新增瀏覽器引擎要有獨立能力判斷，避免讓裝置、相機或分割介面誤以為已連上服務。
2. **組裝工作場景。** [export-funcs-swiftray.ts](https://github.com/flux3dp/beam-studio/blob/ad5745739b182a102eff6f41f73e3cb34913f352/packages/core/src/web/app/actions/beambox/export-funcs-swiftray.ts#L246-L357) 的 `:76–120,246–357` 取當前畫布、展開虛線、文字轉路徑、產縮圖、處理裁切和點陣／全彩層、標記每層解析度及外框，取得帶 Beam 屬性的 SVG，再復原暫時改動。這份場景是 BVG 語意的 XML，輸入欄位雖稱 `svgeditor.svg`，內容已經過編輯器整理。
3. **取得設定。** 同檔 `:391–423` 蒐集工作區、裝置、機型和輸出選項。`B/helpers/api/svg-laser-parser.ts:77–88,179–199` 的 `getExportOpt` 在特定機型與列印設定下仍向裝置讀取 `machine_limit_position`。離線時只開放有完整本地設定的組合，缺必要資料就說明原因。`B/app/components/beambox/TopBar/PathPreviewButton.tsx:31–42` 在 Web 未連機時停用入口，手機或缺 WebGL 時不顯示。開放離線預覽還要調整這一層。
4. **載入與轉換。** `B/helpers/api/swiftray-client.ts:402–459,462–568` 對 `/parser` 先送 `loadSVG`，再送 `convert`。`S/server/swiftray-server.cpp:89–117,355–378,557–580` 拆 `action`、`id`、`params`，把工作送給 QThread。另有 `interrupt`，`loadSettings` 分支尚未實作。`S/server/worker.cpp:16–54` 用單一畫布鎖、進度事件及取消訊號。
5. **畫出預覽。** [PathPreview.tsx:833–901](https://github.com/flux3dp/beam-studio/blob/ad5745739b182a102eff6f41f73e3cb34913f352/packages/core/src/web/app/components/beambox/PathPreview/PathPreview.tsx#L833-L901) 取 `getGcode()`，依 `useSwiftray` 決定是否插入補正行，再用前端 `parseGcode` 和既有視圖顯示。變動文字可能有兩份結果。`export-funcs-swiftray.ts:432–449` 一般非 Promark G-code 路徑會再取一次 `preview` 的時間。**只移植名為 `preview` 的動作，沒有路徑可畫。** 接口應分清資料格式、使用的引擎及有無機器連線。

### 後端各動作的產物

| 動作與來源 | 資料及副作用 | Web 取捨 |
|---|---|---|
| [loadSVG](https://github.com/flux3dp/swiftray/blob/6490d180c67c83c7a0a0f17a62551a26c9256712/src/server/worker.cpp#L56-L121) | 建立 Canvas，讀 `file.data`、`thumbnail`、`defaultConfig`、旋轉模式。另以頂層 `stlObjects`、`pointCloudObjects` 對應場景佔位物件。回傳位元組長度和 3D 成功筆數／失敗清單。`Canvas::loadSVG` 回傳 void，僅看 `loadedDataSize` 無法確認解析成功 | 抽成明確的解析結果，無效 XML、遺漏圖層、缺少幾何都須報錯。前端現已攔截失敗物件。首版不支援 3D，整份工作回原流程 |
| [非 Promark convert](https://github.com/flux3dp/swiftray/blob/6490d180c67c83c7a0a0f17a62551a26c9256712/src/server/worker.cpp#L122-L169) | `ToolpathExporterFcode::convertStack(layers, nullptr)`。`fcode` 回二進位資料的 Base64、估時與 metadata，長資料每 4096 字元分段。`gcode` 回文字。`preview` 回估時與 metadata，仍執行轉換 | 最有價值的第一條完整路徑。先做向量 G-code 和估時比對，再評估可下載的 F-code。保留不同選項的兩次計算，等驗證後再考慮共用結果 |
| [Promark convert](https://github.com/flux3dp/swiftray/blob/6490d180c67c83c7a0a0f17a62551a26c9256712/src/server/worker.cpp#L170-L253) | 依 `hull`、`contour` 或一般工作走不同 exporter，會取當前機器的原點、速度模式等，保留 G-code 在 server 中，並以 `MachineJob` 估時。`S/server/swiftray-server.cpp:280–296` 的上傳會在資料非空時覆蓋暫存 | 延後。若將來抽出純計算，必須明確傳入設定快照，避免依賴上次工作或機器物件。裝置操作持續走原本的服務 |
| `/segment`、`/devices`、`/ws/sr/system` | 影像分割有獨立 Worker 和原生 ONNX Runtime 載入器。`B/helpers/contour/detectContours.ts:16–24` 另行檢查桌機、連線與版本。裝置與系統查詢有各自狀態 | 從計算模組排除。不得用 WASM 已載入取代裝置就緒，也不拿系統版號代替瀏覽器模組能力 |

## 3. Swiftray 也有 SVG 分層，差異在哪裡？

[Canvas 的位元組入口](https://github.com/flux3dp/swiftray/blob/6490d180c67c83c7a0a0f17a62551a26c9256712/src/canvas/canvas.cpp#L113-L160) 固定傳 `MySVG::ReadType::BVG`，從 viewBox 設定文件寬高。只有[桌面檔案入口](https://github.com/flux3dp/swiftray/blob/6490d180c67c83c7a0a0f17a62551a26c9256712/src/canvas/canvas.cpp#L185-L209) 的對話框才選 `ByColors`、`ByLayers` 或 `InSingleLayer`。就算直接呼叫這些 C++ 模式，產物仍是內部圖形和圖層，缺少 Beam Studio 編輯器要的分段 SVG、共用 PNG 與位置。

| 情境 | Beam Studio／FluxSVG 匯入 | Swiftray 1.5.2 的相應行為 |
|---|---|---|
| 顏色及同一物件兩種顏色 | `divide_svg` 先分 `strokes`、`colors`、`bitmap`，前端才依主色建層。不同色的填、線可以分流 | `MySVG::Node` 每筆有一個 QColor 和填色旗標。`ByColors` 以 `color.name()` 尋層，填色另加 `-filled`。即便同一紅色也可能變兩層，無法保證同物件異色填線完整保留 |
| 來源圖層 | `divide_svg_by_layer` 取 Inkscape label、id 或特定 class 對應名稱，可略過匿名外層，重名會消歧 | `ByLayers` 逐層上溯取 SVG 根下第一層節點 id。`BVG` 另查設定中的 title。兩者都用名稱尋層、填色加後綴。兩組不同 id 共用同一 label，可直接驗出差異 |
| 單一圖層 | 用與按顏色相同的後端分段，前端決定合併、線框、色彩及點陣另存 | `InSingleLayer` 直接用第一個 Layer。一般 2D 填色若灰階值大於 248 會略過物件。無填色時需有效描邊。3D 佔位物件有不同規則 |
| 點陣與文字 | 共用一張裁後 PNG 加 offset，文字可經 Cairo 轉輪廓 | `BitmapShape` 逐物件帶影像及變換，`TextShape` 用 QFont。字型供應、文字外框和多圖聯集都要另外做 |
| 尺寸、效果、虛線 | 舊匯入以 72 dpi 對應 254 畫布單位／英吋，還有前端虛線補正。遮罩、漸層、裁切與引用需一起比 | `convertToPixels` 的英吋係數為 90，毫米係數約 3.543307，根節點另依 `height / viewBox.height` 設 `g_scale`。不能將這個係數當最終畫布尺寸。解析器有 CSS、dash 和 mask 程式碼，轉到 `PathShape` 後仍需獨立驗證結果 |
| 3D | 匯入 SVG 時可聯集輪廓後擠出或建立照片平面 | Swiftray 工作檔讀取現成 STL／點雲和放置資訊，未提供上述匯入輸出 |

來源為 [MySVG 類型](https://github.com/flux3dp/swiftray/blob/6490d180c67c83c7a0a0f17a62551a26c9256712/src/parser/mysvg/mysvg-types.h#L13-L134)、[來源層與變換](https://github.com/flux3dp/swiftray/blob/6490d180c67c83c7a0a0f17a62551a26c9256712/src/parser/mysvg/mysvg-helper.h#L14-L44)、[分層及過濾](https://github.com/flux3dp/swiftray/blob/6490d180c67c83c7a0a0f17a62551a26c9256712/src/parser/mysvg/mysvg-functions.h#L81-L265)、[形狀及 BVG 層順序](https://github.com/flux3dp/swiftray/blob/6490d180c67c83c7a0a0f17a62551a26c9256712/src/parser/my_qsvg_handler_qt6.cpp#L4788-L4893)。尺寸、樣式與遮罩另見 `S/parser/my_qsvg_handler_qt6.cpp:1000–1028,1276–1313,1993–2118,2354,2429,4255–4305`。FluxSVG 的證據和版本差異見[匯入分析第 2–4 節](./fluxsvg-browser-feasibility.md)。

**具體回歸案例。** 用 `reactor.svg` 驗證同一份檔案能產出 Board、Tag 兩層或紅、藍、綠三層。再加上同色填線、近白填色加黑線、巢狀匿名組、重複 label、兩個帶位移點陣和非等比虛線。比較可編輯物件、層名與順序、顏色、位置、儲存再開啟的結果。只把 Qt 渲染圖對齊，無法驗收可編輯性。舊前端若仍逐色複製與過濾 SVG，`O(顏色數 × 元素數)` 的成本也會保留。

## 4. 從桌面原始碼抽出可攜的處理層

[CMake 入口](https://github.com/flux3dp/swiftray/blob/6490d180c67c83c7a0a0f17a62551a26c9256712/CMakeLists.txt#L15-L56) 要求 CMake 3.28、C++17、AUTOMOC／RCC／UIC，只有 APPLE 和 WIN32 分支。[macOS 設定](https://github.com/flux3dp/swiftray/blob/6490d180c67c83c7a0a0f17a62551a26c9256712/cmake/Qt6/unix/CMakeLists.txt#L178-L214) 的 `:4,33–40,73–77,178–214` 固定 Qt 6.7.2 路徑，尋找 Gui、Widgets、Svg 的 private 元件。`S/CMakeLists.txt:1–25` 把 UI、解析、轉換、硬體、server 和分割等加到同一個應用程式。`S/main.cpp:73–111` 在 daemon 分支之前已建立 MainApplication 與初始化除錯服務。

**建議在 Swiftray 增設一個原生與 WASM 共用的純計算 target。** 用來源檔白名單，保留需要的 Qt 建置工具和編譯定義，原生測試程式及 Emscripten 輸出分別連結同一份核心。第一版完全排除桌面 main、Canvas、server、QML、裝置、更新器與上報系統。

| 區塊 | 可沿用的部分 | 必須改動或驗證 |
|---|---|---|
| QtCore + STL | `S/toolpath_exporter/toolpath-utils.cpp:527–553` 先處理多邊形，再將端點交給 GA 或貪婪排序，最後按順序及反向旗標重排。`ga-path-solver.cpp` 適合單獨驗證 | 排序器只吃端點。即使兩個排序函式成功，也未涵蓋多邊形前處理、幾何裁切、排序策略、SVG 解析、點陣或檔案輸出 |
| BVG 解析 | `MyQSvgHandler(QIODevice*, Document*, QList<LayerPtr>*, …)` 可從 QBuffer 接收 XML，提供跳過 Canvas 的切入點。`:4857–4892` 依 BVG 設定逐層放填色再放路徑 | `S/canvas/canvas.h:32` 繼承 QQuickPaintedItem，`canvas.cpp:58,108–110,149–160` 有 QThread 與焦點更新。`S/layer.cpp:4` 引用 Canvas，`S/document.cpp:15` 初始化字型。須將幾何、設定、次序、影像、警告從編輯狀態抽出。`S/parser/my_qsvg_handler_qt6.cpp:53–69` 的全域變數應移入解析實例，避免跨文件污染 |
| QtGui | 優先保留 QPainterPath、QTransform、QImage 與在影像上繪製的 QPainter。[Qt 的 QImage 文件](https://doc.qt.io/qt-6/qimage.html) 說明可在 GUI 執行緒以外繪製 | `S/toolpath_exporter/toolpath-exporter-fcode.h:20,109,173` 及 `.cpp:241–252` 仍引用 QProgressDialog，即使傳入空指標也有編譯依賴。改為回呼。Promark 的 `toolpath-exporter.cpp:222` 使用 QPixmap，另測 QImage、圖檔外掛、透明度與字型。能在原生背景執行緒畫圖無法證明 QGuiApplication 可直接在瀏覽器 Worker 啟動 |
| OpenCV 與幾何函式庫 | `S/toolpath_exporter/toolpath-utils.cpp:342–377,708–712` 處理 Mat 及凸包，`toolpath-exporter-fcode.cpp:754,1450–1452` 用膨脹，`factories/factory-utils.cpp:36–42` 有影像緩衝，`stl-utils.cpp:3` 使用 Clipper | [OpenCV 官方 WASM 建置](https://docs.opencv.org/4.x/d4/da1/tutorial_js_setup.html) 證明有交叉編譯路徑。先盤點實際符號，若需直接從 C++ 呼叫，使用相同工具鏈編譯最小 core／imgproc 靜態庫，或另寫少量等價函式做黃金檔比較。桌面還連 flann，需追到呼叫端才納入。獨立 OpenCV.js 的物件無法當作同一個 C++ heap 的 `cv::Mat` 使用 |
| F-code、G-code | `S/toolpath_exporter/CMakeLists.txt:1–21` 明列 exporter、工廠與巨集，`toolpath-exporter-fcode.cpp:29–74` 依格式和機型初始化。轉換核心可沿用 | 各機型及列印分支共用程式。先切開編譯依賴，或保留相依套件後再量大小。`generators/fcode-generator.cpp:9–32` 有原始浮點與定寬整數寫出、CRC 參數使用 unsigned long。跨平台驗證位元組序、型別寬度、浮點捨入、校驗碼和時間估算 |
| UI、周邊格式與服務 | `S/parser/CMakeLists.txt:1–26` 將 PDF、DXF、SVG 分開列出。`S/server/swiftray-server.cpp:17–34` 依賴本地監聽與裝置，`S/segment/ort_loader.h:6–33` 載入原生執行庫 | 不連 AppKit、Sparkle、Sentry、liblcs、SerialPort、QWebSocketServer、原生 ONNX Runtime。PDF 的 Cairo／GLib／Poppler、DXF 函式庫先排除。Boost、libxml2、QxPotrace 等依新 target 的實際符號決定。瀏覽器 WebSocket 僅可作為用戶端 |

## 5. Qt 版本和私有 API 會決定工期

[Qt 6.7 官方建置說明](https://doc.qt.io/archives/qt-6.7/wasm.html) 指定 Emscripten 3.1.50，[Qt 6.12.1 說明](https://doc.qt.io/qt-6/wasm.html) 指定 5.0.5。每一組應各自固定 host Qt 工具、target Qt 套件、Emscripten、例外處理、SIMD 及執行緒選項。瀏覽器測試使用後者。C++ 相依套件也須重編，不可直接帶入桌面 framework 或 dylib。

**最重要的版本差異是 Swiftray 自行修改了 Qt SVG 解析器。** [原始碼開頭](https://github.com/flux3dp/swiftray/blob/6490d180c67c83c7a0a0f17a62551a26c9256712/src/parser/my_qsvg_handler_qt6.cpp#L1-L35) 指出來源為 Qt 6.7.2，`my_qsvg_handler_qt6.h:27–33,164` 還用到 `qcssparser_p.h` 與 `QCss::Parser`。Qt 自己在[私有標頭](https://github.com/qt/qtsvg/blob/v6.7.2/src/svg/qsvgnode_p.h#L7-L18) 聲明可隨版本變更。下面是比對原始碼及實驗套件標頭已確認的兩處差異，尚未全量編譯這套 handler。

| Swiftray 使用位置 | Qt 6.7.2 | Qt 6.12.1 |
|---|---|---|
| `S/parser/my_qsvg_handler_qt6.cpp:12,1390,2780,4255,5106,5419` | [qsvgtinydocument_p.h](https://github.com/qt/qtsvg/blob/v6.7.2/src/svg/qsvgtinydocument_p.h) 的 `QSvgTinyDocument(options)` | [qsvgdocument_p.h](https://github.com/qt/qtsvg/blob/v6.12.1/src/svg/qsvgdocument_p.h) 的 `QSvgDocument(options, AnimatorType)`，須處理文件類別、建立參數與相關指標 |
| `S/parser/mysvg/mysvg-functions.h:170,185,243` 與 `mysvg-helper.h:40` | [qsvgstyle_p.h](https://github.com/qt/qtsvg/blob/v6.7.2/src/svg/qsvgstyle_p.h) 的 `FILL`、`STROKE`、`FONT`、`TRANSFORM` | [qsvgstyle_p.h](https://github.com/qt/qtsvg/blob/v6.12.1/src/svg/qsvgstyle_p.h) 改為 `Fill`、`Stroke`、`Font`、`Transform`。還要逐項查其餘私有型別、方法與 CSS 實作 |

三條實作路線可用同一組 BVG 案例比較。

1. **短期相容性實驗。** 以 6.7.2 對照原生現況，確認 WASM 套件是否具備相符私有標頭和符號，必要時由相同版本原始碼建置。在無視窗環境以 QBuffer 解析，先只輸出圖層、幾何與警告摘要。若仍牽入整套 Qt Quick 或字型視窗初始化，先停下評估下一條。這條路保留最多現有行為，長期採用還須另查維護與安全更新。
2. **建議長期方案。** 定義一份可版本化的工作場景，從 Beam Studio 已準備好的 BVG 產出有序圖層、加工設定、毫米與畫布單位換算、變換後的路徑、填線類型、影像資料和放置矩陣。採用受限的公開 API 讀取，或由前端直接傳給核心。以原生 Swiftray 匯出的中間資料作基準。可避開 Qt SVG 私有介面，但需自行保障 BVG 語意和舊工作檔相容。首版遇未知欄位或圖元要明確拒絕。
3. **跟著 Qt 新版維護 fork。** 若桌面也決定同步升級，再把 handler 的私有介面移至 6.12.1，以同一來源支援兩個平台。每次升級都跑解析與轉換比對。[公開 QSvgRenderer](https://doc.qt.io/qt-6/qsvgrenderer.html) 適合渲染與查詢部分元素資訊，沒有 Swiftray 的圖層設定、加工順序和可編輯物件輸出。

## 6. 前端整合與發行約束

### 依需求載入與呼叫

`預覽按鈕 → 檢查場景能力 → 動態建立 Dedicated Worker → 載入 .mjs 與 .wasm → BVG 或有序場景 → 轉換 → 既有 PathPreview`

- **模組。** 先將需要的 C++、Qt 和必要相依庫靜態連結為一個 WASM 模組，搭配 [Emscripten 模組工廠](https://emscripten.org/docs/compiling/Modularized-Output.html)。Worker 內第一次操作才 `import()`，共用一個初始化 Promise。這種前端動態下載不需要執行期動態連結 Qt 函式庫。若要掛載 Qt UI，才另看 [Qt loader 的 qtLoad 與容器設定](https://doc.qt.io/qt-6/wasm.html)。維持 React 畫布可省去第二套視圖與事件迴圈。
- **介面。** 建議最小 C ABI 提供 `version/capabilities`、`convert` 和 `release`。JS 傳 `jobId`、場景版本、輸出格式、模型設定快照、UTF-8 SVG 或場景位元組及附件。回傳格式、資料、估時、metadata、警告或分類錯誤。每次工作都能獨立重播。若預覽須計算兩次，讓同一工作持有唯讀解析結果，完成或失敗後釋放。不要暴露 C++ 指標到前端應用層。
- **傳輸。** JS 主執行緒與 Worker 間傳可轉移的 [ArrayBuffer](https://developer.mozilla.org/en-US/docs/Web/API/Web_Workers_API/Transferable_objects)。交給 WASM 時仍需配置和複製，結果須在釋放前複製至獨立 buffer。明訂由誰釋放，heap 成長後重新取得 typed array。保留可重建原輸入的來源以便失敗時回退。這層可移除 Base64、WebSocket 分段與冗餘字串轉換。
- **載入、取消和失敗。** 先回報下載與初始化階段，進入轉換後回報實際進度。同步 C++ 長呼叫期間無法期待同一個 Worker 的下一則 `postMessage` 立即執行。第一版取消直接 [terminate Worker](https://developer.mozilla.org/en-US/docs/Web/API/Worker/terminate)，清理前端任務和 Promise、忽略過期 jobId，使用者取消後不自動重算。若需保留暖機，改採分批呼叫並讓出事件迴圈。遇不支援或記憶體不足，只有既有服務可用且符合資料處理選擇時才回退，離線則清楚說明限制。實際發送與裝置操作不在重試範圍。
- **部署。** `apps/web/webpack.prod.js:9–19` 的 Workbox 上限為每檔 100 MiB，現有排除清單未涵蓋本模組。即使有 `import()` 仍可能在安裝 service worker 時全數下載。將整組資產移出預快取清單，使用內容雜湊及配對 manifest，首次使用後按版本快取，檢查 `application/wasm`、壓縮、快取、CSP、跨域及升級期間新舊 JS／WASM 是否一致。斷網首次使用需明確提示，若要求開箱即離線就要另提供下載選項。
- **執行緒。** 單一 Dedicated Worker 內跑單執行緒 WASM 即可移出頁面主執行緒，免用共享記憶體。此次[正式站首頁](https://studio.flux3dp.com/) 的 HEAD 與 GET 回應未見 COOP／COEP，實際環境仍應檢查 `crossOriginIsolated`。[Emscripten pthreads](https://emscripten.org/docs/porting/pthreads.html) 需要 SharedArrayBuffer 與跨來源隔離。若後續證明多執行緒有收益，要另外提供多執行緒建置，驗證第三方資產、登入彈窗、嵌入頁和回退流程。不要把原 QThread、阻塞等待和 `processEvents()` 原樣搬入瀏覽器。

### 記憶體、文件信任與授權

- **像素預算。** `S/toolpath_exporter/factories/workspace.cpp:22`、`printer-4c.cpp:191,478` 配置灰階影像。舉 600 × 375 mm 為例，10 px/mm 產生 6,000 × 3,750 像素，單張灰階約 21.5 MiB，四通道約 85.8 MiB。20 px/mm 面積四倍，四通道約 343.3 MiB。這只是單張推算，另有原始 SVG、縮圖、影像解碼、OpenCV 暫存、路徑、輸出以及 JS 副本。應先估每項配置，過大則拒絕或轉交現有服務。設定 [Emscripten heap 成長及上限](https://emscripten.org/docs/tools_reference/settings_reference.html#maximum-memory)，測量整個分頁與 Worker 的尖峰，閒置時回收。
- **文件信任。** `S/server/swiftray-server.cpp:31–34` 為避免長路徑截斷，設置 `QT_SVG_ASSUME_TRUSTED_SOURCE`。公開網頁切勿把任意使用者檔案視為可信。先防止外部資源讀取，限制解碼後像素、XML 深度、引用展開、路徑點數、總運算時間及記憶體，拒絕無效座標、零高 viewBox 和不識別的加工屬性。WASM 隔離無法防止頁籤資源耗盡。
- **授權檢查。** [Swiftray README](https://github.com/flux3dp/swiftray/blob/6490d180c67c83c7a0a0f17a62551a26c9256712/README.md#L130-L132) 與 LICENSE 為 GPLv3，`apps/web/package.json:5` 標示 AGPL-3.0-only，複製的 Qt SVG handler 另帶 SPDX 多重授權。發布 WASM 前須先釐清散布與原始碼提供方式、第三方函式庫授權和聲明。若採 LGPL 靜態連結，須評估提供重新連結材料與建置腳本等義務。商用 Qt 也要分開檢查 Swiftray 與其他來源的權利。請法務依實際授權、組合與發布方式確認。[Qt 授權](https://doc.qt.io/qt-6/licensing.html)、[Qt 開源義務](https://www.qt.io/development/open-source-lgpl-obligations)、[GPLv3](https://spdx.org/licenses/GPL-3.0-only.html)、[AGPLv3](https://spdx.org/licenses/AGPL-3.0-only.html)、[LGPLv3 第 4 節](https://spdx.org/licenses/LGPL-3.0-only.html)。

## 7. 決策實驗、工期與驗收

以下為**新增工作量估計**，單位人週。假設工程師熟悉 C++、Qt、Emscripten 與 Beam Studio，可取得同一版原生程式及合法測試檔，前端與測試人員可協作。未含法務等待、桌面 Qt 全面升級、真機驗證、行動版最佳化及完整 SVG 匯入。階段間有相依性，不能直接用人數除出日曆工期。

| 階段 | 新增人週 | 驗收與停止條件 |
|---|---:|---|
| A. 固定基準、抽無 UI 解析 | 1–2 | 原生與 WASM 讀相同的 10 份已準備 BVG，逐層輸出名稱、順序、設定、填線、路徑與變換。若兩週仍需 Qt Quick、Widgets 或大幅重寫私有 API，停止擴大 fork，改試有序場景介面 |
| B. 單機型預覽原型 | 3–6 | 至少 30 份向量工作，涵蓋多層、曲線、巢狀變換、隱藏層、空層、虛線及文字輪廓。取得實際 G-code 和估時，經現有前端解析及顯示，純本機比對，不連機。若 A 改走新場景介面，另估 2–5 人週做轉接與雙端對照 |
| C. Web 小規模上線 | 3–5 | 做能力判斷、資產發布、回退、快取更新、取消、錯誤、瀏覽器矩陣及自動回歸。沿用 A 的解析策略，單機型向量預覽累計約 7–13 人週 |
| D. 點陣與 F-code | 另加 5–10 | 灰階、透明、不同解析度、連續大圖、OpenCV、兩代 F-code、縮圖及校驗碼。若需要列印、UV、旋轉、Promark 或 STL／點雲，逐組另立範圍與樣本。這些尚無足夠實測支持整體交期 |

**建議先核 A 階段，兩週後用可重播的 BVG 差異報告決定下一步。** 若只需改善外部 SVG 分層，跳過 A–D，沿用匯入契約研究。若只需排序，對照純 C++ 端點版本與 Qt 版本的傳輸和效能，再決定是否保留 Qt。

### 建議放行門檻，尚未實測

| 測項 | 操作與判定 |
|---|---|
| 原生一致性 | 凍結相同版本、工作區、設定與字型的原生輸入和輸出。可支援的樣本需零漏層、零重複、可見性、順序、填線及參數一致。比對轉換後路徑數、方向及端點，建議誤差至多 0.01 mm，估時誤差至多 1 秒或 1% 取較大。未支援案例應整份拒絕，禁止部分成功。F-code 另驗長度、段落、CRC、解碼後指令及中繼資料，僅排除已確認的時間戳等變動欄位 |
| 排序可重現性 | `ga-path-solver.cpp:207–219,271–291` 在少於 4 段時走貪婪法，GA 會依停滯及經過時間提早結束。即使固定 seed，不同平台仍可能選到不同結果。分別驗空輸入、單段、反向、重合端點、巢狀及大量路徑。固定決策時比較精確順序，啟用 GA 時另檢查每段恰好一次、方向、必要先後關係和重新計算的空移距離 |
| 效能和穩定性 | 桌機 Chrome、Safari、Firefox 及低記憶體裝置分別做 30 次冷啟動、30 次暖機，記錄下載、初始化、場景產生、轉換、資料傳輸和前端顯示的 p50／p95。首頁引擎請求為零。先以壓縮傳輸 5 MB、10 Mbps 冷啟動 5 秒作為檢討門檻，超出就評估拆包或選配下載。暖機的常用向量案例與既有服務端到端比較。監控主執行緒超過 50 ms 的長任務、頁籤和 WASM 高水位，連跑 30 次不得持續成長 |
| 故障與隔離 | 中途取消、同分鐘重試、跨畫布切換、舊快取配新 JS、404、無網路、壞 XML、大量引用、超大影像和殘缺 3D 物件。取消後建議 500 ms 內 UI 恢復，晚到結果不得覆寫其他工作。相異檔 A→B→A 的兩個 A 應一致。網路記錄驗證純本機模式未上傳文件、沒有裝置命令 |

## 瀏覽器動態載入實測

### 實際跑通的範圍

2026-12-12 在 Apple M2 的本機 HTTP 測試頁，以 Chrome 159.0.8154.58 無頭模式執行。單執行緒 Qt 6.12.1、Emscripten 5.0.5、C++17、`-O2 -fexceptions -lembind -msimd128`。直接將未改動的 `src/toolpath_exporter/ga-path-solver.cpp` 和小型 C 介面一起靜態連結。第一版沿用本機 Emscripten 7.0.5，雖能產生模組，執行時出現 `invokerFactory is not a function`。改用 [Qt 官方配對版本](https://doc.qt.io/qt-6/wasm.html) 後通過。這項實驗沒有修改 Beam Studio 前端、Swiftray、正式站設定或安裝包。

| 獨立建置的內容 | WASM 原始大小 | gzip 後 WASM + 載入 JS | 首次本機呼叫 | 模擬 10 Mbps 首次呼叫 |
|---|---:|---:|---:|---:|
| A · Qt Core 和 Swiftray 路徑排序 | 6.575 MB | 1.850 + 0.029 MB | 33.5 ms，5 次中位數 | 1.93 秒 |
| B · A 再連結 Qt Gui、Qt Svg，測試繪圖 | 10.516 MB | 3.171 + 0.029 MB | 58.3 ms，單次 | 3.19 秒 |

MB 採十進位，gzip 等級 9，表內傳輸大小未含極小的 Worker 程式及測試圖。A 和 B 是兩個替代建置，大小不用相加。本機以新瀏覽器 context 與新 Worker 執行，未清除作業系統快取。限速實驗另起本機伺服器，每次回應前等待 60 ms，再每 20 ms 寫入至多 25,000 bytes，gzip、無快取，報告 3 次的中位數。時間從前端發出請求到收到結果，含建立 Worker、下載、初始化與計算，B 另含讀取一次測試 SVG。這是受控模擬，實際 CDN、行動裝置與其他瀏覽器仍需量測。兩版觀察到的 WASM 線性記憶體分別為 21.8、22.2 MB，不能當成頁面記憶體或尖峰用量。

- **載入時機**。測試頁空閒期間沒有請求 Worker、載入 JS 或 WASM。第一次操作才建立模組 Worker，透過動態 import 與共用 Promise 初始化。確認 MIME 為 `application/wasm`、`crossOriginIsolated === false`，同一 Worker 連跑四次僅一次 WASM 請求。終止再建會重新載入。刻意阻擋 WASM 時請求失敗，清除失敗實例後下一次重試成功。未套用正式版 Workbox。
- **排序正確性**。三段線的貪婪排序為索引 1 反向、2 正向、0 正向，空移長度 6。暖啟動同樣輸入往返中位數 0.2 ms，已接近計時解析度。另一組 64 段線採固定種子、族群 24，傳入 `max_generations=20`，兩次結果相同，以 JS 確認排列無遺漏或重複、方向有效、重算距離為 237.190951。暖機後 5 次 GA 請求的中位數為 166.2 ms。族群小於預設的 80。依 `ga-path-solver.cpp:219`，代數上限取 `min(max(max_generations, n × 100), 1,000,000)`，64 段輸入即使傳入 20 或預設 2,000，實際上限同為 6,400 代。另一次同輸入的除錯日誌顯示在 `gen=3918` 因停滯計數達 641 提前終止，該次耗時 178 ms，空移距離由貪婪法的 320.159 降至 237.191，縮短約 25.9%。此單例無法推論其他工作或全域最佳解，未做原生版效能對比。
- **頁面回應**。限速測試中，暖機後的 64 段排序約 180 ms，主頁仍收到 10–11 次 requestAnimationFrame 回呼。資料以可轉移的 ArrayBuffer 交換，WASM heap 邊界仍有複製。大型 SVG 的序列化與編輯器 DOM 插入成本尚未包含。
- **繪圖邊界**。以原生 Qt 公開的 QSvgRenderer 將 40 × 20 mm 的兩群組測例畫入 400 × 200 的透明 QImage。連續兩次均通過藍色 CSS 矩形、繼承綠色的圓、具名藍色、紅線與透明底共五點查驗。此測試只確認無視窗繪圖。未建置 Swiftray 私有 Qt SVG handler、Document、BVG、G-code、字型與完整預覽，也無法由像素推論可編輯向量或圖層一致性。

### 對產品決策的影響

1. 先以小型獨立 target 串接一個具體操作，監測冷啟動及重試。僅需排序時可再比較去除 Qt 相依的等價版本，避免單一演算法負擔完整 Qt 的下載成本。
2. 若目標是路徑預覽，下一個驗收點為同一份 BVG 在原生和 Worker 端輸出的可繪製路徑、順序、單位與加工時間。若目標是外部 SVG 匯入，改以 [FluxSVG 分層契約](fluxsvg-browser-feasibility.md) 比對三種分層、偏移、點陣與可編輯路徑。兩者需分開驗收。
3. 首次使用顯示下載與初始化狀態，支援取消與失敗回退。Worker 閒置時回收，取消長任務可先終止 Worker 並忽略舊 job id 的結果。正式站須驗證首次進首頁零引擎請求與升版後舊快取清理，再決定是否開放預取。
