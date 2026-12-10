# 競品對標（LightBurn／xTool Studio／Glowforge／Bambu Suite）— CPO 視角分析

| 項目 | 內容 |
| --- | --- |
| 審查範圍 | Beam Studio 2.7.5-alpha（main @ 658e08fc0）對 LightBurn 2.2、xTool Studio Desktop 1.10–1.11／Mobile 1.6、Glowforge App＋Premium、Bambu Suite 1.1.x；輔以 Creality Falcon Design Space、LaserPecker Design Space、Snapmaker Luban |
| 入口 | 不適用（跨產品比較，非單一畫面） |
| 審查方式 | Beam Studio：**程式碼盤點**（未操作瀏覽器、未連任何機器）。競品：**公開資料**（官方更新日誌、說明文件、定價頁優先；評測與社群為輔），全部於 2026-12-09 查閱 |
| 主要程式碼 | `packages/core/src/web/app/router.tsx`、`app/pages/Welcome.tsx`、`app/components/beambox/TopBar/useMenuData.ts`、`app/constants/presets.ts`、`app/components/monitor/`、`helpers/device-master.ts`、`app/lang/en.ts`、`docs/prd/*.md` |
| 審查日期 | 2026-12-09 |

## 一句話結論

Beam Studio 在「機器整合深度」（相機自動化、Print and Cut、曲面／內雕、Promark、產生器）不輸任何對手，甚至領先 LightBurn 一個版本；但在**新手從開箱到第一件成品**這條路上（材質選擇體驗、首次作品導引、App 內範本、行動端、通知）已經明顯落後 2026 年的 xTool Studio，而這條路正好決定啟用率與客服量。

## 讀這份文件前要知道的限制

- 競品欄位是公開資料的整理，沒有實機操作競品軟體。讀頁面時透過摘要工具，**對外引用前請點進來源再核對一次原文**。
- Bambu 官方 wiki 與下載頁在查閱時回傳 HTTP 402／403，Bambu Suite 的內容多數只能取自搜尋結果摘要與第三方文章，可信度低於其他三家，表內以「（摘要）」標示。
- 來源代號（如 [L1]、[X2]）對應文末「來源清單」。查不到的一律寫「未能確認」。
- Beam Studio 欄位全部來自程式碼，標示檔案路徑；「有程式碼」不等於「使用者找得到、用得順」，可用性判斷請看其他 reviewer 的實測報告。

## Beam Studio 現有功能盤點（程式碼）

| 類別 | 現有功能 | 證據（`packages/core/src/web/` 之下） |
| --- | --- | --- |
| 首次設定 | 語言選擇 → FLUX ID 登入（可略過）→ 選機型 → 選連線方式（Wi-Fi／有線／乙太網路直連／USB／輸入 IP）；Promark 另有雷射源、相機校正、參數頁 | `app/router.tsx:41-51,148-168`、`app/pages/InitializeMachine/` |
| 連線排除 | 連線問題引導、網路測試、錯誤回報上傳（PRD 狀態 In review） | `app/components/dialogs/ConnectionIssueGuide/`、`NetworkTestingPanel.tsx`、`docs/prd/error-report-upload/` |
| 歡迎頁 | 最近檔案（僅桌面版）、My Cloud、Follow Us、Help Center、FLUX 101、Beamy、Design Market（開外部瀏覽器）、商店橫幅 | `app/pages/Welcome.tsx:158-214` |
| 教學 | 覆蓋式新手教學（畫矩形／圓、選木材參數、預覽、送出；啟動時詢問要不要開始）、介面導覽、手勢教學、FLUX 101 影片課程（進度、證書、AI 點數獎勵、子母畫面） | `app/actions/beambox/beambox-init.ts:94-152`、`app/components/tutorials/`、`app/components/dialogs/Flux101/` |
| 畫布編輯 | 形狀／鋼筆／文字（沿路徑、文字框、變數文字含 CSV）、布林、位移、陣列、Smart Nest、影像描圖／裁切／曲線／銳化／浮雕、圖層、路徑編輯、對齊與吸附 | `app/components/beambox/RightPanel/ActionsPanel.tsx:186-194`、`app/lang/en.ts:3448-3470`、`app/svgedit/` |
| 素材 | Elements 面板（內建圖形＋Noun Project，提示文案寫「超過一百萬個圖形」）、Google 字型、Monotype 字型（FLUX+）、31 個範例／測試檔（藏在選單） | `app/components/dialogs/ElementPanel/`、`app/lang/en.ts:3038`、`app/components/beambox/TopBar/useMenuData.ts:292-338` |
| 產生器 | 盒子、條碼／QR、拼圖、鑰匙圈、印章、材質測試 | `app/components/Generators/generators.config.tsx:37-79` |
| 材質與參數 | 84 組內建 preset（依機型／模組／瓦數分支）、自訂 preset、匯入／匯出、重設；圖層參數面板有大量進階區塊 | `app/constants/presets.ts`、`helpers/presets/preset-helper.ts:234-313`、`app/components/dialogs/PresetsManagementPanel/`、`app/components/beambox/RightPanel/ConfigPanel/` |
| 相機 | 區域／全區預覽、背景自動全區預覽（2.7.4）、Auto Fit（ONNX 輪廓偵測）、吸附到物件中心、自動 PnP 校正（2.7.5）、Print and Cut | `docs/prd/auto-full-area-preview.md`、`docs/prd/onnx-contour-detection.md`、`docs/prd/auto-solve-pnp.md`、`app/components/dialogs/PrintAndCut/` |
| 送出與監控 | Go → 轉檔 → Monitor（工作／檔案／相機三個分頁）；外框有 Framing／Hull／Contour／Area Check；路徑預覽與模擬、從此處開始；時間預估（點一下才計算）；剩餘時間 | `app/components/monitor/Monitor.tsx`、`MonitorTask.tsx:56-74`、`app/components/beambox/SvgEditor/TimeEstimationButton.tsx`、`app/lang/en.ts:1577-1598` |
| 通知 | 桌面通知（完成／中止／錯誤暫停），**預設關閉**，App 開著才會發 | `app/components/settings/shared/hooks/useSettingStore.ts:32`、`helpers/device-master.ts:117-146` |
| AI | AI Create（文字／圖生圖、風格、Laser-Friendly）、AI 去背（FLUX+）、Beamy 聊天機器人（依機型載入不同的外部 chatbot iframe）、照片轉 3D（內雕）、ONNX 輪廓偵測 | `app/components/AiGenerate/`、`app/components/Chat/index.tsx:15-31`、`app/components/dialogs/PhotoTo3dModal/` |
| 雲端與帳號 | My Cloud 雲端檔案、FLUX+ 訂閱（AI 去背、無限雲端、盒子產生器、Design Market 檔案、Monotype 字型）、AI Credit／FLUX Credit；雲端同步只涵蓋 Promark 設定與 FLUX 101 進度 | `app/components/dialogs/myCloud/`、`app/components/dialogs/FluxPlusModal.tsx:42`、`helpers/api/flux-id/cloudConfig.ts:19-24`、`app/components/dialogs/Flux101/sync.ts` |
| 維護與安全 | 維護檢查表 Phase 1（依機型、可列印）、空氣輔助過低警告、提示輪播 | `app/components/dialogs/MaintenanceChecklist/`、`app/lang/en.ts:699,2398,3033-3055` |
| 平台 | Electron 桌面版（多分頁）、網頁版（PWA service worker）、手機版面（72 個元件使用 `useIsMobile`）、23 種語言 | `apps/web/src/index.tsx:26-36`、`app/components/mobile/`、`app/lang/` |
| 規劃中 | Work Manager（工作歷史／佇列／重送，PRD 狀態 Draft）、機器端佇列韌體契約（Draft）、維護 Phase 2／3 | `docs/prd/work-manager.md`、`docs/prd/machine-task-queue-firmware.md`、`docs/prd/maintenance-checklist.md` |

程式碼中**搜尋不到**的能力（搜尋字串與範圍見 `81-missing-features-and-opportunities.md` 各項）：深色模式、指令面板、App 內快捷鍵一覽、成本預估、工作歷史、多機總覽、遠端推播、教室／權限模式、Undo 歷史面板、Mockup、雲端檔案版本歷史、材質辨識／AI 參數建議。

## 逐段比較

### 1. 首次設定與連線

| 產品 | 做法 | 來源 |
| --- | --- | --- |
| Beam Studio | 手動選機型與連線方式的多步驟精靈；有連線問題引導與網路測試；完成後詢問要不要開始覆蓋式教學（可略過） | 程式碼（上表） |
| LightBurn | 通用軟體，需自己新增裝置；2.1 起由廠商套件安裝的裝置會多出「Vendor Menus」（廠商連結與客服聯絡） | [L2] |
| xTool Studio | V1.10 新增**新手引導流程**：選裝置 → 連線 → 韌體升級 → 雷射安全學習 → 校正 → 第一個專案（僅 M2／O1／X1，首次下載時顯示）；V1.11 新增 **Connection Diagnostics**，逐步排查 USB／網路／權限並可把 log 附到客服工單；V1.1.10 起有必修安全訓練步驟 | [X1][X2] |
| Glowforge | 網頁 App，雲端連機；更新日誌有「Your First Print Tutorial」改版 | [G3] |
| Bambu Suite | 與 Bambu 帳號、MakerWorld 共用生態；設定細節未能確認（官方 wiki 無法讀取） | [B1]（摘要） |

判斷：**落後 xTool**。Beam Studio 的連線引導與診斷零件都在，但「連線 → 安全 → 校正 → 第一件作品」沒有串成一條線，教學是選配而且教的是畫矩形，不是完成一件成品。

### 2. 創作起點與素材／範本

| 產品 | 做法 | 來源 |
| --- | --- | --- |
| Beam Studio | 歡迎頁只有「新專案」「開啟」與最近檔案；Design Market 是外部網站連結；範例檔在選單深處；Elements 有大量圖形；六個產生器 | 程式碼 |
| LightBurn | 2.1 專案範本檔、Web Tools 選單整合 Cuttle；2.2 加入 My Laser Tools 與使用者自訂 Web Tools、多頁專案 | [L1][L2] |
| xTool Studio | 首頁可用關鍵字或圖片搜尋專案／產生器／Hub；Template Library（V1.7.30）；側欄有 Templates、Elements、Applications、My Space；社群專案可一鍵套用 | [X1][X2][X5] |
| Glowforge | Catalog 超過 10,000 個設計、約 800 萬個向量圖、2,000+ 字型；Box Builder；部分內容為 Premium 專屬 | [G1][G4] |
| Bambu Suite | MakerWorld 有 Laser & Cutting 專區，可一鍵匯入 Bambu Suite；尚不支援單一專案上傳多種製程 | [B4]（摘要） |

判斷：**落後**。四家都把「從別人的成品開始」放在第一個畫面；Beam Studio 有內容（Design Market、範例檔），但沒有 App 內的入口。

### 3. 畫布編輯

| 產品 | 做法 | 來源 |
| --- | --- | --- |
| Beam Studio | 完整向量／點陣工具、Smart Nest、變數文字（CSV）、產生器、多分頁（桌面版） | 程式碼 |
| LightBurn | 業界最完整：2.0 節點編輯工具列與新形狀；2.1 Quick Nest、Undo 歷史、字型管理；2.2 True Nest（Pro）、中心線描圖、3D 模型匯入成深度圖、多頁專案 | [L1][L2][L3] |
| xTool Studio | 批次變數（試算表）、Smart Nesting（自動填滿、共邊合併 Beta）、批次縮放、.ai／PDF／PSD／HEIC 匯入、Mockup、AI Chat Edit | [X1][X2] |
| Glowforge | 偏簡化：文字、形狀、描圖、外框、Smartfit、向量布林（減去／分割／交集） | [G1][G3] |
| Bambu Suite | 2D 設計與加工準備；評測指出適合自帶設計的使用者（細節未能確認） | [B2]（摘要） |

判斷：**持平**（對 xTool／Glowforge／Bambu），**落後 LightBurn**（進階使用者的編輯效率）。對新手與小型電商來說，Beam Studio 的編輯功能不是瓶頸。

### 4. 材質與參數（材質庫）

| 產品 | 做法 | 來源 |
| --- | --- | --- |
| Beam Studio | 84 組內建 preset，圖層面板用一個下拉選單選；可自訂、匯入匯出；有材質測試產生器。下拉沒有搜尋、沒有材質圖片或厚度分層，preset 不跟帳號同步 | `ConfigPanel.tsx:401-411`（無 `showSearch`）、`presets.ts`、`helpers/api/flux-id/`（無 preset 同步） |
| LightBurn | Material Library：材質 → 厚度 → 描述的階層；可 Assign 或 Link（連動）到圖層；每台雷射一個 `.clb` 檔，可合併、放網路磁碟共用；是否內建預設值，文件未說明 | [L5] |
| xTool Studio | 我的材質分頁、參數一鍵複製貼上、雲端雙向同步並可離線使用（V1.8）、**社群材質一鍵套用**（V1.10）、離線建立材質、AI 材質辨識與 AI 判讀測試陣列（V1.9）、推薦加工模組與「不建議」標示（V1.11） | [X1][X2] |
| Glowforge | Proofgrade 材料貼 QR 標籤，上蓋相機讀取後自動帶入設定；讀不到時手動搜尋材質名稱 | [G5] |
| Bambu Suite | 線上持續更新的材質庫、可自訂材質；官方材料 CodeSync QR 自動帶參數；可量測材料厚度；評測提到內建 preset 偏少 | [B2]（摘要） |

判斷：**落後**，而且是最影響新手的一段。Beam Studio 的參數資料並不少，輸在「怎麼選」與「選完之後的回饋循環」（同步、分享、測試結果回寫）。

### 5. 相機對位

| 產品 | 做法 | 來源 |
| --- | --- | --- |
| Beam Studio | 背景自動全區預覽、Auto Fit、吸附到物件中心、自動 PnP 校正、Print and Cut（含偏移校正） | `docs/prd/` 多份已實作 PRD |
| LightBurn | 相機疊圖（Update Overlay）；2.1 多相機與網路相機、新相機介面；2.2 Camera Print and Cut 仍是 Labs | [L1][L2][L8] |
| xTool Studio | Capture & Trace（相機辨識圖樣並擷取切割外框）、P2／P2S 近拍拼接、O1 列印後再切割的跨機流程 | [X1][X2] |
| Glowforge | 上蓋相機預覽、Trace with camera（僅 Glowforge 硬體） | [G2] |
| Bambu Suite | BirdsEye 俯視相機＋工具頭相機；依即時影像自動排版以節省材料 | [B1][B2]（摘要） |

判斷：**領先或持平**。Beam Studio 已出貨的 Print and Cut，LightBurn 2.2 才以 Labs 推出。這是該繼續投資、並在行銷上講清楚的強項。

### 6. 工作送出與監控

| 產品 | 做法 | 來源 |
| --- | --- | --- |
| Beam Studio | 四種外框、路徑預覽模擬、從此處開始、時間預估要手動點、Monitor 顯示剩餘時間；沒有工作歷史／重送／佇列（PRD Draft） | 程式碼、`docs/prd/work-manager.md` |
| LightBurn | Preview 視窗顯示切割距離、空跑距離與預估總時間，可播放模擬、Start Here；文件沒有佇列或歷史 | [L6] |
| xTool Studio | 「Check before processing」頁：預估時間＋安全檢查清單＋路徑預覽；O1 有加工統計（墨水用量與成本）。工作歷史：社群貼文提到 F1 有 In Process／History 分頁、舊版 XCS 2.0 Beta 有多機工作清單，**現行 Studio 是否保留未能確認** | [X1][X4]、搜尋摘要 |
| Glowforge | 按 Print 後顯示預估時間；Past Prints 列印歷史為 Premium（限 Glowforge 機器） | [G1]、搜尋摘要 |
| Bambu Suite | Suite 有火警監控頁，偵測到火災時彈窗並自動啟動滅火流程（V1.1.1.50，中文版更新說明）；其餘未能確認 | [B3]（摘要） |

判斷：**持平**。沒有人把雷射的工作歷史與佇列做好——Work Manager 若出貨是真正的差異化。注意：PRD §2.4 寫 xTool 是 fire-and-forget，這次查到 xTool 至少曾有歷史分頁的跡象，動工前值得再確認一次。

### 7. 行動裝置

| 產品 | 做法 | 來源 |
| --- | --- | --- |
| Beam Studio | 網頁版有手機版面；另有獨立的 Beam Go App（App Store 有上架頁，功能與更新頻率未能確認） | `app/components/mobile/`、[F1] |
| LightBurn | 僅桌面版；2.2 新增 macOS ARM 原生版本 | [L1] |
| xTool Studio | iOS／Android／iPad／Android 平板 App：連機、看裝置狀態、直接加工、相機擷取、Smart Nesting、App 內推播、靈感社群「Make the same」、AI 助理 | [X3] |
| Glowforge | 網頁 App 可在手機瀏覽器使用；原生 App 的現況未能確認（搜尋結果有一則未標日期的社群貼文說已移除） | 搜尋摘要 |
| Bambu Suite | Suite 為 Windows／macOS；Bambu Handy 對雷射工作的支援未能確認 | [B1] |

判斷：**落後 xTool**，與其他三家持平。

### 8. AI 功能

| 產品 | 做法 | 來源 |
| --- | --- | --- |
| Beam Studio | AI Create 生圖、AI 去背、Beamy 客服機器人（外部 iframe，沒有帶入目前的機器狀態或錯誤）、照片轉 3D | 程式碼 |
| LightBurn | 官方 2.0–2.2 更新日誌沒有 AI 功能 | [L1][L2][L3] |
| xTool Studio | AImake 生圖；Atomm AI 由一句話或照片產生設計、並可生成雷切 3D 結構（盒子、層架、燈罩）；AI 助理診斷失敗工作、AI 判讀加工結果並給優化建議、AI 材質辨識、AI Cutout／Expand／Replace、AI Relief | [X1][X2][X4][X7] |
| Glowforge | Magic Canvas 文字生圖（Premium），2025 年底更新模型與風格，可產出能切／劃線／雕刻的向量 | [G1][G3] |
| Bambu Suite | 未能確認 | — |

判斷：生圖**持平**；「AI 幫你把東西做成功」（參數、診斷、結果判讀）**落後 xTool**。

### 9. 社群與內容生態

| 產品 | 做法 | 來源 |
| --- | --- | --- |
| Beam Studio | Design Market（外部站）、Facebook 社團連結、FLUX 101；App 內沒有分享或社群 | `useMenuData.ts:566`、`app/lang/en.ts:3190-3192` |
| LightBurn | 官方論壇活躍；My Laser Tools、Cuttle 以 Web Tools 整合 | [L1][L2] |
| xTool Studio | Atomm 社群專案、發表專案可得 Credits、社群材質、xTool Academy 內嵌 | [X1][X5] |
| Glowforge | Catalog＋社群論壇 | [G4] |
| Bambu Suite | MakerWorld（與 3D 列印共用的大型社群，含雷射專區） | [B4] |

判斷：**落後**，但這是規模遊戲，不建議正面追（見 81-9）。

### 10. 定價與訂閱

| 產品 | 做法 | 來源 |
| --- | --- | --- |
| Beam Studio | 軟體免費；FLUX+ 訂閱與 AI Credit／FLUX Credit。公開價格頁未能確認（`flux3dp.com/subscription` 查閱時回 404）；官方文章寫 AI 生圖每張 0.06 點、1 美元＝1 點 | `FluxPlusModal.tsx`、[F2] |
| LightBurn | Core 99 美元、Pro 199 美元（買斷含一年更新），續約更新 40 美元／年；Pro 才有 True Nest、DSP 與振鏡控制器 | [L4] |
| xTool Studio | 軟體免費，部分功能用 Credits；Atomm Pro／Max 訂閱存在，獨立定價未能確認（某硬體組合頁列 Atomm Pro 月付 9.90 美元、每月 1,400 點、5 GB 雲端） | [X5][X6] |
| Glowforge | Premium 月付 50 美元；年付定價 600 美元、促銷 239 美元；14 天試用；已開放給非 Glowforge 雷射的使用者，可匯出成 LightBurn／xTool 格式 | [G1][G2] |
| Bambu Suite | 免費（隨硬體） | [B1] |

判斷：**持平**。「軟體免費＋內容與 AI 收費」已是業界共識；FLUX+ 的課題不是定價模式，而是付費內容在 App 內夠不夠看得見。

### 其他競品（簡述）

- **Creality Falcon Design Space**：免費，Windows／macOS；評測提到新手專案、依材質推薦參數、相機預覽，T1 上有自動校正、去背、輪廓偵測、浮雕生成 [C1]。
- **LaserPecker Design Space**：PC 3.0 Beta 有可視化參數推薦與 preset；iOS App 評分 1.8／5（73 則）[P1]。
- **Snapmaker Luban**：查到最新為 2025-01 的 V4.15.0（新增雷射材質測試），2026 年沒有查到 Luban 更新 [S1]。

## 領先、持平、落後總結

| 分類 | 項目 | 依據 |
| --- | --- | --- |
| 領先 | 相機自動化與 Print and Cut | 第 5 段；LightBurn 2.2 仍為 Labs |
| 領先 | 特殊製程整合（曲面雕刻、Promark 內雕、彩色列印模組） | 程式碼；競品多為單一製程，或分屬不同軟體 |
| 領先 | 同一份核心同時有桌面版與免安裝網頁版 | LightBurn、Bambu Suite 僅桌面；Glowforge 僅網頁 |
| 領先（若出貨） | 工作歷史／重送／佇列 | `docs/prd/work-manager.md` 為 Draft，目前不算 |
| 持平 | 畫布編輯、產生器、AI 生圖、雲端檔案、時間預估與路徑預覽、材質測試產生器、App 內課程 | 第 3、6、8 段 |
| 落後 | 材質選擇體驗與參數回饋循環 | 第 4 段 |
| 落後 | 首次作品導引（連線到第一件成品） | 第 1 段 |
| 落後 | App 內範本入口 | 第 2 段 |
| 落後 | 行動端與離開電腦後的通知 | 第 7 段；通知預設關閉 |
| 落後 | AI 用於加工成功率（診斷、參數、結果判讀） | 第 8 段 |
| 落後（偏好性） | 深色模式、Undo 歷史、指令面板 | LightBurn 2.0／2.1 |

## 未驗證／待確認

- Bambu Suite 全段：官方頁面無法讀取，僅有摘要；Bambu Handy 是否支援雷射工作推播未能確認。
- xTool Studio 現行版本是否有工作歷史分頁；Atomm Pro／Max 的獨立定價與點數消耗。
- Glowforge 原生行動 App 的現況；Premium 現行促銷價是否仍為 239 美元／年。
- FLUX+ 的公開定價、Beam Go 的現行功能與維護狀態（本次不登入、不安裝）。
- 競品的實際可用性與穩定度沒有實測；更新日誌寫「有」不代表好用。
- xTool V1.7.30–V1.11 的發佈日期在索引頁沒有標示；V1.10 頁面更新日為 2026-11-06。

## 來源清單（皆於 2026-12-09 查閱）

**LightBurn**
- [L1] LightBurn 2.2 公告（2026-10-19；2.2.01 於 2026-11-02）：https://forum.lightburnsoftware.com/t/lightburn-2-2-true-nest-center-line-trace-camera-print-and-cut-and-more/193274
- [L2] LightBurn 2.1 公告（2026-05-19）：https://lightburnsoftware.com/blogs/news/lightburn-2-1-quick-nest-enhanced-camera-support-undo-history-and-more
- [L3] LightBurn 2.0 公告（2025-07-07）：https://lightburnsoftware.com/blogs/news/lightburn-2-0-00-new-shapes-edit-nodes-submenu-dark-mode-and-more
- [L4] Core 與 Pro 比較：https://lightburnsoftware.com/pages/which-version-of-lightburn-is-right-for-you
- [L5] Material Library 文件（2.1）：https://docs.lightburnsoftware.com/2.1/Reference/MaterialLibrary/
- [L6] Preview 文件（2.1）：https://docs.lightburnsoftware.com/2.1/Reference/Preview/
- [L8] Cameras Window 文件（2.1）：https://docs.lightburnsoftware.com/2.1/Reference/Cameras/CamerasWindow/

**xTool**
- [X1] xTool Studio & Creative Space Release Notes 索引：https://support.xtool.com/article/1773
- [X2] xTool Studio Desktop V1.10 Release Notes：https://support.xtool.com/article/3996
- [X3] xTool Studio Mobile App Release Notes（頁面更新 2026-11-13）：https://support.xtool.com/article/3670
- [X4] xTool Studio Overview（更新 2026-05-14）：https://support.xtool.com/article/2442
- [X5] Atomm 上的 xTool Studio 介紹：https://www.atomm.com/studio
- [X6] Atomm 訂閱條款：https://www.xtool.com/pages/atomm-membership-subscription-terms-and-conditions ；組合頁價格：https://www.xtool.com/collections/business-solutions/products/xtool-c1-color-cutter
- [X7] Atomm AI Creation Suite 新聞稿（廠商稿）：https://technode.global/prnasia/xtool-unveils-major-atomm-upgrade-introducing-the-worlds-first-ai-creation-suite-for-craft-makers/

**Glowforge**
- [G1] Premium Account FAQ：https://support.glowforge.com/hc/en-us/articles/4605387818267-Glowforge-Premium-Account-FAQ
- [G2] Premium for every laser：https://glowforge.com/latest-improvements/premium-for-everyone-and-smartfit-improvements
- [G3] Latest Improvements：https://glowforge.com/latest-improvements
- [G4] Premium 介紹頁：https://glowforge.com/premium
- [G5] Proofgrade Material Not Detected：https://support.glowforge.com/hc/en-us/articles/4402880004507-Proofgrade-Material-Not-Detected

**Bambu Lab**
- [B1] MatterHackers 的 R1 介紹（更新 2026-09-25）：https://www.matterhackers.com/articles/bambu_lab_R1
- [B2] Bambu Suite 官方 wiki 與下載頁（直接讀取失敗，僅搜尋摘要）：https://wiki.bambulab.com/en/software/bambu-suite ；https://bambulab.com/en/download/suite
- [B3] Bambu Suite Release Notes 索引：https://wiki.bambulab.com/en/software/bambu-suite/release-notes
- [B4] MakerWorld 雷射專區論壇貼文：https://forum.bambulab.com/t/find-laser-cut-contents-on-makerworld/169473

**其他**
- [C1] Creality Falcon T1 評測：https://www.tomshardware.com/maker-stem/creality-falcon-t1-review ；https://www.cnx-software.com/2026/08/01/creality-falcon-t1-review-a-5-in-1-modular-laser-engraver-tested-with-20w-fiber-and-40w-diode-laser-modules/
- [P1] LaserPecker Design Space PC 3.0 Beta：https://www.laserpecker.net/blogs/news/laserpecker-design-space-beta-pc-3-0-is-here ；App Store：https://apps.apple.com/app/id6445970960
- [S1] Snapmaker Luban 更新串：https://forum.snapmaker.com/t/snapmaker-luban-downloads-and-updates/4949/47
- [F1] Beam Go（App Store）：https://apps.apple.com/us/app/beam-go/id1484604661
- [F2] FLUX Journal：Beam Studio AI Create 介紹：https://flux3dp.com/beamstudio-ai-create-intro-en/
