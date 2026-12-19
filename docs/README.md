# Beam Studio 文件索引

查功能行為與驗收步驟，先讀 [PRD](prd/) 開頭的狀態和驗收條件。已合併的功能仍可能受設定、機型或韌體限制。例如[材質瀏覽器](prd/material-browser.md)已合併，但[預設開關](../packages/core/src/web/helpers/checkFeature.ts)仍關閉。

## 哪些資料已過期

2026-12-19 依 `feat/v3.0.0` 的程式碼、測試和合併紀錄核對。下列文件保留原始研究或測試結果，查現行行為時請用右欄。

| 舊文件 | 已變更的部分 | 現行依據 |
| --- | --- | --- |
| 2026 年 7 月功能地圖（[中文](feature-map.zh-TW.md)／[英文](feature-map.en.md)） | Web 已有最近檔案和選用的草稿救援。Beamy 已改用內建對話介面。 | [Web 檔案與救援](prd/web-recent-files-and-draft-recovery.md) · [Beamy](prd/beamy-native-chat.md) |
| [UI 入口地圖](ui-entry-map.zh-TW.md) | 舊表未涵蓋多畫布、物件清單及新增的產生器。 | [多畫布](prd/multi-canvas.md) · [物件清單](prd/object-list.md) · [產生器](prd/generator-expansion.md) |
| [2.6.9 測試計畫](testing/test-coverage-plan.md) 與 [7 月測試回顧](tests/Overall-Analysis.md) | 當時缺少的六支 Cypress 測試均已加入，Electron 也已有單元測試。當年的覆蓋率估算不能用來判斷本版是否通過。 | [Cypress CI](testing/cypress-ci.md) · [Web 測試](../apps/web/cypress/e2e/) · [Electron 測試](../apps/app/src/node/) |
| [SVG 瀏覽器評估](analysis/fluxsvg-browser-feasibility.md) 與 [Qt WASM 評估](analysis/swiftray-qt-wasm-feasibility.md) | 支援的 2D SVG 已可在本機前處理，Web 也能在本機預覽路徑。原型的效能數據只適用於當時的版本。 | [前處理引擎](prd/svg-preprocessing-v2.md) · [啟用條件](prd/svg-preprocessing-preference.md) · [套件版本](../packages/core/src/web/helpers/svg-preprocessing/revision.ts) |

## 容易混淆的規格

- **工作佇列**　[工作紀錄與重送](prd/job-history-and-resend.md)使用本機資料。[生產佇列](prd/production-queue.md)使用機器儲存空間，由操作員啟動並標記完成。[Work Manager](prd/work-manager.md) 的雙層佇列和[韌體合約](prd/machine-task-queue-firmware.md)仍是提案。
- **保養提醒**　[第一階段](prd/maintenance-checklist.md)涵蓋清單與保養紀錄。[第二階段](prd/maintenance-checklist-phase-2.md)已加入使用量與工作結束提醒，依運轉時數觸發的保養門檻仍待確認。
- **測試紀錄**　[測試筆記](tests/)保留當時的案例和量測條件。[材質測試固定參數](tests/bugs/generateSvgInfo-靜態參數落入數字索引鍵.md)已修正。[貼上後轉路徑偏移](tests/bugs/複製貼上後轉路徑結果偏窄且右移.md)經同字串對照後排除。

[技術分析](analysis/)中的量測請連同引擎版本、輸入檔與測試環境閱讀。[待辦提案](backlog/)記錄暫緩項目及相依條件。
