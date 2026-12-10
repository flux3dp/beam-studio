# 99 設計精修：機器選擇、儀表板與機器相關視窗

2026-12-11 的設計精修。由 Codex（gpt-6.2-astra，xhigh）擔任資深 UI 設計師，依每個畫面的實際截圖與量測逐項審視外觀、間距、對齊、字級與色彩；另一位設計師（Opus）獨立複審後，由原設計師定稿成工程規格；最後由 Codex 改任資深前端工程師實作。跨區共用的樣式（全站主題、焦點色、共用元件）集中在最後一輪由同一位工程師處理。

## 摘要

- 共 60 項：決定實作 56 項、保留為產品提案 2 項、撤回 2 項。
- 實作結果：完成 54 項、部分完成 0 項、未實作 2 項。
- 優先度：P0 2 項、P1 34 項、P2 24 項。
- Commit：3403c4bcb, 40f2469ab, 4911ca76f, dd622120a

## 重新設計

### 99-14 固定狀態、內容與操作列三個閱讀位置

- 決定：實作；實作：完成
- 作法：520px 內容決定高度的視窗 → 桌面 720×568、手機 359×640（375×812）；固定標頭、分頁及當頁操作列，只有中段捲動。將兩個歷史入口放入標頭，重送與紀錄各開既有獨立視窗。
- 驗收：1024×768、1280×768 開啟完成＋維護提醒，外框及頁尾底 y=668。三分頁切換外框不跳動，兩個獨立入口皆可開關並返回焦點。
- 定稿說明：採二審及產品負責人定案，與 99-R1 同一個外框重整。
- 工程師紀錄：Dashboard-only frame fixes the header and tabs, with a separate footer for Job and Files. Jest mounted the real completed state with the save error, due card, notification offer, both history buttons and progress/footer. Compiled all 20 changed Sass modules/partials and evaluated the emitted frame rules. Centered (x,y,w,h) at 1280×768 is (280,100,720,568), at 1024×768 (152,100,720,568), both bottom 668. At 1280×600 and 1024×600 the top is 16 and bottom 584. At 375×812 the frame is (8,86,359,640). These are CSS calculations. Browser verification is pending for the scroll range, rendered corners and button reachability. Scoped verification passed 315 tests across 37 suites, including accepted resend accounting. Command: $Q npx jest -c packages/core/jest.config.ts --runInBand packages/core/src/web/app/components/monitor/ packages/core/src/web/app/components/JobHistory/ packages/core/src/web/app/components/dialogs/MaintenanceChecklist/ packages/core/src/web/app/components/dialogs/DeviceSelector.spec.tsx packages/core/src/web/app/actions/beambox/menuDeviceActions.spec packages/core/src/web/helpers/i18n.spec.ts packages/core/src/web/app/contexts/MonitorContext.spec.tsx packages/core/src/web/helpers/job-history/resend.spec.ts

### 99-R1 將兩個歷史入口固定在標頭

- 決定：實作；實作：完成
- 作法：移除 Tabs 下方 24px 按鈕列及 8+1+8px 外距／框線。標頭右側依序放重送、工作紀錄、關閉，32px 高、按鈕距 4px、關閉前距 12px；機名可用寬 <120px 時兩入口一起收為圖示，手機 44px。
- 驗收：三頁各只有一組入口，點擊或按 Enter 分別開啟原 560／720px 視窗。關閉返回原鈕，按鈕上拖曳不移動儀表板。
- 定稿說明：兩個入口在合併版已存在，重整與 99-14 合併建置。
- 工程師紀錄：History and resend are in the draggable header for all three tabs. A hidden full-width probe controls simultaneous collapse at 120px. Visible buttons keep their DOM identity and focus, block drag starts, and open their existing dialogs. Dashboard machine registration follows Monitor mount, device changes and unmount.


## 問題一覽

| ID | 介面 | 問題 | 優先 | 類型 | 決定 | 實作 |
| --- | --- | --- | --- | --- | --- | --- |
| 99-1 | 頂列機器按鈕與快顯選單 | 離線機名在深底上失去對比 | P1 | 色彩 | 實作 | 完成 |
| 99-2 | 頂列機器按鈕與快顯選單 | 狀態點跟著游標一起變亮 | P1 | 色彩 | 實作 | 完成 |
| 99-3 | 頂列機器按鈕與快顯選單 | 長機名拿走過多頂列空間 | P1 | 尺寸 | 實作 | 完成 |
| 99-4 | 頂列機器按鈕與快顯選單 | 短機名與狀態點之間留白過多 | P2 | 間距 | 實作 | 完成 |
| 99-5 | 頂列機器按鈕與快顯選單 | 快顯選單摘要與命令沒有共用左緣 | P2 | 對齊 | 實作 | 完成 |
| 99-6 | 選擇機器、搜尋與連線 | 機器狀態欄隨名稱長度漂移 | P1 | 對齊 | 實作 | 完成 |
| 99-7 | 選擇機器、搜尋與連線 | 狀態標籤是清單中最小的資訊 | P1 | 字級 | 實作 | 完成 |
| 99-8 | 選擇機器、搜尋與連線 | 狀態色同時拿來畫小字與外框 | P1 | 色彩 | 實作 | 完成 |
| 99-9 | 選擇機器、搜尋與連線 | 長機名把連線圖示推到兩行之間 | P2 | 對齊 | 實作 | 完成 |
| 99-10 | 選擇機器、搜尋與連線 | 滑過與選定機器使用相同底色 | P1 | 狀態 | 實作 | 完成 |
| 99-11 | 選擇機器、搜尋與連線 | 機器列獨自覆寫產品字體堆疊 | P2 | 字級 | 實作 | 完成 |
| 99-12 | 選擇機器、搜尋與連線 | 搜尋中的轉圈像停用圖示 | P2 | 一致性 | 實作 | 完成 |
| 99-13 | 選擇機器、搜尋與連線 | 連線進度圖示比相機等待圖示大一倍 | P2 | 一致性 | 撤回 | — |
| 99-14 | 儀表板外框、導覽與工作控制 | 固定狀態、內容與操作列三個閱讀位置 | P1 | 重新設計 | 實作 | 完成 |
| 99-15 | 儀表板外框、導覽與工作控制 | 德文操作列斷行，百分比貼到停止鍵 | P0 | 間距 | 實作 | 完成 |
| 99-16 | 儀表板外框、導覽與工作控制 | 進度條高於按鈕中心四像素 | P1 | 對齊 | 實作 | 完成 |
| 99-17 | 儀表板外框、導覽與工作控制 | 手機時間浮標遮住預覽圖 | P1 | 層級 | 實作 | 完成 |
| 99-18 | 儀表板外框、導覽與工作控制 | 工作名稱在淺色圖稿上對比不足 | P1 | 色彩 | 實作 | 完成 |
| 99-19 | 儀表板外框、導覽與工作控制 | 暫停後進度仍使用工作中的動畫 | P1 | 狀態 | 實作 | 完成 |
| 99-20 | 儀表板外框、導覽與工作控制 | 完成勾與滿格進度太淡 | P2 | 色彩 | 實作 | 完成 |
| 99-21 | 儀表板外框、導覽與工作控制 | 停止工作使用關閉視窗的叉號 | P2 | 圖示 | 實作 | 完成 |
| 99-22 | 儀表板外框、導覽與工作控制 | 主要按鈕白字在滑過時更難讀 | P1 | 色彩 | 實作 | 完成 |
| 99-23 | 儀表板外框、導覽與工作控制 | 危險操作紅字在白底不足 4.5 比 1 | P1 | 色彩 | 實作 | 完成 |
| 99-24 | 儀表板外框、導覽與工作控制 | 完成與中止後仍顯示完整剩餘時間 | P1 | 層級 | 保留為提案 | — |
| 99-25 | 儀表板外框、導覽與工作控制 | 德文兩個分頁都叫 Datei | P1 | 一致性 | 實作 | 完成 |
| 99-26 | 儀表板外框、導覽與工作控制 | 異常暫停在標頭裡看起來和一般暫停相同 | P1 | 狀態 | 保留為提案 | — |
| 99-27 | 檔案瀏覽與相機 | 三欄檔案網格右側多出一條空白 | P1 | 對齊 | 實作 | 完成 |
| 99-28 | 檔案瀏覽與相機 | 未選的檔名看起來像停用文字 | P1 | 色彩 | 實作 | 完成 |
| 99-29 | 檔案瀏覽與相機 | 同一個檔案的選取色被拆成兩塊 | P1 | 狀態 | 實作 | 完成 |
| 99-30 | 檔案瀏覽與相機 | 沒有縮圖的檔案只剩白紙邊緣 | P1 | 圖示 | 實作 | 完成 |
| 99-31 | 檔案瀏覽與相機 | 縮圖的白框與陰影比檔案內容醒目 | P2 | 層級 | 實作 | 完成 |
| 99-32 | 檔案瀏覽與相機 | 路徑與內容的間距來自每張縮圖的外距 | P2 | 間距 | 實作 | 完成 |
| 99-33 | 檔案瀏覽與相機 | 路徑祖先文字過淡 | P1 | 色彩 | 實作 | 完成 |
| 99-34 | 檔案瀏覽與相機 | 檔案工具按鈕的高度來自行盒 | P2 | 尺寸 | 實作 | 完成 |
| 99-35 | 檔案瀏覽與相機 | 刪除圖示比傳輸圖示重 | P2 | 圖示 | 實作 | 完成 |
| 99-36 | 檔案瀏覽與相機 | 圖示工具滑過只有筆畫換色 | P2 | 狀態 | 實作 | 完成 |
| 99-37 | 檔案瀏覽與相機 | 手機的重試與工作控制仍只有桌面高度 | P1 | 尺寸 | 實作 | 完成 |
| 99-38 | 檔案瀏覽與相機 | 空資料夾留下整片無標示的白底 | P1 | 狀態 | 實作 | 完成 |
| 99-39 | 檔案瀏覽與相機 | 分頁圖示與文字採用另一套間距 | P2 | 間距 | 實作 | 完成 |
| 99-40 | 檔案瀏覽與相機 | 已選分頁的藍字在白底略淡 | P1 | 色彩 | 實作 | 完成 |
| 99-41 | 開始工作、計算與上傳 | 計算百分比比色帶先抵達終點 | P1 | 狀態 | 撤回 | — |
| 99-42 | 開始工作、計算與上傳 | 輪播小提示與計算訊息爭奪視線 | P2 | 層級 | 實作 | 完成 |
| 99-43 | 主選單、機器資訊與維護 | 頂列快顯與主選單的同名命令密度不同 | P1 | 一致性 | 實作 | 完成 |
| 99-44 | 主選單、機器資訊與維護 | 巢狀選單的粗箭頭搶過命令文字 | P2 | 圖示 | 實作 | 完成 |
| 99-45 | 主選單、機器資訊與維護 | 主選單的鍵盤焦點只剩滑過底色 | P2 | 狀態 | 實作 | 完成 |
| 99-46 | 主選單、機器資訊與維護 | 機器資訊五筆數值的起點各不相同 | P2 | 對齊 | 實作 | 完成 |
| 99-47 | 主選單、機器資訊與維護 | 網路檢測的單一欄位下方保留整列空距 | P2 | 間距 | 實作 | 未實作 |
| 99-48 | 主選單、機器資訊與維護 | 韌體已是最新仍突出可略過的更新 | P1 | 層級 | 實作 | 完成 |
| 99-49 | 主選單、機器資訊與維護 | 維護清單的未執行狀態像停用項目 | P1 | 色彩 | 實作 | 完成 |
| 99-50 | 主選單、機器資訊與維護 | 維護分區標題的字級與字距過碎 | P2 | 字級 | 實作 | 完成 |
| 99-51 | 主選單、機器資訊與維護 | 檢查表從表頭到頁尾有四條起始線 | P2 | 對齊 | 實作 | 完成 |
| 99-52 | 主選單、機器資訊與維護 | 維護說明圖示對比不足，與標籤距離也不整齊 | P2 | 圖示 | 實作 | 完成 |
| 99-53 | 連線失敗與支援提示 | 找不到機器時，錯誤代碼看起來像停用文字 | P1 | 色彩 | 實作 | 未實作 |
| 99-54 | 跨表面進度數字 | 同一進度在機器列表多出小數零 | P2 | 字級 | 實作 | 完成 |
| 99-R1 | 標頭的機器命令 | 將兩個歷史入口固定在標頭 | P1 | 層級 | 實作 | 完成 |
| 99-R2 | 工作頁維護提醒 | 將到期提醒與儲存錯誤移至工作內容頂端 | P1 | 層級 | 實作 | 完成 |
| 99-R3 | 儀表板連線狀態 | 失聯時標示正在重新連線 | P1 | 狀態 | 實作 | 完成 |
| 99-R4 | 工作頁圖槽 | 統一工作預覽邊線 | P2 | 色彩 | 實作 | 完成 |
| 99-R5 | 儀表板與共用翻譯 | 補齊工作紀錄入口的語系字典 | P0 | 一致性 | 實作 | 完成 |
| 99-R6 | 工作頁中止 | 拉開中止符號與停用停止鍵 | P1 | 對齊 | 實作 | 完成 |

## 沒有完成的項目

| ID | 問題 | 狀態 | 原因 |
| --- | --- | --- | --- |
| 99-47 | 網路檢測的單一欄位下方保留整列空距 | 未實作 | global pass: packages/core/src/web/app/components/dialogs/NetworkTestingPanel.tsx |
| 99-53 | 找不到機器時，錯誤代碼看起來像停用文字 | 未實作 | global pass: packages/core/src/web/app/components/dialogs/Alert.module.scss；Dropped by specification. Dialogs already shipped the error-code typography and spacing in the merged Alert. |

## 保留為提案或撤回的項目

| ID | 問題 | 決定 | 說明 |
| --- | --- | --- | --- |
| 99-13 | 連線進度圖示比相機等待圖示大一倍 | 撤回 | 接受退回，阻擋式等待與內容槽內的相機等待各有適當尺寸。 |
| 99-24 | 完成與中止後仍顯示完整剩餘時間 | 保留為提案 | 終態時間的資料定義須由產品負責人核定。 |
| 99-26 | 異常暫停在標頭裡看起來和一般暫停相同 | 保留為提案 | 增加原因和代碼說明涉及回報語意，送產品負責人決定。 |
| 99-41 | 計算百分比比色帶先抵達終點 | 撤回 | 接受退回，單幀落在約 0.3 秒過渡內，未證實進度回報與顯示有誤。 |

## 各項作法與驗收

### 頂列機器按鈕與快顯選單

**99-1 離線機名在深底上失去對比**（P1，完成）

- 作法：.button 改 opacity:1，.text.dimmed 由雙層透明改為實色 #a6a6a6；一般名稱用 #c2c2c2，hover 用 #ffffff。
- 驗收：未遮罩取樣 #a6a6a6／#333333 ≥4.5:1。線上名稱與滑過色分別為 #c2c2c2、#fff。

**99-2 狀態點跟著游標一起變亮**（P1，完成）

- 作法：只讓圖示、名稱回應 hover；.dot 維持 opacity:1，離線圈 1px #a6a6a6，其餘沿用狀態變數。
- 驗收：量 8×8 色點，hover 前後中心像素 RGB 完全相同。離線圈在深底至少 3:1。

**99-3 長機名拿走過多頂列空間**（P1，完成）

- 作法：保留 --toolbar-machine-name 優先權；.text 設 min-width:0、width:var(--toolbar-machine-name,clamp(96px,10vw,144px))、max-width:var(--toolbar-machine-name,144px)，同時保留窄版既有隱藏規則。單行省略，tooltip 與下拉摘要可讀全名。
- 驗收：無工具列覆寫時，1280 寬的長機名欄為 128px，1440 為 144px。逐一驗 tooltip、下拉選單均可讀全名。

**99-4 短機名與狀態點之間留白過多**（P2，完成）

- 作法：.text 由繼承 center 改 text-align:start，margin-right:4px → 0；名稱、進度以容器 gap:4px 對齊，百分比用 tabular-nums。
- 驗收：短機名首字的行盒距點 4px。42% 與 43% 等寬，機名和進度不靠置中的留白隔開。

**99-5 快顯選單摘要與命令沒有共用左緣**（P2，完成）

- 作法：.summary 的 padding 由 8px 12px 改為 8px 16px；外框、分隔線和每列 32px 高度沿用現況。
- 驗收：取同一快顯選單摘要與命令的文字起點，差 ≤1px。

### 選擇機器、搜尋與連線

**99-6 機器狀態欄隨名稱長度漂移**（P1，完成）

- 作法：.line 由 flex 改 grid，grid-template-columns:minmax(0,1fr) 112px 20px，gap:8px；≤600px 用 96px 狀態欄，長翻譯可折行、列高自增。
- 驗收：同一清單各列的狀態欄起點差 ≤1px。375 寬量得 96px，最長狀態可折行。

**99-7 狀態標籤是清單中最小的資訊**（P1，完成）

- 作法：裝置列及儀表板標頭共用同一個狀態標籤 class。font-size:12px、line-height:20px、font-weight:500、padding:2px 8px、min-height:24px、border-radius:4px、tabular-nums。
- 驗收：選擇器與標頭的 computed style 皆為 500、12/20、2px 8px、radius 4px、min-height 24px。換行時不截字。

**99-8 狀態色同時拿來畫小字與外框**（P1，完成）

- 作法：取消標籤外框。執行、待命、暫停、警報、離線各用深字／淡底 #0958d9/#e6f4ff、#237804/#f6ffed、#874d00/#fff7e6、#cf1322/#fff1f0、#6b6b6b/#f5f5f5；頂列圓點沿用設備色。
- 驗收：五組標籤分別取樣前景／背景，框寬 0，文字對比均 ≥4.5:1。另驗深底狀態點。

**99-9 長機名把連線圖示推到兩行之間**（P2，完成）

- 作法：.line 的 align-items:center → start；首行採 min-height:24px，名稱 padding-block-start:2px，20px 連線框 margin-block-start:2px，狀態框貼齊列頂。名稱可換行。
- 驗收：兩行機名的連線圖示墨心與首行中心差 ≤1px，標籤首行對齊；第二行不會推動圖示。

**99-10 滑過與選定機器使用相同底色**（P1，完成）

- 作法：hover 用 #f5f5f5，active 用 #e0e0e0；selected 用 #e6f4ff 加 inset 3px 0 #1677ff、字重 600；focus-visible 用獨立 2px #0958d9 內框。
- 驗收：同一列先滑過、選取，再鍵盤聚焦。可同時辨認 3px 側線及 2px 焦點框。

**99-11 機器列獨自覆寫產品字體堆疊**（P2，完成）

- 作法：ul 的 font-family:Helvetica Neue → inherit，.row 的 font:inherit 維持；Windows 與 macOS 各驗一次中的全形符號及德文變音符。
- 驗收：Windows、macOS 的列內字體堆疊與對話框相同，中文全形括號及德文 ä 不截。

**99-12 搜尋中的轉圈像停用圖示**（P2，完成）

- 作法：搜尋改用和相機相同的 Spin，指示器 20×20、#1677ff，保留 8px 圖文距離及既有 live region。
- 驗收：搜尋中量 20×20 藍色指示器、8px 圖文距。螢幕閱讀器仍只收到原搜尋訊息。

### 儀表板外框、導覽與工作控制

**99-14 固定狀態、內容與操作列三個閱讀位置**（P1，完成）

- 作法：520px 內容決定高度的視窗 → 桌面 720×568、手機 359×640（375×812）；固定標頭、分頁及當頁操作列，只有中段捲動。將兩個歷史入口放入標頭，重送與紀錄各開既有獨立視窗。
- 驗收：1024×768、1280×768 開啟完成＋維護提醒，外框及頁尾底 y=668。三分頁切換外框不跳動，兩個獨立入口皆可開關並返回焦點。

**99-15 德文操作列斷行，百分比貼到停止鍵**（P0，完成）

- 作法：雙半寬 Col 與 16px Space → flex-wrap、align-items:center、column-gap:16px、row-gap:8px。進度 flex:1 1 112px，按鈕群內距 8px、尾端對齊，依同語系最大按鈕組預留 ≥232px，超出可用寬才換列。
- 驗收：1280 德文執行、暫停時兩鍵同列。67% 到停止 ≥16px，群內 8px；同寬同語言切換各狀態，色軌長度差 ≤1px。

**99-16 進度條高於按鈕中心四像素**（P1，完成）

- 作法：控制列 align-items:center，進度欄 display:flex、align-items:center；進度本體用 inline-flex、margin:0，使色帶、數字與按鈕墨心偏差 ≤1px。
- 驗收：8px 色軌、14px 資訊符號或數字行盒、32px 控制鍵的中心 y 差 ≤1px。

**99-17 手機時間浮標遮住預覽圖**（P1，完成）

- 作法：手機時間由 absolute、top:-72px 改 static，去除黑底、膠囊與內距；圖下檔名、時間依序靠起始緣，行距 4px。
- 驗收：375 寬檔名、時間皆在圖下且靠同一左緣，兩行間距 4px，與影像交疊面積為 0。

**99-18 工作名稱在淺色圖稿上對比不足**（P1，完成）

- 作法：移除 absolute 與半透明覆蓋，檔名／時間置於圖下白底資訊列，以 #1e1e1e／#6b6b6b 排 14px/20px，圖示距文字 8px。
- 驗收：純白及深色工作圖均可讀檔名與時間；資訊區為白底，兩種文字對比 ≥4.5:1。

**99-19 暫停後進度仍使用工作中的動畫**（P1，完成）

- 作法：執行與有值的上傳用 #1677ff，暫停 status=normal、#874d00；只有執行或上傳且未滿 100% 才掃光。reduced-motion、終態或失聯一律靜止。
- 驗收：相同回報 42% 切執行／暫停，填充寬不變，暫停掃光為無；reduced-motion 與已知 100% 也無掃光。

**99-20 完成勾與滿格進度太淡**（P2，完成）

- 作法：Monitor 的 success 色帶與勾由 #52c41a 改為 #237804，白底 5.59:1；保留滿格與勾的雙重訊號。
- 驗收：COMPLETED 填滿色軌並顯示 14px 綠勾，兩者皆 #237804，沒有掃光。

**99-21 停止工作使用關閉視窗的叉號**（P2，完成）

- 作法：停止的 CloseCircleFilled 改為 14×14 圓底方塊停止符號，方塊墨框 6×6 置中；與暫停／播放共用圓形外徑與 8px 圖文距離。
- 驗收：工作列停止圖示量 14×14，內部方形 6×6，中心誤差 ≤0.5px；關窗仍是叉形。

**99-22 主要按鈕白字在滑過時更難讀**（P1，完成）

- 作法：共用 ConfigProvider 的 components.Button 指定 colorPrimary:#0958d9、colorPrimaryHover:#003eb3、colorPrimaryActive:#002c8c、primaryColor:#fff；文字連結在白底亦用上述三階。只改 Button 色彩，Go 黃與選取線沿用原色。
- 驗收：抽測儀表板與通用「是／確定」、link Button。三個啟用狀態文字對比 ≥4.5:1；頂列 Go 仍為原黃。

**99-23 危險操作紅字在白底不足 4.5 比 1**（P1，完成）

- 作法：共用 components.Button 將 colorError／colorErrorHover／colorErrorActive 改 #cf1322／#a8071a／#820014，文字與框同色，保留白底及既有 disabled token；刪除確認沿用相同設定。
- 驗收：停止及刪除確認在 default／hover／active 為指定三階紅；停用仍無互動，紅字白底 ≥4.5:1。

**99-25 德文兩個分頁都叫 Datei**（P1，完成）

- 作法：de.monitor.taskTab 的 Datei → Auftrag；topmenu.file.label 保留 Datei。
- 驗收：德文有工作圖時依序可讀 Auftrag、Datei、Kamera，切換後頁籤行為一致。

### 檔案瀏覽與相機

**99-27 三欄檔案網格右側多出一條空白**（P1，完成）

- 作法：容器改 grid、gap:8px、grid-template-columns:repeat(auto-fill,minmax(min(136px,100%),1fr))；tile width:100%、min-width:0，首末欄與內容齊邊；方向鍵依實際列座標運作。
- 驗收：472 淨寬三欄、672 四欄、327 兩欄；欄距 8px，首末格齊邊誤差 ≤1px，方向鍵仍移到視覺相鄰格。

**99-28 未選的檔名看起來像停用文字**（P1，完成）

- 作法：未選檔名 #888888 → $tertiary-gray #6b6b6b，12px/16px；hover／focus 字色 #1e1e1e。
- 驗收：檔名 computed style 12/16、#6b6b6b；hover／focus #1e1e1e，選取列可看完整檔名。

**99-29 同一個檔案的選取色被拆成兩塊**（P1，完成）

- 作法：選取以整格 #e6f4ff、內側 1px #1677ff、檔名 #1e1e1e 表示，名稱取消獨立色塊，縮圖保持 #f0f0f0。hover 用 #f5f5f5；focus-visible 2px #0958d9、offset:-4px，可與選取並存。
- 驗收：選取覆蓋整張卡片且僅一條 1px 內框，Tab 聚焦時還能辨認內縮 4px 的獨立 2px 焦點框。

**99-30 沒有縮圖的檔案只剩白紙邊緣**（P1，完成）

- 作法：無 blob、blob.size=0 或 img error 一律在原槽置中顯示 32×32 FileOutlined、色 #6b6b6b；用一次性錯誤狀態取代反覆設定同一 src，保留檔名與原操作。
- 驗收：無 blob、0 byte、解碼錯誤各顯示一次同一個 32×32 圖示，無反覆載圖，檔案仍可選取／預覽。

**99-31 縮圖的白框與陰影比檔案內容醒目**（P2，完成）

- 作法：檔案的 3px 白邊與陰影移除；檔案和資料夾圖槽都用 #f0f0f0、border:0、box-shadow:none、border-radius:4px。
- 驗收：資料夾與檔案圖槽都是 #f0f0f0、4px，border-width=0 且 box-shadow=none；選取態只有整格內框。

**99-32 路徑與內容的間距來自每張縮圖的外距**（P2，完成）

- 作法：路徑列下設 margin-block-end:8px；.img-container margin:10px 0 → 0，tile 自身 padding:8px、圖與字 gap:8px，間距由各自容器負責。
- 驗收：實測路徑列與網格、tile 內側、圖與檔名各 8px；同列所有圖槽頂緣一致。

**99-33 路徑祖先文字過淡**（P1，完成）

- 作法：.link 設 color:#6b6b6b；hover:#0958d9 加底線、active:#003eb3；.current 字重 700 → 600，目前節點標示 aria-current="page" 與焦點框。
- 驗收：祖先連結一般、hover、active 逐態取色；hover 有底線，末段字重 600，鍵盤可逐級返回。

**99-34 檔案工具按鈕的高度來自行盒**（P2，完成）

- 作法：.btn 固定 inline-size/block-size:32px、padding:0、display:inline-flex、align-items/justify-content:center、line-height:1；.mobile 保留至少 44×44。
- 驗收：三鍵皆 32×32，375 寬皆 ≥44×44。各自墨跡中心與按鈕中心差 ≤1px。

**99-35 刪除圖示比傳輸圖示重**（P2，完成）

- 作法：僅 DeleteOutlined 外層設 font-size:18px，預期墨框 15.43×16.07，保持中心不變；上下載維持 20px，點擊區跟 99-34 同規格。
- 驗收：量垃圾桶墨框約 15.4×16.1px，與上下載墨高相差 ≤1px。

**99-36 圖示工具滑過只有筆畫換色**（P2，完成）

- 作法：.btn:enabled:hover 加 #f5f5f5 底、#0958d9 墨色、radius:4px；active 底 #e6f4ff，focus-visible 2px #0958d9 內框；disabled 維持透明底。
- 驗收：啟用檔案工具可見 hover 底、pressed 底與 focus 內框；三顆停用時無 hover 著色。

**99-37 手機的重試與工作控制仍只有桌面高度**（P1，完成）

- 作法：Monitor 在 ≤600px 將重試、工作控制、開啟／預覽的 min-height:32px → 44px、border-radius:6px，文字換行可增高；桌面 32px。
- 驗收：375 寬的工作、檔案與相機動作高度 ≥44px，桌面 32px；長譯文不截斷。

**99-38 空資料夾留下整片無標示的白底**（P1，完成）

- 作法：成功取得當前路徑且項數為零時，網格中央顯示 24px FolderOpenOutlined、間距 8px、14px/20px #6b6b6b 的 monitor.empty_folder。以 path／請求序號標記 loading、success、error，只有成功可顯示，保留 listbox 焦點及原上傳條件。
- 驗收：進入無檔目錄才顯示空狀態。載入中、過期回應、NOT_EXIST 或失敗均不得顯示；空 listbox 可聚焦，仍可依原權限上傳。

**99-39 分頁圖示與文字採用另一套間距**（P2，完成）

- 作法：分頁標籤 div 用 inline-flex、align-items:center、gap:8px；.icon margin-right:6px → 0，保留 14px 圖框與 2px 選取線。
- 驗收：逐一量分頁圖與標籤行盒的水平距 8px；中心 y 差 ≤1px，選取線高 2px。

**99-40 已選分頁的藍字在白底略淡**（P1，完成）

- 作法：Monitor 局部 Tabs 設 itemSelectedColor、itemHoverColor:#0958d9、itemActiveColor:#003eb3、inkBarColor:#1677ff，套用各個可見分頁。
- 驗收：三頁在白底選取文字 #0958d9、底線 #1677ff；鍵盤與滑鼠切換後顏色一致。

### 開始工作、計算與上傳

**99-42 輪播小提示與計算訊息爭奪視線**（P2，完成）

- 作法：僅在 stepping Progress 的 Tips 外包層設 font:12px/16px、color:#6b6b6b、min-height:32px、margin-block-start:12px；計算訊息 14px/20px，翻譯超過兩行可增高。
- 驗收：一行、兩行提示占用相同 32px 預留高，三行自然增高；主要訊息 14/20。

### 主選單、機器資訊與維護

**99-43 頂列快顯與主選單的同名命令密度不同**（P1，完成）

- 作法：網頁主選單保留 28px 列高，13.33px → 14px/20px。外框圓角 8px、padding:4px 0，命令 padding:4px 16px，子選單尾端單獨預留 32px。
- 驗收：一般命令列實高 28px，文字 14/20，外距 4；768 高展開最長選單仍能取得末項。

**99-44 巢狀選單的粗箭頭搶過命令文字**（P2，完成）

- 作法：共用 submenu ::after 由字元改 8×8 CSS chevron，border-block-start／border-inline-end:1.5px solid currentColor、rotate:45deg；置中於 16px 槽，距尾 12px，RTL 鏡射。
- 驗收：縮放 100% 時箭頭 8×8，16px 槽置中，RTL 鏡射；四層子選單的文字與箭頭互不重疊。

**99-45 主選單的鍵盤焦點只剩滑過底色**（P2，完成）

- 作法：在主選單 :focus-visible 加 outline:2px solid #0958d9、outline-offset:-2px；保留 hover 淺灰，active 底改 #0958d9 配白字；若套件採 aria-activedescendant，將同一焦點樣式套在鍵盤作用項目。
- 驗收：鍵盤移到各層命令看得到 2px 內框，滑鼠 hover 與按下態可辨，選單導覽鍵仍可使用。

**99-46 機器資訊五筆數值的起點各不相同**（P2，完成）

- 作法：在原訊息區以 dl 排版，grid-template-columns:fit-content(40%) minmax(0,1fr)、column-gap:12px、row-gap:4px；標籤 #6b6b6b、值 #1e1e1e，長識別碼 overflow-wrap:anywhere，沿用原字串產生複製內容及模組資訊。
- 驗收：五項值的起點差 ≤1px；長 UUID 可換行，複製出的資料及順序逐字一致。

**99-47 網路檢測的單一欄位下方保留整列空距**（P2，未實作）

- 作法：最後一個 Form.Item margin-bottom 改 0，.ant-modal-footer 的 margin-top 設 16px；中間的本機 IP 欄仍用原表單間距。
- 驗收：只有目標 IP 時表單到 footer 為 16px，雙欄位時只移除最後一項的底距。
- 工程師紀錄：global pass: packages/core/src/web/app/components/dialogs/NetworkTestingPanel.tsx

**99-48 韌體已是最新仍突出可略過的更新**（P1，完成）

- 作法：僅替 latest-firmware 的照常更新鈕套視覺樣式：藍底白字 → 白底、1px #d9d9d9、#1e1e1e 字，hover 底 #f5f5f5。保留 getButtonType 的 primary 身分及回呼，取消按鈕與鍵盤預設照舊。
- 驗收：最新版本的照常更新為白底描邊；鍵盤預設、更新與取消各自只觸發既有回呼。

**99-49 維護清單的未執行狀態像停用項目**（P1，完成）

- 作法：清單中 .never、.meta、.tip、.intro、.caption、.legend 字色統一 #6b6b6b；.due.ok／dueSoon／overdue 的文字分別用 #237804／#874d00／#cf1322；色點保留語意色。
- 驗收：未記錄、說明、圖例、頁尾提示白底文字 ≥4.5:1；正常／將到期／到期深色字與色點配對。

**99-50 維護分區標題的字級與字距過碎**（P2，完成）

- 作法：分區改 12/16、600、#6b6b6b、letter-spacing:normal；資料改 12/16，必要標籤 12/16、padding:0 4px、字色 #6b6b6b。
- 驗收：分區、資料、必要標籤皆為 12/16；分區 600、字距 normal，標籤內距 0 4px。

**99-51 檢查表從表頭到頁尾有四條起始線**（P2，完成）

- 作法：以 x=324 的內容緣為共同基準；Header padding-inline:4px → 0，Body 2px → 0，TaskRow 2px → 0，列內以 8px 點＋12px 間距建立名稱欄。
- 驗收：1280 截圖對照，表頭、區名、首點與頁尾同 x（舊範例 x=324），誤差 ≤1px。

**99-52 維護說明圖示對比不足，與標籤距離也不整齊**（P2，完成）

- 作法：.infoIcon 改 16px、#6b6b6b；.name gap:8px，.legend .item gap:4px，.dot 改 8×8；Tooltip 觸發區置中於至少 24×24，不改說明內容。
- 驗收：說明墨框 16px、觸發區 ≥24×24，名稱距 8px、圖例距 4px、圓點 8px；tooltip 仍可喚出。

### 連線失敗與支援提示

**99-53 找不到機器時，錯誤代碼看起來像停用文字**（P1，未實作）

- 作法：在共用 .error-code 設 color:#6b6b6b、font-variant-numeric:tabular-nums，取代 secondary 預設墨色；維持 14px、8px 圖文列距、可選取性與既有連結。
- 驗收：801 代碼 computed color 為 #6b6b6b、14px、tabular-nums；可選取複製，試按既有支援連結。
- 工程師紀錄：global pass: packages/core/src/web/app/components/dialogs/Alert.module.scss；Dropped by specification. Dialogs already shipped the error-code typography and spacing in the merged Alert.

### 跨表面進度數字

**99-54 同一進度在機器列表多出小數零**（P2，完成）

- 作法：在 DeviceSelector 的進度欄用目前語系對應 BCP-47（例如 se→sv、kr→ko）的 Intl.NumberFormat 格式化百分數數值，minimumFractionDigits:0、maximumFractionDigits:1，再接既有百分號；保留非整數精度，整數顯示 42%，並採 tabular-nums。
- 驗收：zh-TW 的 0.42、0.425 依序顯示 42%、42.5%，de 第二例為 42,5%；頂列保持原精度。

### 標頭的機器命令

**99-R1 將兩個歷史入口固定在標頭**（P1，完成）

- 作法：移除 Tabs 下方 24px 按鈕列及 8+1+8px 外距／框線。標頭右側依序放重送、工作紀錄、關閉，32px 高、按鈕距 4px、關閉前距 12px；機名可用寬 <120px 時兩入口一起收為圖示，手機 44px。
- 驗收：三頁各只有一組入口，點擊或按 Enter 分別開啟原 560／720px 視窗。關閉返回原鈕，按鈕上拖曳不移動儀表板。

### 工作頁維護提醒

**99-R2 將到期提醒與儲存錯誤移至工作內容頂端**（P1，完成）

- 作法：MaintenanceReminder 放到工作內容首位，save_failed 在前、到期卡在後，區塊間距 12px。新提示出現僅重設中段 scrollTop=0；圖槽先縮至 96px，再捲內容。
- 驗收：1024×768、1280×768 皆可見第一張卡及完整控制列；按稍後回到工作分頁，同日重新進入不重複。模擬僅 saveFailed、兩卡共存及通知同時出現。

### 儀表板連線狀態

**99-R3 失聯時標示正在重新連線**（P1，完成）

- 作法：isConnectionLost 為 true 時標頭顯示 device.reconnecting、12px LoadingOutlined、#6b6b6b/#f5f5f5；最後有效進度改 #bfbfbf 並停止掃光，控制鍵仍依最後 report。
- 驗收：從 RUNNING 42% 斷線仍見可用停止與暫停、靜止灰條；若設備回報 RECONNECTING，停止可用而暫停停用。重試／取消沿原流程。

### 工作頁圖槽

**99-R4 統一工作預覽邊線**（P2，完成）

- 作法：工作預覽的 1px #bbb 內描邊 → 1px solid #e0e0e0、radius:4px，維持圖槽實際占用尺寸。
- 驗收：在 100% 縮放時四邊皆 1 CSS px，圖槽為 #f0f0f0；檔案縮圖仍無框。

### 儀表板與共用翻譯

**99-R5 補齊工作紀錄入口的語系字典**（P0，完成）

- 作法：21 個缺少 job_history 的語言包建立完整可讀的區塊，兩個入口鍵採各語系定案譯文，其餘沿用完整英文基底或既有譯值。en／zh-tw 保留；兩個顯示名稱、Tooltip、aria-label 共用鍵。
- 驗收：23 個語系逐一掛載 Monitor 並打開兩個入口，沒有 undefined 或讀取例外。以 de、el 在 1280／1024／768 實測標頭和焦點。

### 工作頁中止

**99-R6 拉開中止符號與停用停止鍵**（P1，完成）

- 作法：中止使用 14px ExclamationCircleFilled #874d00 及有效回報值。保留固定尾標欄與 16px 欄距，未收到比例仍顯示中止符號，色軌留空。
- 驗收：同列時圖示墨跡右緣到停止按鈕邊框 ≥16px；窄版分行時垂直行距 8px，符號仍與軌道置中。

## 統一規格（設計定稿）

以下為設計師定稿的共同尺寸、間距與色彩規格。


| 元素 | 桌面 | 窄版／例外 |
|---|---|---|
| 字體與字級 | 繼承根 ConfigProvider 的 Helvetica Neue 系統後備。標題 600 16/24，內容、控制與頁籤 400 14/20（Ant 按鈕文字 14/22），作用頁籤 600，輔助資訊 400 12/16。 | 機器狀態 500 12/20；需比對的比例、時間、錯誤碼採 tabular-nums。長字串換行或依指定欄位省略，保留原字級。 |
| 控制高度與圓角 | 文字按鈕高 32、radius 6；圖示鍵 32×32、radius 4；標籤最小高 24、radius 4。對話框 radius 8。 | 視窗 ≤600 時儀表板所有可操作按鈕至少 44 高、純圖示 44×44；短螢幕仍留捲動入口。主選單一般列 28。 |
| 圖示與節奏 | 文字鍵 14px 圖、圖文距 8；32px 關閉鈕內圖 16。組內 8、群間 16、同級區塊 12、左右內距 24。 | 標頭雙命令內距 8、鍵與鍵距 4、關閉前 12。窄版左右內距 16。圖示依墨跡中心校正。 |
| 對話框與工作圖 | 視窗底 #fff、內容主字 #1e1e1e、次字 #6b6b6b（白底 5.33:1）、分隔線 #e0e0e0、圖槽 #f0f0f0。 | 工作圖有 1px 內描邊；檔案縮圖與相機槽沒有框。隔線與淺底只分區，操作另靠文字、圖示及鍵盤焦點辨認。 |
| 選取與操作 | 選取線／進度 #1677ff；作用文字與焦點 #0958d9。主要按鈕一般／hover／pressed 為 #0958d9／#003eb3／#002c8c，白字；危險描邊鈕 #cf1322／#a8071a／#820014。 | 次要鈕 #1e1e1e／白底、border #d9d9d9；hover 淺灰底 #f5f5f5，按下淡藍 #e6f4ff；文字、圖示工具按各自規格。disabled 採 Ant 的停用色與邊框。編輯器 Go 黃 #f6c026，畫布選取 #1677ff。 |
| 焦點、動態 | focus-visible 2px #0958d9；獨立鈕 outline-offset:2px，格子與選單用內框。預設保留 Ant 過渡。 | 已知 100%、暫停、失聯、終止和 reduced-motion 無進度掃光；reduced-motion 下 spinner 顯示靜態圖示並保留狀態文字。 |

| 狀態標籤 | 字／底 | 對比（WCAG sRGB） |
|---|---|---:|
| 執行、上傳 | #0958d9／#e6f4ff | 5.50:1 |
| 待命、工作成功 | #237804／#f6ffed | 5.44:1 |
| 暫停、中止 | #874d00／#fff7e6 | 6.37:1 |
| 警報／致命錯誤 | #cf1322／#fff1f0 | 5.07:1 |
| 離線、未明、重連 | #6b6b6b／#f5f5f5 | 4.89:1 |

標籤採 inline-flex、align-items:center、gap:4px、padding:2px 8px、border:0、radius:4px。選擇器以 `getMachineStatusColor` 的機器狀態色選配對。工作頁可把已完成的**工作結果**表為綠色。頂列深底的設備圓點沿用原有圖例；可點的離線名稱 #a6a6a6 對 #333333 為 5.19:1。
