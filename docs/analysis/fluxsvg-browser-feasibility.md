# Beam Studio 的 SVG 匯入能否移到瀏覽器？

> **歷史評估**　下方的 TypeScript 方案是實作前的建議。現行 2D SVG 匯入採用 [Swiftray WASM 前處理](../prd/svg-preprocessing-v2.md)，停用時或遇到不支援的內容時可回退至 FLUXGhost。

2026-12-12 · 技術評估 · 範圍涵蓋 Web 與 Electron 的外部 SVG 匯入，含 3D 內雕。本文沒有實作替代引擎。

## 決策摘要

**可以先讓一般向量圖離線匯入。建議以 TypeScript 實作可明確判定的子集，複雜檔保留 FLUXGhost，等量測後再決定是否加入 WebAssembly。** 第一個值得驗證的目標是同一份含 CSS、群組與三種顏色的純向量檔，在後端關閉時，三種匯入方式都能得到正確、可編輯的物件與實體尺寸。

- **替換點**在 `uploadAndDivideSvg` 前後。保留現有選項、圖層設定、編輯器圖元、選取、復原與 3D 建模。Web 版另有提早阻擋的連線檢查，必須一併處理。
- **難度取決於相容範圍。** 只做基本幾何與純色約 4–7 人週可試用。要涵蓋文字轉外框、群組透明度、裁切、遮罩、漸層、點陣合成與跨平台差異，初估 20–36+ 人週。這些是規劃區間，假設及驗收見文末。
- **WASM 最值得驗證的是 Rust 的 usvg 解析樹與 resvg 局部渲染。** 只編譯 Beamify 的 C++ 核心會漏掉 Python 的 XML／CSS／分層邏輯與 Cairo 輸出。只把整張 SVG 畫成 PNG 也會丟失可編輯路徑和分層依據。
- **換掉匯入器仍需其他後端服務。** 文字轉路徑有另一個分割呼叫端，工作檔產生、相機與機器服務另有依賴。本評估不計入整套 FLUXGhost 退場。

## 1. 查證基準與版本

下文以 Beam Studio [`ad5745739`](https://github.com/flux3dp/beam-studio/tree/ad5745739b182a102eff6f41f73e3cb34913f352) 的已提交內容為基準，另列 2026-12-12 檢查當下的工作區，未提交檔案可依函式名稱定位。除特別註記，`B/` 代表 `packages/core/src/web/`，`I/` 代表 `B/app/svgedit/operations/import/`，`G/` 代表 `../fluxghost/fluxghost/`，`F/` 代表 [FluxSVG 2.7.10 的 fluxsvg/](https://github.com/flux3dp/fluxsvg/tree/8dcc3e5d401c1310d122a4015bb030ee48f84999/fluxsvg)。行號依各自版本。

| 查證對象 | FLUXGhost | FluxSVG | Beamify | fluxclient | 依據 |
|---|---|---|---|---|---|
| 本機 macOS arm64 安裝包 2.7.4-beta | 2.5.8 | **2.7.9** | 2.1.0 | 2.10.5 | 安裝包與 [app-2.7.4-beta 的發行流程 76–107](https://github.com/flux3dp/beam-studio/blob/app-2.7.4-beta/.github/workflows/app.cd.mac.yml#L76-L107) 相符 |
| Beam Studio 工作分支 2.7.5-alpha | 2.5.9 | **2.7.10** | 2.1.0 | 2.10.6 | `apps/app/package.json:3`、[app.cd.mac.yml:76–107](https://github.com/flux3dp/beam-studio/blob/ad5745739b182a102eff6f41f73e3cb34913f352/.github/workflows/app.cd.mac.yml#L76-L107)，同目錄 `app.cd.linux.yml:51–77`、`app.cd.x64.yml:58–84` |
| FLUXGhost 獨立建置，`../fluxghost` 位於 `9b96cfa` | 2.5.9 | **2.7.8** | 2.1.0 | 2.10.3 | [buildghost-mac.yml:47–80](https://github.com/flux3dp/fluxghost/blob/9b96cfaa8011065a9739887111cc279f9187d174/.github/workflows/buildghost-mac.yml#L47-L80)，另見 `buildghost-linux.yml:31–59`、`buildghost-win.yml:34–51` |

**為什麼有三組版本？** Beam Studio 的發行流程先各自安裝 Beamify、FluxSVG、fluxclient，再執行 FLUXGhost 的 Action。Action 用 PyInstaller 封裝當下 Python 環境，搬到 `flux_api_swap`，發行流程再複製到 `backend/flux_api`。Electron 將它當作額外資源啟動。可查 `../fluxghost/index.js:19–36`、`../fluxghost/ghost.spec:64–69,155–163,192–224`、`.github/workflows/app.cd.mac.yml:131–136`、`apps/app/package.json:87–89`、`apps/app/src/node/bootstrap.ts:10,22`。因此單看 Ghost 的版本號或獨立 CI 無法判斷實際 FluxSVG 版本。

**安裝包核驗。** 本機未有 `../fluxsvg` 和 `../beamify`，另取官方標籤到暫存目錄唯讀比對。安裝包位於 `/Applications/Beam Studio.app/Contents/Resources/backend/flux_api/`。執行 `./flux_api --version` 得到 Ghost 和 fluxclient 版本。以 CPython 3.8 讀取執行檔內 PyInstaller 的 `PYZ-00.pyz`，逐一比較封裝的 code object 與同路徑原始碼的 `compile(..., 'exec')` 結果，16 個 FluxSVG 模組均符合 [2.7.9 / 24f0f525](https://github.com/flux3dp/fluxsvg/tree/24f0f52544a41d3c4953abbdcf0b03315fa245a8/fluxsvg)。`beamify/__init__.py` 也符合 2.1.0，未重建或做 C++ 二進位等值比對。現有服務的 `lsof` 顯示 Python 3.8、`_cffi_backend`、`libcairo.2.dylib`、`PIL/_imaging` 與 `beamify/context.cpython-38-darwin.so` 均已載入。該 `flux_api` 的 SHA-256 為 `fe677b2b4e443b5e7c435cbcf8c28ce7d9c9b80243f63e0656963541f685cd10`。

- [2.7.8 的 surface.py:725–734](https://github.com/flux3dp/fluxsvg/blob/e6c79826caeafca7ac3fbb34aa8f5777aa564221/fluxsvg/surface.py#L725-L734) 在按來源圖層模式強制線寬 1。[2.7.9 的相同位置](https://github.com/flux3dp/fluxsvg/blob/24f0f52544a41d3c4953abbdcf0b03315fa245a8/fluxsvg/surface.py#L724-L733) 已移除這個覆寫。
- [2.7.10 的新增分支](https://github.com/flux3dp/fluxsvg/blob/8dcc3e5d401c1310d122a4015bb030ee48f84999/fluxsvg/surface.py#L337-L361) 讓 fluxclient 的 `divide_path_and_fill(record_fill=True)` 延後分區渲染。比對 2.7.9 後，兩個匯入用的 divide 方法和其繪製規則相同。下文執行結果都取自 **2.7.9**，2.7.10 僅核對原始碼。

## 2. 從檔案到畫布

| 階段 | 實際工作 | 原始碼 |
|---|---|---|
| 入口 | SVG 經 Web 連線檢查，再依內雕模式走 2D 或 3D。PDF／AI 先轉 SVG 並略過來源圖層選項。Illustrator 擴充功能可直接指定 `layer` | `I/handleImportFile.ts:141–151,167–177`、`B/helpers/api/ai-extension.ts:22` |
| 2D 預檢與選項 | 讀檔、DOMParser 檢查 XML、辨識來源。超過 3 MiB、1,000 個指定圖形或 50,000 個路徑指令字母會提示，可選擇繼續。再挑模組與匯入方式，列印模組不提供依顏色分層 | `I/importSvg/index.tsx:33–90,93–190,228–268`、`utils/determineImportType.tsx:24–55` |
| 前端準備 | 在原檔文字中檢查符合規則的 `image` 與雙引號 `xlink:href`，跳過 data URI，桌面版可按檔案目錄解析相對路徑。重建 Blob 後送出。原檢查並未涵蓋全部 SVG 2 連結語法 | `I/importSvg/utils/uploadAndDivideSvg.ts:8–44`、`B/helpers/api/svg-laser-parser.ts:784–895` |
| 傳送與分割 | WebSocket 收資料、保留連線狀態、呼叫 Python 的 `fluxsvg.divide` 或 `divide_by_layer`。依每段標頭與位元組長度組回 Blob | `B/helpers/api/svg-laser-parser.ts:569–591,617–665`、`G/http_websocket_route.py:23`、[svgeditor_toolpath.py:32–142](https://github.com/flux3dp/fluxghost/blob/9b96cfaa8011065a9739887111cc279f9187d174/fluxghost/api/svgeditor_toolpath.py#L32-L142) |
| 回到編輯器 | 預處理分段、正規化非全彩虛線、清理 SVG、把路徑轉絕對指令並重算變形，依模式建立 `symbol`／`use`。有些物件會另建預覽圖，仍有原始向量 | `I/importSvg/utils/processOutputData.ts:20–105`、`I/importSvgString.ts:74–142`、`B/app/svgedit/svgcanvas.ts:919–937`、`B/helpers/symbol-helper/symbolMaker.ts:38–115,303–322` |
| 落圖 | 點陣另行放入，全部物件共同移到最小 x、y 為 0，選取並記入一筆復原或上層命令 | `I/importSvg/utils/handleBitmapImport.ts:18–42`、`I/importSvg/index.tsx:193–226,268–288` |

### Web 的離線門檻

`I/handleImportFile.ts:141–148` 的 `webNeedConnectionWrapper` 發生在讀取 SVG 前。它在 Web 呼叫 `discoverManager.checkConnection()`，主分頁看 discovery socket 是否開啟，其他分頁看裝置清單。這個檢查不能用來證明實機已連線。見 `B/helpers/web-need-connection-helper.ts:9–27`、`B/helpers/api/discover.ts:347–353`。另有 `I/importSvg/utils/uploadAndDivideSvg.ts:8` 在載入模組時建立 parser，`B/helpers/websocket.ts:73–94,348–353` 立即初始化連線。

若要離線可用，應在 SVG 入口先判斷本機處理能力，只在需要舊服務時檢查連線並延遲載入 Ghost adapter。保留其他需要連線功能的既有檢查。驗收要確認匯入沒有送出分割命令，並區分應用程式其他服務可能仍會嘗試連線。

### WebSocket 契約

1. 前端對 `/ws/svgeditor-laser-parser` 送 `upload_plain_svg plain-svg <UTF-8 位元組數>`。收到 `continue` 才傳二進位。呼叫端傳一個 Blob，底層 `B/helpers/websocket.ts:334–345`、`B/helpers/blob-segments.ts:4–12` 再切成 4,096 bytes。Ghost 的 `G/api/misc.py:73–89` 累計至指定長度，`G/api/svgeditor_toolpath.py:239–254` 只把資料存進該連線的 `plain_svg`，回 `ok`。此時還沒有計算 CSS 或路徑。
2. 同一連線再送 `divide_svg` 或 `divide_svg_by_layer`。普通匯入不帶 `-s`。若指定，前端向下取兩位小數。Ghost 替換兩種 UTF-16 宣告字串，這步無法將實際 UTF-16 位元組轉碼。它再傳入 scale 與連線的 `loop_compensation`，後者初始為 0。見 `G/api/svgeditor_toolpath.py:32–55,69–110`。
3. 每段先回 `{name,length}`，有點陣時另帶 `offset`，接著回二進位，最後 `ok`。無圖時 `bitmap` 仍有長度 0 的標頭及空資料。按圖層模式的 `nolayer` 若存在，以及 `bitmap` 都可能在通用迴圈再傳一次，現行前端按名稱覆蓋。不要把同名完整 SVG 串成一份。異常可能回大寫 `Error`，前端另有 `invalid_path` 與 #809 錯誤回報。見 `G/api/svgeditor_toolpath.py:80–142`、`B/helpers/api/svg-laser-parser.ts:632–654`。

### 三個選項只對應兩種分割

| 選項 | Ghost／FluxSVG 輸出 | Beam Studio 的最後處理 |
|---|---|---|
| 按顏色 `color` | `divide_svg` → `strokes` SVG、`bitmap` PNG、`colors` SVG | 先後讀兩份向量，逐一依主色分組，同次匯入的同名圖層可共用。顏色對應設定由前端套用 |
| 單一圖層 `nolayer` | 與 `color` 完全相同 | 向量進相容的目前圖層，必要時建立圖層。非列印模式會設 wireframe、黑線和無填色。可能有多個 `use` 物件，點陣仍可另開圖層 |
| 按來源圖層 `layer` | `divide_svg_by_layer` → 每個來源圖層各一份完整 SVG、未歸層的 `nolayer` 或根 id、共用一張 `bitmap` | 以回傳段名建立或沿用相容圖層，`nolayer` 取消指定名稱。向量分層不代表點陣也分層 |

**顏色圖層在前端建立。** `colors` 是填色用的 SVG，可含多個顏色，甚至有同色描邊。後端的 `F/surface.py:733–806` 比較解析出的 fill 與 stroke 色值字串，兩者不同才分流到不同的繪製 context。按來源層時兩個 context 共用該層的 SVG surface。[分割輸出結構見 surface.py:285–334](https://github.com/flux3dp/fluxsvg/blob/8dcc3e5d401c1310d122a4015bb030ee48f84999/fluxsvg/surface.py#L285-L334)。

前端 `B/app/svgedit/operations/parseSvg.ts:143–241` 逐節點呼叫 `B/helpers/color/getMainColorOfElement.ts:7–18`，先看非 `none` 的 stroke，再看 fill，缺值才預設黑色。`I/appendUseElement.ts:71–169,176–195` 與 `B/helpers/color/rgbToHex.ts:6–22` 把 Cairo 的百分比 RGB 轉成大寫十六進位圖層名稱，後者假設每個色頻道範圍為 0–100。直接傳入瀏覽器常見的 `rgb(255, 0, 0)` 會算錯。新引擎須先規範顏色表示法，並單獨定義漸層與圖樣的分層政策。型別裡另有 `image-trace` 與 `printing`，兩者沒有專用 divide 命令，勿把它們當成使用者另兩個選項。

## 3. FluxSVG 做了什麼，哪些要重做？

### Python、Cairo 與 C++ 分工

FluxSVG 是從 CairoSVG 修改的 **Python 套件**。[setup.py:32–47](https://github.com/flux3dp/fluxsvg/blob/8dcc3e5d401c1310d122a4015bb030ee48f84999/setup.py#L32-L47) 列出 cairocffi、cssselect2、defusedxml、Pillow、tinycss2，另由 [surface.py:30–51](https://github.com/flux3dp/fluxsvg/blob/8dcc3e5d401c1310d122a4015bb030ee48f84999/fluxsvg/surface.py#L30-L51) 直接匯入 `beamify.context`。專案根目錄的 `index.js:5–20` 僅供 CI 安裝 Python 套件。原始碼標示 LGPL v3+，若移植或散布原碼與二進位，應將授權及字型散布條件列入發行檢查。

- Python 決定 CSS、繼承、尺寸、圖層、畫哪些節點與送到哪個輸出。透過 cairocffi 呼叫原生 Cairo。`SuperContext` 把繪製指令分送至 path、fill、bitmap 三個 Cairo context。一般模式用兩個 SVG surface 加一個 ARGB32 surface，來源層模式讓 path 與 fill 寫入同一個圖層 surface。見 `F/surface.py:170–226,414–462,484–498`。
- Beamify 的 [python/setup.py:12–33](https://github.com/flux3dp/beamify/blob/a62bc95a23a71b3d2fc1ab7cf0e32f4a7a4b54ac/python/setup.py#L12-L33) 將 Cython 的 `beamify_context.pyx`、C++11 的 context／matrix／path／line 與 Clipper 編為 Python 擴充。匯入也會建立 `bcontext`，傳入補償值、路徑、矩陣、裁切與虛線。真正呼叫 `bcontext.stroke()` 在 `fluxclient*` 分支，匯入的 `beamstudio*` 兩條路徑取回 Cairo 的資料流。見 `F/path.py:135–162,282–305`、[surface.py:771–806](https://github.com/flux3dp/fluxsvg/blob/8dcc3e5d401c1310d122a4015bb030ee48f84999/fluxsvg/surface.py#L771-L806)、[Beamify 的 stroke 和裁切](https://github.com/flux3dp/beamify/blob/a62bc95a23a71b3d2fc1ab7cf0e32f4a7a4b54ac/src/beamify_context.cpp#L163-L250)。這說明為何既有 Python 包需要 Beamify，但新匯入器可以先驗證只重建輸出契約。
- 在 `F/surface.py:688–697`，部分繪製例外會被記錄後略過該節點。通訊成功或生成合法 XML 仍可能少圖，驗收必須包含內容。

### 解析、繪製與編輯器語意

| 項目 | 既有處理與移植風險 |
|---|---|
| **XML 與 CSS** | [parser.py:349–413](https://github.com/flux3dp/fluxsvg/blob/8dcc3e5d401c1310d122a4015bb030ee48f84999/fluxsvg/parser.py#L349-L413) 以 defusedxml 的 ElementTree 建樹，支援偵測 gzip。Web 前置文字解析仍可能先拒絕壓縮檔。[css.py:28–106](https://github.com/flux3dp/fluxsvg/blob/8dcc3e5d401c1310d122a4015bb030ee48f84999/fluxsvg/css.py#L28-L106) 以 tinycss2 讀 SVG 命名空間內的樣式表與行內宣告，以 cssselect2 編譯選擇器，分 normal 與 important。程式可經 `@import` 載入規則，會跳過以 `-` 開頭的屬性，沒有完整 CSS 變數與媒體查詢處理。 |
| **層疊與繼承** | `F/parser.py:37–65,189–230` 依序套用可繼承父值、節點 XML 屬性、一般樣式表規則、一般行內樣式、重要樣式表、重要行內樣式，再解析 `currentColor` 和明示的 `inherit`。父節點的 transform、opacity、clip-path、mask、display、尺寸等排除在直接繼承外。透明度與可見性在繪製時處理。編輯器的 `packages/core/public/js/lib/svgeditor/sanitize.js:946–960` 只把允許的行內 style 轉為屬性，無法取代上述運算。 |
| **尺寸與座標** | `F/helpers.py:29–36,74–93,121–176,376–426`、`F/surface.py:285–323,414–428,499–536` 以 72 dpi 解讀實體單位，再乘 `254 / 72`，得到每 mm 10 個畫布單位。缺寬高時各自取 viewBox 對應邊，仍缺才回退到輸出 6000 × 3750 的對應邊。根節點將 preserveAspectRatio 簡化為是否保持比例，保留時以較小比例置中。巢狀 svg、image 另有對齊及 slice 邏輯。不能假設所有情況都符合 [SVG 2 viewport 演算法](https://www.w3.org/TR/SVG2/coords.html#ComputingAViewportsTransform)。 |
| **矩陣與引用** | `F/helpers.py:219–310` 處理 matrix、translate、scale、rotate、skew，Cairo 遇到不可逆變換會裁到空區域。`F/defs.py:353–404` 處理 `use` 的 x/y、href、xlink:href、symbol 尺寸及遞迴引用，`F/svg.py:25–51` 再處理巢狀 viewport。替代器要保留每個實例的矩陣與樣式，不可把 defs 當可見圖形。 |
| **來源層** | `F/helpers.py:428–439` 優先使用 Inkscape groupmode=layer 的 label，其次取 id，再試 class 恰為 layer 的首子節點文字。`F/surface.py:318–334,818–845` 在尚未進入命名層時尋找第一個可命名的 g，匿名外層可繼續往下找。進入後巢狀組跟著同一層。重名加 `_2` 等後綴，根 svg 有 id 時它會替換 `nolayer`。對根 id 與子層同名、保留名稱和純數字名稱應另設測試。 |
| **顏色、顯示與合成** | `F/colors.py:212–255`、`F/surface.py:583–596,699–758,847–857` 支援舊式 RGB、RGBA、十六進位與具名色。預設黑填色，`none`、`#fff`、`#ffffff` 與 line 不填色。未識別顏色可能成黑色。群組 opacity 先合成再套用，重疊子圖形各自乘 alpha 會得到不同結果。 |
| **裁切、遮罩、漸層、濾鏡** | `F/surface.py:563–565,632–684` 與 `F/defs.py:49–98,134–285,287–350` 分開處理 clipPath、mask、gradient／pattern。clip 有 objectBoundingBox 分支，程式仍註記 clip-rule 限制。濾鏡僅見 feOffset、feBlend、feFlood 等處理。保留幾何裁切與透明度遮罩的區別，不能將整個外框當作有效內容。 |
| **文字** | `F/text.py:94–117,189–270` 取第一個字型家族，由 Cairo 算字寬與位置，再逐字呼叫 `text_path`。輸入文字常變成輪廓。中日韓字型替代、缺字、連字、沿路徑文字與平台差異都須獨立比對。直接保留 `text` 會改變後續可攜性。 |
| **內嵌點陣** | [image.py:33–129](https://github.com/flux3dp/fluxsvg/blob/8dcc3e5d401c1310d122a4015bb030ee48f84999/fluxsvg/image.py#L33-L129) 取圖片資料，PNG 交給 Cairo，其餘可解碼點陣經 Pillow 轉 PNG。內含 SVG／gzip 另建 Tree 遞迴畫。點陣將四個角經矩陣換算後取聯集，寫入共同 surface，`F/surface.py:543–554` 再裁成 PNG。offset 是該聯集左上角，可能含小數。前端 `I/readBitmapFile.ts:34–76` 使用 10 px/mm 和傳入 offset，非列印轉灰階。 |
| **虛線** | `F/surface.py:537–541,622–627` 將 dash 與 phase 額外乘 root scale，輸出的 path 仍可能有矩陣。非全彩模式下 `B/app/svgedit/dashes/importDashes.ts:6–115` 先除回 `254 / 72`，分離填色與虛線，同向等比時換算長度，非等比或斜切時沿原曲線區間逐段重算。若新引擎已輸出畫布長度，就必須跳過舊補正。 |

**尺寸例子。** 同為 `viewBox="0 0 96 48"`，加上 `width="25.4mm" height="12.7mm"` 應有 254 × 127 畫布單位。只有 viewBox 時舊值約 338.667 × 169.333。瀏覽器 [CSS 的 1 in 等於 96 px](https://www.w3.org/TR/css-values-4/#absolute-lengths)，直接採用瀏覽器 px 會改變既有 72 dpi 慣例。前端 `B/helpers/units.ts:7–16` 與 `B/app/svgedit/operations/parseSvg.ts:60–112` 還會依分段根尺寸與 viewBox 縮放，必須避免第二次轉換。

### 3D、編輯器文字與工作檔

- **3D 內雕**透過 `I/importStl/importSvgFile.ts:35–72,100–198` 固定走 `nolayer`。分別用 `prepareSvg` 和 `parseSvg` 轉成畫布尺寸，將線與填色輪廓做聯集後擠出 1 mm。點陣獨立成照片平面。共同外框決定置中與等比縮小，場景 Y 軸反向。此路徑沒有直接重用 2D 的 `processOutputData`，只換 2D 後處理會漏掉 3D。
- **編輯器既有文字轉外框**另有 `B/app/actions/beambox/font-funcs.ts:488–525`，透過 `B/helpers/api/svg-laser-parser.ts:897–950` 上傳 `text-svg`，傳 `divide_svg -s 1`，設 15 秒逾時。另有 fontkit 路徑。調整一般匯入不可改到這組倍率與回退。
- **產生加工工作檔**另走 `svgeditor_upload`、`go` 或 Swiftray。`B/app/actions/beambox/export-funcs.ts:260,319` 和 `export-funcs-swiftray.ts:164–197` 對應不同後端。Ghost 端 `G/api/svgeditor_toolpath.py:144–168,256–261,344,547–558` 會使用 fluxclient 的 SvgeditorImage、SvgeditorFactory 與 svgeditor2taskcode。這些服務不在本次建議替換範圍。

## 4. 用安裝包驗證容易遺漏的行為

以下實測只透過本機服務送出純 SVG 上傳、分割，沒有執行加工或連接實體機器。後端案例直接送原始 XML，沒有套用正在開發的前端正規化。畫布結果另核對本次 Web 測試紀錄。

| 輸入 | 2.7.9 實際結果 | 替代器的處理原則 |
|---|---|---|
| 40 × 20 mm 的 `reactor.svg`，Board 有藍矩形和紅描邊，Tag 由群組繼承綠色且內含藍矩形 | 一般模式 `strokes` 一紅、`colors` 藍綠藍。按層的 WebSocket 回傳順序為 `nolayer`、`bitmap` 各送兩次，再送 Board、Tag。空向量段仍有 177 bytes 的外殼。Web 畫布按色得到 `#FF0000`、`#0000FF`、`#00FF00` 和 3 個 use，按層得到 Board、Tag 和 2 個 use，兩種都有 4 條路徑 | 三色與兩層都要保留。工作區同形案例見 `apps/web/cypress/e2e/right-panel/svg-pdf-ai.spec.ts:67–104` |
| 紅色 `!important` class、行內綠描邊、父層藍色 currentColor、dash `2 1`、線寬 3，根寬 72 | 輸出紅線藍填色，線寬 3，dash 為 `7.055556 3.527778`，另帶倍率 3.527778 的矩陣。若 fill 和 stroke 同寫 red，線與填色會同在 colors | 同色實心描邊不能遺失或多算一條線。另測等值不同寫法、透明與白色 |
| 文字 A，兩個填色分別為 `#fff` 和 `white` 的圖形 | A 產生 path。十六進位白填色消失，具名 white 仍輸出白色填色 | 先記錄舊差異，若要統一白色語意須另做產品決策 |
| 20 × 10 mm 滿版矩形，漸層 id 與參照同為 `SVGID_1_` | 兩模式原始回傳均無繪圖節點。把兩者改為小寫就有漸層。原因是 `F/surface.py:739–742` 將整個 fill 包括網址片段轉小寫 | 新解析器必須保留原始識別字大小寫，不能把掉色當成正確基準 |
| 同尺寸滿版純色或小寫漸層 | 200 × 100 的 viewport 內會出現 `x=-20, y=-10, width=240, height=120` 的矩形。取出內容做 symbol 後可能放大至 120%。另測 25.4 × 12.7 mm 的描邊段為 254 × 127，空填色段因整數截斷為 253 × 126 | 按原始 viewport 判定實際滿版尺寸。不能一律裁切自訂超界物件 |
| 匿名 g 有 `translate(5 0)`，內含兩個 id 不同但 Inkscape label 同為 A 的群組，路徑起點 x=1，根寬和 viewBox 寬皆 72 | 一般模式起點 x=21.167969，按層模式 A、A_2 的 x 都是 3.527344。新建 context 只重設根 viewport，遺失祖先位移 | 保留祖先變形。測試另放組外參照物，否則最後移到原點可能掩蓋偏移 |
| 20 × 10 mm，兩層分別嵌入 `apps/web/cypress/fixtures/flux.png`，preserveAspectRatio=none。第一張位於 (2,3)、尺寸 2 × 2，第二張平移到 (8,1)、尺寸 3 × 3，單位 mm | 兩種模式都得到共同的 90 × 40 px PNG，offset 為 [20,10]，按來源圖層時也只有一份邏輯點陣 | 驗證相對位置、圖層歸屬、空白間隔、透明度及裁切。還要測旋轉和小數座標 |

### 同步開發中的相容性處理

下列是檢查當下的**未提交工作區**，與上面安裝包原生行為分開看。相關設計見 [向量匯入相容性 PRD](../prd/vector-import-compatibility.md)。

- `I/vectorImport/prepareSvg.ts:13–75` 負責編碼、命名空間、根節點與部分實體宣告檢查。`svgViewport.ts:3–72` 檢查 viewBox、由已知實體邊推算缺邊。`svgReferences.ts:11–110` 處理本地 href、晚出現的 defs 與保留大小寫的漸層別名。
- `I/vectorImport/layerTransforms.ts:3–69` 只對符合條件的純外層群組搬移變形，`I/importSvg/index.tsx:186–190,271–273` 按模式挑選上傳副本。對 CSS transform、遮罩與引用交錯的情境仍需另外驗證。
- `I/vectorImport/svgViewport.ts:74–123` 針對特定 Cairo 底色矩形修正邊界，`I/importSvg/utils/processOutputData.ts:78–110` 與 `I/importStl/importSvgFile.ts:102–129` 分別在 2D 及 3D 呼叫。`B/app/svgedit/operations/parseSvg.ts:90–156` 調整 use 與 defs 處理，但每色仍複製再過濾整棵群組。
- 新引擎可以共用與來源檔有關的解碼及檢查。專為 Cairo 輸入、輸出補救的別名、移動變形、滿版矩形及虛線換算應限舊引擎，避免重複修正。

## 5. 技術選型與建議實作順序

| 方案 | 適合的範圍 | 主要成本與判斷 |
|---|---|---|
| **純 JS／TypeScript**，使用瀏覽器標準 API | 基本圖形、路徑、群組、尺寸、實色、可驗證的 CSS 與本地引用 | 可沿用現有 `svg-pathdata`、Paper.js、fontkit 與 Clipper 相關工具，見 `packages/core/package.json:15,36,49–50,63`。便於控制可編輯的輸出格式。完整 CSS、文字排版與合成需逐一驗證，首階段採有限子集 |
| **Rust + WASM**，usvg 解析、resvg 局部渲染 | 多層引用、曲線、較複雜樣式、需要可重現的局部點陣 | [usvg](https://docs.rs/usvg/latest/usvg/) 可解析 CSS、繼承、use 並簡化圖形，但簡化前須保留來源層與節點對應。[Options](https://docs.rs/usvg/latest/usvg/struct.Options.html) 的 dpi 預設 96，須明設相容值並驗證轉換。[resvg-wasm](https://github.com/thx/resvg-js#browserwasm) 可作瀏覽器渲染候選，仍要自行輸出向量資料、提供字型並驗證分層 |
| **C++ + Emscripten** | 已測出有明顯成本且需共用原碼的單一幾何演算法，或獨立驗證 Cairo WASM | [Embind](https://emscripten.org/docs/porting/connecting_cpp_and_javascript/embind.html) 可讓 JS 呼叫 C++。須另建資料介面、記憶體管理與發行流程。單獨移植 Beamify 無法提供兩種 divide 輸出 |
| **Python + Pyodide + WASM** | 團隊有強制保留 Python 原碼的理由時，先做可建置性實驗 | [pyodide-build](https://pyodide-build.readthedocs.io/en/latest/) 需為原生擴充交叉編譯。須驗證 Cairo／cairocffi、Pillow、Beamify、字型與檔案載入，`F/surface.py:170–226` 另以 `types.CodeType` 重建函式，需確認 Python 版本相容。冷啟動、下載量與後續版本維護成本均未測，優先度最低 |

### 建議的混合流程

1. **共用輸入檢查與可回退的分流。** 原始 File 保留供相對圖片解析和經同意的錯誤回報。先做不依賴 Cairo 的解碼與結構檢查，再產生支援清單及不支援原因。第一版只接有限長度、已知單位、基本幾何、簡單變形及能確定樣式的自包含向量。遇到複雜選擇器、文字、外部圖片、遮罩、濾鏡、未知繪製或無法解析的參照，整檔交由相容引擎。離線則明示限制，取消、無效資料或超出資源限制直接停止，不擅自轉點陣或傳到遠端。
2. **分開來源語意與輸出編碼。** 建議用有序陣列表示 `{kind, sourceLayer?, order, svg}`，另有可選的 `{png, offset, size}`、診斷及座標／虛線單位。kind 區分 stroke、fill 與 sourceLayer。用穩定 id 留住來源層，避免把圖層名用作物件鍵。先用 adapter 接回現有流程，輸出若仍走舊解析器，就明確轉成原有百分比 RGB 和虛線格式。介面測試要覆蓋重名、隱藏、單色兼有 stroke 和 fill、defs 引用及順序。
3. **控制樣式與執行環境。** 先在未掛載的 XML 樹上做白名單與本地引用檢查，不把原始檔插入編輯器。若要借用瀏覽器 [getComputedStyle](https://developer.mozilla.org/en-US/docs/Web/API/Window/getComputedStyle)，只在隔離且禁止外部載入、腳本和動畫的渲染環境讀取已清理的副本，保存樣式快照。另一選擇是 Worker 內自有 XML／CSS 引擎，明訂選擇器子集。[Worker 無法操作頁面 DOM](https://developer.mozilla.org/en-US/docs/Web/API/Web_Workers_API/Using_web_workers)，幾何計算與資料分組可傳可轉移的陣列，DOM 建立留在主執行緒。設節點、遞迴、引用展開量、解碼像素和時間上限，兩條路徑共用。保留最終 sanitizer，參見 [MDN DOMParser](https://developer.mozilla.org/en-US/docs/Web/API/DOMParser/parseFromString)。
4. **完整成功才寫入畫布。** 先驗證所有向量、點陣和偏移。分割錯誤時可回退一次，若已開始落圖則先還原命令。任一取消或錯誤都不能留下空層、殘留 defs 或重複歷史。3D 使用同一份分割結果，保留自己的聯集、擠出與照片放置。
5. **逐步啟用。** 先在離線測試集雙跑，比對完成才開發者選用，再逐步開給符合條件的一般檔。保留快速切回 Ghost 的開關。記錄耗時、回退原因與計數即可，不記文件內容。何時移除回退由實際覆蓋率與剩餘不支援項目決定。

### 工程量與選擇條件

以下為**初估人週**，以熟悉 Beam Studio 的一位前端工程師為主，按需加入圖形／WASM 工程師與 QA。包含測試和兩種前端整合，假設沿用既有 UI、檔案格式、編輯器與 Ghost 回退，不含採購字型、完整 SVG 2 實作或其他後端服務改寫。各列為相應範圍的總估算，不能直接相加。

| 可交付範圍 | 人週 | 判斷條件 |
|---|---:|---|
| 固定兩版基準、差異比較工具與分流原型 | 1–2 | 先能定位錯誤來自分割、前端落圖或後續轉換 |
| TS 試用版，三種模式的基本路徑、純色、有限 CSS 和變形，其他整檔回退 | 4–7 | 含前項。可在無 Ghost 時處理符合條件的 2D 檔，支援範圍以測試清單為準 |
| 混合版，補常見 use、虛線、內嵌圖、3D、效能與跨平台驗證 | 8–14 | 含 TS 試用版。進階文字與合成效果仍可回退 |
| TS + usvg／resvg WASM，擴大文字、引用及合成覆蓋 | 14–26 | 包含 2–3 人週可行性實驗。先驗證層名、字型、可編輯路徑、冷啟動和跨界資料量，再決定投入 |
| 純 JS 要求現有主要案例均可離線、移除 SVG 檔案匯入的 Ghost 回退 | 20–36+ | 文字、裁切及效果是最大變數。即使通過，也需保留其他服務呼叫端 |
| 原 Python／C++ 搬入 WASM 的可建置性實驗 | 3–5 | 只估兩種 divide 能否在目標瀏覽器跑通，未估完整產品化。若原生依賴與啟動預算不符即停止 |

## 6. 效能基準與驗收

### 本機的分割時間

Apple M2、macOS 27.0、Node 24.16.0，連到安裝包的本機 WebSocket。每例先暖機 1 次，再依序跑 9 次，每次新開連線。用 `performance.now()` 從 upload 回 `ok` 後、發出 divide 指令前開始，到第二個 `ok` 為止，包括分割、回傳與 Node 接收成本。**未含**開連線、上傳、前端正規化、圖層建立、預覽或實機加工。背景同時有其他工作，最大值有明顯波動。這些樣本無法推論 WASM 或 JS 的加速倍率。

| 案例 | 輸入 bytes | 回傳二進位 bytes，含重複段 | 中位 ms | 最小–最大 ms |
|---|---:|---:|---:|---:|
| reactor 一般 | 539 | 1,041 | 21.1 | 5.1–34.2 |
| reactor 按層 | 539 | 1,395 | 13.1 | 8.8–24.5 |
| 100 個紅線三角形，一般 | 4,787 | 22,822 | 61.6 | 53.0–66.6 |
| 1,000 個紅線三角形，一般 | 47,747 | 227,962 | 207.9 | 181.7–1,445.1 |

三角形合成例使用 100 × 100 mm、viewBox 0 0 100 100，依序放置 50 個一列，起點 `(2 × (i mod 50), 2 × floor(i / 50))`，每個 path 以 `h1v1z` 收尾，無填色。reactor 的結構見第 4 節。

**兩個需要先量的成本。**

- `F/surface.py:430–448,543–554,299–301` 在兩種匯入下都配置整張 ARGB32 surface，先做 PNG 輸出再視有無實際圖片決定是否回傳。600 × 375 mm 在 10 px/mm 時光原始像素就有 6,000 × 3,750 × 4 = 90,000,000 bytes，約 85.8 MiB。這是理論緩衝量，沒有量測常駐記憶體。純向量可完全避開點陣配置，混合圖按實際需求限制面積或分塊。
- `parseSvgByColor` 先列顏色，再為每色 clone 全樹並過濾，基準 `parseSvg.ts:204–237` 與工作區 `:131–156` 都有 **O(顏色數 × 元素數)** 風險。`processOutputData.ts:100–103` 還會逐段序列化畫布。只替換後端無法消除這部分。可在一次走訪按色分桶，按需要複製祖先與引用的 defs，保留順序，將工作量拉近輸入節點數加實際輸出大小。先檢查序列化副作用，再決定能否合併。

### 建議放行條件，尚未實測

1. **基準與差異清單。** 至少 100 份可重跑樣本，涵蓋 Illustrator、Inkscape、Affinity、CorelDRAW、PDF／AI 轉出、內嵌圖片與人工邊界案例。分別保存原始輸入、正規化版本、兩個 divide 結果及畫布摘要。每例標示「沿用既有行為」「已確認需修復」「應回退」。比較幾何、顏色、圖層、開閉路徑、方向、孔洞、參照、重複描邊及實體位置，不以 SVG 字串或縮圖相似度單獨放行。
2. **精度。** 純向量邊界及關鍵點誤差各不超過 0.1 畫布單位（0.01 mm），全幅 20 × 10 mm 案例的圖形應是 200 × 100 單位。虛線長度及起始相位誤差不超過 0.01 mm。點陣聯集的尺寸和偏移各不超過 1 px，畫布上與向量對位不超過 0.1 mm。透明、遮罩、字型用固定字型與固定解析度個別比對，缺字、孔洞消失、整個節點掉色一律擋下。
3. **互動與相容性。** 斷開 Ghost 後，受支援檔三種模式均能完成，沒有分割請求。未支援檔清楚說明原因，連線可用時回退只執行一次。取消、斷線、過密虛線、錯誤 XML、循環引用與超限圖片均不留下畫布變更。成功後一次復原、重做、儲存重開、拆解、縮放都保持尺寸與圖層。3D 驗證 1 mm 厚度、相對位置、整組縮小及 Y 方向。另比對後續加工預覽，避免外觀一致卻多一條線。
4. **效能。** 在固定硬體、瀏覽器／Electron 版本及字型集，各測冷啟動、暖啟動與後端回退。每組至少 30 次，量測選完選項至可編輯的 p50、p95 耗時，另記錄主執行緒最長工作時間、峰值記憶體及輸出大小。矩陣至少含 100／1,000／10,000 圖形、1／16／256 色、密集虛線與大圖。初始門檻建議暖啟動 p95 不慢於同機 Ghost 全流程、回退額外時間低於 10%、無主執行緒連續阻塞超過 100 ms。若瓶頸落在 DOM 或預覽，先修前端。若可搬出的計算占總時間 30% 以上，再以 WASM 原型驗證全流程至少改善 20% 且冷啟動 p95、峰值記憶體相較純 TS 都不增加超過 10%。
5. **回歸自動化。** 沿用 `apps/web/cypress/e2e/right-panel/svg-laser-layering.spec.ts:64–145`、`svg-pdf-ai.spec.ts` 及 `../fluxghost/tests/usage/test_toolpath.py:188–247`。有些 Cypress 案例在 GitHub 環境會跳過，另建不依賴 Ghost 的固定輸入測試與有後端的整合測試。Jest 一律加 `--runInBand`。若之後改動 Ghost，須在其專案執行 `uv run python tools/ws_smoke.py`，確認 `toolpath.divide_svg` 為 PASS，且整體 ALL PASS。

**第一個決策點**是以同一批檔案完成純向量試用版與差異報表。若主要時間仍花在前端分色或建立預覽，先解決該處。若剩餘回退集中於複雜 SVG、文字或遮罩，再對這些檔案驗證 usvg／resvg。完整移除匯入對 Ghost 的依賴，應等所有必要案例有可預測的離線結果後再決定。
