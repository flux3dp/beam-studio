# Beam Studio UI/UX 審查 — 總覽與優先順序

| 項目 | 內容 |
| --- | --- |
| 審查視角 | 資深 UI/UX 設計師＋Chief Product Officer |
| 審查對象 | Beam Studio `main @ 658e08fc0`，網頁版 dev build（1440×900 為主，另測 375／768／1024／1280 寬） |
| 真機 | beamo II（192.168.1.251，韌體 6.5.7），全程唯讀 |
| 語言 | 繁體中文為主，抽查 English |
| 審查日期 | 2026-12-09 |
| 產出 | 41 份分項報告、405 條問題與建議（P0 3／P1 100／P2 202／P3 86，另有 14 條未分級的缺功能建議）、220 張存證截圖 |
| 索引 | [README.md](README.md)；所有問題一覽在 [00-all-findings.md](00-all-findings.md) |

## 一頁結論

Beam Studio 的強項是**機器整合的深度**：相機自動化、精準對位、曲面與內雕、產生器，這些不輸任何競品。問題集中在四個地方，而且彼此相關：

1. **新手從開箱到第一件成品的路是斷的。** 首次設定 8 個畫面、至少 9 次點擊、要手抄 IP；登入牆擋在看到機器之前；連線測試會在「確認相機」無聲卡住；按下「開始創作」到的是歡迎頁而不是畫布；第一次進編輯器還要先關掉 4–5 個連續對話框。
2. **機器現在是什麼狀態，畫面上看不出來；危險操作的防呆不夠。** 頂列只顯示機器名稱、不顯示是否連線；儀表板是蓋住編輯器的遮罩式對話框；「停止」不需確認；機器忙碌時的提示按一下「是」就會中止別人正在跑的工作。
3. **網頁版是次等公民。** 沒有自動儲存與最近檔案、logo 404、更新日誌停在 2025-01、平板拿到滑鼠尺寸的桌面版、錯誤訊息指向不存在的選單。
4. **有一層便宜、客觀、修了一定有感的錯誤還沒清。** 約 40 條錯字與中英文語意不一致、十幾處寫死英文、次要文字對比只有 1.8–2.7:1、首次設定完全無法用鍵盤操作。

最值得先做的不是新功能，而是**把已經有的資產接到新手會經過的地方**：84 組內建參數、31 個範例檔、連線問題引導、維護檢查表、FLUX 101、桌面通知都已經存在，只是分別藏在沒有搜尋的下拉、四層深的選單、預設關閉的開關裡。

## 怎麼讀這批報告

- 每個畫面或功能一份 Markdown，檔名編號即區域：`0x` 首次設定、`1x` 歡迎頁、`2x` 編輯器外框、`3x` 右側面板、`4x` 創作工具與檔案、`5x` 機器、`6x` 設定與文案、`7x` 橫切面、`8x` 競品與策略。
- 問題 ID 是「檔案編號-序號」，例如 `05-1` 在 [05-machine-ip-connection-test.md](05-machine-ip-connection-test.md)。
- **嚴重度**（P0–P3）說的是重要性；**改善有感信心**（0–100）說的是「照建議改了之後，使用者明顯感覺變好的機率」。兩者獨立：一個錯字可以是 P2 但信心 95。
- 信心 90 以上是客觀壞掉；75–89 是違反可用性原則且有實測卡關證據；55–74 是很可能有感但需要可用性測試確認；低於 55 是推測或偏好。
- 每條都標了「實測」或「程式碼推論」。下方「這次沒驗證到的」列出整批報告的共同限制。

## 必修的三個 P0

| ID                                       | 問題                                                                                      | 證據                                                                                                                      | 信心  | 成本  |
| ---------------------------------------- | --------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------- | --- | --- |
| [45-1](45-advanced-edit-tools.md)        | **偏移對話框會套用錯的結果。** 切換「尖角／圓角」或「向內／向外」後預覽不更新，按確認套用的是舊的結果。使用者以為做了內縮，切出來是外擴。                 | reviewer 在繁中與英文各重現一次；主審核對程式碼：`OffsetModal.tsx` 的 effect 依賴只有距離、單位、預覽開關，`usePreviewModal.ts` 在預覽開啟時直接提交既有預覽。             | 97  | S   |
| [05-1](05-machine-ip-connection-test.md) | **連線測試會在「確認相機」無聲卡住，且擋住完成設定。** 底層逾時是 120 秒（魚眼機型 300 秒），期間沒有倒數、不能取消、「下一步」是灰的；機器與韌體其實已經通過。 | 主審第一次實測卡住超過 90 秒，重新整理後約 15 秒通過；reviewer 另測得 25 秒與 3.5 秒。`helpers/api/camera.ts:44-46`、`helpers/device/check-camera.ts`。 | 92  | S–M |
| [72-1](72-accessibility.md)              | **首次設定對鍵盤使用者是死路。** 選機種頁可聚焦元素 0 個；所有「返回／下一步／跳過」與機型卡片都是 `<div onClick>`。                  | reviewer 量測；主審核對 `SetupPageLayout.tsx:28-32`。                                                                           | 95  | S   |

另有一條屬於**安全面**，建議與 P0 同批處理：

| ID | 問題 | 證據 | 信心 | 成本 |
| --- | --- | --- | --- | --- |
| [43-5](43-file-open-save-import-export.md) | 把 `.js` 檔拖進畫布會被直接執行。 | 程式碼推論，未實際拖檔：`actions/beambox/svg-editor.ts` 的 `importJsScript` 對 `.js` 副檔名無條件 `Function(script)()`。 | 88 | S |

## 八個主題

以下每個主題都是兩位以上 reviewer 各自獨立撞到的。主題信心是主審綜合各條證據後的判斷。

### 1. 首次啟動到第一件作品

- **現況**：語言（多數人已自動偵測對）→ 登入牆 → 兩層機型卡 → 連接方式 → 教學頁 → 手抄 IP → 連線測試 → 歡迎頁 → 編輯器 → 4–5 個連續對話框。全程沒有進度指示。
- **代表問題**：[06-2](06-first-run-flow-overall.md)、[06-6](06-first-run-flow-overall.md)、[02-2](02-flux-id-login-gate.md)、[02-1](02-flux-id-login-gate.md)（登入頁重新整理變空白，主審已重現）、[03-1](03-machine-model-selection.md)（「跳過」其實是返回）、[10-1](10-welcome-page.md)（「開始創作」落在歡迎頁）、[62-1](62-alerts-errors-and-feedback.md)／[20-2](20-editor-layout-and-topbar.md)（彈窗鏈）、[24-1](24-new-user-tutorial.md)（會不會被問教學取決於載入瞬間有沒有探索到機器）。
- **建議**：順序改成「先找到機器 → 測試 → 完成」，登入與教學移到成功之後；桌面版用既有的區網探索取代手抄 IP（順利路徑可從 8 畫面／9 點擊／輸入 IP 縮到 3 畫面／3 點擊／零輸入）；相機檢查改為不阻擋完成；首次進編輯器的對話框收斂成一個。重新設計的流程圖與逐步文案在 [06](06-first-run-flow-overall.md)。
- **主題信心**：85。分期做：先修死路與卡死（S），再重排順序（M），最後做自動探索（M–L）。

### 2. 機器狀態與危險操作

- **現況**：頂列只顯示機器名稱，重新整理後名字還在但其實沒連線；選擇機器對話框在 8 台機器時只露出 5 台且隱藏捲軸，每列沒有機型／IP／韌體；儀表板是遮罩式對話框，關掉就看不到進度；「停止」是不需確認的一鍵動作。
- **代表問題**：[50-1](50-device-selection-and-connection-status.md)、[50-2](50-device-selection-and-connection-status.md)、[51-1](51-machine-dashboard.md)、[51-3](51-machine-dashboard.md)、[51-2](51-machine-dashboard.md)、[53-1](53-job-start-flow.md)（「機器正被使用中，是否要終止現在任務？」不說是誰的、跑到幾 %）、[62-9](62-alerts-errors-and-feedback.md)（進度框的「取消」在 27 處中有 10 處沒接邏輯，含韌體更新）、[52-3](52-machine-menu-and-maintenance.md)（更新主板與一般韌體更新並列、沒有警示）。
- **建議**：頂列加上連線狀態與常駐的儀表板入口；儀表板改成可最小化、不擋編輯器，待命時顯示機器總覽而不是「SD」資料夾（理想配置的文字線框在 [51](51-machine-dashboard.md)）；停止與中止他人工作加確認並顯示工作資訊；沒有接取消邏輯的進度框不要顯示取消鈕。
- **主題信心**：82。對教育／Makerspace 與多機工作室影響最大。

### 3. 新手不懂參數，軟體也沒有攔住錯誤

- **現況**：84 組內建參數放在一個沒有搜尋的下拉；功率、速度、解析度、執行次數沒有任何說明；功率設到 100% 面板上沒有就地警告；物件超出工作範圍時畫布上沒有標示；在文件設定換機型後物件落在界外，沒有確認、沒有警告、不可復原；產生器做出來的切割圖層一律是預設的 15%／20 mm/s；文字的字級單位是 px，其他尺寸都是 mm。
- **代表問題**：[31-1](31-laser-parameters-and-presets.md)（面板高度算錯，關鍵欄位掉到折線下）、[31-2](31-laser-parameters-and-presets.md)、[31-3](31-laser-parameters-and-presets.md)、[30-1](30-layer-panel.md)（圖層列看不出切還是雕）、[23-1](23-canvas-interaction.md)、[25-1](25-document-settings.md)、[41-2](41-generators.md)、[33-1](33-text-editing.md)、[81-1](81-missing-features-and-opportunities.md)（四家競品都以「材質」為選擇單位）。
- **建議**：短期先修面板高度、加就地警告與超界標示、換機型加確認；中期把參數預設改成「材質 → 厚度／加工方式」的選擇器，並把加工摘要放上圖層列。
- **主題信心**：75。短期項目 80 以上；材質選擇器是對的方向，但做法需要可用性測試。

### 4. 網頁版的洞

- **現況**：重新整理後作品消失，沒有任何復原提示（主審已重現：畫矩形 → 重新整理 → 消失；`auto-save-helper.ts` 的 `toggleAutoSave` 在網頁版直接 return）；沒有最近檔案分頁，預設落在需要登入的雲端空狀態；「儲存」每按一次就再下載一份「未命名」；語言頁 logo 404；更新日誌停在 2025-01；桌面通知開關被隱藏；601–800px 寬時頂列檔名與「選擇機器」疊印（主審已重現，「開始工作」按鈕同時被擠出畫面）。
- **代表問題**：[43-2](43-file-open-save-import-export.md)、[43-1](43-file-open-save-import-export.md)、[10-3](10-welcome-page.md)、[10-4](10-welcome-page.md)、[71-3](71-visual-design-system.md)、[63-5](63-help-and-support-entry-points.md)、[70-1](70-mobile-and-responsive.md)、[70-2](70-mobile-and-responsive.md)、[62-7](62-alerts-errors-and-feedback.md)。
- **建議**：先補自動儲存（IndexedDB）與重新整理後的復原提示，再補最近檔案；平板斷點至少先不要壞版。手機版（≤600px）本身是一套完整的獨立介面，品質不差，定位建議見 [70](70-mobile-and-responsive.md)。
- **主題信心**：80。

### 5. 文案與在地化的客觀錯誤

- **現況**：「儀表版」（應為儀表板）、「雷試管」、「鋭化」、「IP 位置」、「是否進行要進行」；#821 中文說連線失敗、英文說未知錯誤；Ador 有線教學第 2 步在繁中是空字串；「位移複製」其實是輪廓偏移；「向量化」與「勾勒輪廓」從名稱分不出差別，按下又立即執行、沒有預覽。寫死英文：登入框的 Facebook／Google／or、物件面板的 OPTIONS／ACTIONS／CONVERSIONS／OPTIMIZATIONS、文件設定的 Roller／Chuck、連線測試的 OK／Fail、Beamy 的免責聲明。同一概念多種說法：機器／設備／裝置、工作／任務、工作範圍／工作區域／工作區。antd 在兩個中文字的按鈕中間自動插空白（「確 定」「取 消」）。
- **代表問題**：[61-1](61-terminology-and-copy-audit.md)、[61-2](61-terminology-and-copy-audit.md)、[61-3](61-terminology-and-copy-audit.md)、[62-7](62-alerts-errors-and-feedback.md)、[04-4](04-connection-type-and-guides.md)、[32-1](32-object-panel.md)、[32-2](32-object-panel.md)、[34-1](34-image-editing.md)、[34-5](34-image-editing.md)、[25-2](25-document-settings.md)、[02-4](02-flux-id-login-gate.md)、[45-2](45-advanced-edit-tools.md)。
- **建議**：[61](61-terminology-and-copy-audit.md) 已列出 60 條附 key 與行號，以及 zh-TW／en 標準用詞表，可以直接照表改；`ConfigProvider` 設 `button.autoInsertSpace: false` 一處解掉全站插空白；加一條 lint 擋 JSX 內的字面字串，並以 `en.ts` 為基準檢查其他語言的空字串。
- **主題信心**：93。這是整批裡 CP 值最高的一包。

### 6. 無障礙與視覺系統

- **現況**：全專案 135 個掛 `onClick` 的非語意元素，只有 1 個可鍵盤操作；`aria-label` 全專案 7 次；`eslint-plugin-jsx-a11y` 已安裝但沒啟用。次要文字對比 1.8–2.7:1。「主要按鈕」量到 8 種長相，藍色有 14 種色碼；首次流程、登入框、歡迎頁、編輯器看起來像四個不同產品。
- **代表問題**：[72-1](72-accessibility.md)、[72-3](72-accessibility.md)、[72-4](72-accessibility.md)、[72-2](72-accessibility.md)、[71-1](71-visual-design-system.md)、[71-2](71-visual-design-system.md)、[20-4](20-editor-layout-and-topbar.md)。
- **建議**：先做一個共用的可聚焦按鈕元件替換 `SetupPageLayout` 與頂列／左工具列的 `div`，把四個灰階收斂到對比合格的兩個；啟用 a11y lint 防止新增。design token 收斂是長期工程，分五階段的做法與 token 表在 [71](71-visual-design-system.md)。
- **主題信心**：鍵盤與對比 88；視覺系統收斂 60（使用者感受是累積的，單次改動不一定有感）。

### 7. 創作起點分散

- **現況**：元素、AI、產生器是左側三顆沒有文字的圖示；範例檔要鑽 4–5 層選單；歡迎頁沒有「從範本開始」；元素庫與六個產生器都把成品放在畫布 (0,0)，連續使用會全部疊在左上角；元素搜尋在繁中介面輸入中文直接報「使用了無效的字元」；AI 的「雷射友善」預設關閉，每次換樣式還會被默默重設。
- **代表問題**：[41-4](41-generators.md)、[41-1](41-generators.md)、[40-4](40-elements-library.md)、[40-1](40-elements-library.md)、[40-2](40-elements-library.md)、[42-1](42-ai-generate.md)、[42-2](42-ai-generate.md)、[43-3](43-file-open-save-import-export.md)、[81-4(a)](81-missing-features-and-opportunities.md)。
- **建議**：共用一個「插入到目前視野中央並選取」的 helper；歡迎頁用既有的 31 個範例檔先做一個範本分頁；「雷射友善」預設開啟並保留使用者的選擇。拼圖、鑰匙圈、印章三個新產生器的品質已經很好，問題只在入口與匯入後的最後一步。
- **主題信心**：72。

### 8. 沒有量測

- **現況**：前端只有網頁版載入頁面層級的 Google Analytics，沒有任何自訂事件；首次流程每一步的流失、工作成功率目前都無資料可查。
- **代表問題**：[06-9](06-first-run-flow-overall.md)、[82](82-product-positioning-and-north-star.md)。
- **建議**：北極星建議用「每週成功完成至少一件工作的機器數」，並先在首次流程與開始工作兩條路上埋事件。這不是使用者有感的改動，但沒有它，上面所有「信心」都只能停在推估。

## 建議路線圖

### Now：兩週內可以清掉的高信心修正

成本都是 S，信心 85 以上。

| 類別 | 項目 |
| --- | --- |
| 會做出錯誤成品或卡死 | [45-1](45-advanced-edit-tools.md) 偏移預覽；[05-1](05-machine-ip-connection-test.md) 相機檢查逾時與不阻擋；[02-1](02-flux-id-login-gate.md) 登入頁重新整理空白；[03-1](03-machine-model-selection.md) 「跳過」其實是返回；[62-2](62-alerts-errors-and-feedback.md) Esc 關閉對話框不觸發回呼；[32-3](32-object-panel.md) 路徑編輯面板殘留；[43-5](43-file-open-save-import-export.md) `.js` 執行 |
| 壞掉的畫面 | [71-3](71-visual-design-system.md) logo 404；[50-2](50-device-selection-and-connection-status.md) 選擇器隱藏捲軸；[51-4](51-machine-dashboard.md) 刪除圖示不存在；[11-1](11-welcome-tabs-content.md) FLUX 101 播放器比例；[70-2](70-mobile-and-responsive.md) 頂列疊字；[31-1](31-laser-parameters-and-presets.md) 參數面板高度；[30-9](30-layer-panel.md) 麵包屑不更新圖層 |
| 文案與在地化 | [61-1](61-terminology-and-copy-audit.md)／[61-2](61-terminology-and-copy-audit.md)／[61-3](61-terminology-and-copy-audit.md) 約 40 條；[51-7](51-machine-dashboard.md) 儀表板；[62-7](62-alerts-errors-and-feedback.md) #821；[04-4](04-connection-type-and-guides.md) Ador 缺步驟；[02-4](02-flux-id-login-gate.md)、[32-1](32-object-panel.md)、[25-2](25-document-settings.md)、[21-8](21-main-menu-and-shortcuts.md) 寫死英文；[32-2](32-object-panel.md) 位移複製；[34-1](34-image-editing.md) 向量化與勾勒輪廓改名；[34-5](34-image-editing.md) 銳／鋭；[40-3](40-elements-library.md) `ballon`；[63-2](63-help-and-support-entry-points.md) 聯絡我們連到英文表單；antd 自動插空白 |
| 可讀性與鍵盤 | [72-1](72-accessibility.md) 首次設定按鈕改成真的按鈕；[72-3](72-accessibility.md)／[04-1](04-connection-type-and-guides.md)／[31-11](31-laser-parameters-and-presets.md) 對比不足的灰字 |
| 防呆 | [51-1](51-machine-dashboard.md) 停止加確認；[60-1](60-preferences.md) 重置說清楚後果；[42-1](42-ai-generate.md) 雷射友善預設與保留 |

### Next：一到兩個 sprint 的流程重整

| 項目 | 相關問題 | 信心 | 成本 |
| --- | --- | --- | --- |
| 首次流程重排：先連機器、登入後移、加進度指示、成功後直接進畫布 | [06-2](06-first-run-flow-overall.md)、[06-1](06-first-run-flow-overall.md)、[06-3](06-first-run-flow-overall.md)、[02-2](02-flux-id-login-gate.md)、[10-1](10-welcome-page.md) | 78 | M |
| 首次進編輯器的對話框鏈收斂成一個 | [62-1](62-alerts-errors-and-feedback.md)、[20-2](20-editor-layout-and-topbar.md)、[24-1](24-new-user-tutorial.md)、[70-4](70-mobile-and-responsive.md) | 80 | M |
| 頂列：連線狀態、儀表板入口、「開始工作」做成主按鈕 | [50-1](50-device-selection-and-connection-status.md)、[51-12](51-machine-dashboard.md)、[20-3](20-editor-layout-and-topbar.md) | 80 | M |
| 儀表板不擋編輯器、待命顯示總覽、忙碌提示改寫 | [51-3](51-machine-dashboard.md)、[51-2](51-machine-dashboard.md)、[53-1](53-job-start-flow.md) | 78 | M |
| 超界標示與換機型確認 | [23-1](23-canvas-interaction.md)、[25-1](25-document-settings.md) | 78 | M |
| 插入位置 helper（元素庫與所有產生器共用） | [41-1](41-generators.md)、[40-4](40-elements-library.md) | 82 | M |
| 網頁版自動儲存與復原 | [43-2](43-file-open-save-import-export.md)、[10-4](10-welcome-page.md) | 80 | M–L |
| 預估時間常駐顯示，不與縮放互斥 | [23-2](23-canvas-interaction.md)、[44-2](44-path-preview-and-time-estimate.md)、[44-7](44-path-preview-and-time-estimate.md) | 75 | M |
| 連不上時給下一步：把 `ConnectionIssueGuide` 接到首次流程與機器選擇器 | [05-4](05-machine-ip-connection-test.md)、[63-1](63-help-and-support-entry-points.md) | 78 | S–M |
| 用詞表落地與 lint | [61](61-terminology-and-copy-audit.md)、[45-2](45-advanced-edit-tools.md) | 85 | M |

### Later：需要驗證的策略性投資

| 項目 | 相關問題 | 信心 | 成本 |
| --- | --- | --- | --- |
| 材質選擇器取代參數下拉 | [81-1](81-missing-features-and-opportunities.md)、[31-4](31-laser-parameters-and-presets.md) | 74 | L |
| 重送上一個工作 → 工作歷史 → 佇列 | [81-5](81-missing-features-and-opportunities.md)、[51-13](51-machine-dashboard.md) | 76／62／45 | M／L／L |
| 完成與出錯通知（桌面版預設開啟、網頁版補上） | [81-8(a)](81-missing-features-and-opportunities.md)、[51-11](51-machine-dashboard.md) | 75 | M |
| 歡迎頁的範本起點與首件作品導引 | [81-4(a)](81-missing-features-and-opportunities.md)、[81-3](81-missing-features-and-opportunities.md)、[24](24-new-user-tutorial.md) | 70 | M–L |
| 桌面版自動探索取代手抄 IP | [06-6](06-first-run-flow-overall.md) | 80 | M–L |
| 平板版面 | [70-1](70-mobile-and-responsive.md) | 80（第一階段） | M–L |
| design token 收斂 | [71](71-visual-design-system.md) | 60 | L |
| 事件量測 | [06-9](06-first-run-flow-overall.md)、[82](82-product-positioning-and-north-star.md) | 不適用（使用者無感，但決定後續判斷的品質） | M |

完整的機會清單（17 項，分 Quick wins／Strategic bets／暫不建議做）在 [81](81-missing-features-and-opportunities.md)；定位與 Now／Next／Later 主題在 [82](82-product-positioning-and-north-star.md)。

## 需要內部另行確認的事項

這幾條不是單純的 UX 問題，審查中只確認到程式碼這一層，是否構成風險需要你們判斷。

| 項目 | 程式碼位置 | 說明 |
| --- | --- | --- |
| 拖入 `.js` 會被執行 | `packages/core/src/web/app/actions/beambox/svg-editor.ts`（`importJsScript`） | 看起來是開發用途的匯入腳本功能，但正式版也走同一條路。 |
| 機器序號回報 | `packages/core/src/web/helpers/api/flux-id/activity.ts`（`recordMachines`），由 `beambox-init.ts` 在進編輯器 10 秒後呼叫 | 把探索到的機器序號送到 `/machine/activity/beam-studio`；程式碼上看不到與錯誤回報同意的關聯。是否符合隱私政策未能確認。 |
| 桌面版為嵌入 Beamy 移除 CSP 標頭 | `apps/app/src/node/tabManager.ts:210-219` | 對 `udify.app` 的回應刪除 `Content-Security-Policy`。 |
| 連線失敗後仍可能打開儀表板 | `export-funcs.ts`（`if (!res) return;`） | `deviceMaster.select` 回傳物件，這個檢查恆為通過；reviewer 未能重現實際症狀。 |
| 區網探索到的 IP 自動寫入偏好設定 | 實測累積 9 筆 | 連上一台機器後，`poke-ip-addr` 被寫入區網其他裝置的 IP，沒有機器名稱。 |

## 這次沒驗證到的

- **桌面版（Electron）沒有實測。** 所有畫面結論來自網頁版；桌面版的差異是從 `isWeb()` 分支與選單定義讀程式碼判斷的。原生選單、多分頁、自動儲存復原、最近檔案、Promark 流程都屬於這一類。
- **真機只做唯讀操作。** 工作中／暫停／完成／錯誤狀態的儀表板、開始工作流程第 5 步之後、畫布相機預覽（beamo II 會移動機構）、外框預覽、所有校正與韌體更新，都只有程式碼推論。相關結論集中在 [51](51-machine-dashboard.md)、[53](53-job-start-flow.md)、[54](54-camera-preview.md)。
- **沒有登入 FLUX 帳號。** 雲端檔案、AI 生成結果、點數扣除、登入後的歡迎頁都是程式碼推論。
- **只審繁體中文與 English**，其餘 21 種語言沒看。
- **沒有實體手機、平板與螢幕報讀軟體**；觸控手勢、軟體鍵盤、iOS Safari 未驗證。
- **競品資料來自公開資訊**（2026-12-09 查閱），沒有實際操作；Bambu Suite 部分只取得摘要。
- **沒有內部使用數據**，所以凡是涉及「多少人會用」的信心都壓在 75 以下。
- 成本估計沒有與工程核對。
