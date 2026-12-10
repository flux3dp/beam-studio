# 96 設計精修：對話框、提示訊息與偏好設定

2026-12-11 的設計精修。由 Codex（gpt-6.2-astra，xhigh）擔任資深 UI 設計師，依每個畫面的實際截圖與量測逐項審視外觀、間距、對齊、字級與色彩；另一位設計師（Opus）獨立複審後，由原設計師定稿成工程規格；最後由 Codex 改任資深前端工程師實作。跨區共用的樣式（全站主題、焦點色、共用元件）集中在最後一輪由同一位工程師處理。

## 摘要

- 共 64 項：決定實作 59 項、保留為產品提案 4 項、撤回 1 項。
- 實作結果：完成 56 項、部分完成 3 項、未實作 0 項。
- 優先度：P0 1 項、P1 31 項、P2 32 項。
- Commit：3806b07fc, 226403675, 4911ca76f, dd622120a

## 第二次回饋後的調整（91-5，2026-12-11）

產品負責人檢視設計精修的結果後指出：為了對比，很多地方的顏色變得沉重剛硬，原本應該更明亮輕盈；希望在小細節加入一點精緻的設計，但精修往實用主義走得太遠，少了開心創作的感覺；進度條原本的漸層也不見了。因此先把共用色彩改回原本的亮藍與淺色欄位邊線（主要色 `#1677ff`、滑過 `#4096ff`、按下 `#0958d9`、欄位邊線 `#d9d9d9`、焦點 `#0091ff`），再由 Fable 逐張比對「調整前｜精修後｜這次」重新調整這一區。精修所做的版面、對齊、截斷與觸控範圍修正全部保留。

**下面各項與本文件其餘部分的色碼、字重或對齊規格不一致時，以這一節為準。**

| 對應項目 | 類型 | 調整 | 低於對比標準的地方 |
| --- | --- | --- | --- |
| — | 改回 | 材質測試產生器：欄頭（列 Y 軸、欄 X 軸、功率、速度）回到原本的 #7c7c7c。 | 欄位標題 #7c7c7c、12-14px，在白底上為 4.1:1（低於 4.5:1），為精修前的值。 |
| 96-38 | 改回 | 分段進度條恢復藍到綠的漸層：漸層鋪滿整條軌道，進度走到哪露到哪，100% 才到綠色，和調整前相同；軌道底色回到較淡的灰。 | 進度條的綠色末端（#87d068）對淺色軌道約 1.8:1；旁邊的百分比呈現數值。 |
| 96-38、96-37 | 新細節 | 進度條加上細節：上緣一道淡淡的高光、下方柔和的藍色光暈、軌道略帶內凹；百分比數字固定寬度，數字變動時進度條長度不會跳。 | — |
| 96-40 | 新細節 | 不定進度的轉圈圈換成與進度條同色的藍綠漸層環，尾端漸淡、前端是圓頭；系統設定為減少動態效果時轉得較慢。不再使用手機元件庫的轉圈元件。 | 圓環尾端依設計漸變為透明；下方訊息說明正在進行的事。 |
| 96-39 | 調輕 | 兩種進度視窗的小技巧統一成同樣的小字灰色說明，預留兩行高度，換下一則時視窗高度不會跳；不定進度視窗的小技巧置中。 | — |
| 96-37 | 調輕 | 修正既有問題：手機寬度下，進度訊息裡沒有空格的長路徑會超出視窗右緣，現在會在視窗內換行。 | — |
| 96-33、96-8 | 改回 | 提示視窗的按鈕修回藍色主按鈕與白色次按鈕。精修時把舊的樣式名稱傳給按鈕，主題改回亮藍後，舊的全域樣式把確定鍵變成深灰色、較高、圓角較小的方塊。 | — |
| 96-34 | 改回 | 錯誤代碼與「處理時間較久」的說明回到原本較淡的輔助灰。 | #7c7c7c 在白底上為 4.2:1（12 px 文字），低於 4.5:1。 |
| 96-18、96-29 | 改回 | 偏好設定左側（手機為上方標籤）選中的分類回到亮藍底白字的色塊，帶一點柔和陰影；滑鼠移入與按下改用淡淡的灰色，不再用外框線。 | 白字在 #1677ff 上為 4.1:1；在滑過藍 #4096ff 上為 3.0:1（14 px 標籤）。 |
| 96-21、96-17、96-22 | 調輕 | 偏好設定的卡片恢復輕微陰影與較淡的邊線，卡片內各列之間的分隔線改淡；分組、列高與控制項靠右對齊都保留。 | 卡片邊緣 #e8e8e8 與列分隔線 #f0f0f0 是裝飾性分隔，遠低於 3:1。 |
| 96-25 | 改回 | 連線設定的 IP 欄位移入與聚焦時回到一般輸入欄的藍色（不再用深藍），加減按鈕移入時用較亮的藍。 | — |
| 96-14、96-15、96-10 | 改回 | 文件設定的模式選擇器（Roller／Chuck、自動送料／手動）選中的項目恢復藍色細框與藍字；說明與齒輪按鈕移入時改用很淡的底色，卡片內分隔線改淡。 | 所選分段的標籤 #1677ff 在白底上為 4.1:1（設計精修因此移除了它）；邊緣與位置也標示了選擇。 |
| 96-44、96-55、96-46 | 改回 | 關於視窗、社群追蹤、登入的「忘記密碼」與元素面板的分類連結回到亮藍色；關於視窗的備用文字框邊線改回淡灰。 | 連結藍 #1677ff 在白底上為 4.1:1；關於與登入連結也有底線。 |
| 96-54 | 調輕 | 評分視窗的空星星改成較細、較淡的外框，選中的星星帶一圈細細的金色邊；鍵盤焦點框改用亮藍。 | 空星外框 #8c8c8c 在白底上為 3.4:1（高於 3:1）。 |
| 96-50、96-57 | 改回 | 快捷鍵的替代鍵位、連線疑難排解的步驟計數、我的素材說明、配方預覽尺寸、已選項目格與返回鍵的灰字回到原本較淡的輔助灰。 | #7c7c7c 在白底上為 4.2:1，在淺灰面板上約 3.9:1，對 12 px 文字而言低於 4.5:1。 |
| — | 改回 | 陣列、QR 碼與配方產生器的錯誤訊息回到較亮的紅色。 | #ff4d4f 在白底上為 3.3:1，#fe4348 為 3.4:1，對 12-14 px 錯誤文字而言低於 4.5:1。 |

保留精修結果的地方：

- 保留設計精修的進度對話框版面，包括固定 520 px 寬、14/20 訊息、百分比對齊進度條、提示以 12 px #6b6b6b 說明文字呈現：因為產品負責人要求保留這些版面修正；提示是真正要閱讀的內容，所以維持可閱讀的灰色。
- 保留警示框版面，包括圖示對齊第一行、核取方塊與連結縮排於文字下、600 px 以下按鈕堆疊、按鈕最小寬度 60 px、嚴重程度圖示用主題狀態色：因為這些是對齊與行為修正，圖示顏色已依重設後的主題。
- 保留偏好設定結構，包括分組卡片、一致的列高、靠右對齊的控制項、8 px 卡片圓角、#6b6b6b 說明文字：因為結構要維持，說明文字的灰色已比精修前淡。
- 保留文件設定的各列、32 px 說明與齒輪點擊範圍、直立的提示文字：因為這些是對齊與點擊範圍修正。
- 保留關於對話框的兩段式版面與灰色建置資訊，以及登入對話框的尺寸與間距：因為改版項目 96-44 與 96-45 至 96-47 屬版面工作，不涉及顏色。
- 保留各處 2 px 鍵盤焦點外框（含黃色登入條）：因為這是需求說明要保留的焦點修正。
- 保留條碼／QR Code 產生器的分段控制項為中性樣式（無藍色邊緣）：因為其外觀來自其他分組負責的共用產生器樣式，只改這個對話框會讓各產生器不一致。
- 保留印章範本圖塊靜止時的透明邊框：因為比灰色圖塊上原本的灰框更乾淨，只還原了滑過顏色。

這一輪沒有看到的畫面或狀態：

- Electron 桌面版：只看了 127.0.0.1:8091 上的網頁版。
- 實際機器作業（上傳、校正）中的進度對話框：只透過 progress caller 以示範數值開啟。
- 動態效果：進度條的移動光澤、轉圈圖示的旋轉與減少動態效果時的速度，都只依靜態圖判斷。
- 深色外觀（若已啟用）未查看。
- 連線問題指南：我的擷取無法開啟它，所以步驟計數器的灰色未在畫面上驗證。
- 元素圖塊滑過、我的素材、印章範本選擇器、拼圖檢視模式按鈕、陣列／QR Code／配方錯誤文字、已選項目欄位與返回按鈕：只改了數值，未拍新圖。
- 元素抽屜的登入條只在 1440 寬檢查（靜止、滑過、按下、鍵盤焦點）；拼圖列的滑過也只在 1440 檢查。
- 語言：進度對話框以繁體中文在 375/768/1280 檢查，英文與德文在 1280；警示框以中文在 375 與 1280；偏好設定與文件設定以中文在 375/768/1280。其他語言未檢查。
- 設計精修欄使用第 6 輪的圖，部分拍攝於設計精修最後幾次提交之前（例如其文件設定仍顯示設計精修後來移除的藍色分段邊緣）。帶核取方塊的警示框沒有設計精修圖，所以該比較只有精修前與現在。

## 重新設計

### 96-17 一般設定四列共用一張卡

- 決定：實作；實作：完成
- 作法：General 內四個 Wrapper 合為一個既有 Wrapper，依序放語言、可用時的通知、首頁橫幅、RetentionSetting；Electron 的 AboutInfo＋自動更新獨立在前。卡片 1px #e0e0e0、圓角 8、無陰影，列高至少 48px；第四列的 105×32px 數字欄與範圍靠右對齊。
- 驗收：1280×768 一般卡寬 572px，四列、三條線；375px 最後一欄仍是 105×32px。逐一核對無通知 API、Electron 額外卡及工作數降低的套用確認。
- 定稿說明：合併版第四列已掛入 General.tsx:83；保留 SettingsCard／Fragment 的條件。
- 工程師紀錄：Grouped the General fields in one list card, retaining the conditional Appearance and notification rows and the separate desktop About/update card. The phone shell flexes its body within min(636px,100dvh - 64px). The locale resolver uses existing English strings for missing history and reset resources, including the confirmation opened outside Preferences.

### 96-44 將版本識別與授權說明分行排版

- 決定：實作；實作：完成
- 作法：About 的 7＋12 欄改為 64px（手機 48px）＋minmax(0,1fr)、gap 16、align-items:start；版本為可選取的 14/22 w400，授權段獨立滿寬。手機兩鍵自然寬總和加 8px 超過頁尾時，同時改為全寬直排、高至少 40px；一般 X top 16px，次要鍵邊 #d9d9d9。
- 驗收：依五種視窗驗收版本識別、兩個連結、單行日期及可複製文字。375px 希臘文兩鍵皆寬 311px、gap 8、高 ≥40px；中文同寬視窗維持右對齊並排。測成功、處理中與剪貼簿拒絕。
- 定稿說明：舊希臘文稿兩列寬度不同；採文字實寬判斷，品牌圖靠首行頂緣。
- 工程師紀錄：Built the 64px/48px identity grid, selectable version and date, full-width licence, scrollable feedback and naturally wrapping phone actions. Preserved diagnostics, clipboard fallback, live status and link destinations.


## 問題一覽

| ID | 介面 | 問題 | 優先 | 類型 | 決定 | 實作 |
| --- | --- | --- | --- | --- | --- | --- |
| 96-1 | 標準視窗／標題與關閉鍵 | 關閉圖示比標題高 4 px | P1 | 對齊 | 實作 | 完成 |
| 96-2 | 標準視窗／主要文字按鈕 | 主按鈕移入後白字對比降至 2.99 | P1 | 色彩 | 實作 | 完成 |
| 96-3 | 共用／鍵盤焦點 | 淺藍焦點框在灰底上消失 | P1 | 狀態 | 實作 | 完成 |
| 96-4 | 共用／可操作欄位邊界 | 空白欄位與未勾選框的邊界太淡 | P1 | 色彩 | 實作 | 部分完成 |
| 96-5 | 共用／關閉狀態的開關 | 關閉的開關看起來像停用 | P1 | 狀態 | 實作 | 部分完成 |
| 96-6 | 共用／手機視窗邊距 | 相鄰視窗的手機邊界來回跳動 | P1 | 一致性 | 實作 | 完成 |
| 96-7 | 首次同意／統計插圖 | 啟動同意圖佔了一整列空間 | P2 | 間距 | 實作 | 完成 |
| 96-8 | 首次同意與共用 Alert／文字按鈕 | 單字按鈕比其他確認鍵窄 | P2 | 尺寸 | 實作 | 完成 |
| 96-9 | 文件設定／機型、解析度與開始於 | 選單左緣隨機型名稱移動 | P1 | 對齊 | 實作 | 完成 |
| 96-10 | 文件設定／卡片列及分隔線 | 欄位與線條落在小數座標 | P2 | 間距 | 實作 | 完成 |
| 96-11 | 文件設定／區段標題 | 標題與前後群組等距 | P2 | 層級 | 實作 | 完成 |
| 96-12 | 文件設定／DPI 變更提示 | 更新提示與欄名搶同一層級 | P2 | 字級 | 實作 | 完成 |
| 96-13 | 文件設定／旋轉軸及送料摘要 | 摘要斜體讓中文與數字的軸線分離 | P2 | 字級 | 實作 | 完成 |
| 96-14 | 文件設定／模式選擇器 | 藍色模式名稱對白底不足 | P1 | 色彩 | 實作 | 完成 |
| 96-15 | 文件設定／列印設定齒輪 | 齒輪與相鄰說明鈕點擊面積不一 | P1 | 尺寸 | 實作 | 完成 |
| 96-16 | 文件設定／beamo 開蓋模式 | 同名開關呈現看似相反的值 | P1 | 一致性 | 保留為提案 | — |
| 96-17 | 一般／設定卡群 | 一般設定四列共用一張卡 | P1 | 重新設計 | 實作 | 完成 |
| 96-18 | 分類側欄／選中、移入與按下 | 導覽藍與選項的選中語意分歧 | P1 | 狀態 | 實作 | 完成 |
| 96-19 | 分類側欄／項目高度 | 側欄的列距逐行偏離 4 px 格線 | P2 | 間距 | 實作 | 完成 |
| 96-20 | 內容／分類標題及次標題 | 分類標題底緣落在 .42 px | P2 | 字級 | 實作 | 完成 |
| 96-21 | 內容／設定卡表面 | 內嵌卡片與浮動視窗都帶投影 | P2 | 層級 | 實作 | 完成 |
| 96-22 | 內容／單行列節奏 | 同卡的單行列高從 40 到 57 px | P1 | 間距 | 實作 | 完成 |
| 96-23 | 內容／附說明的列 | 說明行把開關推離欄名 | P1 | 對齊 | 實作 | 完成 |
| 96-24 | 內容／一般標籤及說明 | 同級標籤行高與欄值不同 | P2 | 字級 | 實作 | 完成 |
| 96-25 | 連線／機器 IP 欄 | 同窗的 IP 欄比其他輸入欄高 8 px | P2 | 尺寸 | 實作 | 完成 |
| 96-26 | 側欄／平板內容欄 | 平板設定表單被固定側欄吃掉三分之一 | P1 | 尺寸 | 實作 | 完成 |
| 96-27 | 操作列／取消與套用 | 偏好設定的按鈕間隔較其他視窗寬 | P2 | 間距 | 實作 | 完成 |
| 96-28 | 未套用確認／問題句 | 放棄變更的問題句缺少標題層級 | P2 | 層級 | 實作 | 完成 |
| 96-29 | 手機／分類標籤 | 手機分類標籤比動作鍵更擁擠 | P2 | 尺寸 | 實作 | 完成 |
| 96-30 | 共用 Alert／嚴重性圖示 | 圖示中心比訊息首行低 3 px | P1 | 對齊 | 實作 | 完成 |
| 96-31 | 共用 Alert／勾選框及外部連結 | 補充動作落在圖示欄下方 | P1 | 對齊 | 實作 | 完成 |
| 96-32 | 共用 Alert／連結圖示 | 外部連結的箭頭距離算了兩次 | P2 | 圖示 | 實作 | 完成 |
| 96-33 | 未儲存變更／三鍵操作列 | 三個決策按鈕高度只剩 24 px | P1 | 尺寸 | 實作 | 完成 |
| 96-34 | 共用 Alert／錯誤代碼文字 | 錯誤代碼的灰字比同欄提示更淡 | P1 | 色彩 | 實作 | 完成 |
| 96-35 | 共用 Alert／長路徑 | 路徑在檔名首字母後斷行 | P2 | 字級 | 撤回 | — |
| 96-36 | 錯誤與通知／狀態色 | 警示與浮動訊息採同一組狀態色 | P1 | 色彩 | 實作 | 完成 |
| 96-37 | 分段進度／進度條及比例 | 進度比例與條尾距離過大 | P2 | 對齊 | 實作 | 完成 |
| 96-38 | 分段進度／填色 | 未完成的進度已漸變成成功綠 | P1 | 色彩 | 實作 | 完成 |
| 96-39 | 分段進度／輪播提示 | 單行小技巧下方多留一行空白 | P2 | 間距 | 實作 | 完成 |
| 96-40 | 不定進度／慢速提示及隱藏 | 等待變久後卡片才突然變寬 | P1 | 尺寸 | 實作 | 完成 |
| 96-41 | 不定進度／空操作列 | 隱藏的按鈕仍留下操作列邊距 | P2 | 間距 | 實作 | 完成 |
| 96-42 | 浮動訊息／頂部定位 | 第一則通知蓋住文件名稱 | P0 | 層級 | 實作 | 完成 |
| 96-43 | 浮動訊息／多則堆疊 | 每則訊息之間留出過大的空帶 | P2 | 間距 | 實作 | 完成 |
| 96-44 | 關於 Beam Studio／識別與說明 | 將版本識別與授權說明分行排版 | P1 | 重新設計 | 實作 | 完成 |
| 96-45 | 登入／OAuth 與輸入欄 | 登入供應商按鈕右緣短 1 px | P2 | 對齊 | 實作 | 完成 |
| 96-46 | 登入／帳號用途與選項 | 登入說明及選項字體另成一套 | P2 | 字級 | 實作 | 完成 |
| 96-47 | 登入／記住我 | 勾選框沒有對齊輸入欄 | P2 | 對齊 | 實作 | 完成 |
| 96-48 | 登入與 FLUX+／實心動作 | 帳號登入沿用了購買按鈕的黃色 | P1 | 一致性 | 保留為提案 | — |
| 96-49 | FLUX+ 警示／插圖及說明 | 插圖前後留白壓過方案說明 | P1 | 層級 | 實作 | 完成 |
| 96-50 | 快捷鍵／替代鍵位 | 替代鍵位的小灰字未達文字對比 | P1 | 色彩 | 實作 | 完成 |
| 96-51 | 更新內容／編號列表 | 編號與多行更新說明節奏不一 | P2 | 字級 | 實作 | 完成 |
| 96-52 | 公告／勾選區 | 不再顯示與閱讀動作離得太遠 | P2 | 間距 | 實作 | 完成 |
| 96-53 | 網路檢測／IP 表單尾端 | 輸入框到操作列的距離加倍 | P2 | 間距 | 實作 | 完成 |
| 96-54 | 評分／空星星 | 零分狀態的星形幾乎融入白底 | P1 | 圖示 | 實作 | 完成 |
| 96-55 | 社群追蹤／三欄 QR 說明 | 社群說明行距太緊，連結太淡 | P1 | 字級 | 實作 | 完成 |
| 96-56 | 手勢教學／說明、頁次、底列 | 簡短教學被固定的說明高度撐散 | P2 | 間距 | 實作 | 完成 |
| 96-57 | 連線疑難排解／步驟計數 | 淺灰步驟字在灰底未達 AA | P1 | 色彩 | 實作 | 完成 |
| 96-58 | 連線疑難排解／內文 | 全頁說明繼承了低對比灰字 | P1 | 色彩 | 實作 | 部分完成 |
| 96-R1 | 文件設定／旋轉軸、列印列的附屬圖示 | 齒輪與問號是兩套圖示語言 | P2 | 圖示 | 實作 | 完成 |
| 96-R2 | 共用 Alert／訊息文字字型 | Alert 訊息另寫了一份缺 Open Sans 的字型堆疊 | P2 | 字級 | 實作 | 完成 |
| 96-R3 | 偏好設定／一般／Finished jobs to keep（新列） | 新數字欄與其他數字欄規格不一 | P1 | 一致性 | 實作 | 完成 |
| 96-R4 | 未儲存變更／手機直排三鍵 | 手機直排時破壞性動作排在最上方 | P2 | 層級 | 保留為提案 | — |
| 96-R5 | 首次同意／窄寬問句 | 問句在 375 寬只剩「嗎？」掉到第二行 | P2 | 字級 | 實作 | 完成 |
| 96-R6 | 偏好設定／手機標題 | 手機標題「設定」與桌面「偏好設定」不同名 | P2 | 一致性 | 保留為提案 | — |

## 沒有完成的項目

| ID | 問題 | 狀態 | 原因 |
| --- | --- | --- | --- |
| 96-4 | 空白欄位與未勾選框的邊界太淡 | 部分完成 | global pass: packages/core/src/web/app/router.tsx；【2026-12-11 依產品負責人意見重做】欄位、下拉選單與核取方塊的邊線改為 #cccccc（設計規格為 #8c8c8c），下拉箭頭維持 #8c8c8c；滑鼠移入與焦點狀態不變。集中在 designTokens/manifest.ts 的 control-border-raised，可一處改回。　原紀錄：Mapped outlined fields, select arrows and unchecked checkboxes to the raised functional border and the exposed gray surface to control-border. Removed ConfigPanel's arrow colour. Focus uses the visible control and status edges retain the severity colour. Both hosts now leave the border and background of Ant text inputs to their component theme. |
| 96-5 | 關閉的開關看起來像停用 | 部分完成 | global pass: packages/core/src/web/app/router.tsx；【2026-12-11 依產品負責人意見重做】關閉的開關改為 #bfbfbf、滑過 #8c8c8c（設計規格為 #8c8c8c／#6b6b6b）；在 manifest.ts 的 switch-off、switch-off-hover。　原紀錄：Set the off/on switch tracks, handle and hover states at component scope. Replaced the layer panel and advanced modal's local switch colours. Added the stronger inner edge where the off switch sits on exposed gray. Both hosts use the stronger functional border for switches directly on the app gray. |
| 96-58 | 全頁說明繼承了低對比灰字 | 部分完成 | Set guide body copy and numbered IP instructions to #333 at 14/22px, and the step counter to tertiary gray. The current guide has no separate image-caption elements to recolour.；Dropped by specification. The troubleshooting page already has the settled body and step-number styles and has no separate caption element. |

## 保留為提案或撤回的項目

| ID | 問題 | 決定 | 說明 |
| --- | --- | --- | --- |
| 96-16 | 同名開關呈現看似相反的值 | 保留為提案 | 複核同意，採用原規格。 |
| 96-35 | 路徑在檔名首字母後斷行 | 撤回 | 任意 HTML／ReactNode 共用此處，既有斷行已防溢出，插字可能改變複製結果。 |
| 96-48 | 帳號登入沿用了購買按鈕的黃色 | 保留為提案 | 帳號與付費共用品牌殼，黑字對黃底 14.57:1；色彩角色由產品與品牌決定。 |
| 96-R4 | 手機直排時破壞性動作排在最上方 | 保留為提案 | 三鍵重新排序會改變觸及、Tab 與讀屏順序。 |
| 96-R6 | 手機標題「設定」與桌面「偏好設定」不同名 | 保留為提案 | 兩個標題引用不同語言鍵，統一名稱需產品核定。 |

## 各項作法與驗收

### 標準視窗／標題與關閉鍵

**96-1 關閉圖示比標題高 4 px**（P1，完成）

- 作法：兩端標準 .ant-modal-close 的 top 12→16px，right 12px、32×32、標題預留 32px；偏好兩種頁首明訂 top 12px。無 Ant header 的 FLUX+ 殼設 top 12px，登入內容的自繪 h2 首行中心為距頂 32px，登入專屬規則設 top 16px。
- 驗收：量標題首個 24px 行盒與 X 墨框中心，誤差 ≤0.5px；標準殼距頂 16、偏好 12，FLUX+ 無標題時四邊不遮住圖或按鈕。

### 標準視窗／主要文字按鈕

**96-2 主按鈕移入後白字對比降至 2.99**（P1，完成）

- 作法：根 ConfigProvider 的 components.Button 設 colorPrimary #0958d9、colorPrimaryHover #0050b3、colorPrimaryActive #003eb3、白字；根 token.colorPrimary 為 #1677ff。局部品牌 Button 明訂其自身三態，避免繼承根 Button 覆寫。
- 驗收：在一般、初始化與工作重送各抽一顆 enabled primary，三態白字對比分別 6.16、7.50、8.97:1；另抽 Go、首頁品牌鍵與登入核對原品牌色。

### 共用／鍵盤焦點

**96-3 淺藍焦點框在灰底上消失**（P1，完成）

- 作法：兩端淺底 focus-visible 用 2px solid #0958d9、offset 2px，根 lineWidthFocus 4→2；同步 SCSS 與 TS 欄底色並命中 Ant 實際繪框節點。深色 TopBar 用 #0091ff，會裁框的按鈕內縮 2px，黃底 Go 內框用 #0958d9；文字欄保留單一 active 邊。
- 驗收：用 Tab 巡過按鈕、開關、Segmented、勾選框與自繪鍵；每處恰一圈 2px，頂列左右端完整可見。打字欄只見一道 active 邊，點擊後不殘留鍵盤外圈。

### 共用／可操作欄位邊界

**96-4 空白欄位與未勾選框的邊界太淡**（P1，部分完成）

- 作法：根 components 的 Select／Input／InputNumber／Checkbox 設 colorBorder #8c8c8c，Select.colorTextQuaternary 同色；outlined 欄位 hover／active 邊用 #1677ff／#0958d9，disabled 沿用原元件狀態。次要 Button.defaultBorderColor 鎖定 #d9d9d9。
- 驗收：在一般表單、右側面板及 Prompt 抽查 computed style。白底 enabled outlined 邊與選單箭頭 #8c8c8c（3.36:1），同排取消鍵邊 #d9d9d9；停用與錯誤樣式可分辨。
- 工程師紀錄：global pass: packages/core/src/web/app/router.tsx；【2026-12-11 依產品負責人意見重做】欄位、下拉選單與核取方塊的邊線改為 #cccccc（設計規格為 #8c8c8c），下拉箭頭維持 #8c8c8c；滑鼠移入與焦點狀態不變。集中在 designTokens/manifest.ts 的 control-border-raised，可一處改回。　原紀錄：Mapped outlined fields, select arrows and unchecked checkboxes to the raised functional border and the exposed gray surface to control-border. Removed ConfigPanel's arrow colour. Focus uses the visible control and status edges retain the severity colour. Both hosts now leave the border and background of Ant text inputs to their component theme.

### 共用／關閉狀態的開關

**96-5 關閉的開關看起來像停用**（P1，部分完成）

- 作法：根 components.Switch 設 handleBg #fff、colorTextQuaternary #8c8c8c、colorTextTertiary #6b6b6b，checked #1677ff、hover #4096ff；按下保留 Ant 拇指伸長，disabled 沿用 Ant opacity。
- 驗收：在文件、一般偏好與 VariableText 分別切換，以正常和 small 尺寸驗算兩個 off 色及 on 色；停用 hover 不換軌道、不移動拇指。
- 工程師紀錄：global pass: packages/core/src/web/app/router.tsx；【2026-12-11 依產品負責人意見重做】關閉的開關改為 #bfbfbf、滑過 #8c8c8c（設計規格為 #8c8c8c／#6b6b6b）；在 manifest.ts 的 switch-off、switch-off-hover。　原紀錄：Set the off/on switch tracks, handle and hover states at component scope. Replaced the layer panel and advanced modal's local switch colours. Added the stronger inner edge where the off switch sits on exposed gray. Both hosts use the stronger functional border for switches directly on the app gray.

### 共用／手機視窗邊距

**96-6 相鄰視窗的手機邊界來回跳動**（P1，完成）

- 作法：兩端在 max-width:599.98px 將普通 .ant-modal 的 max-width 設 calc(100vw - 32px)、margin-inline:auto；Draggable 內包的 95vw 同步改為 calc(100vw - 32px)。分段進度移除 innerWidth 與 inline minWidth、width=520，帳號手機 width 320→400 再由上限裁至 343px，快捷鍵保留已有的 32px 限寬。
- 驗收：375px 普通寬殼 343px、左右各 16px，窄進度為 240px。旋轉後重測，文件可拖動且不溢出，帳號有無 banner、快捷鍵與分段進度都通過。

### 首次同意／統計插圖

**96-7 啟動同意圖佔了一整列空間**（P2，完成）

- 作法：renderIcon 的 img 改用 .illustration，display:block、height:60→48px、width:auto、max-width:100%、object-fit:contain、margin:15px 0→8px auto 12px；移除頂層舊 .icon 規則，保留訊息區 28px 圖示。
- 驗收：首次同意圖 bounds 高 48px、左右空間差 ≤1px，實測上距 8、下距 12；另開含 severity 的 Alert，圖示仍為 28px。

### 首次同意與共用 Alert／文字按鈕

**96-8 單字按鈕比其他確認鍵窄**（P2，完成）

- 作法：對 .footer 文字動作加 min-inline-size:60px，原 46 → 60；長譯名自然增寬，單行 32px，手機觸控 40px。
- 驗收：同意的「是／否」桌面各 60×32px，375px 各至少 60×40px；長譯名完整，Tab／Enter 仍對應原動作。

### 文件設定／機型、解析度與開始於

**96-9 選單左緣隨機型名稱移動**（P1，完成）

- 作法：桌面只對 .control.ant-select 及包 Select 的直接控制容器設 flex:0 0 228px、width:228px、min-width:0，容器內的 Select 填滿；欄間 8px，標籤可折行。手機恢復 min-width:50%、flex-basis:auto 與機型／尺寸分組換行。
- 驗收：440px 文件殼內模型、DPI 與起點三欄左緣相差 ≤0.5px；兩款 Beambox 的名稱與尺寸在繁中桌面單行。切德文及 375px，文字完整、無水平捲動。

### 文件設定／卡片列及分隔線

**96-10 欄位與線條落在小數座標**（P2，完成）

- 作法：.row padding:6px 5% → 8px 20px，min-height 保持 48px；::after 的 left/right:5% → 20px、bottom:-1px → 0，≤599.98px 三處水平值同步改 16px。
- 驗收：同一卡列左右內距與分隔線端點，桌面各 20px、手機各 16px；連續單行列高 48px，線落在本列最後 1px。

### 文件設定／區段標題

**96-11 標題與前後群組等距**（P2，完成）

- 作法：保留各卡間 gap:12px；.separator margin-block:4px -4px，使前距 16px、後距 8px，font-weight:bold → 600、line-height:22px → 20px、white-space:nowrap → normal。
- 驗收：量上一卡到小標 16px、小標到下一卡 8px；長語言完整換行，標題 computed font 600、line-height 20px。

### 文件設定／DPI 變更提示

**96-12 更新提示與欄名搶同一層級**（P2，完成）

- 作法：.hint 改 color:#6b6b6b、line-height:18.86px → 20px；保留 4px 前距、完整提示與跨欄寬度。
- 驗收：展開 DPI 提示，font-size 12、line-height 20px、顏色 #6b6b6b；提示與前列相隔 4px。

### 文件設定／旋轉軸及送料摘要

**96-13 摘要斜體讓中文與數字的軸線分離**（P2，完成）

- 作法：.desc font-style:italic → normal、color:#6a6a6a → #6b6b6b、line-height → 20px；.sub 在選擇器後加 4px，上下成組；數值及單位既有 nowrap 照用。
- 驗收：旋轉與送料摘要字為直體 12/20px，距選擇器 4px，窄寬數字與單位在同一行。

### 文件設定／模式選擇器

**96-14 藍色模式名稱對白底不足**（P1，完成）

- 作法：Segmented.itemSelectedColor:#1890ff→#0958d9；白底選中項改內側 1px #1677ff，鍵盤焦點另以 2px #0958d9 圈出 focused 項。
- 驗收：選中項深藍字對白 6.16:1、內側選中邊 1px；以方向鍵及 Tab 切換時另見 2px 焦點。

### 文件設定／列印設定齒輪

**96-15 齒輪與相鄰說明鈕點擊面積不一**（P1，完成）

- 作法：.icon-button 加 inline-size/block-size:32px、justify-content:center、margin-inline-start:4px；svg 16×16，hover 背景 #f5f5f5、radius:6px。保留同列 48px 高及既有按鈕語意。
- 驗收：各齒輪與問號的 DOMRect 為 32×32px；16px glyph 的中心距按鈕中心 ≤0.5px，hover 不推動欄名。

### 文件設定／beamo 開蓋模式

### 一般／設定卡群

**96-17 一般設定四列共用一張卡**（P1，完成）

- 作法：General 內四個 Wrapper 合為一個既有 Wrapper，依序放語言、可用時的通知、首頁橫幅、RetentionSetting；Electron 的 AboutInfo＋自動更新獨立在前。卡片 1px #e0e0e0、圓角 8、無陰影，列高至少 48px；第四列的 105×32px 數字欄與範圍靠右對齊。
- 驗收：1280×768 一般卡寬 572px，四列、三條線；375px 最後一欄仍是 105×32px。逐一核對無通知 API、Electron 額外卡及工作數降低的套用確認。

### 分類側欄／選中、移入與按下

**96-18 導覽藍與選項的選中語意分歧**（P1，完成）

- 作法：桌面分類與手機膠囊 selected 改底 #e6f4ff、字及圖 #0958d9、字重 600；未選 hover #e5e5e5、pressed #d9d9d9，已選 hover/pressed 加內側 1px/2px #1677ff。手機套用鍵移除 $settings-primary-blue 覆寫並採共用 primary。
- 驗收：側欄、手機分頁的選中底 #e6f4ff、字／圖 #0958d9，Tab 焦點可分辨；套用鍵三態與一般 primary 一致。

### 分類側欄／項目高度

**96-19 側欄的列距逐行偏離 4 px 格線**（P2，完成）

- 作法：.sidebar-item padding:10px 16px → 8px 16px、min-height:40px、line-height:20px；保留列間 4px、圖文間 12px，單行 pitch 為 44px。
- 驗收：抽量相鄰三個單行分類的上緣節距 44px、高 40px、圖文距 12px；雙行完整。

### 內容／分類標題及次標題

**96-20 分類標題底緣落在 .42 px**（P2，完成）

- 作法：主標 line-height:31.43px → 28px、margin-bottom:20px → 16px；次標 line-height → 24px、margin-inline-start:4px → 0，以字級與字重區分層級。
- 驗收：分類主標 20/28px、下一卡上距 16px；次標左緣與卡齊、行高 24px。

### 內容／設定卡表面

**96-21 內嵌卡片與浮動視窗都帶投影**（P2，完成）

- 作法：所有偏好設定卡 box-shadow:兩層 → none、border-radius:12px → 8px、border-color:#e8e8e8 → #e0e0e0；保留視窗外部的 Ant 浮層陰影。
- 驗收：逐一開一般、相機、雕刻卡，computed box-shadow:none、border-radius:8px、1px #e0e0e0；Modal 外層仍有浮層陰影。

### 內容／單行列節奏

**96-22 同卡的單行列高從 40 到 57 px**（P1，完成）

- 作法：列表卡 padding-block:12px → 0；列改 box-sizing:border-box、min-height:48px、padding-block:8px，取消首末 padding 覆寫，分隔線改 absolute inset-block-end:0。多行列自然增高，非列式卡保留原內距。
- 驗收：同一列表卡首、中、末三列至少 48px，單行各 48px；內縮線不計入行高，多行與有標題的非列表卡留白正常。

### 內容／附說明的列

**96-23 說明行把開關推離欄名**（P1，完成）

- 作法：有 description 或 data-field-lines 的水平列 align-items:flex-start；欄名上下各 5px、首行 22px，對齊欄高 32px 的中心，說明另起一行、gap 4px。開關在 32px 首行槽置中，長標籤增加的行數只向下擴展。
- 驗收：單行欄名的首行中心與數字欄／開關中心差 ≤0.5px。複製較長的描述、觸發數字校正後控制項頂端不動；多行欄名對準首行。

### 內容／一般標籤及說明

**96-24 同級標籤行高與欄值不同**（P2，完成）

- 作法：.label line-height:1.4→22px、.description line-height:1.4→20px，說明色用 #6b6b6b；保留 14／12px 字級、4px 段距。
- 驗收：DevTools 分別量欄名 14/22、說明 12/20、兩段距 4px。200% 文字放大仍讀得到最後一行。

### 連線／機器 IP 欄

**96-25 同窗的 IP 欄比其他輸入欄高 8 px**（P2，完成）

- 作法：桌面 .ip-input height:40→32px、radius:8→6px，hover／focus 邊 #007aff→#1677ff／#0958d9；手機保留 40px，錯誤與停用樣式優先。
- 驗收：連線分類 IP 欄在桌面 32px 高、radius 6；手機 40px，非法 IP 邊線及移除鍵的 disabled 仍可辨。

### 側欄／平板內容欄

**96-26 平板設定表單被固定側欄吃掉三分之一**（P1，完成）

- 作法：桌面版在 超出手機分流且不大於 900px 取殼 ≤100vw−32、側欄 240→184px、正文水平 24→16px、下拉 240→min(208px,100%)；.label 用 white-space:normal、overflow:visible、text-overflow:clip、min-width:0。手機元件由既有 screenStore 分流。
- 驗收：768px 殼寬 736px、側欄 184px、卡寬 520px、Select 208px。德文長分類能換行；快捲正文時側欄及底列仍可見。

### 操作列／取消與套用

**96-27 偏好設定的按鈕間隔較其他視窗寬**（P2，完成）

- 作法：桌面 .right-buttons gap:12px → 8px；手機 footer 改兩個 minmax(0,1fr) 欄、gap:8px、button width:48% → 100%，單行高度 40px。重設保持桌面左側。
- 驗收：桌面取消至套用實距 8px，重設靠左；375px 兩鍵等寬（容許 1px 取整），間隔 8px、高至少 40px。

### 未套用確認／問題句

**96-28 放棄變更的問題句缺少標題層級**（P2，完成）

- 作法：在此 caller 將原問題由 message 移至 caption，14/22 w400 → 16/24 w600，空 body 不佔高；footer 距問題 12px。保留按鈕文案、回呼、Esc 與預設焦點。
- 驗收：關閉含草稿的偏好，問題句只出現一次、16/24 w600、離 footer 12px；Esc／繼續編輯回到原欄，放棄依原回呼。

### 手機／分類標籤

**96-29 手機分類標籤比動作鍵更擁擠**（P2，完成）

- 作法：標籤改 14/20px，padding:8px 14px → 8px 12px、gap:6px → 8px、min-height:40px、圖示 16px；維持單行橫捲、選中後捲入視野及最末的重設分類。
- 驗收：375px 長標籤只在橫向分頁中捲動；以鍵盤切到最後一類能看見完整文字，min-height 40px、圖示 16px。

### 共用 Alert／嚴重性圖示

**96-30 圖示中心比訊息首行低 3 px**（P1，完成）

- 作法：保留 28px 圖示與 8px 欄距；只在 .message.with-icon 設 padding-block-start:calc((28px - 22px)/2)，0 → 3px 的光學補償。無圖示訊息維持零內距。
- 驗收：用兩行文字測有圖示 Alert，圖示中心到首行行盒中心差 ≤0.5px；無圖示時上方新增空間為 0。

### 共用 Alert／勾選框及外部連結

**96-31 補充動作落在圖示欄下方**（P1，完成）

- 作法：renderCheckbox 與 renderCustomLinks 外包套同一個 bodyRowClass；有訊息圖示時 margin-inline-start:0 → 36px，無圖示為 0。上下 margin-top:10px → 12px。
- 驗收：有圖時 checkbox 外框與第一條外連按鈕左緣距正文左緣 ≤0.5px，無圖時為卡片內文左緣；兩列上距各 12px。

### 共用 Alert／連結圖示

**96-32 外部連結的箭頭距離算了兩次**（P2，完成）

- 作法：.links .link 設 gap:4px；.link .icon margin:0 0 0 5px → 0，width/height:1em → 12px；文字維持 14/22，圖示 align-self:center。
- 驗收：外連文字盒至箭頭盒實距 4px，箭頭 12×12 且垂直置中，長字換行不溢出。

### 未儲存變更／三鍵操作列

**96-33 三個決策按鈕高度只剩 24 px**（P1，完成）

- 作法：在 .footer-stack-below-600 .ant-btn 保留 height:auto、white-space:normal，新增 min-height:32px、padding-block:4px；≤599.98px min-height:40px。保留左側不要儲存、右側儲存及取消與手機 DOM 次序。
- 驗收：未儲存、相機、匯出三鍵窗各抽查。桌面單行 ≥32px，375px 每鍵滿寬、≥40px、gap 8px；Tab 次序與畫面相同。

### 共用 Alert／錯誤代碼文字

**96-34 錯誤代碼的灰字比同欄提示更淡**（P1，完成）

- 作法：.error-code 的次要文字色改成 #6b6b6b（5.33:1），保持 14/22px、font-variant-numeric:tabular-nums、可選取，以及相鄰連結 8px gap。
- 驗收：同一 Alert 檢查代碼 14/22、#6b6b6b、等寬數字與連結距 8px；選取並複製的代碼完整。

### 共用 Alert／長路徑

### 錯誤與通知／狀態色

**96-36 警示與浮動訊息採同一組狀態色**（P1，完成）

- 作法：根 token 的 colorError／colorWarning／colorSuccess／colorInfo 統一為 #fe4348／#faa22d／#4fbb30／#1677ff；Alert 在元件內取 theme.useToken()，按 effectiveIcon 傳入相同色值。保留字形、28px 裝飾圖及嚴重性輔助名稱。
- 驗收：同一嚴重性各叫出 Alert 及 Toast，比對 SVG computed color；另查表單驗證、危險按鈕及機器狀態，同時核對文字與輔助名稱。

### 分段進度／進度條及比例

**96-37 進度比例與條尾距離過大**（P2，完成）

- 作法：讓外層進度列改為 grid-template-columns:minmax(0,1fr) max-content，覆寫 Ant 條體與文字既有的寬度預留及 margin，column-gap:8px、align-items:center；比例 min-width:46px → 0、font:14/20、tabular-nums，容納原來最多兩位小數。
- 驗收：以 0%、40%、72.25%、100% 量軌道和比例間距皆 8px；比例盒與軌道中心齊、末端未裁。

### 分段進度／填色

**96-38 未完成的進度已漸變成成功綠**（P1，完成）

- 作法：進行中的 strokeColor 雙色漸層 → #1677ff、trailColor → #f0f0f0，保留圓端、status 與百分比；若 caller 已表達成功／失敗，沿用各自的語意色。
- 驗收：40%、72% 的整段前景同為 #1677ff、底為 #f0f0f0；主動進度無綠色尾端，百分比與狀態語意由實際資料決定。

### 分段進度／輪播提示

**96-39 單行小技巧下方多留一行空白**（P2，完成）

- 作法：Tips 的 Carousel 加 adaptiveHeight，保留 dots={false}、非零寬掛載、ResizeObserver、--force-width 同時指定 min/max/width 及 margin-top:12px。提示字 14/22px，依當張內容自然增高。
- 驗收：實際開分段和不停轉兩種含 tips 的匯出。開場首幀寬>0，短提示行高 22px，多行高度為 22px 的行數倍（待 300ms 動畫結束），輪播不壓字、不留下一張的空帶。

### 不定進度／慢速提示及隱藏

**96-40 等待變久後卡片才突然變寬**（P1，完成）

- 作法：NonStopProgress 的 fit-content、minWidth:150 與 canHide 的 −40px 上限，改為 showTips ? min(520px,100vw − 32px) : min(240px,100vw − 32px)，min-width:0；48px spinner 與標題置中，慢速說明 width:100%、12/20、#6b6b6b。
- 驗收：記錄不停轉有／無 tips 在 t=0、10s、30s、Esc 後的寬度：桌面 520／240px、375px 343／240px。匯出截圖須包含 nonstop＋showTips。

### 不定進度／空操作列

**96-41 隱藏的按鈕仍留下操作列邊距**（P2，完成）

- 作法：無 onCancel 時 footer:undefined → null，有 onCancel 時保留原按鈕；.spinner-container margin:16px 0 → 0 0 16px，沿用殼 20px 上下內距。.button 隱藏進度保留 height:auto 並設 min-height:32px。
- 驗收：檢查無 onCancel 時 .ant-modal-footer 數為 0；有時可見取消。spinner 至文字 16px，原自動／Esc 揭露的 Hide 仍可操作，鍵高 ≥32px。

### 浮動訊息／頂部定位

**96-42 第一則通知蓋住文件名稱**（P0，完成）

- 作法：TopBar 量測實際 .top-bar 節點的 getBoundingClientRect().bottom，設在 documentElement 的 --toast-top-anchor；掛載、resize、全螢幕／標題列變動時更新並於卸載清除。兩端 .ant-message 的 top 設 calc(var(--toast-top-anchor, 8px) + 4px) !important，與每則上下內距 4px 配套。
- 驗收：第一張通知白卡 y = 實際頂列底＋8px（桌面 48、手機 68、30px Windows 標題列 78）；切到首頁後 y=16。切全螢幕、旋轉視窗及連發通知後重測。

### 浮動訊息／多則堆疊

**96-43 每則訊息之間留出過大的空帶**（P2，完成）

- 作法：兩端 .ant-message .ant-message-notice 的 padding-block 8→4px；保留卡內 9px 12px、圖文距 8px 與 Message.zIndexPopup=100000。
- 驗收：三張單行白卡各高 40px、相隔 8px，從首張頂到末張底 136px；長句增加的高度只來自該卡。

### 關於 Beam Studio／識別與說明

**96-44 將版本識別與授權說明分行排版**（P1，完成）

- 作法：About 的 7＋12 欄改為 64px（手機 48px）＋minmax(0,1fr)、gap 16、align-items:start；版本為可選取的 14/22 w400，授權段獨立滿寬。手機兩鍵自然寬總和加 8px 超過頁尾時，同時改為全寬直排、高至少 40px；一般 X top 16px，次要鍵邊 #d9d9d9。
- 驗收：依五種視窗驗收版本識別、兩個連結、單行日期及可複製文字。375px 希臘文兩鍵皆寬 311px、gap 8、高 ≥40px；中文同寬視窗維持右對齊並排。測成功、處理中與剪貼簿拒絕。

### 登入／OAuth 與輸入欄

**96-45 登入供應商按鈕右緣短 1 px**（P2，完成）

- 作法：OAuth width:calc(100% - 1px) → 100%、height:42px → min-height:40px/height:auto、radius:5px → 6px；圖示定位 12px center，左右保留 44px、文字 14/22 可換行，供應商品牌色照用。
- 驗收：OAuth 與帳密欄左右緣差 ≤0.5px；單行高 40px、radius 6、圖示距前緣 12px；長供應商名稱可換行。

### 登入／帳號用途與選項

**96-46 登入說明及選項字體另成一套**（P2，完成）

- 作法：.benefits 13/19.5 → 14/22，沿用 #595959；options 的標籤、忘記密碼 12px/500 → 14/22px、400，忘記密碼加底線及 #0958d9，min-height:32px；窄寬允許選項列換行。
- 驗收：用途段 14/22、選項 14/22 w400，忘記密碼有底線；375px 或長語系中兩個操作均完整。

### 登入／記住我

**96-47 勾選框沒有對齊輸入欄**（P2，完成）

- 作法：input margin:0 5px → 0；.remember-me 設 gap:8px、height:16px → min-height:32px/height:auto，對齊上一欄外框；≤599.98px 點擊列 min-height:40px。
- 驗收：記住我方框與輸入欄左邊對齊（≤0.5px），字距 8px，點擊列桌面至少 32、手機至少 40px。

### 登入與 FLUX+／實心動作

### FLUX+ 警示／插圖及說明

**96-49 插圖前後留白壓過方案說明**（P1，完成）

- 作法：桌面圖前 60 → 16px、寬 150 → 120px；訊息 margin:40px 0 24px → 16px 0、字 20/28px。按鈕 gap:6 → 8px，尾註 12/14.4 → 12/20；手機圖維持 100px。 手機訊息保留 14/22px 及原 12px 垂直間距。
- 驗收：兩版方案提示均檢查，桌面圖寬 120、前距 16、圖文不裁；手機圖 100、按鈕距 8、註解行高 20px。

### 快捷鍵／替代鍵位

**96-50 替代鍵位的小灰字未達文字對比**（P1，完成）

- 作法：.or、.other color:$secondary-gray → $tertiary-gray（#6b6b6b，5.33:1），.other 指定 line-height:20px；保持鍵組 nowrap 與右對齊。
- 驗收：快捷鍵「或」和替代鍵色 #6b6b6b，附註行高 20px；同一組鍵保持在同一行。

### 更新內容／編號列表

**96-51 編號與多行更新說明節奏不一**（P2，完成）

- 作法：.item 改 grid-template-columns:20px minmax(0,1fr)、gap:8px、padding-block-end:4px；.index/.log 統一 14/22px，清除 15px margin 和 calc(100% - 35px)。
- 驗收：用兩位數項號和三行說明量測，列寬為 20px＋8px＋餘寬，文字每行 22px，續行左緣齊。

### 公告／勾選區

**96-52 不再顯示與閱讀動作離得太遠**（P2，完成）

- 作法：header margin-bottom:12px → 8px，.checkbox margin:20px 0 → 12px 0 0；footer 與內容固定 12px，不疊加尾距，維持外部閱讀連結與勾選項目。
- 驗收：量標頭下距 8、勾選列上距 12、最後內容到底鍵 12px；勾選與外連均可操作。

### 網路檢測／IP 表單尾端

**96-53 輸入框到操作列的距離加倍**（P2，完成）

- 作法：只在 NetworkTestingPanel 最後一個 Form.Item 設 margin-block-end:24px → 0，由 Modal footer 的 12px 負責間隔；前方若有本機 IP，兩列間距 12px。
- 驗收：有／無本機 IP 各測一次；末個欄位至 footer 12px，有兩列時實距 12px。

### 評分／空星星

**96-54 零分狀態的星形幾乎融入白底**（P1，完成）

- 作法：RatingPanel 局部 Rate 的未選星改白心、1.5px #6b6b6b 輪廓；選取保留金黃填色並沿用深輪廓，hover 預覽同輪廓，focus-visible 外框 2px #0958d9。五顆、分值與初值照舊。
- 驗收：五顆空星各見 1.5px 深色邊，hover、鍵盤選取和已選星保有輪廓，原初值、分值及提交一致。

### 社群追蹤／三欄 QR 說明

**96-55 社群說明行距太緊，連結太淡**（P1，完成）

- 作法：.description 14/16.8 → 14/22px、w400；.name 用 14/22px、w600、#0958d9，hover 加底線。保留原 QR 大小、8px 圖文距與三個連結。
- 驗收：社群三欄描述與名稱皆 14/22px，名稱重 600、hover 有底線；QR 及連結仍一一對應。

### 手勢教學／說明、頁次、底列

**96-56 簡短教學被固定的說明高度撐散**（P2，完成）

- 作法：兩端樣式同步，說明 width:240px → min(100%,320px)、min-height:50px → 0、margin-bottom:10px → 8px；頁次 12/20px、#6b6b6b、margin-bottom:20px → 0，由 footer 保留 12px。媒體框與上一頁／下一步／完成條件照舊。
- 驗收：從選單手動開手勢教學；說明最大 320px、頁次距 footer 12px，測第一／中／末頁；首次開編輯器只見同意詢問。

### 連線疑難排解／步驟計數

**96-57 淺灰步驟字在灰底未達 AA**（P1，完成）

- 作法：.counter color:$secondary-gray → $tertiary-gray（#6b6b6b，5.02:1），設 14/20px、tabular-nums；全視窗沿用 SetupPageLayout 步驟列、原步驟順序及頁尾控制。
- 驗收：排解各頁步驟數 14/20px、#6b6b6b、tabular-nums；固定頁尾與原頁序照常。

### 連線疑難排解／內文

**96-58 全頁說明繼承了低對比灰字**（P1，部分完成）

- 作法：限疑難排解 .content 設 color:#333、font:14/22px；次要圖說與步驟數用 #6b6b6b。全頁背景與文字起點沿用現有設定。
- 驗收：展開疑難排解各步驟，內文字色 #333、14/22px，圖說 #6b6b6b；初始化的其他頁面不受此局部規則影響。
- 工程師紀錄：Set guide body copy and numbered IP instructions to #333 at 14/22px, and the step counter to tertiary gray. The current guide has no separate image-caption elements to recolour.；Dropped by specification. The troubleshooting page already has the settled body and step-number styles and has no separate caption element.

### 文件設定／旋轉軸、列印列的附屬圖示

**96-R1 齒輪與問號是兩套圖示語言**（P2，完成）

- 作法：四處 SettingFilled → SettingOutlined，svg 16×16、#595959；齒輪與對應問號皆置中於 32×32、radius 6 的按鈕，hover 底 #f5f5f5。涵蓋原生 .icon-button 與摘要裡 Ant 小按鈕。
- 驗收：旋轉、送料、列印、內雕逐一展開；四處均為 16px 線框齒輪，問號與齒輪基準色 #595959，墨框置中、鍵仍可按。

### 共用 Alert／訊息文字字型

**96-R2 Alert 訊息另寫了一份缺 Open Sans 的字型堆疊**（P2，完成）

- 作法：移除 Alert .message 的 font-family 並繼承根主題，取代缺 Open Sans 的局部清單。
- 驗收：在 Windows 與 macOS 比較 Modal 與其 .message 的 computed font-family，均含 Open Sans 且順序相同；中文字沿用系統 fallback。

### 偏好設定／一般／Finished jobs to keep（新列）

**96-R3 新數字欄與其他數字欄規格不一**（P1，完成）

- 作法：RetentionSetting 的 .input 80→105px、高 32px，.control 加 data-field-lines 並改直欄、align-items:flex-end、gap 4px；(0–1000) 用 12/20 #6b6b6b。僅這個 description 列於手機也維持左右欄，說明位於欄名下，數字欄右緣與開關齊。
- 驗收：375 與 1280 各驗 0、30、1000。數字框 105×32、右端與範圍／開關差 ≤0.5px；範圍行距 4、行高 20；無統計只見儲存位置。

### 未儲存變更／手機直排三鍵

### 首次同意／窄寬問句

**96-R5 問句在 375 寬只剩「嗎？」掉到第二行**（P2，完成）

- 作法：在 .message 的 white-space:break-spaces 後加 text-wrap:pretty，保留 overflow-wrap:anywhere、換行與選取。短同意問句在手機以 .ant-modal-body:has(.illustration) .message 使用 text-wrap:balance；長診斷維持 pretty。
- 驗收：375px 同意問句末行包含完整詞組；原換行、長診斷、HTML 訊息仍可全選，無新增水平捲軸。

### 偏好設定／手機標題

## 統一規格（設計定稿）

以下為設計師定稿的共同尺寸、間距與色彩規格。


除另註外，尺寸指 CSS px，座標量行盒或 SVG 墨框；矩形比較容差 0.5px，分欄取整允許 1px。「14/22」為字級／行高。程式路徑從儲存庫根目錄起算。以瀏覽器正常入口驗收 Web 與 Electron，遮罩及 portal 外的同型元件一起比對。

| 殼／部位 | 定案值 |
|---|---|
| 寬度 | 不定進度無 tips 240；單欄帳號／FLUX+ 400（桌面廣告雙欄 726）；文件設定 440；Alert、About、Prompt、分段進度及有 tips 的不定進度 520；快捷鍵 640；社群三組 QR 750；偏好 860。全頁疑難排解沿用全視窗佈局。 |
| 手機與限高 | 手機視覺斷點 `max-width:599.98px`。一般殼外側至少 16px，375px 最大寬 343px；原生拖曳殼內包也需限寬。保留既有平台分流（`screenStore.ts:5` 以 ≤600 建立手機偏好頁；在恰好 600 時該殼仍有自己的 16px 邊距）。高內容以可捲動 body 承接，首尾可達；一般殼以 100dvh−32px 為上限，既有拖曳、全頁及偏好專屬高度見各案。 |
| 外觀與間距 | 標準白殼 #fff、radius 8、沿用 Ant boxShadowSecondary 與 45% 黑遮罩。一般殼 padding 20px 24px，About 窄版 20px 16px 16px；文件底 #f8f8f8、偏好底 #f5f5f5。標題→正文 8（About 識別列 12），正文→按鈕 12，同組按鈕 8。卡框、分隔線 1px #e0e0e0。 |
| 標頭與關閉鍵 | 標題 16/24、600、#1f1f1f，末端保留 32px，長字從首行起算。X 32×32、Ant 16px 圖框、距右 12、標準殼 top 16，偏好 top 12。X 色 #6b6b6b，hover #e5e5e5 底、pressed #d9d9d9 底，radius 6。一般無 X 的 Alert／進度沿用原操作。 |
| 內文、控制項 | 內文與欄名 14/22、400；分類 20/28、600，次標 16/24、500；附註／說明 12/20、400、#6b6b6b。採根主題系統字型，數字進度、日期及代碼用 tabular-nums。列最小 48、欄位 32、radius 6。手機文字動作最小 40；一般手機語言欄 40，保留數欄固定 105×32。 |
| 頁尾 | 表單「取消 → 儲存／套用」，資訊窗「附屬動作 → 確定」，靠右；偏好重設獨立靠左。短鍵最小寬 60。危險確認沿用安全 primary／預設焦點（重設的取消、放棄變更的繼續編輯）；同意為是、否；未儲存為左側不要儲存、右側儲存及取消，手機依同一 DOM 直排。保留各 caller 既有按鍵回呼。以 flex gap 排版時清除 Ant 相鄰鍵 margin。 |

| 語意／狀態 | 正常 | hover／pressed／焦點 |
|---|---|---|
| 根 Button 實心主要鍵 | 白字／#0958d9，6.16:1。次要鍵 #1f1f1f／白、#d9d9d9 邊 | 主要 #0050b3、#003eb3（白字 7.50、8.97:1）。一般次要鍵 hover #0958d9 字、#1677ff 邊，pressed #003eb3 字與邊。disabled 使用 Ant 停用底、字、邊，無 hover 反饋。品牌實心鍵依局部品牌 theme。 |
| 輸入與選取 | 一般 enabled outlined 欄、勾選框及下拉箭頭 #8c8c8c，對白 3.36:1；根 primary 與畫布選取 #1677ff | 可編輯欄 hover 邊 #1677ff，focused/open 邊 #0958d9；保留錯誤／警告、disabled、局部 underline 模式。勾選填色 #1677ff。填色開關 on #1677ff、off #8c8c8c、拇指 #fff；hover on #4096ff、off #6b6b6b，pressed 沿用 Ant 拇指伸長。 |
| 導覽 | 未選 #333、選中 #0958d9／#e6f4ff、600 | 未選 hover 底 #e5e5e5、pressed #d9d9d9；已選 hover／pressed 加內側 1／2px #1677ff。開關為 44×22、拇指 18、內距 2；右面板 small 依原尺寸。 |
| 鍵盤 | 淺底 2px solid #0958d9、offset 2；深色 #333 頂列用 #0091ff | 頂列 overflow:hidden 處用 inset 2px，亮黃色按鈕內框用深藍；淺色實心控制與外框之間露出 2px 底色。文字輸入與 Select 採可見 active 邊，避免 Ant 額外淺藍圈。 |
| 提示 | error #fe4348、warning／notice #faa22d、success #4fbb30、info #1677ff | 圖、文字、輔助名稱一起表意；色碼取根 token。裝飾圖形與小字分開驗收，小字需對實際底色 ≥4.5:1。執行工作沿用黃色 #f6c026 家族。 |
