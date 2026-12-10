# 所有問題一覽

由各分項報告的「優先順序總表」彙整而成，共 405 條。嚴重度、信心、成本的定義見 [00-executive-summary.md](00-executive-summary.md)。

`Commit` 欄是修正該問題的 commit，開頭標「部分：」表示只處理了一部分。`Changelog` 欄是對應的更新說明：分類用 Added／Changed／Fixed，繁體中文與英文各一句，寫法比照 `apps/app/src/implementations/changelog.ts`；標「部分：」的項目只描述已經完成的部分。

## 高嚴重度且高信心（P0／P1，信心 80 以上）

| ID | 問題 | 嚴重度 | 信心 | 成本 | 報告 | Commit | Changelog |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 45-1 | 偏移預覽不更新、確認套用舊結果 | P0 | 97 | S | [45](45-advanced-edit-tools.md) | 75d16c911, 08db75c54 | **Fixed**<br>修正 偏移對話框切換方向或邊角後預覽未更新，確認時套用舊結果的問題。<br>Fixed the Offset dialog preview not updating after changing direction or corner, so Confirm applied the old result. |
| 72-1 | 首次設定鍵盤死路（可聚焦元素 0） | P0 | 95 | S | [72](72-accessibility.md) | 0aee5d35b, f7aa9859f | **Fixed**<br>修正 首次設定無法只用鍵盤選擇機型與操作返回、下一步的問題。<br>Fixed first-time setup being impossible to complete with a keyboard alone. |
| 05-1 | 相機檢查可無回饋卡住 2–7 分鐘，且擋住完成 | P0 | 92 | S–M | [05](05-machine-ip-connection-test.md) | 85d53c070, 7255d3e95, f5230123c | **Fixed**<br>修正 相機檢查可能卡住數分鐘並擋住「開始創作」的問題。<br>Fixed a slow camera check blocking Start Creating for minutes; setup can now be finished while it is still running. |
| 71-3 | 網頁版語言頁 logo 404 | P1 | 95 | S | [71](71-visual-design-system.md) | 85696b941 | **Fixed**<br>修正 網頁版首次啟動畫面的 Beam Studio 標誌無法顯示的問題。<br>Fixed the Beam Studio logo not loading on the first screen of the web version. |
| 02-1 | 重新整理後變成沒有任何控制項的空白頁 | P1 | 93 | S | [02](02-flux-id-login-gate.md) | 85696b941 | **Fixed**<br>修正 在登入頁重新整理後變成沒有任何按鈕的空白頁的問題。<br>Fixed reloading the sign-in page leaving a blank page with no controls. |
| 50-2 | 選擇器只露出 5 台且隱藏捲軸 | P1 | 93 | S | [50](50-device-selection-and-connection-status.md) | 部分：986ec2817 | **Fixed**<br>修正 選擇機器清單只顯示 5 台且隱藏捲軸的問題，清單現可隨視窗加高。<br>Fixed the machine picker showing only five machines with a hidden scrollbar; the list now grows with the window. |
| 11-1 | FLUX 101 播放器非 16:9、封面被裁切 | P1 | 92 | S | [11](11-welcome-tabs-content.md) | 04f28c505 | **Fixed**<br>修正 首頁 FLUX 101 播放器未維持 16:9，影片封面被裁切的問題。<br>Fixed the FLUX 101 player on the home page not keeping a 16:9 shape, which cropped the video cover. |
| 51-4 | 刪除圖示不存在，檔案刪不掉 | P1 | 92 | S | [51](51-machine-dashboard.md) | 部分：0fe758a5b, 70015fa86 | **Fixed**<br>修正 儀表板中無法刪除機器上檔案的問題，選取檔案後會顯示刪除按鈕。<br>Fixed files on the machine not being deletable from the Dashboard; the delete button shows again on the selected file.<br>**Fixed**<br>修正 機器儀表板的上傳與下載按鈕沒有文字提示，且刪除檔案前未告知無法復原的問題。<br>Fixed the dashboard's upload and download buttons having no tooltip, and the delete-file confirmation not saying the deletion cannot be undone. |
| 62-7 | #821 中英不同義、指向不存在的選單 | P1 | 92 | S | [62](62-alerts-errors-and-feedback.md) | ffa86a698, d85d30d8d | **Fixed**<br>修正 #821 錯誤訊息中英文意思不同，且要使用者到網頁版沒有的選單回報的問題。<br>Fixed error #821 saying different things in English and Chinese and pointing to a menu the web version lacks. |
| 70-2 | 601–800px 頂列檔名與「選擇機器」疊印 | P1 | 92 | S | [70](70-mobile-and-responsive.md) | 部分：df9cf3cea | **Fixed**<br>修正 網頁版視窗較窄時，檔名與「選擇機器」按鈕重疊的問題。<br>Fixed the file name overlapping the Select Machine button in a narrow web window. |
| 03-1 | 第二層的「跳過」實際是「返回」，且沒有真正的返回 | P1 | 90 | S | [03](03-machine-model-selection.md) | 03b310127 | **Fixed**<br>修正 機型選擇頁的「跳過」實際上是返回上一層，且沒有返回按鈕的問題。<br>Fixed Skip on the machine selection page going back a level instead of skipping, with no Back button. |
| 40-2 | 官方搜尋範例未登入時搜不到、空狀態怪拼字 | P1 | 90 | S | [40](40-elements-library.md) | ac9474baf, 34ec0eb83, 122ef9c93 | **Fixed**<br>修正 未登入時元素搜尋範例搜不到結果，且無結果時要使用者檢查拼字的問題。<br>Fixed Elements search examples that found nothing when signed out, and the no-results message blaming spelling.<br>**Fixed**<br>修正 未登入時元素庫搜尋無結果未提示登入、登入後須重新輸入關鍵字的問題。<br>Fixed element searches while signed out not mentioning that signing in finds more icons, and needing the keyword retyped after signing in. |
| 31-1 | 高度算錯：空白捲動、欄位在折線下 | P1 | 88 | S–M | [31](31-laser-parameters-and-presets.md) | 部分：17136b7f0, 324e95cb4 | **Fixed**<br>修正 圖層面板參數區下方多出大段空白捲動的問題。<br>Fixed the layer panel scrolling past a large empty area below the last laser parameter.<br>**Fixed**<br>修正 捲動參數時看不到目前編輯的是哪個圖層的問題。<br>Fixed the layer name scrolling out of view while editing laser parameters, so it is always clear which layer they belong to. |
| 32-3 | 路徑編輯面板殘留、Esc 後節點不收 | P1 | 88 | S–M | [32](32-object-panel.md) | 部分：f97c43eb9, 25bdaab7f, 0ace268eb | **Fixed**<br>修正 結束節點編輯後「路徑編輯」面板未關閉、按 Esc 後節點仍顯示的問題。<br>Fixed the Path Edit panel staying open after node editing and nodes staying visible after pressing Esc.<br>**Fixed**<br>修正 編輯節點時切換工具，路徑節點仍殘留在畫布上的問題。<br>Fixed path nodes staying on the canvas when switching to another tool or pressing a tool shortcut while editing nodes. |
| 42-1 | 雷射友善預設關、換樣式被重設、無說明 | P1 | 88 | S | [42](42-ai-generate.md) | 部分：cda0d3b5f, 2e96a197f | **Changed**<br>變更 AI 創作的「雷射友善」預設開啟、換樣式時不再被關閉，並在下方說明其作用。<br>AI Create now turns Laser-Friendly on by default, keeps it when the style changes, and explains what it does. |
| 43-5 | 拖進 `.js` 會被執行（安全）；拖放無落點提示 | P1 | 88 | S | [43](43-file-open-save-import-export.md) | 部分：8d2f0555e | **Fixed**<br>修正 開啟或拖入 .js 檔時會直接執行其中程式碼的問題，現視為不支援的檔案格式。<br>Fixed opened or dropped .js files being run as code; they are now rejected as an unsupported file type. |
| 50-1 | 頂列沒有連線／機器狀態 | P1 | 88 | S–M | [50](50-device-selection-and-connection-status.md) | 部分：4e957521c, ec8b35058 | **Added**<br>新增 頂列機器按鈕的連線狀態燈號與工作進度。<br>Added a status light and job progress to the machine button in the top bar, and a hint when the selected machine can no longer be found. |
| 61-3 | 中英文語意不一致（9 條） | P1 | 88 | S | [61](61-terminology-and-copy-audit.md) | ffa86a698, d85d30d8d, 40bbd7f30 | **Fixed**<br>修正 部分訊息與選單項目的中英文意思不一致的問題。<br>Fixed several messages and menu items that said different things in English and Chinese. |
| 72-3 | 次要文字對比 1.8–2.7:1 | P1 | 88 | S | [72](72-accessibility.md) | 部分：03b310127, d13c71efe | **Fixed**<br>修正 首次設定連線教學中步驟與說明文字太淡、難以閱讀的問題。<br>Fixed faint, hard-to-read step and description text in the setup connection guides.<br>**Fixed**<br>修正 右側面板單位、參數標籤與區段標題文字顏色過淺、不易閱讀的問題。<br>Fixed units, parameter labels and section titles in the right panel being too light to read comfortably. |
| 04-1 | 步驟是 12px 淺灰字（對比 2.68:1），層級低於疑難排解 | P1 | 85 | S | [04](04-connection-type-and-guides.md) | 03b310127 | **Fixed**<br>修正 連線教學步驟字小色淡、比「遇到問題？」區塊還不醒目的問題。<br>Fixed connection guide steps being small, low-contrast text; they are now readable body text above the Having trouble? section. |
| 32-2 | 「位移複製」錯譯 | P1 | 85 | S | [32](32-object-panel.md) | ac9474baf, 3ca87ee1d | **Fixed**<br>修正 「位移複製」名稱錯誤的問題，按鈕、選單與對話框統一為「輪廓偏移」。<br>Fixed the Traditional Chinese name of Offset, now the same on the button, menu and dialog.<br>**Changed**<br>變更 物件面板「輪廓偏移」按鈕的提示，改為說明此功能的用途。<br>Changed the Offset button tooltip in the object panel to explain that it creates a larger or smaller outline of the shape. |
| 40-1 | 不能用中文搜尋（短期：placeholder＋錯誤文案） | P1 | 85 | S／M | [40](40-elements-library.md) | 部分：ac9474baf, d0d50426d | **Fixed**<br>修正 元素搜尋輸入中文時只顯示「無效的字元」的問題，改為說明目前僅支援英文關鍵字。<br>Fixed Elements search rejecting non-English input as invalid characters; it now says only English keywords are supported.<br>**Added**<br>新增 元素庫搜尋框的提示文字，說明需輸入英文關鍵字。<br>Added a hint in the element library search box explaining that searches use English keywords. |
| 60-1 | 重置按鈕後果不明、原生 confirm、中英不一致 | P1 | 85 | S | [60](60-preferences.md) | 部分：04a8c4d8f, ffa86a698, f367459cb, ac9474baf | **Changed**<br>變更 「重設 Beam Studio」改用 App 內對話框確認，說明會清除與保留的資料，預設選「取消」。<br>Reset Beam Studio now asks in an in-app dialog that lists what is cleared and kept, with Cancel as the default. |
| 62-2 | Esc 關閉不觸發回呼 | P1 | 85 | S | [62](62-alerts-errors-and-feedback.md) | da5551de2, 9f05d000e | **Fixed**<br>修正 按 Esc 關閉提示視窗後，等待回應的流程卡住的問題。<br>Fixed flows getting stuck when an alert was closed with Esc. |
| 63-1 | 錯誤回報入口缺失／只下載檔案 | P1 | 85 | M | [63](63-help-and-support-entry-points.md) | 部分：d85d30d8d, 9b7731a49 | **Added**<br>新增 #821 錯誤視窗的「錯誤回報」按鈕，可直接儲存錯誤回報檔案。<br>Added a Bug Report button to the #821 error dialog that saves the bug report file.<br>**Added**<br>新增 網頁版「說明」選單的「錯誤回報」項目。<br>Added Bug Report to the Help menu of the web version, so the error messages that point to it can be followed. |
| 72-2 | focus 多數不可見、三套樣式 | P1 | 85 | S～M | [72](72-accessibility.md) | 部分：85696b941, b83d56eca, f07facff6, 8869c3d6d | **Fixed**<br>修正 首次設定、登入視窗與首頁用鍵盤操作時看不到焦點位置的問題。<br>Fixed keyboard focus being invisible in first-time setup, the sign-in dialog and the home page.<br>**Fixed**<br>修正 使用鍵盤切換焦點時看不到目前位置的問題。<br>Fixed keyboard focus being invisible on most editor buttons and sliders. |
| 72-4 | 頂列／左工具列／文件設定鍵盤不可達 | P1 | 85 | M | [72](72-accessibility.md) | 部分：6a0244e08 | **Fixed**<br>修正 縮放控制與主選單按鈕無法用鍵盤操作的問題。<br>Fixed the zoom controls and the main menu button not being usable with the keyboard. |
| 11-2 | 雲端載入失敗顯示成「沒有檔案」 | P1 | 84 | S | [11](11-welcome-tabs-content.md) | abac448a7, a6bcabdee | **Fixed**<br>修正 雲端檔案載入失敗時誤顯示為沒有檔案的問題，現在顯示錯誤並可重試。<br>Fixed My Cloud showing an empty cloud when the file list failed to load; it now shows the error with a Retry button. |
| 05-3 | 空白／多餘空白的驗證與錯誤訊息；按鈕變「重試」 | P1 | 82 | S | [05](05-machine-ip-connection-test.md) | f5230123c | **Fixed**<br>修正 IP 留空或帶空白時誤報無法連線並顯示「重試」的問題。<br>Fixed an empty IP or one with stray spaces being reported as a failed connection; a malformed address now gets an inline message. |
| 10-1 | 「開始創作」落在歡迎頁、新手無引導 | P1 | 82 | S／M | [10](10-welcome-page.md) | ad9581eb0, 371db6cf1 | **Added**<br>新增 首頁頂端「開始」區塊；網頁版首次設定完成後直接進入編輯器。<br>Added a Start section at the top of the home page; on the web, finishing first-time setup now opens the editor directly. |
| 24-1 | 教學詢問取決於載入瞬間是否探索到機器 | P1 | 82 | S | [24](24-new-user-tutorial.md) | 69ed78d4b | **Fixed**<br>修正 新使用者是否被詢問要看教學，取決於啟動時是否剛好找到機器的問題。<br>Fixed new users being offered the tutorial only if a machine happened to be found at startup. |
| 31-2 | 無高功率就地警告＋「雷試管」錯字 | P1 | 82 | S | [31](31-laser-parameters-and-presets.md) | 部分：0326ad51d | **Fixed**<br>修正 高功率警告中「雷射管」誤植為「雷試管」的問題。<br>Fixed a typo for laser tube in the Traditional Chinese high-power warning. |
| 34-1 | 向量化 vs 勾勒輪廓 | P1 | 82 | S（文案）／M–L（對話框） | [34](34-image-editing.md) |  |  |
| 41-1 | 成品全部丟在 (0,0)、不選取 | P1 | 82 | M | [41](41-generators.md) | 部分：89aa0a1a8 | **Changed**<br>變更 從產生器匯入的物件現在會自動全部選取，可直接一起移動。<br>Objects imported from the QR code, puzzle, keychain and stamp generators are now selected after import, so they can be moved together. |
| 42-2 | 未登入流程：可按的生成鈕、無脈絡登入框、贈點未露出 | P1 | 82 | S–M | [42](42-ai-generate.md) |  |  |
| 44-1 | 沒有圖例、紅線蓋住雕刻 | P1 | 82 | S–M | [44](44-path-preview-and-time-estimate.md) |  |  |
| 51-3 | 遮罩擋住編輯器、關掉看不到進度 | P1 | 82 | M | [51](51-machine-dashboard.md) |  |  |
| 04-2 | 選連接方式沒有說明；USB 排最後、名稱易混淆 | P1 | 80 | S–M | [04](04-connection-type-and-guides.md) | 03b310127 | **Added**<br>新增 各連接方式的說明，支援 USB 的機型將 USB 排在最前並標示「最簡單」。<br>Added a short description to each connection type; USB comes first where the model supports it and is marked Easiest. |
| 05-2 | 轉圈遮罩蓋住清單、「密碼驗證中」 | P1 | 80 | S | [05](05-machine-ip-connection-test.md) | 部分：233fd2818 | **Fixed**<br>修正 首次設定機器時，相機檢查會跳出連線中遮罩蓋住檢查清單的問題。<br>Fixed the camera check during first-time machine setup covering the checklist with a connecting overlay. |
| 06-3 | 返回／跳過／重新整理／上一頁行為不一致（含兩個死路） | P1 | 80 | M | [06](06-first-run-flow-overall.md) | ad9581eb0, 85696b941, 03b310127 | **Fixed**<br>修正 機器設定各頁「返回」行為不一致且可能走進死路的問題。<br>Fixed Back behaving differently on each machine setup page, including dead ends; setup pages now share Back and Set Up Later. |
| 06-6 | 桌面版可自動探索卻要手抄 IP | P1 | 80 | M–L | [06](06-first-run-flow-overall.md) | 部分：9d510fd75 | **Added**<br>新增 輸入 IP 頁列出已在網路上找到的機器，點選即可開始測試。<br>Added a list of machines already found on your network to the IP page; picking one fills in its address and tests it. |
| 10-3 | 網頁版預設是不能點的雲端登入空狀態 | P1 | 80 | S | [10](10-welcome-page.md) | 371db6cf1, ac9474baf | **Fixed**<br>修正 未登入時「我的雲端」只叫人登入卻無法點擊的問題，現在說明好處並提供登入按鈕。<br>Fixed the signed-out My Cloud card asking you to sign in with no way to do so; it now explains why and has a Sign In or Sign Up button. |
| 10-4 | 網頁版沒有最近檔案／復原 | P1 | 80 | L | [10](10-welcome-page.md) |  |  |
| 25-1 | 換機型：無確認、無警告、不可復原 | P1 | 80 | M | [25](25-document-settings.md) |  |  |
| 33-1 | 字級單位 px | P1 | 80 | M | [33](33-text-editing.md) |  |  |
| 40-4 | 元素全插在 (0,0) 並重疊 | P1 | 80 | M | [40](40-elements-library.md) |  |  |
| 43-2 | 網頁版無自動儲存／復原 | P1 | 80 | M | [43](43-file-open-save-import-export.md) |  |  |
| 50-3 | 清單缺機型／IP／韌體 | P1 | 80 | S | [50](50-device-selection-and-connection-status.md) |  |  |
| 51-1 | 停止無確認 | P1 | 80 | S | [51](51-machine-dashboard.md) |  |  |
| 62-9 | 假的「取消」鈕（含韌體更新） | P1 | 80 | S | [62](62-alerts-errors-and-feedback.md) | 部分：f6894bd9c, 2e96a197f | **Fixed**<br>修正 進度視窗的「取消」無法真正取消的問題，韌體更新時改提示勿關閉機器電源。<br>Fixed progress dialogs showing a Cancel button that did not cancel; firmware updates now warn not to turn off the machine. |
| 62-1 | 首次啟動 5 連發對話框 | P1 | 80 | M | [62](62-alerts-errors-and-feedback.md) |  |  |
| 70-1 | 平板拿到滑鼠尺寸桌面版（0/74 控制項 ≥44px） | P1 | 80 | M（第一階段） | [70](70-mobile-and-responsive.md) |  |  |

## 依報告列出

### [01 語言選擇（首次啟動第一頁）](01-language-selection.md)

| ID | 問題 | 嚴重度 | 信心 | 成本 | Commit | Changelog |
| --- | --- | --- | --- | --- | --- | --- |
| 01-1 | 沒有品牌：logo 被 `display:none`，網頁版 404 | P2 | 72 | S | 85696b941 | **Added**<br>新增 首次啟動歡迎畫面，顯示 Beam Studio 標誌與「歡迎使用 Beam Studio」標題。<br>Added a first-run welcome screen showing the Beam Studio logo and a Welcome to Beam Studio heading. |
| 01-3 | 設定中途離開後從語言頁重來 | P2 | 65 | S–M |  |  |
| 01-2 | 語言已猜對時是多餘的一步，應併入歡迎頁 | P2 | 60 | S–M | 85696b941 | **Changed**<br>變更 語言選擇併入歡迎畫面，不再是首次啟動的獨立步驟。<br>Language selection is now part of the welcome screen instead of a separate first-run step. |
| 01-4 | 無焦點樣式、下拉無名稱、`lang` 寫死 `en` | P2 | 58 | S | 85696b941 | **Fixed**<br>修正 首次啟動畫面按鈕無焦點外框、語言選單無名稱，且頁面語言固定為英文的問題。<br>Fixed the first-run screen lacking a visible focus ring and a named language field, and always declaring its language as English. |
| 01-5 | 「Czech」未用當地語名稱；清單依內部代碼排序 | P3 | 88／45 | S | 部分：12ebb73fc | **Fixed**<br>修正 語言清單中捷克語顯示為英文「Czech」的問題。<br>Fixed Czech appearing as Czech instead of Čeština in the language list. |
| 01-7 | 控制項小、對比不足、風格與後續頁面不一致 | P3 | 50 | S | 85696b941, f06fec596 | **Changed**<br>變更 歡迎畫面改用較大的按鈕與和偏好設定一致的語言下拉選單。<br>The welcome screen now uses larger buttons and the same language dropdown as Preferences. |
| 01-6 | 「你／您」混用 | P3 | 40 | S | 173b8d1ea | **Fixed**<br>修正 繁體中文介面對使用者「你」「您」混用的問題。<br>Fixed Traditional Chinese text addressing the user inconsistently. |

### [02 FLUX ID 登入牆（首次流程第二步）](02-flux-id-login-gate.md)

| ID | 問題 | 嚴重度 | 信心 | 成本 | Commit | Changelog |
| --- | --- | --- | --- | --- | --- | --- |
| 02-1 | 重新整理後變成沒有任何控制項的空白頁 | P1 | 93 | S | 85696b941 | **Fixed**<br>修正 在登入頁重新整理後變成沒有任何按鈕的空白頁的問題。<br>Fixed reloading the sign-in page leaving a blank page with no controls. |
| 02-2 | 登入牆在看到機器之前；「稍後登入」只有 48×19px | P1 | 78 | S～M | 85696b941 | **Changed**<br>變更 首次設定不再先要求登入，「稍後登入」改為整列寬的按鈕。<br>First-run setup no longer asks you to sign in before machine setup, and Sign In Later is now a full-width button. |
| 02-4 | Facebook／Google／or 未翻譯 | P2 | 90 | S | 12ebb73fc, 85696b941 | **Fixed**<br>修正 登入視窗的 Facebook、Google 按鈕與「或」未翻譯的問題。<br>Fixed the Facebook and Google buttons and the or divider in the sign-in dialog not being translated. |
| 02-6 | 上一頁會再跳一次登入牆 | P2 | 66 | S | 85696b941 | **Fixed**<br>修正 網頁版按瀏覽器上一頁會再次跳出登入視窗的問題。<br>Fixed the browser Back button reopening the sign-in dialog on the web. |
| 02-5 | 一半控制項鍵盤碰不到；輸入框無標籤、無 autocomplete | P2 | 62 | S | 85696b941 | **Fixed**<br>修正 登入視窗部分按鈕無法用鍵盤操作、輸入框無標籤且無法自動填入的問題。<br>Fixed sign-in dialog controls unreachable by keyboard and unlabeled fields that password managers could not fill. |
| 02-3 | 沒有說明登入的好處 | P2 | 60 | S | 12ebb73fc, 85696b941 | **Added**<br>新增 登入視窗說明登入可用雲端儲存、AI 點數與 Design Market，且不登入也能使用。<br>Added a line in the sign-in dialog explaining what an account gives you and that you can cut and engrave without one. |
| 02-8 | 外部註冊後沒有接回來的提示 | P3 | 45 | S–M |  |  |
| 02-7 | 英文 Log in／Sign in 混用；「登 入」多一個空白 | P3 | 42 | S | b8b6d58b0, a7180ec1c, e5c754cb2 | **Fixed**<br>修正 英文介面 Log in 與 Sign in 混用，以及中文「登入」按鈕字間多出空格的問題。<br>Fixed mixed Log in and Sign in wording in English and the extra space in the Traditional Chinese sign-in button. |

### [03 機型選擇（兩層卡片）](03-machine-model-selection.md)

| ID | 問題 | 嚴重度 | 信心 | 成本 | Commit | Changelog |
| --- | --- | --- | --- | --- | --- | --- |
| 03-1 | 第二層的「跳過」實際是「返回」，且沒有真正的返回 | P1 | 90 | S | 03b310127 | **Fixed**<br>修正 機型選擇頁的「跳過」實際上是返回上一層，且沒有返回按鈕的問題。<br>Fixed Skip on the machine selection page going back a level instead of skipping, with no Back button. |
| 03-2 | 卡片與導覽按鈕都是 div，鍵盤無法操作（影響整條流程） | P1 | 70 | S–M | 0aee5d35b, f7aa9859f | **Fixed**<br>修正 機型卡片與首次設定的返回、下一步、跳過按鈕無法用鍵盤操作的問題。<br>Fixed machine cards and the Back, Next and Skip buttons in machine setup not working with the keyboard. |
| 03-3 | 跳過後沒有說明；`setup_later` 文案未使用；略過者不會被問教學 | P2 | 72 | S～M | 部分：ad9581eb0 | **Changed**<br>變更 首次設定的每一頁都提供「稍後再設定」，並顯示目前步驟。<br>Every first-run setup page now offers Set Up Later and shows the current step. |
| 03-4 | 所選機型最後不被採用；兩層可攤平或以自動探索取代 | P2 | 62 | S～L | 03b310127 | **Changed**<br>變更 機型選擇改為單一頁面列出所有機型照片，並提示查看機器銘牌。<br>Machine selection now lists every model with its photo on one page, with a hint to check the nameplate. |
| 03-5 | 「Series」寫死英文 | P3 | 55 | S | 03b310127 | **Fixed**<br>修正 中文介面機型卡片顯示英文「Series」的問題。<br>Fixed machine cards showing an untranslated Series label. |
| 03-6 | 連線方式頁返回會掉回第一層 | P3 | 50 | S | 03b310127 | **Fixed**<br>修正 從連線方式頁按「返回」後回到系列選單，需重新選系列的問題。<br>Fixed Back on the connection type page returning to the series list instead of the machine list. |
| 03-7 | 網頁版沒有 Promark 也沒有指引；`model` 參數不驗證 | P3 | 45 | S | 03b310127, b83d56eca | **Added**<br>新增 網頁版機型選擇頁說明 Promark 需使用桌面版，並附下載連結。<br>Added a note on the web machine selection page that Promark needs the desktop app, with a download link. |

### [04 連接方式選擇與各連線教學頁](04-connection-type-and-guides.md)

| ID | 問題 | 嚴重度 | 信心 | 成本 | Commit | Changelog |
| --- | --- | --- | --- | --- | --- | --- |
| 04-1 | 步驟是 12px 淺灰字（對比 2.68:1），層級低於疑難排解 | P1 | 85 | S | 03b310127 | **Fixed**<br>修正 連線教學步驟字小色淡、比「遇到問題？」區塊還不醒目的問題。<br>Fixed connection guide steps being small, low-contrast text; they are now readable body text above the Having trouble? section. |
| 04-2 | 選連接方式沒有說明；USB 排最後、名稱易混淆 | P1 | 80 | S–M | 03b310127 | **Added**<br>新增 各連接方式的說明，支援 USB 的機型將 USB 排在最前並標示「最簡單」。<br>Added a short description to each connection type; USB comes first where the model supports it and is marked Easiest. |
| 04-4 | zh-TW Ador 有線教學缺第 2 步 | P2 | 92 | S | 12ebb73fc | **Fixed**<br>修正 繁體中文版 Ador 有線網路教學缺少第 2 步的問題。<br>Fixed the Traditional Chinese Ador wired network guide missing its second step. |
| 04-3 | 摺疊內容的 1/2/3 擠成一段 | P2 | 88 | S | 03b310127 | **Fixed**<br>修正 連線教學「遇到問題？」展開內容的編號項目擠成一段的問題。<br>Fixed numbered points under Having trouble? in the connection guides running together into one paragraph. |
| 04-5 | 文字「網路」vs 圖上「Network」；選單名稱三種寫法 | P2 | 68 | S～M | 12ebb73fc, b83d56eca, ac9474baf | **Fixed**<br>修正 連線教學的選單名稱與觸控面板上的英文標示對不起來的問題。<br>Fixed connection guides naming touch panel menus differently from the panel; they now quote its labels and spell Wi-Fi consistently. |
| 04-9 | 導覽按鈕與連結鍵盤不可用 | P2 | 70 | S | 0aee5d35b, 03b310127 | **Fixed**<br>修正 連線教學頁的按鈕與說明文章連結無法用鍵盤操作的問題。<br>Fixed the buttons and article link on connection guide pages not being usable with the keyboard. |
| 04-7 | 教學頁與 IP 頁可合併，減少來回 | P2 | 66 | M |  |  |
| 04-6 | 網路線直連說明最少、全靠外部文章 | P2 | 60 | M | 部分：03b310127 | **Changed**<br>變更 連接方式頁將網路線直連標示為「進階」，並註明需開啟網路共享。<br>Direct Connection is now marked Advanced on the connection type page and says it needs network sharing on the computer. |
| 04-8 | 標點、用詞、「聯繫客服」無入口 | P3 | 45 | S | 部分：3f72d75df, b83d56eca | **Fixed**<br>修正 連線教學中標點、單位寫法與用詞不一致的問題。<br>Fixed inconsistent punctuation, units and wording in the connection guides. |

### [05 輸入機器 IP 與連線測試](05-machine-ip-connection-test.md)

| ID | 問題 | 嚴重度 | 信心 | 成本 | Commit | Changelog |
| --- | --- | --- | --- | --- | --- | --- |
| 05-1 | 相機檢查可無回饋卡住 2–7 分鐘，且擋住完成 | P0 | 92 | S–M | 85d53c070, 7255d3e95, f5230123c | **Fixed**<br>修正 相機檢查可能卡住數分鐘並擋住「開始創作」的問題。<br>Fixed a slow camera check blocking Start Creating for minutes; setup can now be finished while it is still running. |
| 05-3 | 空白／多餘空白的驗證與錯誤訊息；按鈕變「重試」 | P1 | 82 | S | f5230123c | **Fixed**<br>修正 IP 留空或帶空白時誤報無法連線並顯示「重試」的問題。<br>Fixed an empty IP or one with stray spaces being reported as a failed connection; a malformed address now gets an inline message. |
| 05-4 | 連不上時沒有可行的下一步；ConnectionIssueGuide 未接上 | P1 | 78 | S～M | f5230123c, 9d510fd75 | **Added**<br>新增 連線失敗時的檢查清單，可直接用手機熱點測試或查看更多疑難排解。<br>Added a checklist when the connection test fails, with buttons to test with a phone hotspot or open more troubleshooting. |
| 05-2 | 轉圈遮罩蓋住清單、「密碼驗證中」 | P1 | 80 | S | 部分：233fd2818 | **Fixed**<br>修正 首次設定機器時，相機檢查會跳出連線中遮罩蓋住檢查清單的問題。<br>Fixed the camera check during first-time machine setup covering the checklist with a connecting overlay. |
| 05-7 | 成功後 Enter 重跑測試；主按鈕不能聚焦 | P2 | 75 | S | 0aee5d35b, f5230123c, d6eff4d8a | **Fixed**<br>修正 連線成功後按 Enter 會重新測試、無法用鍵盤按「開始創作」的問題。<br>Fixed Enter restarting the test after a successful connection, and Start Creating not being reachable by keyboard. |
| 05-8 | 「開始創作」落在歡迎頁且看不到機器 | P2 | 74 | S | 部分：ad9581eb0 | **Changed**<br>變更 網頁版首次設定完成後，「開始創作」直接進入畫布而非歡迎頁。<br>On the web, Start Creating at the end of first-time setup now opens the canvas instead of the welcome page. |
| 05-6 | `OK ✅`／`Fail` 寫死、成功訊息太小、標題不變 | P2 | 72 | S–M | f5230123c, 9d510fd75, ac9474baf | **Fixed**<br>修正 連線檢查結果顯示未翻譯的 OK 與 Fail，且成功後標題不變的問題。<br>Fixed connection check results showing untranslated OK and Fail; each check now has a status icon and the title names the connected machine. |
| 05-5 | 「確認 IP」10 秒無回饋；測試中可改輸入、不能取消 | P2 | 70 | S | f5230123c, 9d510fd75 | **Added**<br>新增 連線測試中的「停止測試」按鈕，測試期間 IP 欄位不可修改。<br>Added a Stop Test button while the connection test runs, and the IP field is locked until it ends. |
| 05-9 | 網頁版在驗證前就改寫 `host`；IP 檢查過於寬鬆 | P2 | 55 | M | f5230123c, 9d510fd75 | **Fixed**<br>修正 網頁版連線測試失敗後，仍將該 IP 留作機器位址的問題。<br>Fixed the web version keeping an address that failed the connection test, and showing any answering address as passed. |
| 05-10 | 示意圖太小、沒有文字說明 | P3 | 55 | S | 部分：f5230123c | **Added**<br>新增 輸入 IP 頁標題下的說明，告訴您在觸控面板哪裡找到 IP。<br>Added a line on the IP page explaining where to find the IP address on the touch panel. |

### [06 首次設定流程整體（漏斗視角）](06-first-run-flow-overall.md)

| ID | 問題 | 嚴重度 | 信心 | 成本 | Commit | Changelog |
| --- | --- | --- | --- | --- | --- | --- |
| 06-3 | 返回／跳過／重新整理／上一頁行為不一致（含兩個死路） | P1 | 80 | M | ad9581eb0, 85696b941, 03b310127 | **Fixed**<br>修正 機器設定各頁「返回」行為不一致且可能走進死路的問題。<br>Fixed Back behaving differently on each machine setup page, including dead ends; setup pages now share Back and Set Up Later. |
| 06-6 | 桌面版可自動探索卻要手抄 IP | P1 | 80 | M–L | 部分：9d510fd75 | **Added**<br>新增 輸入 IP 頁列出已在網路上找到的機器，點選即可開始測試。<br>Added a list of machines already found on your network to the IP page; picking one fills in its address and tests it. |
| 06-2 | 步驟順序：語言、登入排在連機器之前 | P1 | 75 | M | 85696b941 | **Changed**<br>變更 首次啟動改以歡迎畫面開始，不必先登入即可設定機器。<br>First launch now opens on a welcome screen, and signing in is no longer required before setting up a machine. |
| 06-1 | 全程沒有進度指示 | P1 | 72 | S–M | ad9581eb0 | **Added**<br>新增 機器設定頁面頂端的進度步驟：選擇機器、連線、完成。<br>Added a progress indicator to the machine setup pages: Select Machine, Connect, Done. |
| 06-4 | 成功後落在歡迎頁＋連續彈窗；略過者沒有教學 | P1 | 72 | M | 部分：ad9581eb0 | **Changed**<br>變更 網頁版首次連上機器後直接進入畫布，不再先經過歡迎頁。<br>First-time web users who connect a machine now land on the canvas instead of the welcome page. |
| 06-5 | 只用鍵盤走不完 | P2 | 70 | S–M | 0aee5d35b, f7aa9859f | **Fixed**<br>修正 無法只用鍵盤完成機器設定流程的問題。<br>Fixed machine setup not being completable with the keyboard alone. |
| 06-7 | 日後新增機器要離開編輯器並重新載入 | P2 | 62 | M–L |  |  |
| 06-9 | 沒有漏斗事件 | P2 | 40 | M |  |  |
| 06-8 | 三套樣式、兩種稱謂 | P3 | 45 | S–M | 部分：173b8d1ea, ad9581eb0 | **Fixed**<br>修正 繁體中文介面稱呼使用者時「你」「您」混用的問題。<br>Fixed Traditional Chinese text mixing two forms of address for the user. |

### [10 歡迎使用首頁（Welcome Page）](10-welcome-page.md)

| ID | 問題 | 嚴重度 | 信心 | 成本 | Commit | Changelog |
| --- | --- | --- | --- | --- | --- | --- |
| 10-1 | 「開始創作」落在歡迎頁、新手無引導 | P1 | 82 | S／M | ad9581eb0, 371db6cf1 | **Added**<br>新增 首頁頂端「開始」區塊；網頁版首次設定完成後直接進入編輯器。<br>Added a Start section at the top of the home page; on the web, finishing first-time setup now opens the editor directly. |
| 10-3 | 網頁版預設是不能點的雲端登入空狀態 | P1 | 80 | S | 371db6cf1, ac9474baf | **Fixed**<br>修正 未登入時「我的雲端」只叫人登入卻無法點擊的問題，現在說明好處並提供登入按鈕。<br>Fixed the signed-out My Cloud card asking you to sign in with no way to do so; it now explains why and has a Sign In or Sign Up button. |
| 10-2 | 首屏導購 21% vs 創作 0.47% | P1 | 72 | M | 部分：371db6cf1, 1a55001b8 | **Changed**<br>變更 首頁只保留「新增專案」為黃色主按鈕，「選購 FLUX 商品」改為外連文字連結。<br>The home page now keeps yellow for New Project only; Shop FLUX Products is a plain external link and Sign In uses an outlined button. |
| 10-4 | 網頁版沒有最近檔案／復原 | P1 | 80 | L |  |  |
| 10-M1 | 從範例開始 | — | 68 | S–M |  |  |
| 10-7 | AI 點數訊息模糊、登入後看不到點數 | P2 | 58 | S |  |  |
| 10-5 | 輪播不能暫停、無指示、無障礙缺失 | P2 | 58 | S | 371db6cf1, f07facff6 | **Fixed**<br>修正 首頁橫幅輪播切換過快、無法暫停且無法用鍵盤或螢幕閱讀器操作的問題。<br>Fixed home page banners rotating too fast, not pausing, and not working with a keyboard or screen reader. |
| 10-6 | 橫幅語言錯配、無 UTM | P2 | 50 | S＋M |  |  |
| 10-8 | 導覽不可聚焦、外連混在分頁裡 | P2 | 52 | S | 371db6cf1, 1a55001b8 | **Fixed**<br>修正 首頁側邊選單無法用鍵盤操作，且外部網站連結沒有標示的問題。<br>Fixed the home page side menu not being usable by keyboard and external links not being marked as such. |
| 10-9 | 網頁版歡迎頁沒有設定／機器入口 | P2 | 50 | S–M | 部分：371db6cf1 | **Added**<br>新增 尚未設定機器時，首頁顯示「連接機器」入口。<br>Added a Connect a Machine card on the home page while no machine has been set up. |
| 10-M2 | 拖放開啟 | — | 55 | S |  |  |
| 10-10 | 分頁狀態不保留 | P3 | 45 | S |  |  |
| 10-M3／M4 | 機器狀態卡／新功能卡 | — | 45 | M |  |  |

### [11 歡迎頁各分頁內容](11-welcome-tabs-content.md)

| ID | 問題 | 嚴重度 | 信心 | 成本 | Commit | Changelog |
| --- | --- | --- | --- | --- | --- | --- |
| 11-1 | FLUX 101 播放器非 16:9、封面被裁切 | P1 | 92 | S | 04f28c505 | **Fixed**<br>修正 首頁 FLUX 101 播放器未維持 16:9，影片封面被裁切的問題。<br>Fixed the FLUX 101 player on the home page not keeping a 16:9 shape, which cropped the video cover. |
| 11-2 | 雲端載入失敗顯示成「沒有檔案」 | P1 | 84 | S | abac448a7, a6bcabdee | **Fixed**<br>修正 雲端檔案載入失敗時誤顯示為沒有檔案的問題，現在顯示錯誤並可重試。<br>Fixed My Cloud showing an empty cloud when the file list failed to load; it now shows the error with a Retry button. |
| 11-3 | FLUX 101 沒講看課有點數 | P2 | 60 | S | afc334d68, a6bcabdee | **Added**<br>新增 FLUX 101 分頁說明每看完一堂可得 AI 點數，未登入時提供「登入後入帳」。<br>Added a note on the FLUX 101 tab that each finished lesson earns AI credits, with a Sign in to collect link when signed out. |
| 11-4 | 說明中心無搜尋、未依機型排序 | P2 | 62 | S–M | 部分：aea02b180, a6bcabdee | **Added**<br>新增 說明中心搜尋框，並將 Beam Studio 與目前機型的指南排在最前面。<br>Added a search field to the Help Center tab and moved the Beam Studio and current machine guides to the top. |
| 11-M2 | FLUX 101「繼續學習」卡 | — | 58 | S–M | 50155ce6b, a6bcabdee | **Added**<br>新增 首頁「開始」區塊的 FLUX 101 下一堂課卡片，課程完成後隱藏。<br>Added a FLUX 101 card to the home page Start section that opens your next lesson until the course is complete. |
| 11-5 | 最近檔案無空／載入狀態、檔案無聲消失 | P2 | 55 | M | 部分：6ff967ec3, a6bcabdee | **Changed**<br>變更 最近的檔案逐張載入、顯示所在資料夾，清單為空時顯示說明。<br>Recent Files now loads cards one by one, shows each file's folder, and explains what appears there when empty. |
| 11-6 | 開檔要雙擊且無提示 | P2 | 50 | S | c63acc487 | **Changed**<br>變更 首頁的最近檔案與雲端檔案改為單擊即開啟。<br>Recent and cloud files on the home page now open with a single click. |
| 11-7 | 日期格式寫死美式 | P3 | 55 | S | 部分：60fd5e500 | **Fixed**<br>修正 檔案日期固定使用美式格式，未依介面語言顯示的問題。<br>Fixed file dates always using the US format instead of the interface language's format. |
| 11-9 | 雲端文案與額度標示 | P3 | 48 | S | 部分：359a03299, a6bcabdee | **Changed**<br>變更 雲端免費額度改為「已使用 3／5 個免費檔案」，額滿時提示並提供升級連結。<br>My Cloud now shows the free allowance as files used out of the limit, warns at the limit and offers an Upgrade link. |
| 11-8 | 「追蹤我們」的位置與定位 | P3 | 42 | S | 部分：b60965d4c, a6bcabdee | **Changed**<br>變更 首頁選單將 FLUX 101 與說明中心移到「追蹤我們」之前。<br>The home page menu now lists FLUX 101 and Help Center ahead of Follow Us. |
| 11-M3 | Design Market App 內預覽 | — | 40 | M–L |  |  |

### [12 Beamy AI 助理](12-beamy-assistant.md)

| ID | 問題 | 嚴重度 | 信心 | 成本 | Commit | Changelog |
| --- | --- | --- | --- | --- | --- | --- |
| 12-3 | 切分頁對話消失、要重新載入 | P2 | 72 | S | 部分：aca887056 | **Fixed**<br>修正 歡迎頁切換分頁後 Beamy 對話內容消失的問題。<br>Fixed the Beamy conversation on the welcome page being lost after switching to another tab. |
| 12-1 | 入口只寫「Beamy」 | P2 | 66 | S |  |  |
| 12-2 | 中文介面下全英文、免責聲明重複且對比不足 | P2 | 68 | S＋S–M |  |  |
| 12-M1 | 載入／失敗狀態 | — | 55 | S |  |  |
| 12-4 | 機型靠猜、看不到也改不了 | P2 | 50 | M |  |  |
| 12-6 | 三個求助入口沒有分工與導流 | P2 | 50 | M–L |  |  |
| 12-5 | 露出第三方標誌 | P3 | 38 | S |  |  |
| 12-7 | 偶發輸入框異常 | P3 | 35 | S（驗證） |  |  |

### [20 編輯器整體版面與頂列（Top Bar）](20-editor-layout-and-topbar.md)

| ID | 問題 | 嚴重度 | 信心 | 成本 | Commit | Changelog |
| --- | --- | --- | --- | --- | --- | --- |
| 20-3 | 開始工作沒有視覺權重與文字 | P1 | 74 | S–M | 部分：636ff76e9 | **Changed**<br>變更 外框預覽與開始工作按鈕的提示，加註 F1 與 F2 快捷鍵。<br>The Framing and Start Job tooltips now show their F1 and F2 shortcuts. |
| 20-2 | 首次進入連續 3～5 個彈窗 | P1 | 76 | M |  |  |
| 20-1 | 空白畫布零引導 | P1 | 70 | M |  |  |
| 20-6 | 復原／重做／刪除無停用態 | P2 | 80 | S | 部分：388279d6f | **Fixed**<br>修正 頂列復原、重做與刪除按鈕在無法使用時仍顯示為可用的問題。<br>Fixed the top bar Undo, Redo and Delete buttons looking available when there is nothing to undo, redo or delete. |
| 20-5 | 首頁、選擇機器無 tooltip | P2 | 72 | S | 部分：bd408f88c | **Added**<br>新增 「選擇機器」按鈕的提示，顯示目前使用的機器。<br>Added a tooltip to the Select Machine button that names the current machine. |
| 20-4 | 按鈕為 `<div>`，鍵盤不可達 | P2 | 86 | M | 部分：6a0244e08 | **Fixed**<br>修正 頂列與左側工具列按鈕無法用鍵盤操作的問題。<br>Fixed the top bar and left toolbar buttons not being reachable or usable with the keyboard. |
| 20-8 | 三種「預覽」命名混淆 | P2 | 58 | S |  |  |
| 20-7 | 點擊目標偏小 | P2 | 62 | S |  |  |
| 20-9 | 檔名不可互動 | P3 | 50 | M |  |  |

### [21 主選單與快捷鍵](21-main-menu-and-shortcuts.md)

| ID | 問題 | 嚴重度 | 信心 | 成本 | Commit | Changelog |
| --- | --- | --- | --- | --- | --- | --- |
| 21-5 | 放大／縮小被做成核取方塊 | P2 | 84 | S | 部分：baecb8687 | **Fixed**<br>修正 檢視選單中放大、縮小與符合視窗被顯示成勾選項目的問題。<br>Fixed Zoom In, Zoom Out and Fit to Window appearing as checkbox options in the View menu. |
| 21-8 | 桌面版選單寫死英文 | P2 | 88 | S |  |  |
| 21-3 | 編輯缺刪除／全選／對齊；無重設檢視 | P2 | 73 | S | 部分：14ba52c0e | **Added**<br>新增 網頁版編輯選單的「刪除」項目。<br>Added Delete to the Edit menu in the web version. |
| 21-2 | 文件設定、旋轉軸設定位置不當；工具過空 | P1 | 70 | M |  |  |
| 21-1 | 沒有 App 內快捷鍵一覽 | P1 | 72 | M |  |  |
| 21-10 | 用詞不一致 | P3 | 68 | S | 部分：ffa86a698, 80cba5332 | **Fixed**<br>修正 選單用詞「打開」與「新增檔案」，統一為「開啟」與「開新檔案」。<br>Fixed inconsistent Traditional Chinese menu wording for Open and New. |
| 21-7 | 選單入口無標籤 | P2 | 63 | S |  |  |
| 21-4 | 網頁／桌面快捷鍵分歧 | P2 | 66 | S |  |  |
| 21-6 | 範例檔 3～4 層 | P2 | 68 | M |  |  |
| 21-9 | 單鍵快捷鍵非慣例、無 Ctrl+Y | P3 | 52 | S |  |  |

### [22 左側工具列與繪圖工具](22-left-toolbar-and-drawing-tools.md)

| ID | 問題 | 嚴重度 | 信心 | 成本 | Commit | Changelog |
| --- | --- | --- | --- | --- | --- | --- |
| 22-2 | 選中狀態只有灰變黑 | P2 | 74 | S | 部分：d25437694 | **Fixed**<br>修正 螢幕閱讀器無法得知左側工具列目前選取哪個工具的問題。<br>Fixed screen readers not announcing which drawing tool is selected in the left toolbar. |
| 22-5 | 低高度視窗底部被裁、無捲動線索 | P2 | 78 | S |  |  |
| 22-4 | 多邊形提示時機錯誤、鋼筆無提示 | P2 | 72 | S–M |  |  |
| 22-3 | 方塊與橢圓拖曳模型相反 | P2 | 66 | S |  |  |
| 22-1 | 無分組、無文字 | P2 | 64 | S／M |  |  |
| 22-6 | 原生 title tooltip | P3 | 60 | S–M |  |  |
| 22-9 | FLUX 101 徽章無說明 | P3 | 58 | S |  |  |
| 22-7 | 文字方塊藏在長按 | P3 | 55 | S |  |  |
| 22-8 | 連續繪製開關難找 | P3 | 48 | S–M |  |  |

### [23 畫布互動](23-canvas-interaction.md)

| ID | 問題 | 嚴重度 | 信心 | 成本 | Commit | Changelog |
| --- | --- | --- | --- | --- | --- | --- |
| 23-1 | 超出工作範圍無警示 | P1 | 76 | M |  |  |
| 23-2 | 計算時間藏在下拉、與縮放互斥 | P1 | 72 | M |  |  |
| 23-3 | 滾輪行為以 OS 猜測、⌘／Ctrl＋滾輪不縮放 | P2 | 68 | S–M |  |  |
| 23-5 | 右鍵選單無快捷鍵、缺對齊／翻轉 | P2 | 65 | S–M |  |  |
| 23-4 | 未填色圖形內部選不到 | P2 | 64 | M |  |  |
| 23-6 | 尺規預設關閉、刻度太小 | P2 | 62 | S／M |  |  |
| 23-7 | 復原無回饋、部分操作不可復原 | P2 | 60 | M |  |  |
| 23-8 | 控制點落在可視範圍外 | P3 | 50 | S–M |  |  |
| 23-9 | 縮放百分比基準不明 | P3 | 48 | S |  |  |

### [24 新手教學、介面介紹與手勢教學](24-new-user-tutorial.md)

| ID | 問題 | 嚴重度 | 信心 | 成本 | Commit | Changelog |
| --- | --- | --- | --- | --- | --- | --- |
| 24-1 | 教學詢問取決於載入瞬間是否探索到機器 | P1 | 82 | S | 69ed78d4b | **Fixed**<br>修正 新使用者是否被詢問要看教學，取決於啟動時是否剛好找到機器的問題。<br>Fixed new users being offered the tutorial only if a machine happened to be found at startup. |
| 24-4 | 對話框缺上一步／跳過／完成 | P2 | 78 | S | 部分：dc9a4798b | **Changed**<br>變更 教學最後一步的按鈕改為「完成」。<br>Changed the button on the last tutorial step to read Done instead of Next. |
| 24-3 | 介面介紹是 17 步名詞巡禮 | P1 | 68 | M |  |  |
| 24-6 | 導覽結束接連續彈窗、無起手動作 | P2 | 66 | S–M |  |  |
| 24-2 | 新手教學必須連真機並送出工作 | P1 | 72 | L | 部分：2bc05078a | **Fixed**<br>修正 新手教學中取消選擇機器時，沒有提示已跳過教學的問題。<br>Fixed the start tutorial ending silently when the machine picker is cancelled; it now says how to start it again. |
| 24-5 | 位置寫死像素、露出隱形方塊 | P2 | 70 | M |  |  |
| 24-7 | 入口分散、用詞不一 | P3 | 56 | S／M |  |  |

### [25 文件設定（Document Settings）](25-document-settings.md)

| ID   | 問題                         | 嚴重度 | 信心  | 成本  | Commit | Changelog |
| ---- | -------------------------- | --- | --- | --- | ------ | --------- |
| 25-2 | 寫死英文（Roller／Chuck／Scale／Φ） | P2 | 90 | S | 部分：2afab5077 | **Fixed**<br>修正 文件設定中旋轉軸與自動送料的「Scale」未翻譯的問題。<br>Fixed the Scale label under rotary and auto feeder in Document Settings always showing in English. |
| 25-1 | 換機型：無確認、無警告、不可復原           | P1  | 80  | M   |        |           |
| 25-4 | 解析度靜默覆寫所有圖層 | P2 | 74 | S | 部分：a90eccb1e | **Changed**<br>變更 文件設定的解析度欄位名稱改為「全部圖層的解析度」。<br>Changed the Document Settings resolution label to Resolution for all layers, since saving it applies to every layer. |
| 25-3 | 「機器」命名、無尺寸、無常駐顯示           | P2  | 72  | S–M |        |           |
| 25-6 | 專有名詞無解釋                    | P2  | 66  | S–M |        |           |
| 25-5 | 區塊標題與層級不一致                 | P2  | 62  | S–M |        |           |
| 25-7 | 工作原點九宮格無標籤                 | P3  | 60  | S   |        |           |
| 25-8 | 與新檔案預設值的關係不明               | P3  | 50  | S–M |        |           |

### [30 圖層面板（Layer Panel）](30-layer-panel.md)

| ID | 問題 | 嚴重度 | 信心 | 成本 | Commit | Changelog |
| --- | --- | --- | --- | --- | --- | --- |
| 30-9 | 麵包屑不更新圖層（bug） | P2 | 90 | S | b359078f1 | **Fixed**<br>修正 物件移到其他圖層後，畫布上方的圖層名稱未更新的問題。<br>Fixed the layer name above the canvas not updating after the selected object was moved to another layer or its layer was renamed. |
| 30-3 | 刪除無確認／搬移反而確認 | P1 | 76 | S |  |  |
| 30-4 | 圖示按鈕無 tooltip／aria | P2 | 85 | S | 部分：918ee04cc | **Fixed**<br>修正 圖層面板與分頁上的圖示按鈕沒有提示文字與無障礙名稱的問題。<br>Fixed icon buttons in the layer panel and panel tabs having no tooltip or screen-reader label. |
| 30-1 | 圖層列無加工摘要、無順序說明 | P1 | 78 | M |  |  |
| 30-2 | 選物件跳分頁、物件分頁無圖層資訊 | P1 | 75 | M |  |  |
| 30-7 | × 關掉圖層面板後空白 | P2 | 78 | S |  |  |
| 30-6 | 重新命名流程 | P2 | 80 | S–M | 部分：b3e94452d | **Fixed**<br>修正 重新命名圖層時輸入框未取得焦點、名稱重複會關閉對話框的問題。<br>Fixed the rename layer dialog not focusing its input and closing when the new name was already taken. |
| 30-5 | 刪除／複製／鎖定只在右鍵 | P2 | 70 | M |  |  |
| 30-10 | 鎖定／隱藏回饋弱 | P2 | 65 | S–M |  |  |
| 30-8 | 分頁列溢出與截斷 | P3 | 70 | S |  |  |
| 30-11 | 文案與細節 | P3 | 55 | S | 部分：938cd9943 | 無使用者可見的變更（改到的字串沒有被使用），不列入 changelog。 |

### [31 雷射參數面板與預設管理](31-laser-parameters-and-presets.md)

| ID | 問題 | 嚴重度 | 信心 | 成本 | Commit | Changelog |
| --- | --- | --- | --- | --- | --- | --- |
| 31-1 | 高度算錯：空白捲動、欄位在折線下 | P1 | 88 | S–M | 部分：17136b7f0, 324e95cb4 | **Fixed**<br>修正 圖層面板參數區下方多出大段空白捲動的問題。<br>Fixed the layer panel scrolling past a large empty area below the last laser parameter.<br>**Fixed**<br>修正 捲動參數時看不到目前編輯的是哪個圖層的問題。<br>Fixed the layer name scrolling out of view while editing laser parameters, so it is always clear which layer they belong to. |
| 31-2 | 無高功率就地警告＋「雷試管」錯字 | P1 | 82 | S | 部分：0326ad51d | **Fixed**<br>修正 高功率警告中「雷射管」誤植為「雷試管」的問題。<br>Fixed a typo for laser tube in the Traditional Chinese high-power warning. |
| 31-11 | 單位與標籤對比不足 | P2 | 85 | S | 部分：d13c71efe | **Fixed**<br>修正 右側面板單位、參數標籤與區段標題文字顏色過淺、不易閱讀的問題。<br>Fixed units, parameter labels and section titles in the right panel being too light to read comfortably. |
| 31-9 | 兩顆「+」、存預設無標示 | P2 | 80 | S | 部分：81030acc4 | **Fixed**<br>修正 參數面板的「＋」新增參數按鈕沒有提示文字與無障礙名稱的問題。<br>Fixed the button that saves current parameters as a preset having no tooltip or accessible name. |
| 31-3 | 核心參數無說明、無材質測試入口 | P1 | 72 | M |  |  |
| 31-6 | 速度滑桿線性刻度 | P2 | 78 | S–M |  |  |
| 31-7 | 向量限速警告不清楚 | P2 | 75 | S |  |  |
| 31-8 | 混合值滑桿誤導 | P2 | 72 | S–M |  |  |
| 31-5 | 輸入被靜默修正 | P2 | 70 | S–M | 部分：0cf04257f | **Fixed**<br>修正 參數面板的數值輸入框沒有無障礙名稱的問題。<br>Fixed number inputs in the parameter panel having no accessible name for screen readers. |
| 31-4 | 預設下拉結構與命名 | P2 | 70 | M | 部分：4a0d22db9 | **Fixed**<br>修正 內建雕刻參數名稱誤用「刻印」、與其他地方用語不一致的問題。<br>Fixed the Chinese name of the built-in engraving presets not matching the term used elsewhere in the app. |
| 31-10 | 管理參數對話框 | P2 | 75 | M | 部分：8e26047da | **Fixed**<br>修正 管理參數中的顯示／隱藏圖示沒有提示文字且無法用鍵盤操作的問題。<br>Fixed the show/hide icon in Manage Parameters having no tooltip and not working from the keyboard. |
| 31-12 | 執行次數 0 | P2 | 60 | S |  |  |
| 31-13 | 機型差異無說明 | P2 | 60 | M |  |  |
| 31-14 | 零散文案與字串切片 | P3 | 50 | S |  |  |

### [32 物件面板（Object Panel）](32-object-panel.md)

| ID | 問題 | 嚴重度 | 信心 | 成本 | Commit | Changelog |
| --- | --- | --- | --- | --- | --- | --- |
| 32-1 | 區段標題寫死英文 | P2 | 92 | S | 部分：7f80202fa | **Fixed**<br>修正 物件面板的區段標題未翻譯、只顯示英文的問題。<br>Fixed the object panel section headings showing in English regardless of the selected language. |
| 32-2 | 「位移複製」錯譯 | P1 | 85 | S | ac9474baf, 3ca87ee1d | **Fixed**<br>修正 「位移複製」名稱錯誤的問題，按鈕、選單與對話框統一為「輪廓偏移」。<br>Fixed the Traditional Chinese name of Offset, now the same on the button, menu and dialog.<br>**Changed**<br>變更 物件面板「輪廓偏移」按鈕的提示，改為說明此功能的用途。<br>Changed the Offset button tooltip in the object panel to explain that it creates a larger or smaller outline of the shape. |
| 32-3 | 路徑編輯面板殘留、Esc 後節點不收 | P1 | 88 | S–M | 部分：f97c43eb9, 25bdaab7f, 0ace268eb | **Fixed**<br>修正 結束節點編輯後「路徑編輯」面板未關閉、按 Esc 後節點仍顯示的問題。<br>Fixed the Path Edit panel staying open after node editing and nodes staying visible after pressing Esc.<br>**Fixed**<br>修正 編輯節點時切換工具，路徑節點仍殘留在畫布上的問題。<br>Fixed path nodes staying on the canvas when switching to another tool or pressing a tool shortcut while editing nodes. |
| 32-4 | 路徑編輯面板缺提示與按鈕 | P2 | 80 | M |  |  |
| 32-6 | 動作按鈕名稱與 tooltip | P2 | 72 | S–M | 部分：ac9474baf, 66825e6cd, b30c64b23 | **Changed**<br>變更 物件面板與選單的「解散非連續路徑」改名為「拆成獨立路徑」。<br>The Traditional Chinese name of Decompose, on the object panel and in the menu, now says it splits a path into separate paths.<br>**Changed**<br>變更 物件面板「橋接」、「自動對位」與「智慧排版」按鈕的提示，說明各功能用途。<br>Changed the Tabs, Auto Fit and Smart Nest tooltips in the object panel to explain what each button does. |
| 32-5 | 陣列預設值與用詞 | P2 | 75 | S–M | 部分：ac9474baf | **Fixed**<br>修正 陣列對話框欄列用詞不一致的問題，改為「欄數」「列數」。<br>Fixed the Grid Array dialog's column label, which now reads Columns instead of Cols. |
| 32-10 | 填充的呈現與說明 | P2 | 62 | S–M |  |  |
| 32-8 | 數字輸入能力 | P2 | 65 | M |  |  |
| 32-7 | 座標基準與線段長度 | P2 | 60 | M |  |  |
| 32-9 | 空狀態與分頁標題 | P3 | 70 | S |  |  |

### [33 文字編輯](33-text-editing.md)

| ID | 問題 | 嚴重度 | 信心 | 成本 | Commit | Changelog |
| --- | --- | --- | --- | --- | --- | --- |
| 33-3 | 字體／字型用詞混亂 | P2 | 78 | S | 80cba5332, 3f72d75df | **Fixed**<br>修正 「字體」與「字型」混用的問題，統一以「字型」與「字型樣式」區分。<br>Fixed mixed Traditional Chinese terms for font and font style, now used consistently. |
| 33-1 | 字級單位 px | P1 | 80 | M |  |  |
| 33-2 | 缺字提示太晚 | P1 | 75 | M |  |  |
| 33-4 | 行距／字距／直書無標籤無單位 | P2 | 72 | S–M | 部分：54a0b0926 | **Fixed**<br>修正 文字行距、字距、直書與填充按鈕無法被螢幕閱讀器辨識的問題。<br>Fixed screen readers not announcing the line spacing, letter spacing, vertical text and infill controls in the object panel. |
| 33-6 | 路徑文字入口與圖層變更 | P2 | 72 | M | 部分：7b4d6dfa0 | **Fixed**<br>修正 路徑文字的文字偏移欄位未顯示百分比單位的問題。<br>Fixed the Text Offset field for text on a path not showing that its value is a percentage. |
| 33-5 | 字體清單分組與圖片名稱 | P2 | 68 | M |  |  |
| 33-8 | Google Fonts 預覽與未翻譯 | P3 | 70 | S–M | 部分：3d1741e3b | **Fixed**<br>修正 Google Fonts 面板的字型分類與樣式數量未翻譯的問題。<br>Fixed the Google Fonts panel showing font categories and style counts in English regardless of the interface language. |
| 33-7 | 編輯中尺寸不更新 | P3 | 65 | S |  |  |
| 33-9 | 超出工作範圍無提示 | P3 | 50 | M |  |  |

### [34 圖片編輯](34-image-editing.md)

| ID | 問題 | 嚴重度 | 信心 | 成本 | Commit | Changelog |
| --- | --- | --- | --- | --- | --- | --- |
| 34-5 | 「銳／鋭」混用與滑桿無說明 | P2 | 88 | S | 部分：0326ad51d, ac9474baf | **Fixed**<br>修正 銳化相關文字混用「鋭」字的問題，「原圖比較」改為「按住看原圖」。<br>Fixed mixed spellings in Traditional Chinese sharpen labels, and the Compare button now says Hold to See Original. |
| 34-1 | 向量化 vs 勾勒輪廓 | P1 | 82 | S（文案）／M–L（對話框） |  |  |
| 34-2 | 漸層／臨界值無說明 | P1 | 74 | S–M |  |  |
| 34-3 | AI 功能無標示、直接跳登入 | P2 | 78 | S–M |  |  |
| 34-4 | 裁剪四顆按鈕、無尺寸 | P2 | 75 | M |  |  |
| 34-8 | 編輯圖片返回即放棄 | P2 | 70 | S | 部分：4dad425c7 | **Changed**<br>變更 編輯圖片後按返回或 Esc 時，會先確認是否放棄修改。<br>Leaving Edit Image with unapplied edits now asks whether to discard them instead of dropping them silently. |
| 34-6 | 曲線無軸無說明 | P2 | 75 | M |  |  |
| 34-7 | 動作分組 | P2 | 68 | S–M |  |  |
| 34-9 | 色彩反轉與透明底 | P3 | 60 | S–M |  |  |
| 34-10 | 向量化結果龐大無進度 | P3 | 50 | M |  |  |

### [40 元素庫（Elements Panel）](40-elements-library.md)

| ID | 問題 | 嚴重度 | 信心 | 成本 | Commit | Changelog |
| --- | --- | --- | --- | --- | --- | --- |
| 40-2 | 官方搜尋範例未登入時搜不到、空狀態怪拼字 | P1 | 90 | S | ac9474baf, 34ec0eb83, 122ef9c93 | **Fixed**<br>修正 未登入時元素搜尋範例搜不到結果，且無結果時要使用者檢查拼字的問題。<br>Fixed Elements search examples that found nothing when signed out, and the no-results message blaming spelling.<br>**Fixed**<br>修正 未登入時元素庫搜尋無結果未提示登入、登入後須重新輸入關鍵字的問題。<br>Fixed element searches while signed out not mentioning that signing in finds more icons, and needing the keyword retyped after signing in. |
| 40-3 | `ballon` 錯字，balloon 無結果 | P2 | 92 | S | 部分：dd782f1fe | **Fixed**<br>修正 元素庫搜尋「balloon」找不到氣球圖案的問題。<br>Fixed searching the element library for "balloon" returning no built-in balloon icons. |
| 40-1 | 不能用中文搜尋（短期：placeholder＋錯誤文案） | P1 | 85 | S／M | 部分：ac9474baf, d0d50426d | **Fixed**<br>修正 元素搜尋輸入中文時只顯示「無效的字元」的問題，改為說明目前僅支援英文關鍵字。<br>Fixed Elements search rejecting non-English input as invalid characters; it now says only English keywords are supported.<br>**Added**<br>新增 元素庫搜尋框的提示文字，說明需輸入英文關鍵字。<br>Added a hint in the element library search box explaining that searches use English keywords. |
| 40-4 | 元素全插在 (0,0) 並重疊 | P1 | 80 | M |  |  |
| 40-5 | 插入即關閉抽屜 | P2 | 70 | S |  |  |
| 40-6 | 登入框無脈絡、社群按鈕未翻譯 | P2 | 62 | S–M | 部分：85696b941 | **Fixed**<br>修正 登入視窗的 Facebook、Google 登入按鈕與「或」未翻譯的問題。<br>Fixed the Facebook and Google sign-in buttons and the or divider in the sign-in dialog not being translated. |
| 40-8 | 主分類藏在下拉 | P2 | 60 | S |  |  |
| 40-7 | 縮圖過小、無名稱、不可鍵盤操作 | P2 | 65 | S–M |  |  |
| 40-M1 | 缺專案範本 | — | 60 | L |  |  |
| 40-9 | 子分類命名 | P3 | 50 | S |  |  |
| 40-M3 | 無法選切割／雕刻 | — | 50 | S–M |  |  |
| 40-M2 | 無收藏／我的素材 | — | 55 | M–L |  |  |
| 40-10 | 最近使用造成位移、Esc 不一致 | P3 | 45 | S |  |  |

### [41 產生器（盒子／條碼／拼圖／鑰匙圈／印章／材質測試）](41-generators.md)

| ID | 問題 | 嚴重度 | 信心 | 成本 | Commit | Changelog |
| --- | --- | --- | --- | --- | --- | --- |
| 41-1 | 成品全部丟在 (0,0)、不選取 | P1 | 82 | M | 部分：89aa0a1a8 | **Changed**<br>變更 從產生器匯入的物件現在會自動全部選取，可直接一起移動。<br>Objects imported from the QR code, puzzle, keychain and stamp generators are now selected after import, so they can be moved together. |
| 41-4 | 入口不可見（無標籤圖示＋純文字清單＋無其他入口） | P1 | 75 | S–M |  |  |
| 41-2 | 切割圖層用預設參數、無提示 | P1 | 78 | M |  |  |
| 41-6 | Code Generator 命名與提示不一致 | P2 | 72 | S | ac9474baf, 8335f1073 | **Fixed**<br>修正 提示文字的產生器名稱與選單不一致的問題，中文名稱改為「QR Code／條碼產生器」。<br>Fixed a tip that sent users to a Barcode Generator; it now names the Code Generator as the menu does.<br>**Fixed**<br>修正 QR Code／條碼產生器在多種語言中名稱與提示不一致的問題。<br>Fixed the QR code and barcode generator having different names in the Generators panel and in the tips. |
| 41-5 | 確認按鈕四種說法（含「匯出」） | P2 | 60 | S | 部分：ac9474baf | **Fixed**<br>修正 材質測試產生器的按鈕寫成「匯出」的問題，改為與其他產生器相同的「匯入至畫布」。<br>Fixed the Material Test Generator button saying Export; it and the Code Generator button now say Import to Canvas. |
| 41-10 | QR／條碼無尺寸、無單位、容錯預設低 | P2 | 70 | S–M |  |  |
| 41-3 | 匯入後不可回頭編輯、不記參數 | P2 | 70 | S–M／L |  |  |
| 41-7 | 材質測試直接改畫布、對話框遮預覽 | P2 | 68 | S／M–L |  |  |
| 41-8 | 材質測試行列標示與切割預設 | P2 | 55 | S |  |  |
| 41-9 | 關閉行為不一致 | P3 | 50 | S |  |  |
| 41-11 | 盒子默默改值、命名 | P3 | 48 | S |  |  |
| 41-12 | 拼圖／鑰匙圈／印章細節 | P3 | 45 | S |  |  |
| 41-M1 | 缺新手題材產生器 | — | 50 | L |  |  |
| 41-M2 | 匯入後缺下一步引導 | — | 45 | M |  |  |

### [42 AI 創作（AI Generate）與點數／訂閱提示](42-ai-generate.md)

| ID | 問題 | 嚴重度 | 信心 | 成本 | Commit | Changelog |
| --- | --- | --- | --- | --- | --- | --- |
| 42-1 | 雷射友善預設關、換樣式被重設、無說明 | P1 | 88 | S | 部分：cda0d3b5f, 2e96a197f | **Changed**<br>變更 AI 創作的「雷射友善」預設開啟、換樣式時不再被關閉，並在下方說明其作用。<br>AI Create now turns Laser-Friendly on by default, keeps it when the style changes, and explains what it does. |
| 42-3 | 未登入歷史顯示 403 原文；錯誤訊息寫死英文 | P2 | 85 | S | 部分：93eceb271 | **Fixed**<br>修正 未登入時 AI 生成紀錄顯示錯誤代碼，且錯誤訊息未翻譯的問題。<br>Fixed AI Generate history showing a raw error code when signed out, and its error messages appearing only in English. |
| 42-2 | 未登入流程：可按的生成鈕、無脈絡登入框、贈點未露出 | P1 | 82 | S–M |  |  |
| 42-4 | 點數單位與餘額標示不清 | P2 | 66 | S |  |  |
| 42-6 | 只有點陣圖、匯入後無下一步 | P2 | 60 | M |  |  |
| 42-5 | 兩種點數混淆、寫死英文、帳號框標題誤用 | P2 | 58 | S |  |  |
| 42-7 | 表單用語、重設圖示、提示詞無範例 | P3 | 52 | S |  |  |
| 42-M1 | 無免費第一張圖／範例成品 | — | 55 | S～L |  |  |
| 42-M2 | 無法從畫布物件發起 AI | — | 55 | M |  |  |
| 42-M3 | 生成中無法取消 | — | 45 | M |  |  |
| 42-8 | FLUX+ 提示半下架、拼接文案 | P3 | 40 | S |  |  |

### [43 檔案流程（開啟／儲存／匯入／匯出）](43-file-open-save-import-export.md)

| ID | 問題 | 嚴重度 | 信心 | 成本 | Commit | Changelog |
| --- | --- | --- | --- | --- | --- | --- |
| 43-5 | 拖進 `.js` 會被執行（安全）；拖放無落點提示 | P1 | 88 | S | 部分：8d2f0555e | **Fixed**<br>修正 開啟或拖入 .js 檔時會直接執行其中程式碼的問題，現視為不支援的檔案格式。<br>Fixed opened or dropped .js files being run as code; they are now rejected as an unsupported file type. |
| 43-2 | 網頁版無自動儲存／復原 | P1 | 80 | M |  |  |
| 43-1 | 網頁版「儲存」＝下載「未命名」 | P1 | 72 | M |  |  |
| 43-3 | 範例檔難找、載入後「未命名」 | P1 | 76 | S–M | 部分：f7cad13e5 | **Fixed**<br>修正 範例檔下載失敗時沒有任何提示，且開啟後被誤標為未儲存的問題。<br>Fixed example files failing to download without any message, and freshly opened examples being marked as having unsaved changes. |
| 43-6 | 未儲存提醒：無檔名、主按鈕在左 | P2 | 74 | S | 部分：550229122 | **Fixed**<br>修正 未儲存提醒中選擇儲存後取消存檔，原本的操作會卡住的問題。<br>Fixed the pending action getting stuck when you chose Save in the unsaved-changes prompt and then cancelled saving. |
| 43-4 | 「打開」兼匯入、無快捷鍵 | P2 | 70 | S |  |  |
| 43-9 | SVG 解析錯誤被 skip 旗標吃掉 | P2 | 68 | S |  |  |
| 43-7 | 匯出無說明／無選項／空畫布無回饋 | P2 | 66 | S–M |  |  |
| 43-8 | SVG 分層、DXF 單位對話框難懂 | P2 | 62 | S–M |  |  |
| 43-10 | 雲端入口無價值說明、流程粗糙 | P2 | 60 | S | 部分：85696b941 | **Added**<br>新增 登入視窗中說明登入用途的一行文字，例如雲端儲存與 AI 點數。<br>Added a line to the sign-in dialog explaining what an account is for, such as cloud storage and AI credits. |
| 43-11 | 檔名不能就地改、只有星號 | P3 | 48 | S |  |  |
| 43-12 | 用字與字串品質 | P3 | 45 | S | 部分：0326ad51d, 80cba5332, db4b75e9a | **Fixed**<br>修正 中文介面中檔案相關用字不一致的問題，統一為「開啟」「儲存」與「…」。<br>Fixed inconsistent Chinese wording for file actions, now using one term each for open and save and a proper ellipsis. |

### [44 路徑預覽與時間預估](44-path-preview-and-time-estimate.md)

| ID | 問題 | 嚴重度 | 信心 | 成本 | Commit | Changelog |
| --- | --- | --- | --- | --- | --- | --- |
| 44-7 | 時間格式三種、兩個數值、NaN、寫死單位 | P2 | 84 | S | 部分：b830adc81 | **Fixed**<br>修正 路徑預覽的時間單位未翻譯，以及載入中顯示 NaN 的問題。<br>Fixed path preview times using untranslated units and showing NaN while the preview was loading. |
| 44-1 | 沒有圖例、紅線蓋住雕刻 | P1 | 82 | S–M |  |  |
| 44-3 | Esc／再點一次都出不去 | P2 | 80 | S | 部分：6fa04068c | **Fixed**<br>修正 路徑預覽無法用 Esc 或再按一次按鈕離開的問題。<br>Fixed Path Preview not closing with Esc or a second click on its button. |
| 44-2 | 預估時間入口太深、與縮放互斥 | P1 | 78 | M | 部分：64f4f9599 | **Fixed**<br>修正 畫布右下角的預估時間無法用鍵盤操作的問題。<br>Fixed the canvas time estimate not being usable with the keyboard. |
| 44-6 | 平移縮放無邊界 | P2 | 76 | S–M |  |  |
| 44-5 | 時間軸停在終點、無標示、控制過小 | P2 | 70 | S–M | 部分：8e99efb46 | **Changed**<br>變更 路徑預覽時間顯示為已播放／總時間，並讓播放控制可用鍵盤操作。<br>The path preview now shows elapsed and total time, and its play controls can be used with the keyboard. |
| 44-4 | 「從這裡開始」層級過高、終點無反應 | P2 | 66 | S–M |  |  |
| 44-8 | 空畫布點入口無回饋 | P3 | 58 | S |  |  |
| 44-9 | 「色彩反轉」用途不明 | P3 | 40 | S |  |  |

### [45 進階編輯工具](45-advanced-edit-tools.md)

| ID | 問題 | 嚴重度 | 信心 | 成本 | Commit | Changelog |
| --- | --- | --- | --- | --- | --- | --- |
| 45-1 | 偏移預覽不更新、確認套用舊結果 | P0 | 97 | S | 75d16c911, 08db75c54 | **Fixed**<br>修正 偏移對話框切換方向或邊角後預覽未更新，確認時套用舊結果的問題。<br>Fixed the Offset dialog preview not updating after changing direction or corner, so Confirm applied the old result. |
| 45-7 | 物件面板英文小字標題、布林只有圖示 | P2 | 85 | S | 部分：7f80202fa | **Fixed**<br>修正 物件面板的區段標題未翻譯、只顯示英文的問題。<br>Fixed the object panel section headings showing in English regardless of the selected language. |
| 45-4 | 陣列預設重疊、間隔語意 | P2 | 80 | S–M |  |  |
| 45-2 | 同功能多個名字、行列混用 | P1 | 78 | S | 部分：ac9474baf, 9f32184a5 | **Fixed**<br>修正 偏移、智慧排版與陣列欄列在不同位置名稱不一致的問題，例如統一為「輪廓偏移」。<br>Fixed Offset, Smart Nest and array rows and columns having different names in different places.<br>**Fixed**<br>修正 材質測試與曲面雕刻中行、列、欄用詞不一致的問題。<br>Fixed inconsistent row and column names in the material test and curve engraving tools, and renamed the array title and nesting Start button. |
| 45-6 | 停用不說明原因 | P2 | 76 | S |  |  |
| 45-5 | 智慧排版無參數 | P2 | 74 | M |  |  |
| 45-3 | 工具入口分散 | P1 | 72 | M |  |  |
| 45-8 | 精準對位前置條件與 Step 4 自動選機器 | P2 | 70 | S／L | 部分：f660ed20b | **Fixed**<br>修正 列印並切割的步驟進度未翻譯的問題。<br>Fixed the Print and Cut step counter always showing in English. |
| 45-10 | 對話框版型與動詞不一致 | P2 | 68 | M |  |  |
| 45-9 | 廣域雕刻入口與用語 | P2 | 64 | S–M |  |  |
| 45-11 | English 文案與 key | P3 | 50 | S |  |  |

### [50 機器選擇與連線狀態](50-device-selection-and-connection-status.md)

| ID | 問題 | 嚴重度 | 信心 | 成本 | Commit | Changelog |
| --- | --- | --- | --- | --- | --- | --- |
| 50-2 | 選擇器只露出 5 台且隱藏捲軸 | P1 | 93 | S | 部分：986ec2817 | **Fixed**<br>修正 選擇機器清單只顯示 5 台且隱藏捲軸的問題，清單現可隨視窗加高。<br>Fixed the machine picker showing only five machines with a hidden scrollbar; the list now grows with the window. |
| 50-1 | 頂列沒有連線／機器狀態 | P1 | 88 | S–M | 部分：4e957521c, ec8b35058 | **Added**<br>新增 頂列機器按鈕的連線狀態燈號與工作進度。<br>Added a status light and job progress to the machine button in the top bar, and a hint when the selected machine can no longer be found. |
| 50-3 | 清單缺機型／IP／韌體 | P1 | 80 | S |  |  |
| 50-6 | #821 指向不存在的選單 | P2 | 85 | S | ffa86a698, d85d30d8d | **Fixed**<br>修正 #821 連線錯誤指向網頁版不存在選單的問題，訊息視窗改附「錯誤回報」按鈕。<br>Fixed error #821 pointing to a menu missing on the web; the message now has a Bug Report button. |
| 50-4 | 狀態顏色語意與文案 | P2 | 72 | S | 部分：938cd9943, ac9474baf | **Fixed**<br>修正 部分機器狀態顯示英文或難懂名稱的問題，如「動作模式」改為「使用中（預覽／校正）」。<br>Fixed unclear or untranslated machine statuses, such as Maintain mode now reading In use (preview / calibration). |
| 50-9 | 選擇器沒有「找不到機器」出口 | P2 | 75 | S–M |  |  |
| 50-5 | 連線成功無回饋、不能取消 | P2 | 70 | S |  |  |
| 50-7 | 沒有關閉鈕、取消仍重連 | P3 | 55 | S |  |  |
| 50-8 | 選單與選擇器排序不一致 | P3 | 50 | S |  |  |
| 50-10 | 無法中斷連線、看不出誰佔用 | P3 | 45 | M |  |  |

### [51 機器儀表板（Dashboard／儀表版）](51-machine-dashboard.md)

| ID | 問題 | 嚴重度 | 信心 | 成本 | Commit | Changelog |
| --- | --- | --- | --- | --- | --- | --- |
| 51-4 | 刪除圖示不存在，檔案刪不掉 | P1 | 92 | S | 部分：0fe758a5b, 70015fa86 | **Fixed**<br>修正 儀表板中無法刪除機器上檔案的問題，選取檔案後會顯示刪除按鈕。<br>Fixed files on the machine not being deletable from the Dashboard; the delete button shows again on the selected file.<br>**Fixed**<br>修正 機器儀表板的上傳與下載按鈕沒有文字提示，且刪除檔案前未告知無法復原的問題。<br>Fixed the dashboard's upload and download buttons having no tooltip, and the delete-file confirmation not saying the deletion cannot be undone. |
| 51-7 | 「儀表版」錯字與狀態文案錯置 | P2 | 85 | S | 部分：0326ad51d, ac9474baf, c91b9d035 | **Fixed**<br>修正 選單「儀表板」錯字，以及英文介面將機器被佔用顯示為 Maintaining 的問題。<br>Fixed a typo in the Chinese Dashboard menu name and the English occupied status reading Maintaining.<br>**Fixed**<br>修正 機器儀表板在恢復工作時顯示「啟動中」，且開始按鈕與其他地方名稱不一致的問題。<br>Fixed the dashboard showing Starting while a job resumes, and its start button using a different name than the rest of the app. |
| 51-1 | 停止無確認 | P1 | 80 | S |  |  |
| 51-3 | 遮罩擋住編輯器、關掉看不到進度 | P1 | 82 | M |  |  |
| 51-12 | 頂列沒有儀表板入口 | P1 | 78 | S–M |  |  |
| 51-2 | 沒有總覽 | P1 | 75 | M |  |  |
| 51-6 | 相機分頁無狀態、背景串流 | P2 | 80 | S–M | 部分：17a7a9818 | **Fixed**<br>修正 切換離開儀表板相機分頁後，相機仍持續在背景串流的問題。<br>Fixed the dashboard camera continuing to stream in the background after switching away from the camera tab. |
| 51-5 | 檔案分頁操作靠猜 | P2 | 78 | M | 部分：6cd2c2d3c | **Fixed**<br>修正 在儀表板拖入非工作檔或下載檔案失敗時沒有任何提示的問題。<br>Fixed the dashboard giving no message when a dropped file is not a task file or a file download from the machine fails. |
| 51-11 | 完成／出錯無通知 | P2 | 65 | M |  |  |
| 51-9 | 進度與錯誤呈現 | P2 | 60 | M |  |  |
| 51-8 | 從檔案開始跳過檢查 | P2 | 55 | S–M |  |  |
| 51-10 | 尺寸固定、無障礙 | P3 | 50 | S–M |  |  |
| 51-13 | 沒有工作紀錄 | P3 | 50 | M–L |  |  |

### [52 機器選單與維護](52-machine-menu-and-maintenance.md)

| ID | 問題 | 嚴重度 | 信心 | 成本 | Commit | Changelog |
| --- | --- | --- | --- | --- | --- | --- |
| 52-3 | 手動刷主板與一般更新並列無警示 | P1 | 70 | S–M |  |  |
| 52-1 | 選單結構過深、常用與危險混雜 | P1 | 78 | M |  |  |
| 52-2 | 新手必做事項無可追蹤清單；四連彈窗 | P1 | 72 | M | 部分：29f2e254e | **Fixed**<br>修正 首次使用時的相機校正提示中，選單路徑少了「校正」一層的問題。<br>Fixed the first-run camera calibration prompt giving a menu path that skipped the Calibration submenu. |
| 52-5 | 維護檢查表空狀態與本機儲存 | P2 | 74 | S–L |  |  |
| 52-4 | 日誌 9 個英文子項 | P2 | 75 | M | 部分：5e458e4f3 | **Fixed**<br>修正 下載機器日誌時進度視窗顯示未翻譯英文的問題。<br>Fixed the progress window showing untranslated English while downloading a machine log. |
| 52-7 | 網路檢測命名與 IP 帶入 | P3 | 68 | S |  |  |
| 52-6 | 機器資訊型號代碼、不能複製 | P3 | 62 | S |  |  |
| 52-8 | 命名零碎不一致 | P3 | 58 | S | 部分：0326ad51d | **Fixed**<br>修正 選單「校正相機（開蓋模式）」名稱用字錯誤與全形半形括號混用的問題。<br>Fixed the wrong word and mixed brackets in the Chinese name of Calibrate Camera (Open Bottom). |
| 52-9 | 沒有搜尋／指令面板 | P3 | 55 | M |  |  |
| 52-10 | 改名／密碼／網路無入口 | P3 | 40 | M |  |  |

### [53 開始工作流程](53-job-start-flow.md)

| ID | 問題 | 嚴重度 | 信心 | 成本 | Commit | Changelog |
| --- | --- | --- | --- | --- | --- | --- |
| 53-1 | 一鍵中止別人的工作 | P1 | 76 | S–M |  |  |
| 53-4 | 高功率打字確認與錯字 | P2 | 72 | S | 部分：0326ad51d, 04a8c4d8f | **Fixed**<br>修正 「功率過高」警告中的錯字與英文文法錯誤。<br>Fixed a typo and grammar errors in the Power Too High warning. |
| 53-3 | 「開始工作」名實不符 | P2 | 66 | S |  |  |
| 53-5 | 停用／無反應沒有解釋 | P2 | 66 | S |  |  |
| 53-8 | 連線失敗仍開儀表板 | P2 | 55 | S |  |  |
| 53-2 | 警告逐一彈出、阻擋排最後 | P2 | 68 | M–L |  |  |
| 53-9 | 錯誤指引不可執行 | P3 | 62 | S | 部分：938cd9943, 2381343dc | **Fixed**<br>修正 #814 等韌體更新訊息一律寫 Beambox 且選單路徑為英文的問題。<br>Fixed Chinese firmware-update messages such as #814 naming Beambox for every machine and showing the menu path in English. |
| 53-6 | 「正在上傳 fcode」 | P3 | 60 | S | 部分：ac9474baf | **Fixed**<br>修正 計算工作時進度顯示「正在上傳 fcode」的問題，改為「即將完成…」。<br>Fixed the progress message saying Uploading FCode before anything is uploaded; it now says Almost done. |
| 53-7 | toast 蓋住檔名 | P3 | 58 | S |  |  |
| 53-10 | 送出前看不到時間 | P3 | 55 | M–L |  |  |
| 53-11 | 外框預覽未串入流程 | P3 | 50 | M |  |  |
| 53-12 | 沒有排隊 | P3 | 45 | L |  |  |

### [54 畫布上的相機預覽](54-camera-preview.md)

| ID | 問題 | 嚴重度 | 信心 | 成本 | Commit | Changelog |
| --- | --- | --- | --- | --- | --- | --- |
| 54-2 | 工作中點預覽 → 問是否終止任務 | P1 | 72 | S |  |  |
| 54-3 | 模式以硬體命名、純圖示 | P2 | 68 | S–M |  |  |
| 54-1 | 點一下機器就動，無事前說明 | P2 | 62 | S |  |  |
| 54-5 | 失敗訊息與門蓋流程 | P2 | 64 | S–M |  |  |
| 54-4 | 進度只有 toast、停止藏在 tooltip | P2 | 66 | M |  |  |
| 54-7 | 預覽照片沒有拍攝時間 | P3 | 58 | S–M |  |  |
| 54-6 | 清除無復原、結束文案術語 | P3 | 52 | S |  |  |
| 54-9 | 沒有快捷鍵與頂列入口 | P3 | 50 | S |  |  |
| 54-8 | 自動全範圍拍照缺說明 | P3 | 45 | S |  |  |

### [60 偏好設定（Preferences / Settings）](60-preferences.md)

| ID | 問題 | 嚴重度 | 信心 | 成本 | Commit | Changelog |
| --- | --- | --- | --- | --- | --- | --- |
| 60-1 | 重置按鈕後果不明、原生 confirm、中英不一致 | P1 | 85 | S | 部分：04a8c4d8f, ffa86a698, f367459cb, ac9474baf | **Changed**<br>變更 「重設 Beam Studio」改用 App 內對話框確認，說明會清除與保留的資料，預設選「取消」。<br>Reset Beam Studio now asks in an in-app dialog that lists what is cleared and kept, with Cancel as the default. |
| 60-2 | 設定名稱是術語、沒有說明 | P1 | 74 | M | 部分：ac9474baf, 40bbd7f30 | **Changed**<br>變更 偏好設定中數個項目改為說明用途的名稱，如「漸層雕刻加速」「限制切割速度上限」。<br>Changed several Preferences item names to say what they do, such as Faster Gradient Engraving and Limit Cutting Speed. |
| 60-4 | 數值靜默夾限 | P2 | 78 | S–M |  |  |
| 60-3 | 兩種說明圖示行為不一 | P2 | 70 | S |  |  |
| 60-6 | 分類名稱與標題不一致 | P2 | 62 | S | 部分：ac9474baf | **Changed**<br>變更 偏好設定分類改名為「雕刻」「切割與路徑」「機型與模組」。<br>Changed the Preferences categories to Engraving, Cutting & Paths, and Machines & Modules. |
| 60-5 | IP 清單無標示、錯誤清空輸入 | P2 | 72 | M | 部分：e1416499c | **Fixed**<br>修正 偏好設定中新增與移除 IP 位址的按鈕沒有文字提示的問題。<br>Fixed the add and remove IP address buttons in Preferences having no tooltip or accessible name. |
| 60-7 | 無搜尋、訊息不帶深連結 | P2 | 66 | M |  |  |
| 60-10 | 隱私設定說明不足 | P2 | 60 | S |  |  |
| 60-8 | 作用範圍未標示 | P2 | 58 | S／L |  |  |
| 60-9 | 未套用變更靜默丟棄 | P3 | 55 | S |  |  |
| 60-12 | 語言排序與名稱 | P3 | 50 | S |  |  |
| 60-11 | 無障礙名稱 | P3 | 45 | S |  |  |

### [61 用詞與文案稽核（zh-TW／en）](61-terminology-and-copy-audit.md)

| ID | 問題 | 嚴重度 | 信心 | 成本 | Commit | Changelog |
| --- | --- | --- | --- | --- | --- | --- |
| 61-1 | zh-TW 錯字、錯用字（17 條） | P2 | 95 | S | 0326ad51d | **Fixed**<br>修正 繁體中文介面多處錯字、錯用字與語句不通順的問題。<br>Fixed typos, wrong characters and garbled sentences in the Traditional Chinese interface. |
| 61-2 | en 文法與拼寫（15 條） | P2 | 92 | S | 04a8c4d8f | **Fixed**<br>修正 英文介面多處文法與拼寫錯誤的問題。<br>Fixed grammar and spelling errors in the English interface. |
| 61-3 | 中英文語意不一致（9 條） | P1 | 88 | S | ffa86a698, d85d30d8d, 40bbd7f30 | **Fixed**<br>修正 部分訊息與選單項目的中英文意思不一致的問題。<br>Fixed several messages and menu items that said different things in English and Chinese. |
| 61-7 | 未翻譯殘留 | P2 | 80 | S | 938cd9943 | **Fixed**<br>修正 繁體中文介面仍有未翻譯英文的問題，例如機器狀態與韌體訊息。<br>Fixed untranslated English left in the Traditional Chinese interface, such as machine statuses and firmware messages. |
| 61-10 | 按鈕文字收斂、關閉自動空格 | P2 | 70 | S／M | 部分：2cdf43cb3 | **Fixed**<br>修正 兩個字的中文按鈕文字中間多出空格的問題。<br>Fixed two-character Chinese and Japanese button labels being shown with a space in the middle. |
| 61-4 | zh-TW 用詞表與少數派修正 | P1 | 72 | M | 80cba5332, 3f72d75df | **Changed**<br>變更 繁體中文介面統一用詞，同一概念只使用一種說法，例如「機器」「工作」「連線」。<br>The Traditional Chinese interface now uses one term per concept, such as machine, job and connection. |
| 61-5 | en 用詞表與少數派修正 | P2 | 68 | M | b8b6d58b0, a7180ec1c | **Changed**<br>變更 英文介面統一用詞，例如一律使用 machine、job、work area、Sign In。<br>The English interface now uses one term per concept, such as machine, job, work area and Sign In. |
| 61-8 | 直譯腔與非台灣用語 | P2 | 66 | M | 2381343dc, 3f72d75df | **Fixed**<br>修正 繁體中文介面出現直譯語句與非台灣用語的問題。<br>Fixed literal translations and non-Taiwan wording in the Traditional Chinese interface. |
| 61-6 | 稱謂統一 | P3 | 55 | S | 173b8d1ea | **Fixed**<br>修正 繁體中文介面「您」與「你」混用的問題。<br>Fixed the Traditional Chinese interface mixing formal and informal forms of you. |
| 61-9 | 標點與空格 | P3 | 45 | S–M | db4b75e9a, 3f72d75df | **Fixed**<br>修正 繁體中文介面標點符號與中英文間空格不一致的問題。<br>Fixed inconsistent punctuation and spacing in the Traditional Chinese interface. |

### [62 訊息、錯誤提示與等待回饋](62-alerts-errors-and-feedback.md)

| ID | 問題 | 嚴重度 | 信心 | 成本 | Commit | Changelog |
| --- | --- | --- | --- | --- | --- | --- |
| 62-7 | #821 中英不同義、指向不存在的選單 | P1 | 92 | S | ffa86a698, d85d30d8d | **Fixed**<br>修正 #821 錯誤訊息中英文意思不同，且要使用者到網頁版沒有的選單回報的問題。<br>Fixed error #821 saying different things in English and Chinese and pointing to a menu the web version lacks. |
| 62-2 | Esc 關閉不觸發回呼 | P1 | 85 | S | da5551de2, 9f05d000e | **Fixed**<br>修正 按 Esc 關閉提示視窗後，等待回應的流程卡住的問題。<br>Fixed flows getting stuck when an alert was closed with Esc. |
| 62-9 | 假的「取消」鈕（含韌體更新） | P1 | 80 | S | 部分：f6894bd9c, 2e96a197f | **Fixed**<br>修正 進度視窗的「取消」無法真正取消的問題，韌體更新時改提示勿關閉機器電源。<br>Fixed progress dialogs showing a Cancel button that did not cancel; firmware updates now warn not to turn off the machine. |
| 62-6 | 20 則錯誤訊息改寫 | P1 | 76 | M | 部分：718a66e54 | **Changed**<br>變更 機器忙碌與網路連線品質不佳的提示，改為說明原因與處理方式。<br>Changed the machine-busy and weak-network messages to explain what is happening and what to do. |
| 62-3 | 錯誤／警告／資訊無視覺區別 | P2 | 75 | S | 部分：9409675e7 | **Fixed**<br>修正 警告視窗無法顯示自訂標題的問題。<br>Fixed warning dialogs ignoring their own title and always showing Warning. |
| 62-8 | 無進度等待無出口 | P1 | 72 | S／M | 部分：941486059 | **Added**<br>新增 等待超過 10 秒時，進度視窗會提示處理時間比平常久。<br>Added a note in progress dialogs when a wait runs past 10 seconds, so it no longer looks frozen. |
| 62-1 | 首次啟動 5 連發對話框 | P1 | 80 | M |  |  |
| 62-10 | 數值靜默修正 | P2 | 78 | S–M |  |  |
| 62-4 | 主按鈕位置與文字 | P2 | 70 | M |  |  |
| 62-11 | 連線問題引導入口與收尾 | P2 | 66 | M | 部分：2381343dc, f5230123c, b83d56eca, 0cbe370ae | **Added**<br>新增 IP 連線測試失敗時可直接「用手機熱點測試」，熱點測試失敗頁也新增「聯絡我們」按鈕。<br>Added Test with a Phone Hotspot to a failed IP connection test, and a Contact Us button when the hotspot test fails. |
| 62-5 | 錯誤代碼呈現 | P2 | 65 | M |  |  |
| 62-12 | 輸入「知道了」才能繼續 | P3 | 50 | S |  |  |

### [63 說明與支援入口盤點](63-help-and-support-entry-points.md)

| ID | 問題 | 嚴重度 | 信心 | 成本 | Commit | Changelog |
| --- | --- | --- | --- | --- | --- | --- |
| 63-2 | zh-TW 聯絡我們連到英文表單 | P2 | 90 | S | bc6e65f95 | **Fixed**<br>修正 繁體中文介面的「聯絡我們」開啟英文客服表單的問題。<br>Fixed Contact Us opening the English support form when the app is in Traditional Chinese. |
| 63-1 | 錯誤回報入口缺失／只下載檔案 | P1 | 85 | M | 部分：d85d30d8d, 9b7731a49 | **Added**<br>新增 #821 錯誤視窗的「錯誤回報」按鈕，可直接儲存錯誤回報檔案。<br>Added a Bug Report button to the #821 error dialog that saves the bug report file.<br>**Added**<br>新增 網頁版「說明」選單的「錯誤回報」項目。<br>Added Bug Report to the Help menu of the web version, so the error messages that point to it can be followed. |
| 63-5 | 網頁版更新日誌過期、無標題 | P2 | 85 | S–M | 部分：ac9474baf, 1ccb98990 | **Changed**<br>變更 「更新日誌」改名為「更新內容」。<br>Changed Change Logs to What's New.<br>**Fixed**<br>修正 未手動切換語言時，中文介面的更新日誌顯示為英文的問題。<br>Fixed the change log showing in English for Chinese users who never changed the language by hand. |
| 63-4 | Beamy 未列入說明、未在地化、無資料說明 | P2 | 70 | S／M | 部分：5b107883f | **Fixed**<br>修正 Beamy 對話下方的提醒文字未翻譯的問題。<br>Fixed the reminder under the Beamy chat always showing in English. |
| 63-3 | 說明選單重組 | P2 | 66 | S–M |  |  |
| 63-6 | 關於頁缺版本與診斷資訊 | P2 | 70 | S |  |  |
| 63-8 | App 內快捷鍵表 | P3 | 55 | M |  |  |
| 63-9 | 教學命名與無機器路徑 | P3 | 52 | S／M | 部分：0326ad51d, ffa86a698 | **Fixed**<br>修正 觸控手勢說明英文名稱不精確，以及找不到教學用機器時提示語句不通順的問題。<br>Fixed the imprecise English name of Touch Gestures and the garbled Chinese prompt when no machine is found for the tutorial. |
| 63-7 | 回饋／評分管道 | P3 | 50 | S–M |  |  |
| 63-10 | 說明連結集中管理 | P3 | 45 | M |  |  |

### [70 行動版／響應式](70-mobile-and-responsive.md)

| ID | 問題 | 嚴重度 | 信心 | 成本 | Commit | Changelog |
| --- | --- | --- | --- | --- | --- | --- |
| 70-2 | 601–800px 頂列檔名與「選擇機器」疊印 | P1 | 92 | S | 部分：df9cf3cea | **Fixed**<br>修正 網頁版視窗較窄時，檔名與「選擇機器」按鈕重疊的問題。<br>Fixed the file name overlapping the Select Machine button in a narrow web window. |
| 70-6 | 手機頂列點擊區過小；320px 復原／重做被蓋住 | P2 | 85 | S～M | 部分：905623eef, 90604f0ce | **Fixed**<br>修正 窄螢幕手機頂列的復原與重做按鈕被遮住的問題。<br>Fixed Undo and Redo being hidden behind other top bar buttons on narrow phones. |
| 70-1 | 平板拿到滑鼠尺寸桌面版（0/74 控制項 ≥44px） | P1 | 80 | M（第一階段） |  |  |
| 70-7 | 新插入物件被控制點蓋住、尺寸標籤被切 | P2 | 80 | S～M | 部分：769e56542 | **Fixed**<br>修正 行動版物件靠近畫布邊緣時，尺寸標籤被切掉的問題。<br>Fixed the size label of a selected object being cut off near the canvas edge on mobile. |
| 70-4 | 手機首次進編輯器連跳 4 個對話框 | P1 | 78 | S～M | 部分：d00b46b79 | **Changed**<br>變更 首次在新的瀏覽器或裝置開啟編輯器時，不再自動顯示更新說明。<br>Changed the editor to no longer open the changelog on a first run in a new browser or device, only after an update. |
| 70-3 | 手機橫向變成壓扁的桌面版 | P1 | 75 | S（提示）／M（版面） |  |  |
| 70-5 | 分頁列 45% 工具藏在畫面外且無提示 | P2 | 70 | S |  |  |
| 70-8 | 首次流程手機按鈕 30px 高、對比 3.04:1 | P2 | 70 | S | ad9581eb0, 85696b941, b83d56eca | **Fixed**<br>修正 手機上首次設定的導覽按鈕太小、主要按鈕對比不足的問題。<br>Fixed the setup navigation buttons on phones being too small and the main button having low contrast. |
| 70-9 | 全站禁止縮放＋10px 文字 | P2 | 55 | M |  |  |
| 70-10 | 歡迎頁手機首屏沒有「開始」 | P3 | 50 | M | 部分：371db6cf1 | **Added**<br>新增 首頁最上方的「開始」區塊，可直接新增專案、開啟檔案或連接機器。<br>Added a Start section at the top of the home page to create a project, open a file or connect a machine. |

### [71 視覺設計系統一致性](71-visual-design-system.md)

| ID | 問題 | 嚴重度 | 信心 | 成本 | Commit | Changelog |
| --- | --- | --- | --- | --- | --- | --- |
| 71-3 | 網頁版語言頁 logo 404 | P1 | 95 | S | 85696b941 | **Fixed**<br>修正 網頁版首次啟動畫面的 Beam Studio 標誌無法顯示的問題。<br>Fixed the Beam Studio logo not loading on the first screen of the web version. |
| 71-2 | 首次流程字級層級顛倒 | P1 | 78 | S～M | ad9581eb0, 03b310127 | **Fixed**<br>修正 首次設定頁面按鈕字比標題大、步驟說明字太小太淡的問題。<br>Fixed setup pages where buttons were larger than headings and step instructions were too small and faint. |
| 71-5 | 次要文字灰全部對比不及格 | P2 | 75 | S～M |  |  |
| 71-1 | 主要按鈕 8 種長相、藍 14 種 | P1 | 72 | M |  |  |
| 71-4 | 字級 37 種、最小 9px | P2 | 60 | M～L |  |  |
| 71-9 | 無深色模式（先做 token） | P2 | 55 | L |  |  |
| 71-6 | 圖示多套混用 | P2 | 50 | M | 部分：7c1deba81 | **Changed**<br>調整 Beamy、FLUX 101、鋼筆、維護、畫布調整、參數設定、Wi‑Fi 與儀表板資料夾圖示，線條粗細與圓角和相鄰圖示一致。<br>Redrew the Beamy, FLUX 101, Pen, maintenance, canvas zoom, preset settings, Wi‑Fi and dashboard folder icons so their line weight and corners match the icons around them. |
| 71-10 | 舊版全域 SCSS 與分歧複本 | P2 | 45 | M～L |  |  |
| 71-8 | 字型堆疊中文字型無效 | P3 | 45 | S |  |  |
| 71-7 | 圓角 34／陰影 33／間距離群 156 | P3 | 40 | S（lint）＋L |  |  |

### [72 無障礙](72-accessibility.md)

| ID    | 問題                          | 嚴重度 | 信心  | 成本  | Commit                             | Changelog                                                                                                                                                                    |
| ----- | --------------------------- | --- | --- | --- | ---------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 72-1  | 首次設定鍵盤死路（可聚焦元素 0）           | P0  | 95  | S   | 0aee5d35b, f7aa9859f               | **Fixed**<br>修正 首次設定無法只用鍵盤選擇機型與操作返回、下一步的問題。<br>Fixed first-time setup being impossible to complete with a keyboard alone.                                                    |
| 72-3 | 次要文字對比 1.8–2.7:1 | P1 | 88 | S | 部分：03b310127, d13c71efe | **Fixed**<br>修正 首次設定連線教學中步驟與說明文字太淡、難以閱讀的問題。<br>Fixed faint, hard-to-read step and description text in the setup connection guides.<br>**Fixed**<br>修正 右側面板單位、參數標籤與區段標題文字顏色過淺、不易閱讀的問題。<br>Fixed units, parameter labels and section titles in the right panel being too light to read comfortably. |
| 72-2 | focus 多數不可見、三套樣式 | P1 | 85 | S～M | 部分：85696b941, b83d56eca, f07facff6, 8869c3d6d | **Fixed**<br>修正 首次設定、登入視窗與首頁用鍵盤操作時看不到焦點位置的問題。<br>Fixed keyboard focus being invisible in first-time setup, the sign-in dialog and the home page.<br>**Fixed**<br>修正 使用鍵盤切換焦點時看不到目前位置的問題。<br>Fixed keyboard focus being invisible on most editor buttons and sliders. |
| 72-4 | 頂列／左工具列／文件設定鍵盤不可達 | P1 | 85 | M | 部分：6a0244e08 | **Fixed**<br>修正 縮放控制與主選單按鈕無法用鍵盤操作的問題。<br>Fixed the zoom controls and the main menu button not being usable with the keyboard. |
| 72-6 | 圖示按鈕無可存取名稱 | P2 | 70 | S～M | 部分：371db6cf1, b60965d4c, 51a5f50d6 | **Fixed**<br>修正 首頁橫幅切換鈕與 YouTube、Instagram 圖示沒有可供螢幕報讀的名稱的問題。<br>Fixed home page banner arrows and the YouTube and Instagram icons having no name for screen readers.<br>**Fixed**<br>修正 頂列、左側工具列與縮放按鈕沒有可供螢幕閱讀器讀出的名稱的問題。<br>Fixed screen readers announcing the top bar, left toolbar and zoom buttons without a name. |
| 72-8  | 表單欄位無標籤                     | P2  | 68  | S   | 部分：85696b941, f5230123c            | **Fixed**<br>修正 登入視窗、語言選單與 IP 輸入欄位沒有標籤的問題。<br>Fixed the sign-in fields, language selector and IP address field having no labels.                                             |
| 72-10 | 目標 <24×24                   | P2  | 65  | S   | 部分：85696b941                       | **Fixed**<br>修正 登入視窗「稍後登入」點擊範圍太小的問題。<br>Fixed the Sign In Later target in the sign-in dialog being too small to tap.                                                         |
| 72-7  | 無地標、`lang` 錯誤、無 live region | P2  | 62  | S＋M | 部分：85696b941, 03b310127, f5230123c | **Fixed**<br>修正 頁面語言標示不隨介面語言變更，以及設定頁缺少標題與狀態播報的問題。<br>Fixed the page language not following the selected language, and setup pages lacking headings and status announcements. |
| 72-5  | 禁止縮放＋9–10px 字               | P2  | 60  | S～M |                                    |                                                                                                                                                                              |
| 72-12 | 作用中工具只靠顏色                   | P3  | 55  | S   |                                    |                                                                                                                                                                              |
| 72-9  | 畫布繪圖無鍵盤替代                   | P2  | 50  | M   |                                    |                                                                                                                                                                              |
| 72-13 | Esc／focus 歸還不一致             | P3  | 50  | S   | 部分：e5c754cb2, d6eff4d8a            | **Fixed**<br>修正 關閉登入視窗或設定按鈕文字變更後，鍵盤焦點跳回頁首的問題。<br>Fixed keyboard focus jumping to the top of the page after closing the sign-in dialog or when a setup button changed.        |
| 72-11 | reduced-motion 與自動輪播        | P3  | 45  | S   | 部分：371db6cf1                       | **Fixed**<br>修正 首頁橫幅無法暫停，且未遵循減少動態效果設定的問題。<br>Fixed home page banners that could not be paused and ignored the reduce motion setting.                                         |

### [81 缺失功能與機會清單 — CPO 視角分析](81-missing-features-and-opportunities.md)

| ID | 問題 | 嚴重度 | 信心 | 成本 | Commit | Changelog |
| --- | --- | --- | --- | --- | --- | --- |
| 81-8(a) | 首次長工作時詢問並開啟通知；網頁版補開關 | P1 | 75 | S | 部分：7821dd178, 2a3ea8756 | **Added**<br>新增 網頁版的工作完成通知開關，開啟時會請求瀏覽器通知權限，被封鎖時會提示原因。<br>Added the job notification switch to the web version; turning it on asks for browser permission and says so when notifications are blocked. |
| 81-4(a) | 歡迎頁「範本」分頁，先放既有範例檔 | P1 | 72 | S–M |  |  |
| 81-6(a) | 送出前固定顯示預估時間 | P2 | 66 | S–M |  |  |
| 81-15(a)(c) | 首次安全確認與送出前安全檢查 | P2 | 60 | S |  |  |
| 81-12(a) | App 內快捷鍵一覽 | P2 | 62 | M |  |  |
| 81-1 | 材質選擇器 | P1 | 74 | M |  |  |
| 81-3 | 首次作品導引 | P1 | 70 | M–L |  |  |
| 81-5 | 重送 → 歷史 → 佇列 | P1 | 76／62／45 | M → L |  |  |
| 81-2 | 自訂參數雲端同步 | P2 | 58 | M |  |  |
| 81-16(a) | Beamy 帶入錯誤上下文 | P2 | 58 | M |  |  |
| 81-15(b) | 維護 Phase 2（依使用量） | P2 | 60 | M |  |  |
| 81-4(b) | App 內 Design Market | P1 | 55 | L |  |  |
| 81-14 | 行動端監看 | P2 | 50 | L |  |  |
| 81-8(b) | 遠端推播／Email | P1 | 52 | L |  |  |
| 81-7 | 多機總覽 | P2 | 48 | L |  |  |
| 81-10 | 鎖定／教室模式 | P2 | 45 | M–L |  |  |
