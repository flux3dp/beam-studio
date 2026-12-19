# 漸層校正產生器與圖片套用

| 項目 | 內容 |
|---|---|
| Status | 2026-12-20 已完成離線開發、互動複驗與合成影像測試，尚未實機驗證 |
| Author / Created | Beam Studio 開發小組 · 2026-12-20 |
| Target product | Beam Studio 3.0 桌面與網頁版的平面 PWM 雷射工作區 |
| Owner area | Generators、Image conversions、Swiftray WASM |
| Related code | `packages/core/src/web/app/components/Generators/`、`app/components/beambox/RightPanel/ActionsPanel.tsx`、`helpers/image/updateImagesResolution.ts`、`app/actions/beambox/preview-mode-background-drawer.ts`（後三者相對於 core/src/web） |
| External repos | Swiftray `codex/gradient-calibration`，基於 `codex/svg-preprocessing-v2`，獨立建置目標 `src/gradient_calibration`（`66033fe1`），沿用原 SVG 前處理 ABI |

## 問題與目標

同一灰階在不同板材、功率及移動速度上呈色不同。以同一板材的鄰近空白作基準，量出每組設定實際能呈現的明暗範圍。用反查表攤開可用對比度，讓照片在可分辨範圍內盡量等距。數值描述相對板色的視覺濃度，單張相片無法量出物理刻深。平台區無法恢復不存在的階調，不能保證有 256 種可見顏色。

本期不連接機器、不啟動預覽移動、不送加工、不提供經實機認證的參數。不更改底層功率控制或相機曝光。使用者可另行使用既有相機預覽功能，在此讀取其已拍影像，或載入離線照片。

## 使用情境與驗收

1. 由「產生器」或「工具」開啟漸層校正。輸入板材、自訂 1 至 4 組功率 % 與速度 mm/s，預設先列較高功率快速及較低功率慢速。預設值僅供離線設計。拒絕空名稱、重複組合、非數字、超出機型範圍和放不下的圖稿。顯示整體尺寸與每組順序，支援 10 × 10 mm 及小尺寸色塊。一次加入每組一個灰階點陣圖層，圖層名稱含材料和參數，四個定位點只繪製一次。使用者可取消、一次復原與重做。重開視窗可取得上次試片設定。
2. 測試條的指令濃度 i 從 0（白、無輸出）到 255（黑），每組包含全部 256 階。可選每行 16、32、64 或 256 格，依序由左至右再由上至下折行。每格邊長 s mm，列距 1.75s，四周留邊。C 欄、N 組，總列數 R=N×256/C。寬 C+6、高 1.75R+6，單位為 s。中心 (3.5+欄, 3.875+列×1.75)，實色正方形邊長 1。四角各向內 1.5 放深色方框，外寬 2、內寬 1.2，左上框中央再加 0.44 的黑方點定向。圖形與分析共用座標，白帶留給原材。
3. 選取已拍相機底圖、PNG/JPEG 或明確標記的模擬照片，依本次試片設定分析。辨識四角投影、色塊與鄰近上下兩處未刻板材。顯示取樣結果、濃度範圍和校正曲線。標記缺漏、解析度不足、反差過小或成色方向不支援時提供重拍或重新選圖的回復路徑。更改參數或照片使舊結果失效，使用者核對板材與各組設定才能儲存。相機與檔案留在本機。
4. 在產生器的參數列表檢視、命名、改名、刪除（確認）、匯出與匯入。重新開啟後仍存在。顯示材料、功率、速度、來源、時間、每組反應與反查曲線。版本、範圍、單調性、長度及容量均須驗證，錯誤不能破壞現有資料。重名不覆蓋。模擬資料在轉存後也標明。
5. 選取可編輯點陣圖，在圖片「轉換」選「套用漸層參數」。選一份材料記錄並勾選其中 1 至 4 組曲線。以同一圖片比較原圖、映射後的灰階、未校正與校正後的預估成色，可看各組輸出。未校正以明示的單一設定直接輸出。說明多層可能使時間接近所選組數倍。預覽不改文件，確認後才以原尺寸及位置取代選取圖片，保留同層其他物件。來源可由一次復原恢復，重做重建所有圖層。取消、處理失敗或選取已變時不寫入。
6. 以不均補光、梯形或旋轉、材質反應飽和、空白影像、透明圖及不同功率曲線做離線測試。驗證反查誤差、最大可用濃度、像素不重複、面積不偏移和歷史紀錄。相機光學畸變、板材紋路與多次掃描的熱影響留待實物驗證。

## 設計與資料

Swiftray 獨立 WASM 在 Worker 讀取 RGBA。由四個方框決定方向並建立平面投影。每格內縮取樣，分別求同欄上、下方空白帶的亮度再平均。相對濃度取 (鄰近板色 − 色塊亮度) / 鄰近板色，限制在 0 至 1。保留量測，對雜訊作單調回歸，再依可用範圍反查最接近的輸入值，零輸出固定為白。僅支援變深的材料。反轉、無反應、嚴重失真不產生可信曲線。弱曲線和重複階段要可辨認。校正條的順序和設定由使用者核對，定位點不編碼板材或參數。

每份 JSON 為一個有版本號的材料記錄，包含識別碼、名稱、日期、來源、試片配置和 1 至 4 組功率、速度、256 項反應值和反查值。保留板色相對濃度以比較各組，不能只存各自正規化的曲線。絕不儲存照片。依曲線可達濃度建立共同目標軸，依最大相對濃度由淺到深排序，同濃度優先放快速層。以可達濃度為上限，從暗到亮依剩餘組數均分區間。每組在區間內選取最接近目標且不會倒退的反應值，平台區採最低可用輸入。這是離線分配策略，並未測得物理上的全域最佳解。每個原圖像素最多一層有輸出，其他層留白。透明度先合成至白底。預覽與全尺寸使用同一組查表，先查表再縮圖，預估成色以板材為白點，實際輸出保留映射過的 PNG 作為各層 origImage，避免高解析輸出恢復原始像素。

### 必須維持的行為

| 既有入口或檔案 | 呼叫者與不變條件 |
|---|---|
| Generators/generators.config.tsx | Generators/index 與 TopBar/useMenuData 保留列表順序。MobileGenerators 保留手機入口。menuActions 的 openGenerator 重新檢查內雕模式。 |
| GeneratorArtwork.tsx | generators.config 與 GeneratorTitle 既有卡片與標題插圖不變。Projects/Browser 及 RightPanel/ConfigPanel 既有圖片與載入失敗時的替代圖示不變。 |
| GeneratorTitle.tsx | KeyChainGenerator、MaterialTestGeneratorPanel、RecipeGenerator、PuzzleGenerator、StampGenerator 既有名稱與說明不變。 |
| menuActions.ts、menuItemStatus.ts | AbstractMenu 保留現有事件分派，menuItemStatusStore 保留原本預設停用的項目。 |
| innerEngraving.ts | beambox-global-interaction 仍允許原本的 3D 材料測試，內雕文件不出現可執行的新校正命令。 |
| apps/app/src/node/menu-manager.ts | electron-main 建立視窗前保留停用規則，既有快捷鍵與原命令的事件不變。 |
| RightPanel/ActionsPanel.tsx | ObjectPanel 的既有描圖、取代、曲線、轉檔等行為不變。非圖片、多選、鎖定、特殊加工及無法忠實轉換的狀態不可誤套用。 |
| interfaces/ILang.ts、app/lang | getLang、GeneratorTitle 與選單原有文案保留，新增英文、繁中及其他語系的入口。 |
| preview-mode-background-drawer、layer-helper、layer-config-helper、history、updateImagesResolution | 相機底圖不清除，不連線。沿用圖層設定、歷史紀錄及工作輸出 API，不改工具路徑或後端協定。 |
| app/svgedit/bitmapInstances/copy.ts | Clipboard 與 layer-helper 複製圖層時，一般點陣圖仍共用來源。校正圖的原尺寸分層像素不適合用共享縮圖，沿用獨立 image 的複製方式。paste 既有的引用與復原行為不變。 |
| packages/core/public/js/lib/svgeditor/sanitize.js | svgcanvas、symbolDef/library/symbolFile 透過 sanitizeSvg 載入時，僅為 image 和 use 保留校正標記。其他物件、外部資源與未知屬性的清理規則維持原樣。 |
| helpers/image/updateImageDisplay.ts | beam-file-helper.prepareImages / restoreImages 重新開啟一般圖片時照舊依設定縮圖。標有 `data-gradient-calibration="1"` 的灰階 PWM 校正圖必須以原尺寸讀取，防止不同圖層重採樣後在同一像素重疊。 |
| helpers/image/updateImageDisplay.ts | updateImagesResolution.updateAllImageResolution 與 bitmapInstances/display 只在符合前述標記時保留校正圖解析度。setElementsColor、convertShapeToBitmap、splitFullColorLayer 的一般顯示、全彩、錯誤及競爭處理維持原行為。 |

## 離線版的操作範圍

- 預設每格 4 mm、每行 32 格，兩組共 152 × 136 mm。格長 2–10 mm，間隔 0.5 mm。10 mm 格的單組 32 欄需要 380 × 200 mm。若放不下，可改變欄數、組數或尺寸。預設 35% 快速與 18% 慢速，速度依工作區限制設定，僅供離線演示。
- 使用工作區的預設雷射模組，需開啟「漸層雕刻加速」。BeamGo、Promark、內雕、旋轉軸、已有曲面資料的文件與非雷射圖層不適用。參考、停用、隱藏、遮罩、特效、群組或列印圖層不可自動換成加工圖層。
- 每份參數包含同一次校正的 1–4 組曲線。套用時在該份記錄內勾選，避免混用不同板材的量測。使用本機儲存，分安裝環境或網站來源保存，上限 48 筆。名稱最多 64 字元，匯入上限 128 KiB。英文及繁中可操作完整流程，其他語系有翻譯入口，對話框內文回退英文。
- 照片分析最多 16,777,216 像素，單邊最多 8,192 像素，超過時先縮小。每格建議至少 10 像素，照片中應含一張完整、四角清楚的試片。圖片套用採原檔灰階，最多 16,777,216 像素，單邊最多 16,384 像素。亮度預覽最長邊 640 像素，使用逐像素計算後的區域平均。
- 模組與線距未寫入參數。套用前仍需核對機種、模組、材料、功率、速度與線距。分層互斥保證限於原圖點陣像素。現有輸出器平滑縮放、旋轉或改變 DPI 時可能在交界混色或重疊。現有 PWM 門檻也會把灰階 254（指令 1）視為留白。

## 離線交付與量測

| 測項 | 2026-12-20 觀察結果 |
|---|---|
| 開發順序 | 先提交本規格，再完成三人開發小組實作、兩人 UIUX 小組檢查與獨立整合審查。以 900 × 650 和 1280 × 800 的中英文編輯器驗證長名稱、鍵盤操作、錯誤與取消。 |
| Swiftray | Zig 0.17.1 可重建相同的 WASM 與對應來源封存。獨立測試 192 組合成試片均定位成功，另 80 組不均照明影像的最大濃度誤差在 0.00642 以內。單次 2678 × 3640 四組試片在本機分析約 70 ms，不含照片解碼與 Worker 啟動。 |
| 曲線與預覽 | 1,000 組 1–4 層組合未漏層、漏階或倒退。以 0.1、0.1、0.8 三條曲線分配 16、15、224 階。Node 24 本機熱身後，4096 × 4096 灰階資料計算四個縮圖約 56 ms，產出單層像素約 44 ms，不含 PNG 編解碼與畫布更新。 |
| 編輯器 | Chrome Cypress 3/3，不重試。另驗證各層選取、透明度、取消、復原、重做和存檔。2560 × 128 細條紋圖存檔重開後，兩層的 327,680 個像素沒有重疊或遺失。合併、第一層與第二層的平均指令為 160、64、96。 |
| 回歸 | 核心 20 套 349 項、Electron 2 套 22 項通過。加跑 layer-config-helper.spec.ts 時 46 項通過，1 項 Canvas 模擬失敗，在基準 7e1e7875e 重現。全專案 lint 無錯誤。核心型別檢查與基準同為 333 筆既有診斷，未新增。 |

## 待實機確認

1. 不同鏡頭解析度、對焦、鏡頭校正、表面反光和補光的可接受範圍。
2. 不同機型、材料、線距與多功率切換時的視覺誤差與加工時間，離線預估不代替打樣。
