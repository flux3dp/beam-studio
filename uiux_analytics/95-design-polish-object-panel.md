# 95 設計精修：物件面板與影像編輯視窗

2026-12-11 的設計精修。由 Codex（gpt-6.2-astra，xhigh）擔任資深 UI 設計師，依每個畫面的實際截圖與量測逐項審視外觀、間距、對齊、字級與色彩；另一位設計師（Opus）獨立複審後，由原設計師定稿成工程規格；最後由 Codex 改任資深前端工程師實作。跨區共用的樣式（全站主題、焦點色、共用元件）集中在最後一輪由同一位工程師處理。

## 摘要

- 共 55 項：決定實作 53 項、保留為產品提案 2 項、撤回 0 項。
- 實作結果：完成 51 項、部分完成 2 項、未實作 0 項。
- 優先度：P0 1 項、P1 32 項、P2 22 項。
- Commit：a425edb7b, fec7e0251, 953f5a25b, 4911ca76f, dd622120a

## 重新設計

### 95-9 重排尺寸欄，留出數值和單位的獨立空間

- 決定：實作；實作：完成
- 作法：兩組各 104–132px，群間 8px、鎖前 4px、鎖 24px；每組保留 16px 標籤與固定 88px 值欄，靠右、單位前 4px。正常 260px 時鎖跨前兩列；可用面寬 <260px 時鎖與翻轉共用第三列，3D 另依軸列規格。
- 驗收：260／520／243px 實量欄寬始終 88px、外高 96px；同單位小數點齊、Tab 依欄位順序。Fit Text 隱藏鎖時其餘控制座標不變。
- 定稿說明：採二審的欄群上限、鎖與第三列對齊；依最新 88px 規格收回標籤後 4px，在傳統捲軸模式保留數字可用寬度。 對照 36-dimension-editing-1440-zh.png。
- 工程師紀錄：Rebuilt the three-row 2D grid with 88px value fields. Below 260px of content width the lock moves beside the flips. STL single and multiple selection use the same axis grid. Updated DimensionPanel.spec.tsx.snap snapshots: test DimensionPanel no elements 1, test DimensionPanel shoud render correctly on desktop 1, test DimensionPanel shoud render correctly on mobile 1, test DimensionPanel unsupported element 1. Updated FlipButtons.spec.tsx.snap snapshots: test FlipButtons should render correctly when not in mobile 1.

### 95-36 預覽撐高視窗，底部按鈕整排出界

- 決定：實作；實作：完成
- 作法：裁剪採固定高度、可變寬 Modal：桌面 H=min(900px,100dvh − 32px)，寬 clamp(520px,round((H − 248px) × 影像比)+48px,min(1200px,100vw − 32px))；≤600px 為 (100vw − 16px) × (100dvh − 16px)。標題／頁尾固定，預覽專屬可量測 host，正文連 120px 預覽都容不下才捲。
- 驗收：1440×900、3:2 框 978×868px，中文單行 host 高 620px；375×812 框 359×796px。縮至 1280×640、橫置或載入 10:1／1:10 圖片，兩個頁尾鍵始終完整。
- 定稿說明：接受解除 640px 上限與明確高度；預覽槽及真實影像尺寸分開驗收，resize 不另增裁剪歷程。 對照 52-image-crop-1440-zh.png。
- 工程師紀錄：Rebuilt the crop dialog around measured preview space, fixed header and footer, and a scrollable body. Its cropper restores the unrounded selection after resizing. Added a regression for committing a staged 4:3 selection after resize. Updated CropPanel.spec.tsx.snap snapshots: test CropPanel cropper apply and complete 1, test CropPanel should render correctly 1, test CropPanel should render correctly in mobile 1, test CropPanel should render correctly when image is full color 1.


## 問題一覽

| ID | 介面 | 問題 | 優先 | 類型 | 決定 | 實作 |
| --- | --- | --- | --- | --- | --- | --- |
| 95-1 | 空面板／提示 | 空狀態讓「作。」單獨落行 | P2 | 字級 | 實作 | 完成 |
| 95-2 | 圖層列／文字起點 | 圖層與下方區段共用左緣 | P2 | 對齊 | 實作 | 完成 |
| 95-3 | 對齊／均分、群組／布林 | 左右工具群的中心距不等 | P1 | 對齊 | 實作 | 完成 |
| 95-4 | 工具列／群組、對齊、翻轉 | 讓圖示盒中心落在按鈕中心 | P2 | 圖示 | 實作 | 完成 |
| 95-5 | 工具列／兩列分隔 | 消除兩列之間累加的 1 px | P2 | 間距 | 實作 | 完成 |
| 95-6 | 工具列與動作／鍵盤焦點 | 淺藍外框在白底辨識度不足 | P1 | 狀態 | 實作 | 完成 |
| 95-7 | 工具列與動作／提示氣泡 | 提示氣泡遮住圖層和段標 | P2 | 層級 | 實作 | 完成 |
| 95-8 | 桌面／德文分頁 | 德文分頁標題混入英文 | P2 | 一致性 | 實作 | 完成 |
| 95-9 | 尺寸面板／座標、寬高、旋轉與鎖 | 重排尺寸欄，留出數值和單位的獨立空間 | P1 | 重新設計 | 實作 | 完成 |
| 95-10 | 尺寸與單位／垂直對齊 | 數值與後綴相差一個像素 | P2 | 對齊 | 實作 | 完成 |
| 95-11 | 尺寸／穩定顯示精度 | 同一欄的尾零隨更新途徑變化 | P1 | 字級 | 實作 | 完成 |
| 95-12 | 尺寸、選項／數字欄輪廓與懸停 | 底線難辨且滑過看不出正在指哪一欄 | P1 | 狀態 | 實作 | 部分完成 |
| 95-13 | 桌面／比例鎖的按下狀態 | 鎖定與解鎖只差鎖環缺口 | P1 | 狀態 | 實作 | 完成 |
| 95-14 | 共用選項／數值欄 | 統一相鄰小型輸入欄的高度 | P2 | 尺寸 | 實作 | 完成 |
| 95-15 | 選項／標題下距 | 選項標題與第一個控制項距離過大 | P2 | 間距 | 實作 | 完成 |
| 95-16 | 圓角、邊數、行距／圖示導軌 | 移除圖示盒的負邊距 | P2 | 對齊 | 實作 | 完成 |
| 95-17 | 文字／字級、樣式與工具列 | 共列的文字控制項中心不齊 | P1 | 對齊 | 實作 | 完成 |
| 95-18 | 文字／收合的字型預覽 | 字型樣張超過選單面高度 | P1 | 字級 | 實作 | 完成 |
| 95-19 | 文字／字型選單展開 | 展開時首筆只露出下半部 | P1 | 尺寸 | 實作 | 完成 |
| 95-20 | 文字與形狀／填充及直書 | 開啟的圖示只靠顏色表示 | P1 | 狀態 | 實作 | 完成 |
| 95-21 | 圖片選項／關閉的開關 | 關閉但可操作的軌道太像停用 | P1 | 狀態 | 實作 | 部分完成 |
| 95-22 | 圖片選項／臨界值滑桿 | 滑塊與尚未填滿的軌道對比過低 | P1 | 色彩 | 實作 | 完成 |
| 95-23 | 動作網格／文字與圖示 | 德文動作幾乎貼到按鈕邊框 | P1 | 間距 | 實作 | 完成 |
| 95-24 | 動作網格／按鈕高度與投影 | 密集工具鍵的底邊重影 | P2 | 層級 | 實作 | 完成 |
| 95-25 | 動作網格／圖示容器 | 取消行內基線造成的光學上浮 | P2 | 圖示 | 實作 | 完成 |
| 95-26 | 動作／自動對位與橋接 | 修正兩枚共用圖示的右上偏心 | P1 | 圖示 | 實作 | 完成 |
| 95-27 | 動作網格／懸停文字 | 懸停將原本清楚的文字沖淡 | P1 | 色彩 | 實作 | 完成 |
| 95-28 | 建立陣列／矩形、環形切換 | 兩個模式需要更清楚的選取指示 | P1 | 狀態 | 實作 | 完成 |
| 95-29 | 環形陣列／座標與角度 | 相鄰數值欄的單位分隔線不同軸 | P2 | 對齊 | 實作 | 完成 |
| 95-30 | 環形陣列／指定中心 | 指定中心的文字按鈕太靠近下一組 | P2 | 間距 | 實作 | 完成 |
| 95-31 | 環形陣列／尺寸與越界訊息 | 正常讀數和越界警示同時整行變紅 | P1 | 層級 | 實作 | 完成 |
| 95-32 | 陣列與偏移／主要按鈕 | 白色小字配預設主藍未達文字對比 | P1 | 色彩 | 實作 | 完成 |
| 95-33 | 輪廓偏移／欄位組 | 偏移距離前的分隔造成過大的斷點 | P2 | 間距 | 實作 | 完成 |
| 95-34 | 智慧排版／間距後綴 | 毫米貼住輸入框右邊 | P1 | 對齊 | 實作 | 完成 |
| 95-35 | 陣列與偏移／輸入中 | 釐清暫存輸入與預覽所用數值 | P1 | 狀態 | 保留為提案 | — |
| 95-36 | 圖片裁剪／預覽區與頁尾 | 預覽撐高視窗，底部按鈕整排出界 | P0 | 重新設計 | 實作 | 完成 |
| 95-37 | 裁剪／選框與拖曳點 | 裁剪把手的邊界隨底圖改色 | P2 | 圖示 | 實作 | 完成 |
| 95-38 | 曲線／操作說明 | 曲線下方細字對比不足 | P1 | 色彩 | 實作 | 完成 |
| 95-39 | 曲線與旋轉軸／按住看原圖 | 同一暫時檢視使用不同按鈕輪廓 | P2 | 一致性 | 實作 | 完成 |
| 95-40 | 旋轉軸變形／A、B 參考邊 | 淺色端點在亮部消失 | P1 | 圖示 | 實作 | 完成 |
| 95-41 | 編輯圖片與印章製作／透明底 | 透明棋盤比原圖更搶眼 | P1 | 層級 | 實作 | 完成 |
| 95-42 | 全視窗工具／返回按鈕 | 返回文字比小字最低對比更淡 | P1 | 色彩 | 實作 | 完成 |
| 95-43 | 編輯工具／說明連結 | 細藍字對白底不夠清楚 | P1 | 色彩 | 實作 | 完成 |
| 95-44 | 手機／比例鎖點擊區 | 比例鎖縮成 14 px 寬的細縫 | P1 | 尺寸 | 實作 | 完成 |
| 95-45 | 手機／標籤與上方工具 | 手機工具標籤在淺底對比不足 | P1 | 色彩 | 實作 | 完成 |
| 95-46 | 手機／分組間距 | 點擊區可放寬，從項目間隙取回空間 | P2 | 間距 | 實作 | 完成 |
| 95-47 | 手機／捲動提示 | 工具帶延伸到螢幕外卻沒有邊緣提示 | P1 | 狀態 | 實作 | 完成 |
| 95-48 | 手機／兩個轉換工具 | 兩項轉換都顯示「勾勒輪廓」 | P1 | 一致性 | 保留為提案 | — |
| 95-R1 | 動作網格（圖片）／圖示家族 | 動作圖示混用實心與線框 | P2 | 圖示 | 實作 | 完成 |
| 95-R2 | 手機工具帶／啟用項目 | 手機啟用色用焦點藍且小字對比不足 | P1 | 色彩 | 實作 | 完成 |
| 95-R3 | 右側面板／捲動容器 | 面板常駐捲軸會吃掉 Windows 的內容寬 | P2 | 尺寸 | 實作 | 完成 |
| 95-R4 | 選項／圓角與邊數欄 | 選項數值欄寬與圖層參數欄不一致 | P2 | 一致性 | 實作 | 完成 |
| 95-R5 | 尺寸、選項／數值與單位的排列 | 數字靠左、單位釘右，與圖層參數列相反 | P1 | 一致性 | 實作 | 完成 |
| 95-R6 | 圖片選項／說明問號鍵 | 說明鍵焦點環 1px 且用舊藍 | P2 | 狀態 | 實作 | 完成 |
| 95-R7 | 裁剪、曲線、銳化／視窗尺寸計算 | 圖片對話框尺寸只在開啟時算一次 | P1 | 尺寸 | 實作 | 完成 |

## 沒有完成的項目

| ID | 問題 | 狀態 | 原因 |
| --- | --- | --- | --- |
| 95-12 | 底線難辨且滑過看不出正在指哪一欄 | 部分完成 | Editable, read-only and disabled underline states are defined by the shared UnitInput stylesheet. global pass: packages/core/src/web/app/widgets/UnitInput.module.scss；【2026-12-11 依產品負責人意見重做】底線靜止時 #cccccc、滑鼠移入 #8c8c8c（設計規格為 #8c8c8c／#6b6b6b），編輯時 2px 焦點色不變。　原紀錄：Moved the editable underline to the UnitInput wrapper, spanning the suffix. It switches between 1px and 2px without changing box height; disabled and readonly inputs are excluded. Removed the duplicate layer-input underline. Forced-colors mode uses CanvasText and Highlight for the underline. |
| 95-21 | 關閉但可操作的軌道太像停用 | 部分完成 | The off and hover colors for switches belong to the app-wide Ant Design theme. global pass: packages/core/src/web/app/router.tsx；【2026-12-11 依產品負責人意見重做】關閉的開關改為 #bfbfbf、滑過 #8c8c8c（設計規格為 #8c8c8c／#6b6b6b）；在 manifest.ts 的 switch-off、switch-off-hover。　原紀錄：Set the off/on switch tracks, handle and hover states at component scope. Replaced the layer panel and advanced modal's local switch colours. Added the stronger inner edge where the off switch sits on exposed gray. The feature controls inherit the shared switch states. |

## 保留為提案或撤回的項目

| ID | 問題 | 決定 | 說明 |
| --- | --- | --- | --- |
| 95-35 | 釐清暫存輸入與預覽所用數值 | 保留為提案 | 草稿即時驗證改變提交行為，須產品負責人決定。 對照 41-array-rect-empty-field-crop-1440-zh.png。 |
| 95-48 | 兩項轉換都顯示「勾勒輪廓」 | 保留為提案 | 名稱會改變工具的對外意義，交產品及在地化負責人確認。 對照 85a-rect-375-zh.png。 |

## 各項作法與驗收

### 空面板／提示

**95-1 空狀態讓「作。」單獨落行**（P2，完成）

- 作法：.empty-hint 加 text-wrap:balance；維持 244 px 可用寬與 12/16 px，在 260 px 面板驗收兩行均衡，寬面板容許一行。
- 驗收：260 px、繁中時兩行均含兩個以上漢字；加寬至可容納整句時為一行。

### 圖層列／文字起點

**95-2 圖層與下方區段共用左緣**（P2，完成）

- 作法：圖層情境列 padding:8px 12px → 0 8px，採 min-height:24px、12/16px、單行色票與文字置中，以 inset 1px 畫底線。多圖層 Select 面高 24px；名稱保留 min-width:120px 的換行規則。
- 驗收：單圖層列與短名稱 Select 列外高皆 24px；起點與動作標題同 x，色票與名稱相距 4px。德文長名容許列高自然增加。

### 對齊／均分、群組／布林

**95-3 左右工具群的中心距不等**（P1，完成）

- 作法：兩個 .half 各占 50%，改 repeat(4,24px)、gap:4px、justify-content:center、padding:0；移除 .left 的透明／實色實體框，.sep 以 inset -1px 0 #e0e0e0 繪分隔。
- 驗收：260px 內寬時兩群相對起點 11、141px，鍵中心 x=23/51/79/107、153/181/209/237；520px 時每群仍為 28px 節距。

### 工具列／群組、對齊、翻轉

**95-4 讓圖示盒中心落在按鈕中心**（P2，完成）

- 作法：在右面板 iconButtonTheme 的按鈕共用樣式將 .ant-btn-icon 設為 24×24px、display:grid、place-items:center、line-height:0；直屬 SVG 改 block，STL 18px 工具保留其圖形尺寸。
- 驗收：2× 截圖核對對齊、分布、群組、布林的墨跡中心與鍵中心差 ≤0.25 CSS px。對齊主圖形長邊 16px，翻轉 15px。

### 工具列／兩列分隔

**95-5 消除兩列之間累加的 1 px**（P2，完成）

- 作法：.row 的 height:41px → 40px；border-bottom 改 inset 0 -1px #e0e0e0，24 px 鍵上下各 8 px。左半直分隔由半欄繪製，避免覆蓋橫線。
- 驗收：上下兩列合高 80px，按鈕相對各列 y=8–32px；橫線／左半分隔各只取 1px。

### 工具列與動作／鍵盤焦點

**95-6 淺藍外框在白底辨識度不足**（P1，完成）

- 作法：由 $focus-edge-color 產生共用 --focus-edge-color（#0074bf）；fieldFocusColor、全域環與局部底線皆讀該變數。啟用的 Ant Button :focus-visible 為 2px solid，密排 offset 1px、其他 2px；forced-colors 使用 Highlight。
- 驗收：Web 與 Electron 鍵盤逐一移過圖示、動作與模態框按鈕。量環 2px、密排外距 1px，其餘 2px；白底對比 4.94:1，#f8f8f8 上 4.65:1。

### 工具列與動作／提示氣泡

**95-7 提示氣泡遮住圖層和段標**（P2，完成）

- 作法：HintTooltip 增加面板停靠方位。右側向左、左側向右，靠面板外緣 8px、氣泡中心對按鍵中心；浮動時在按鍵上方留 8px。保留 autoAdjustOverflow，貼面板邊的氣泡隱藏偏移箭頭。
- 驗收：於左右停靠、拖寬及浮動位置逐鍵 hover、Tab、Esc；堆疊面板與元素抽屜共存時測可用畫布邊界，氣泡完整可讀，關閉後原選取與尺寸值一致。

### 桌面／德文分頁

**95-8 德文分頁標題混入英文**（P2，完成）

- 作法：德語 tab_objects「Objects」→「Objekte」；沿用原字重與分頁內距。
- 驗收：德文並列 Ebenen／Objekte，260px 內兩個標籤與圖示皆完整，切換後內容正確。

### 尺寸面板／座標、寬高、旋轉與鎖

**95-9 重排尺寸欄，留出數值和單位的獨立空間**（P1，完成）

- 作法：兩組各 104–132px，群間 8px、鎖前 4px、鎖 24px；每組保留 16px 標籤與固定 88px 值欄，靠右、單位前 4px。正常 260px 時鎖跨前兩列；可用面寬 <260px 時鎖與翻轉共用第三列，3D 另依軸列規格。
- 驗收：260／520／243px 實量欄寬始終 88px、外高 96px；同單位小數點齊、Tab 依欄位順序。Fit Text 隱藏鎖時其餘控制座標不變。

### 尺寸與單位／垂直對齊

**95-10 數值與後綴相差一個像素**（P2，完成）

- 作法：只有 .input.underline 的後綴改為 position:static、flex:none、white-space:nowrap，外盒 inline-flex、align-items:center、gap:4px；input 與後綴都用 20px 行盒，邊線繪於盒內。
- 驗收：逐一量 X、W、圓角、圖層功率與預覽高度；有後綴時兩個行盒 cy 差 ≤0.25px。邊框欄與 addonAfter 的盒高、後綴位置和改前一致。

### 尺寸／穩定顯示精度

**95-11 同一欄的尾零隨更新途徑變化**（P1，完成）

- 作法：尺寸值增加僅此用途的顯示格式選項，初選、事件更新及提交後共用 formatter：mm／deg 2 位，in 4 位，字形 tabular-nums。userTyping 時保留原字串、算式及游標。
- 驗收：初選 24mm、反轉、復原後皆顯示 24.00；切英吋顯示四位。輸入負號或算式再提交，確認混合值、儲存精度、單次 undo 都與原行為一致。

### 尺寸、選項／數字欄輪廓與懸停

**95-12 底線難辨且滑過看不出正在指哪一欄**（P1，部分完成）

- 作法：可編輯 .underline 底線 1px #b3b3b3，hover 1px #6b6b6b，focus-within 2px var(--focus-edge-color) 優先；唯讀與停用排除 hover，forced-colors 用 Highlight。
- 驗收：三類欄位常態線對 #f8f8f8 為 1.97:1，hover 為 5.02:1，焦點為 4.65:1；Focus+hover 仍為 2px、欄高與相鄰元素不移動。
- 工程師紀錄：Editable, read-only and disabled underline states are defined by the shared UnitInput stylesheet. global pass: packages/core/src/web/app/widgets/UnitInput.module.scss；【2026-12-11 依產品負責人意見重做】底線靜止時 #cccccc、滑鼠移入 #8c8c8c（設計規格為 #8c8c8c／#6b6b6b），編輯時 2px 焦點色不變。　原紀錄：Moved the editable underline to the UnitInput wrapper, spanning the suffix. It switches between 1px and 2px without changing box height; disabled and readonly inputs are excluded. Removed the duplicate layer-input underline. Forced-colors mode uses CanvasText and Highlight for the underline.

### 桌面／比例鎖的按下狀態

**95-13 鎖定與解鎖只差鎖環缺口**（P1，完成）

- 作法：將 isLocked 同步至 aria-pressed；[aria-pressed=true] 加 #f0f7ff 底與 1px inset #1677ff，鎖形 #0958d9；false 維持透明底 #494949。兩態皆保有獨立焦點環。
- 驗收：對比開鎖／鎖定／鎖定且焦點三態，兩次點按後 aria-pressed 與鎖環一致；鎖定內框與外環均各自可見。

### 共用選項／數值欄

**95-14 統一相鄰小型輸入欄的高度**（P2，完成）

- 作法：緊湊數值盒 20／22／25 → 24px border-box，12/20px、padding-block:2px，每欄只計一次內距；桌面臨界值作為參數值欄亦為 88px。
- 驗收：矩形、文字、邊數、臨界值與尺寸欄對照 DOMRect，均高 24px，字級 12px；100% 與 125% 縮放不裁字。

### 選項／標題下距

**95-15 選項標題與第一個控制項距離過大**（P2，完成）

- 作法：只在 OptionsPanel .title 覆寫 margin-bottom:12px → 8px；維持 12/16px、600、#6b6b6b，保留空段既有 :only-child 處理。
- 驗收：選項標題行盒底至下一控制區起點為 8px，和動作標題相同；只有標題時保留空段既有處理。

### 圓角、邊數、行距／圖示導軌

**95-16 移除圖示盒的負邊距**（P2，完成）

- 作法：icon-input 的標籤盒改 24×24、margin-left:0、display:grid、place-items:center，盒與欄 gap:4px；圖示 SVG 獨立定尺寸以保留 15–16px ink。260px 側欄時首個值欄在內容起點後 28px（原截圖 x=1216）。
- 驗收：260px 面板內首圖示盒起點相對 x=8，第一值欄 x=36；在原截圖座標為 x=1216。圖示置中、主墨跡長邊 15–16px。

### 文字／字級、樣式與工具列

**95-17 共列的文字控制項中心不齊**（P1，完成）

- 作法：.row 的 align-items:flex-end → center，FontSizeBlock margin-bottom:1px → 0；Select 的 padding-block:5px 1px → 0，列高至少 28px，24px 面與同行按鈕共中心。
- 驗收：量字級／樣式及間距／直書／填充所在兩列；同行可見控制 cy 最大差 ≤0.5px，長名稱不推低按鈕。

### 文字／收合的字型預覽

**95-18 字型樣張超過選單面高度**（P1，完成）

- 作法：只在 .font-family 收合值下覆寫 .option 高 20px、img 的 min-height:16px → 0、max-height:18px → 14px、object-fit:contain；清單內保留較大樣張與文字備援。
- 驗收：收合 Select 為 24px，樣張高 ≤14px 且上下各 ≥3px；無圖備援字可見；展開選單內仍顯示較大樣張。

### 文字／字型選單展開

**95-19 展開時首筆只露出下半部**（P1，完成）

- 作法：選單一般列與「最近使用」標題採 32px border-box、padding:2px 8px，樣張內容 28px；listHeight={256}。normal 空標題占高 0，分隔線畫在下一實際列內；沿用 popupMatchSelectWidth={false} 與元件內建定位。
- 驗收：長清單在足夠視口且停穩時，256px 容納 8 個完整 32px 列。以首／中／末項、有無歷史及搜尋重開測試，選取項與 Google Fonts 完整可見，手動捲動可停任一位置。

### 文字與形狀／填充及直書

**95-20 開啟的圖示只靠顏色表示**（P1，完成）

- 作法：.filled 與 .vertical-text.active 共用 1px inset #1677ff、#f0f7ff 底及 #0958d9 圖示；mixed 保留半填圖形並用 1px dashed #6b6b6b 內框。焦點環另畫於外。
- 驗收：開、關、部分填充並排；enabled 為實線 1px，mixed 為虛線 1px 並保留半填圖，移入鍵盤焦點時外環可同時辨識。

### 圖片選項／關閉的開關

**95-21 關閉但可操作的軌道太像停用**（P1，部分完成）

- 作法：根 ConfigProvider.components.Switch 設 colorTextQuaternary:#8c8c8c、colorTextTertiary:#6b6b6b 用於 off／hover；保留白色滑鈕、on #1677ff 與 Ant 停用透明度。
- 驗收：圖像漸層、深度、圖層及偏好設定 Switch：off 在 #f8f8f8 上 ≥3.17:1；開啟滑鈕在另一側，disabled hover 不變。
- 工程師紀錄：The off and hover colors for switches belong to the app-wide Ant Design theme. global pass: packages/core/src/web/app/router.tsx；【2026-12-11 依產品負責人意見重做】關閉的開關改為 #bfbfbf、滑過 #8c8c8c（設計規格為 #8c8c8c／#6b6b6b）；在 manifest.ts 的 switch-off、switch-off-hover。　原紀錄：Set the off/on switch tracks, handle and hover states at component scope. Replaced the layer panel and advanced modal's local switch colours. Added the stronger inner edge where the off switch sits on exposed gray. The feature controls inherit the shared switch states.

### 圖片選項／臨界值滑桿

**95-22 滑塊與尚未填滿的軌道對比過低**（P1，完成）

- 作法：臨界值 Slider 的 railBg／railHoverBg=#e0e0df，trackBg／trackHoverBg=#494949；白芯把手保留 #cecece 內緣，另以 1px #494949 外緣界定，hover／active 外框 #494949。
- 驗收：1／128／255 逐一量填軌與底軌對比 6.82:1；把手在無填軌的一側仍有獨立 ≥3:1 的暗色邊，Tab 焦點環可見。

### 動作網格／文字與圖示

**95-23 德文動作幾乎貼到按鈕邊框**（P1，完成）

- 作法：兩欄等寬、gutter 8px；半寬容器用 flex stretch 讓同列鍵等高。.btn padding-inline:0 → 8px、height:auto、min-height:32px；label 可換行、overflow-wrap:anywhere、12/16px，圖示固定 24px。
- 驗收：繁中短名一行；118px 寬的 Farbe umkehren、Bild bearbeiten 完整，左右內距各 ≥8px，兩列文字時同行鍵頂底對齊。

### 動作網格／按鈕高度與投影

**95-24 密集工具鍵的底邊重影**（P2，完成）

- 作法：textButtonTheme 設 controlHeight:30 → 32、defaultShadow:none，保留 1px #d9d9d9 邊框與 6px 圓角；長文的最小高度跟隨 32px，按下另用色彩回饋。
- 驗收：矩形、圖片、STL 及節點編輯中短文字動作鍵高 32、radius 6；computed box-shadow 為 none，單層 1px 框仍可見。

### 動作網格／圖示容器

**95-25 取消行內基線造成的光學上浮**（P2，完成）

- 作法：.btn 的 .ant-btn-icon 改 flex:0 0 24px、height:24px、display:grid、place-items:center、line-height:0，SVG block；標籤用 12/16px 並維持 gap:4px。偏移星形的墨跡中心容差 ±0.5px。
- 驗收：偏移星形 ink 中心與鍵 cy 差 ≤0.5px，其他已校正 SVG 同基準；24px 圖示槽和 12/16px 文字相隔 4px。

### 動作／自動對位與橋接

**95-26 修正兩枚共用圖示的右上偏心**（P1，完成）

- 作法：兩枚 SVG 保持既有 24×24 viewBox，整組 path 平移 (−1,+1) 素材單位；新 ink 中心 (12,12)，對位包圍盒約 (2.55,2.50)–(21.45,21.50)，橋接 (2,2)–(22,22)。保留線條粗細與內孔。
- 驗收：在桌面 24px 與手機 32px SVG 讀取合成變換後的 ink，兩者相對 viewBox 中心誤差各 ≤0.25 SVG 單位。

### 動作網格／懸停文字

**95-27 懸停將原本清楚的文字沖淡**（P1，完成）

- 作法：根 components.Button 設 defaultHoverColor／defaultHoverBorderColor=#0958d9、defaultHoverBg=#f0f7ff、defaultActiveColor／defaultActiveBorderColor=#003eb3、defaultActiveBg=#e6f4ff。textButtonTheme 繼承整組狀態色，只管理密度。
- 驗收：物件動作、設定及一般 Modal 次鈕取樣 hover／active 的字與框；各處底色符合兩個指定色，disabled 無懸停色，鍵盤環獨立。

### 建立陣列／矩形、環形切換

**95-28 兩個模式需要更清楚的選取指示**（P1，完成）

- 作法：根 components.Segmented 定 itemSelectedBg:#fff、itemSelectedColor:#0958d9、itemColor:#595959、itemHoverColor:#0958d9、itemHoverBg:#e6f4ff、itemActiveBg:#e6f4ff；共用 selected 用 600 與 inset 0 -2px #1677ff，未選 400、focus 取 app token。陣列保留全寬二等分、外高至少 32px、片高至少 28px。
- 驗收：陣列兩模式、旋轉軸 104×32、文件設定與 QR 選項皆見深藍字／2px 底線；長字可換行且等高。鍵盤、停用及切模式時原值與矩形預設如常。

### 環形陣列／座標與角度

**95-29 相鄰數值欄的單位分隔線不同軸**（P2，完成）

- 作法：僅對有 addon 的欄設 grid-template-columns:minmax(0,1fr) 40px、gap:0；mm、in、° 均置中，120px 外框內分隔線固定於距末端 40px；數量欄維持滿寬。
- 驗收：在矩形及環形模式截取有單位的 120px 欄位，mm／in／° 分隔線到外框末端均為 40±0.5px；純數量欄沒有空白後綴格。

### 環形陣列／指定中心

**95-30 指定中心的文字按鈕太靠近下一組**（P2，完成）

- 作法：移除負 margin，中心 Y 的容器底距設 4px；.pick margin:0 0 12px，保留右對齊、min-height:24px。長字允許斷行、靠右，選點中保留底線及既有說明。
- 驗收：量中心 Y 底至指定中心鍵頂 4px，鍵底至下一欄 12px；德文及點選中說明換行後不壓角度欄。

### 環形陣列／尺寸與越界訊息

**95-31 正常讀數和越界警示同時整行變紅**（P1，完成）

- 作法：總尺寸維持 #333333/600 與 tabular-nums；訊息與數值 gap:4px，既有越界及欄位錯誤文字 #ff4d4f → Ant red-7 #cf1322（5.57:1），用 14/20px。越界與阻擋的判定、按鈕可用性沿用現行邏輯。
- 驗收：有效、越界、數量超限逐一比對。總尺寸持續為深色，訊息距 4px 且用 #cf1322；阻擋規則與警示朗讀各依原判定。

### 陣列與偏移／主要按鈕

**95-32 白色小字配預設主藍未達文字對比**（P1，完成）

- 作法：根 theme.components.Button 覆寫 colorPrimary:#0958d9、colorPrimaryHover:#003eb3、colorPrimaryActive:#002c8c。標準 primary 文字 #fff；停用使用 Ant disabled token。
- 驗收：裁剪確定、陣列建立、一般設定和機器對話框的啟用主鍵取樣三色，常態白字 6.16:1；畫布選取 #1677ff、可用的 Go 為 #f6c026 系。

### 輪廓偏移／欄位組

**95-33 偏移距離前的分隔造成過大的斷點**（P2，完成）

- 作法：只在 .divider 前一欄移除 margin-bottom，.divider margin-block:8px、height:1px，使此處為 17px；其他列距 8px，選單與輸入維持 120×32。
- 驗收：偏移第二個選單與距離欄之間為 8+1+8=17px，其餘欄距 8px；120×32px 選單及值欄共右緣。

### 智慧排版／間距後綴

**95-34 毫米貼住輸入框右邊**（P1，完成）

- 作法：此處改用 UnitInput 的 addonAfter 取代 unit，120px 寬內靠右留 40px 單位格、與數值同高 32px；單位居中、#6b6b6b，值用 14/20px，保留原換算與驗證。
- 驗收：智慧排版在 mm、in 的值欄均量出 120×32px、40px 後綴，數值與後綴行盒 cy 差 ≤0.5px；輸入間距和既有預覽一致。

### 陣列與偏移／輸入中

### 圖片裁剪／預覽區與頁尾

**95-36 預覽撐高視窗，底部按鈕整排出界**（P0，完成）

- 作法：裁剪採固定高度、可變寬 Modal：桌面 H=min(900px,100dvh − 32px)，寬 clamp(520px,round((H − 248px) × 影像比)+48px,min(1200px,100vw − 32px))；≤600px 為 (100vw − 16px) × (100dvh − 16px)。標題／頁尾固定，預覽專屬可量測 host，正文連 120px 預覽都容不下才捲。
- 驗收：1440×900、3:2 框 978×868px，中文單行 host 高 620px；375×812 框 359×796px。縮至 1280×640、橫置或載入 10:1／1:10 圖片，兩個頁尾鍵始終完整。

### 裁剪／選框與拖曳點

**95-37 裁剪把手的邊界隨底圖改色**（P2，完成）

- 作法：裁剪框用不透明 1px #1677ff；八把手的可見標記為 8×8px、#fff 芯、1px #1677ff 框，在角點／邊中點置中。另以透明命中層保留套件原觸控範圍與游標。
- 驗收：任意／1:1／4:3 於亮、暗及透明圖各量八把手，中心差 ≤0.5px，框線 opacity=1；手機仍能拖原有角點範圍。

### 曲線／操作說明

**95-38 曲線下方細字對比不足**（P1，完成）

- 作法：圖片工具共用 .hint 將 $secondary-gray 改 $tertiary-gray #6b6b6b（5.33:1）；維持 12/20px 與曲線下方 8px 距離。
- 驗收：曲線說明字 12/20px、白底對比 ≥5.33:1、上距 8px；同類圖片工具 hint 使用相同字色。

### 曲線與旋轉軸／按住看原圖

**95-39 同一暫時檢視使用不同按鈕輪廓**（P2，完成）

- 作法：曲線／銳化與旋轉軸的比較鍵統一 type=default、32px 高、1px #d9d9d9 實線、桌面 radius 6px，手機沿用同窗 pill。按住看原圖時 #e6f4ff 底與 #0958d9 內框，放開或移出即還原。
- 驗收：以滑鼠或觸控按住、放開、移出；畫面狀態與按鈕同步。桌面比較鍵留在原頁尾，手機比較窗仍在預覽上方。

### 旋轉軸變形／A、B 參考邊

**95-40 淺色端點在亮部消失**（P1，完成）

- 作法：兩條 A/B 彩色 3px 線下各加 5px #494949 同軌線；四個原有半徑 4px 的端點各加 1px #494949 及外側 1px 白暈。裝飾層 pointer-events:none、描邊 non-scaling-stroke。
- 驗收：白、黑及灰圖各識別兩條線與四個端點；拉動直徑值後端點中心和原座標一致、線寬維持 3/5px。

### 編輯圖片與印章製作／透明底

**95-41 透明棋盤比原圖更搶眼**（P1，完成）

- 作法：圖片編輯、印章及裁剪 .cropper-bg 共用不透明棋盤 mixin，20×20px 週期、每格 10px、#f7f7f7／#e0e0e0。移除重疊的深色底圖；縮放只作用在影像。
- 驗收：三個工具的透明區取樣同兩色，明暗比約 1.23:1；縮放圖片時棋格仍為 10px，裁剪區套件底圖已覆寫。

### 全視窗工具／返回按鈕

**95-42 返回文字比小字最低對比更淡**（P1，完成）

- 作法：共用 BackButton 的 color:#7c7c7c → #6b6b6b（5.33:1），hover #333333、pressed #1e1e1e；圖示使用 currentColor，其他全視窗工具的返回鍵同步。
- 驗收：六種全視窗工具的返回字及圖示取樣一致。常態在白底 ≥5.33:1，hover／pressed 為 #333／#1e1e1e，鍵盤環獨立。

### 編輯工具／說明連結

**95-43 細藍字對白底不夠清楚**（P1，完成）

- 作法：根 token.colorLink／colorLinkHover／colorLinkActive 設 #0958d9／#003eb3／#002c8c；印章說明以可聚焦的 link 型按鈕取同一 token 並保留 browser.open。說明連結及指定中心鍵 hover 顯示 1px underline、offset 2px，鍵盤外環取 app focus token。
- 驗收：印章、指定中心、旋轉軸說明與區外 Ant Typography.Link／Button link 取樣三態；一般對白 6.16:1。指定中心進入選點態時保留既有持續底線。

### 手機／比例鎖點擊區

**95-44 比例鎖縮成 14 px 寬的細縫**（P1，完成）

- 作法：手機 [id=lock] min-width:auto → 44px、可點高度 48px；圖示盒 24×24px 置中。依真實選取狀態採共同鎖定字色、內框與底色。
- 驗收：375px 觸控 W／鎖／H，鎖命中矩形 ≥44×48px，開閉 ink 的中心均在可點區中心 ±0.5px。

### 手機／標籤與上方工具

**95-45 手機工具標籤在淺底對比不足**（P1，完成）

- 作法：共用 bottom-bar 與物件覆寫均為 border-box 64px，高度含 8px 上下內距；圖示列 32px＋標籤 12/16px、margin-top:0。前景 #6b6b6b，兩分頁的安全區由宿主外加一次。
- 驗收：同一 375px 裝置切換物件／圖層，帶本體同為 64px、畫布下緣 y 不跳動；標籤對 #f8f8f8 為 5.02:1。

### 手機／分組間距

**95-46 點擊區可放寬，從項目間隙取回空間**（P2，完成）

- 作法：手機 ObjectPanelItem min-width:36 → 44px，數值項 min-width:48px，長字依 max-content 撐寬；item-group gap:10 → 4px。跨組邊界總計 17px（8+1+8，含原 gap）、首尾內距 12px。
- 驗收：物件帶、圖層 ConfigPanel 與 LayerContextMenu 三處量刪除、重製、數字與分隔線：命中寬 ≥44/48px、鍵間 4px、跨組 17px。

### 手機／捲動提示

**95-47 工具帶延伸到螢幕外卻沒有邊緣提示**（P1，完成）

- 作法：在共用橫捲列外緣疊 12px、pointer-events:none 的透明→#f8f8f8 漸層；只在尚可捲動的一端顯示，到端點即消失，焦點項透過 12px scroll-padding 保持完整。
- 驗收：在 375px 依序捲至首、中、末端，漸層分別只有尾端／雙端／首端；內容全見時兩端透明。鍵盤項完整、手勢可穿過漸層。

### 手機／兩個轉換工具

### 動作網格（圖片）／圖示家族

**95-R1 動作圖示混用實心與線框**（P2，完成）

- 作法：去背、反轉與「在 AI 創作中使用」的動作版改用 24×24 viewBox、1.5px currentColor 描邊、最長墨跡 18–20px。去背保留棋格、反轉保留斜分明暗、AI 保留火箭輪廓；桌面與手機引用同一份動作圖。
- 驗收：桌面 24 與手機 32px 對照同一組 viewBox；三枚中心距 (12,12) ≤0.5，原三種意象可辨，左側 AI 入口沿用原素材。

### 手機工具帶／啟用項目

**95-R2 手機啟用色用焦點藍且小字對比不足**（P1，完成）

- 作法：ObjectPanelItem 的 $active-color 與 active --border-color 收斂為 #0958d9；popover 選中項用同色底＋白字。鍵盤外環獨立讀 var(--focus-edge-color)。
- 驗收：手機物件、圖層的選中標籤對 #f8f8f8 為 5.80:1；選中選項白字 ≥6.16:1，同時 focus 仍有獨立邊界。

### 右側面板／捲動容器

**95-R3 面板常駐捲軸會吃掉 Windows 的內容寬**（P2，完成）

- 作法：共用 panel mixin 的 overflow-y:scroll → auto；保留圖層 split 外框 overflow:hidden、清單與參數既有獨立捲動。
- 驗收：Windows 1× 傳統捲軸：短內容沒有預留軌，長內容才出現約 15–17px 捲軸；物件、圖層及路徑編輯均可捲到底且無水平溢出。

### 選項／圓角與邊數欄

**95-R4 選項數值欄寬與圖層參數欄不一致**（P2，完成）

- 作法：圓角呼叫 width=66、邊數走 OptionsInput 預設 40 → 兩處明設外盒 88px；控制高 24px，數字靠右，只有圓角有單位，gap 4px。
- 驗收：量圓角、邊數各 88×24px、圖示槽 24px 與其間 4px。邊數保留整數與最小值 3；字級、行距、字距寬度如原。

### 尺寸、選項／數值與單位的排列

**95-R5 數字靠左、單位釘右，與圖層參數列相反**（P1，完成）

- 作法：右面板 underline 將值的 input 設 text-align:right、font-variant-numeric:tabular-nums，數值槽 flex:1 1 0、min-width:0、padding-inline:0；單位靜態排在同一 flex 行，gap:4px。尺寸值盒左右各 2px。
- 驗收：比較 0、123.45、−1234.56 與圖層參數，輸入文字結束位置與單位行盒固定相距 4px（以 caret／Range 量，容差 0.5px）；同單位同精度小數點上下齊。

### 圖片選項／說明問號鍵

**95-R6 說明鍵焦點環 1px 且用舊藍**（P2，完成）

- 作法：改 outline:2px solid 焦點 token、outline-offset:1px、border-radius:2px。
- 驗收：圖片漸層／深度／臨界值說明鍵以 Tab 聚焦：外框 2px、offset 1px、圓角 2px，對 #f8f8f8 為 4.65:1。

### 裁剪、曲線、銳化／視窗尺寸計算

**95-R7 圖片對話框尺寸只在開啟時算一次**（P1，完成）

- 作法：裁剪與 ImageEditComparePanel 共用 useImageDialogSize；監聽視口和 host／控制區尺寸，依 95-36 的固定 H 配置預覽。曲線／銳化按自身控制區實高排版；旋轉軸保留典型 630×412 外觀，只補 max-height:calc(100dvh - 32px) 及正文 overflow:auto。 同一視口監聽分派至所有使用端，關窗解除訂閱。
- 驗收：開窗後將 1440×900 拖到 1280×640、1024×768 再旋轉手機。三窗頁尾保持可見，裁剪回傳原圖座標差 ≤1 原圖像素，曲線節點與銳化參數維持原值。

## 統一規格（設計定稿）

以下為設計師定稿的共同尺寸、間距與色彩規格。


| 部位 | 外框與間距 | 文字與內容 |
| --- | --- | --- |
| 情境列／緊湊值欄 | 標準單行 24 高，欄寬 88，24 已含內距與底線。情境列左右 8，長名稱可增加列高 | 標籤 12/16，值及單位 12/20、等寬數字，值靠右，距單位 4 |
| 桌面工具列 | 每列 40 高；按鈕 24×24、同組間距 4；群組總寬 108。兩半平均分配剩餘空間 | 墨跡長邊 15–16；圖示載體 24×24 |
| 屬性與動作 | 段落左右 8、段標至控制 8、動作類別間 12。動作網格兩欄、欄距及列距 8 | 段標 12/16、600；按鈕 12/16、400。動作鍵最小高 32、左右 8、radius 6，長譯文可增高 |
| 對話框 | 標準面高 32、radius 6；數字＋addon 外寬 120、後綴槽 40；字與單位垂直置中 | 標題 16/24、600；內容 14/20、400；欄標／摘要 14/20、600；小提示 12/20 |
| 手機工具帶 | 圖層及物件皆 64 高；上下 8、首尾 12。項目高 48、一般最小寬 44、值鍵最小寬 48、相鄰 4 | 圖示列 32，標籤 12/16、400。較長名稱撐寬，可橫捲；安全區由外層另計 |
| 字型／單位 | 沿用根 ConfigProvider 字型堆疊與系統 CJK 字型；數值 `font-variant-numeric:tabular-nums` | 尺寸 mm 2 位、in 4 位；2D 角度 deg 2 位，3D 角度沿用 °。格式化限於顯示層 |

| 用途 | 常態 | 懸停、按住與鍵盤 |
| --- | --- | --- |
| 按鈕、分頁共用的淺色面 | 面板 #f8f8f8、白面 #ffffff、線 #e0e0e0、按鈕框 #d9d9d9 | 主要文字 #1e1e1e／#333333、圖示 #494949、說明 #6b6b6b |
| 標準主要按鈕／文字連結 | #0958d9；主鍵白字，對比 6.16:1 | hover #003eb3、active #002c8c；連結焦點外環獨立 |
| 普通框線鈕 | 白底、#333333 字、#d9d9d9 框 | hover #0958d9 字／框、#f0f7ff 底；active #003eb3 字／框、#e6f4ff 底；停用使用 Ant disabled |
| 焦點／選取 | 焦點 `var(--focus-edge-color)` = #0074bf；物件選框與選取線 #1677ff | 按鈕環 2，緊湊區 offset 1、一般區 2；輸入焦點底線 2 繪在盒內。強制色彩時用 Highlight；切換鍵可同時顯示選取與焦點 |
| 編輯底線／停用 | 一般 1px #b3b3b3；enabled hover 1px #6b6b6b | focus 2px token，優先於 hover；停用墨跡 #cecece、動作文字 #b9b9b9。唯讀欄維持讀數，無懸停暗線 |
| Switch／Segmented | off #8c8c8c、on #1677ff、白芯；模式軌 #f5f5f5 | off hover #6b6b6b。選中模式白底、深藍字 600、內底線 2px；hover #e6f4ff，鍵盤可逐項辨識 |
| 警示與影像 | 錯誤 #cf1322；棋格 #f7f7f7／#e0e0e0，20px 重複週期 | 越界只染警示文字；操作把手白芯、#1677ff 框。裁剪遮罩與編輯器原有蒙版保留 |
