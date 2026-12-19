# Note of generateSvgInfo.spec.ts

## 對應測試表項目
材質測試工具，對應列：
- 「材質測試工具／選擇不同參數於欄、列，確認是否可以匯出、匯出內容是否正確」
- Agent Status 欄：「可自動化（Tier A）：Cypress 驗證欄列參數與匯出內容；另以 Jest 測 generateSvgInfo.ts（純邏輯，目前無測試）」
- 對應 spec：`top-bar/material-test-generator.spec.ts` 加上 Jest `MaterialTestGeneratorPanel/generateSvgInfo.spec.ts`（已完成、通過）

本 spec 專責「欄／列參數展開成方格內容」的純邏輯，是測試表「匯出內容是否正確」的資料來源。

## 測試了什麼
- 產生 colCount × rowCount 個項目（3×4 產生 12 格）。
- 欄軸（strength）與列軸（speed）的數列遞進正確，含向上取整（強度 15／58／100；速度 20／115／210／305／400）。
- 固定參數依 `withStaticParams` 決定。啟用時從 `r.repeat` 讀取預設值，預設關閉時每格省略該欄位。
- name 依 namingMap 編碼欄／列值（strength 對應 P、speed 對應 S，例如 `P15-S20`）。
- 軸的指派依 `selected` 欄位而非參數名：把 speed 設為 selected 0、strength 設為 selected 1，名稱與數值即隨之對調（`S20-P15` 等）。
- 邊界值恰為各軸的最小值與最大值。
- 單格軸（count=1）塌縮為最小值，不發生除以零（`i/(length-1)` 的退化保護）。
- fillInterval 四捨五入到小數第 4 位，同時整數參數仍走向上取整（0.01／0.505／1），其餘固定參數保留預設值。
- 英吋速度轉成 mm/s 時保留小數，避免整數進位改變區間端點。

## 設計理由
- 這是材質測試最容易出錯的純數學：線性內插加取整加命名。手算出每個級距再逐一以 `toEqual` 比對，任何把 `length-1` 寫成 `length`、把 `ceil` 改成 `floor`、或把 min/max 相減方向弄反的變異都會失敗，已通過刻意變異驗證。
- 「依 selected 而非參數名決定軸」的對調案例很關鍵：它證明使用者在 UI 把任一參數拖到欄或列都能正確運作，直接對應測試表「選擇不同參數於欄、列」。
- count=1 的除零保護案例，防止使用者只設一欄一列時整個匯出崩潰。
- fillInterval 四位四捨五入與其他參數向上取整的分支對照，鎖住兩種取整規則不被混用。

## 充分性分析
- 2026-12-19 重新執行 10 項單元測試，皆通過。原有的 8 項測試覆蓋率僅適用於當時版本。
- 刻意未涵蓋：實際 SVG 元素的產生、圖層與匯出檔案內容，那是 Cypress `top-bar/material-test-generator.spec.ts` 的責任；本 spec 只驗證餵給繪圖的資料表。
- 刻意未涵蓋：TableSetting 各機型的參數集組成，由 `TableSetting.spec.ts` 覆蓋。

## 固定參數的後續修正
[數字索引鍵問題](../../bugs/generateSvgInfo-靜態參數落入數字索引鍵.md)已修正。測試涵蓋具名欄位與沿用圖層預設值兩條路徑。

## 待確認問題（Open Questions）
- 測試表只說「選擇不同參數於欄、列」，未指明哪些參數組合最關鍵（例如 Promark 的 frequency × pulseWidth 是否為高風險組合）。目前案例以 strength × speed 為主，是否需針對特定高風險機型組合補值域案例？
