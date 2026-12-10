# 所有問題一覽

由各分項報告的「優先順序總表」彙整而成，共 405 條。「90 追加需求」另有 10 條、「91 追加需求」另有 5 條，是產品負責人直接提出的需求，不在稽核報告裡。最後的「92–99 設計精修」是 2026-12-11 的逐像素設計檢視，各區的項目數見該節。嚴重度、信心、成本的定義見 [00-executive-summary.md](00-executive-summary.md)。

`Commit` 欄是修正該問題的 commit，開頭標「部分：」表示只處理了一部分。`Changelog` 欄是對應的更新說明：分類用 Added／Changed／Fixed，繁體中文與英文各一句，寫法比照 `apps/app/src/implementations/changelog.ts`；標「部分：」的項目只描述已經完成的部分。

`備註` 欄記錄已評估、但沒有實作或只做到一部分就不再往下做的原因，開頭是判斷的類別：「設計師判斷不需更動」、「需先撰寫 PRD」、「待產品負責人決定」、「需後端、韌體或其他團隊配合」、「先前已修正」、「併入其他項目」、「已排入但未實作」、「複查後不建議處理」（2026-12-11 複查時重新檢視，判斷不值得做，並寫明理由）。有 Commit 又有備註的項目，備註說的是剩下沒做的部分。

## 高嚴重度且高信心（P0／P1，信心 80 以上）

| ID | 問題 | 嚴重度 | 信心 | 成本 | 報告 | Commit | Changelog | 備註 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 45-1 | 偏移預覽不更新、確認套用舊結果 | P0 | 97 | S | [45](45-advanced-edit-tools.md) | 75d16c911, 08db75c54 | **Fixed**<br>修正 偏移對話框切換方向或邊角後預覽未更新，確認時套用舊結果的問題。<br>Fixed the Offset dialog preview not updating after changing direction or corner, so Confirm applied the old result. | |
| 72-1 | 首次設定鍵盤死路（可聚焦元素 0） | P0 | 95 | S | [72](72-accessibility.md) | 0aee5d35b, f7aa9859f | **Fixed**<br>修正 首次設定無法只用鍵盤選擇機型與操作返回、下一步的問題。<br>Fixed first-time setup being impossible to complete with a keyboard alone. | |
| 05-1 | 相機檢查可無回饋卡住 2–7 分鐘，且擋住完成 | P0 | 92 | S–M | [05](05-machine-ip-connection-test.md) | 85d53c070, 7255d3e95, f5230123c | **Fixed**<br>修正 相機檢查可能卡住數分鐘並擋住「開始創作」的問題。<br>Fixed a slow camera check blocking Start Creating for minutes; setup can now be finished while it is still running. | |
| 71-3 | 網頁版語言頁 logo 404 | P1 | 95 | S | [71](71-visual-design-system.md) | 85696b941 | **Fixed**<br>修正 網頁版首次啟動畫面的 Beam Studio 標誌無法顯示的問題。<br>Fixed the Beam Studio logo not loading on the first screen of the web version. | |
| 02-1 | 重新整理後變成沒有任何控制項的空白頁 | P1 | 93 | S | [02](02-flux-id-login-gate.md) | 85696b941 | **Fixed**<br>修正 在登入頁重新整理後變成沒有任何按鈕的空白頁的問題。<br>Fixed reloading the sign-in page leaving a blank page with no controls. | |
| 50-2 | 選擇器只露出 5 台且隱藏捲軸 | P1 | 93 | S | [50](50-device-selection-and-connection-status.md) | 部分：986ec2817 | **Fixed**<br>修正 選擇機器清單只顯示 5 台且隱藏捲軸的問題，清單現可隨視窗加高。<br>Fixed the machine picker showing only five machines with a hidden scrollbar; the list now grows with the window. | 設計師判斷不需更動：其餘的搜尋與數量不需要，可見的捲軸已解決看不到機器的問題。 |
| 11-1 | FLUX 101 播放器非 16:9、封面被裁切 | P1 | 92 | S | [11](11-welcome-tabs-content.md) | 04f28c505 | **Fixed**<br>修正 首頁 FLUX 101 播放器未維持 16:9，影片封面被裁切的問題。<br>Fixed the FLUX 101 player on the home page not keeping a 16:9 shape, which cropped the video cover. | |
| 51-4 | 刪除圖示不存在，檔案刪不掉 | P1 | 92 | S | [51](51-machine-dashboard.md) | 0fe758a5b, 70015fa86, 70d894c38 | **Fixed**<br>修正 儀表板中無法刪除機器上檔案的問題，選取檔案後會顯示刪除按鈕。<br>Fixed files on the machine not being deletable from the Dashboard; the delete button shows again on the selected file.<br>**Fixed**<br>修正 機器儀表板的上傳與下載按鈕沒有文字提示，且刪除檔案前未告知無法復原的問題。<br>Fixed the dashboard's upload and download buttons having no tooltip, and the delete-file confirmation not saying the deletion cannot be undone.<br>**Changed**<br>變更 機器檔案的刪除按鈕移至檔案工具列，確認視窗會顯示完整路徑。<br>Changed machine file deletion to a Delete button in the File toolbar, with a confirmation that shows the file's full path. | |
| 62-7 | #821 中英不同義、指向不存在的選單 | P1 | 92 | S | [62](62-alerts-errors-and-feedback.md) | ffa86a698, d85d30d8d | **Fixed**<br>修正 #821 錯誤訊息中英文意思不同，且要使用者到網頁版沒有的選單回報的問題。<br>Fixed error #821 saying different things in English and Chinese and pointing to a menu the web version lacks. | |
| 70-2 | 601–800px 頂列檔名與「選擇機器」疊印 | P1 | 92 | S | [70](70-mobile-and-responsive.md) | df9cf3cea, 22cd9838d | **Fixed**<br>修正 網頁版視窗較窄時，檔名與「選擇機器」按鈕重疊的問題。<br>Fixed the file name overlapping the Select Machine button in a narrow web window.<br>**Fixed**<br>修正 網頁版視窗寬度 601–799 px 時檔名與「選擇機器」重疊的問題。<br>Fixed the file name overlapping the Select Machine button on web windows between 601 and 799 px wide. | |
| 03-1 | 第二層的「跳過」實際是「返回」，且沒有真正的返回 | P1 | 90 | S | [03](03-machine-model-selection.md) | 03b310127 | **Fixed**<br>修正 機型選擇頁的「跳過」實際上是返回上一層，且沒有返回按鈕的問題。<br>Fixed Skip on the machine selection page going back a level instead of skipping, with no Back button. | |
| 40-2 | 官方搜尋範例未登入時搜不到、空狀態怪拼字 | P1 | 90 | S | [40](40-elements-library.md) | ac9474baf, 34ec0eb83, 122ef9c93 | **Fixed**<br>修正 未登入時元素搜尋範例搜不到結果，且無結果時要使用者檢查拼字的問題。<br>Fixed Elements search examples that found nothing when signed out, and the no-results message blaming spelling.<br>**Fixed**<br>修正 未登入時元素庫搜尋無結果未提示登入、登入後須重新輸入關鍵字的問題。<br>Fixed element searches while signed out not mentioning that signing in finds more icons, and needing the keyword retyped after signing in. | |
| 31-1 | 高度算錯：空白捲動、欄位在折線下 | P1 | 88 | S–M | [31](31-laser-parameters-and-presets.md) | 17136b7f0, 324e95cb4, b79303aa3 | **Fixed**<br>修正 圖層面板參數區下方多出大段空白捲動的問題。<br>Fixed the layer panel scrolling past a large empty area below the last laser parameter.<br>**Fixed**<br>修正 捲動參數時看不到目前編輯的是哪個圖層的問題。<br>Fixed the layer name scrolling out of view while editing laser parameters, so it is always clear which layer they belong to.<br>**Fixed**<br>修正 圖層清單過高、參數需捲動才看得到的問題，清單與參數現在各自捲動。<br>Fixed the layer list taking too much room: the list and the layer parameters now scroll separately and new users get a shorter list. | |
| 32-3 | 路徑編輯面板殘留、Esc 後節點不收 | P1 | 88 | S–M | [32](32-object-panel.md) | f97c43eb9, 25bdaab7f, 0ace268eb, 44b64941b | **Fixed**<br>修正 結束節點編輯後「路徑編輯」面板未關閉、按 Esc 後節點仍顯示的問題。<br>Fixed the Path Edit panel staying open after node editing and nodes staying visible after pressing Esc.<br>**Fixed**<br>修正 編輯節點時切換工具，路徑節點仍殘留在畫布上的問題。<br>Fixed path nodes staying on the canvas when switching to another tool or pressing a tool shortcut while editing nodes.<br>**Added**<br>新增 路徑編輯面板的「完成」按鈕，可直接結束節點編輯。<br>Added a Done button to the Path Edit panel that finishes node editing and keeps the path selected. | |
| 42-1 | 雷射友善預設關、換樣式被重設、無說明 | P1 | 88 | S | [42](42-ai-generate.md) | 部分：cda0d3b5f, 2e96a197f | **Changed**<br>變更 AI 創作的「雷射友善」預設開啟、換樣式時不再被關閉，並在下方說明其作用。<br>AI Create now turns Laser-Friendly on by default, keeps it when the style changes, and explains what it does. | 設計師判斷不需更動：其餘的依圖層切換預設值經設計師否決，風格排序與標記屬 FLUX AI 伺服器的設定。 |
| 43-5 | 拖進 `.js` 會被執行（安全）；拖放無落點提示 | P1 | 88 | S | [43](43-file-open-save-import-export.md) | 8d2f0555e, c3768b5de | **Fixed**<br>修正 開啟或拖入 .js 檔時會直接執行其中程式碼的問題，現視為不支援的檔案格式。<br>Fixed opened or dropped .js files being run as code; they are now rejected as an unsupported file type.<br>**Added**<br>新增 將檔案拖曳到畫布上時會顯示放置區域的外框與提示。<br>Added an outline and hint over the work area while a file is dragged onto it. | |
| 50-1 | 頂列沒有連線／機器狀態 | P1 | 88 | S–M | [50](50-device-selection-and-connection-status.md) | 4e957521c, ec8b35058, 8056d1130 | **Added**<br>新增 頂列機器按鈕的連線狀態燈號與工作進度。<br>Added a status light and job progress to the machine button in the top bar, and a hint when the selected machine can no longer be found.<br>**Added**<br>新增 頂列機器按鈕的提示會顯示機型與 IP 位址或 USB。<br>Added the machine model and its IP address or USB to the tooltip of the top-bar machine button. | |
| 61-3 | 中英文語意不一致（9 條） | P1 | 88 | S | [61](61-terminology-and-copy-audit.md) | ffa86a698, d85d30d8d, 40bbd7f30 | **Fixed**<br>修正 部分訊息與選單項目的中英文意思不一致的問題。<br>Fixed several messages and menu items that said different things in English and Chinese. | |
| 72-3 | 次要文字對比 1.8–2.7:1 | P1 | 88 | S | [72](72-accessibility.md) | 03b310127, d13c71efe, 3e2cf2c18 | **Fixed**<br>修正 首次設定連線教學中步驟與說明文字太淡、難以閱讀的問題。<br>Fixed faint, hard-to-read step and description text in the setup connection guides.<br>**Fixed**<br>修正 右側面板單位、參數標籤與區段標題文字顏色過淺、不易閱讀的問題。<br>Fixed units, parameter labels and section titles in the right panel being too light to read comfortably.<br>**Fixed**<br>修正 3D 物件動作區段標題未翻譯的問題。<br>Fixed the untranslated actions heading for 3D objects. | |
| 04-1 | 步驟是 12px 淺灰字（對比 2.68:1），層級低於疑難排解 | P1 | 85 | S | [04](04-connection-type-and-guides.md) | 03b310127 | **Fixed**<br>修正 連線教學步驟字小色淡、比「遇到問題？」區塊還不醒目的問題。<br>Fixed connection guide steps being small, low-contrast text; they are now readable body text above the Having trouble? section. | |
| 32-2 | 「位移複製」錯譯 | P1 | 85 | S | [32](32-object-panel.md) | ac9474baf, 3ca87ee1d | **Fixed**<br>修正 「位移複製」名稱錯誤的問題，按鈕、選單與對話框統一為「輪廓偏移」。<br>Fixed the Traditional Chinese name of Offset, now the same on the button, menu and dialog.<br>**Changed**<br>變更 物件面板「輪廓偏移」按鈕的提示，改為說明此功能的用途。<br>Changed the Offset button tooltip in the object panel to explain that it creates a larger or smaller outline of the shape. | |
| 40-1 | 不能用中文搜尋（短期：placeholder＋錯誤文案） | P1 | 85 | S／M | [40](40-elements-library.md) | ac9474baf, d0d50426d, 1e2da8042, a786eae92, 1552de3ee, 2e0225873, f0e4f00be, 4fd6db529, be9015f7f | **Fixed**<br>修正 元素搜尋輸入中文時只顯示「無效的字元」的問題，改為說明目前僅支援英文關鍵字。<br>Fixed Elements search rejecting non-English input as invalid characters; it now says only English keywords are supported.<br>**Added**<br>新增 元素庫搜尋框的提示文字，說明需輸入英文關鍵字。<br>Added a hint in the element library search box explaining that searches use English keywords.<br>**Added**<br>新增 元素庫可用介面語言的完整類別名稱搜尋內建圖示，例如「角落」。<br>Added searching the Elements library by a full category name in the interface language, such as Corner, to find built-in icons.<br>**Added**<br>新增 元素庫可用各種介面語言的日常用語搜尋內建圖示，例如在繁體中文輸入「花」或「貓咪」；登入後也會一併搜尋更多圖示。<br>Added searching the Elements library with everyday words in any interface language, such as 花 or 貓咪 in Traditional Chinese; when signed in, more icons are searched as well. | 22 種非英文介面語言的關鍵字表都已填寫，由翻譯產生，沒有請母語者審閱。介面語言的詞與英文關鍵字意思不同時以介面語言為準，例如法文「chat」會找到貓。未驗證：登入後的 Noun Project 搜尋只以模擬的回應測試。 |
| 60-1 | 重置按鈕後果不明、原生 confirm、中英不一致 | P1 | 85 | S | [60](60-preferences.md) | 部分：04a8c4d8f, ffa86a698, f367459cb, ac9474baf | **Changed**<br>變更 「重設 Beam Studio」改用 App 內對話框確認，說明會清除與保留的資料，預設選「取消」。<br>Reset Beam Studio now asks in an in-app dialog that lists what is cleared and kept, with Cancel as the default. | 設計師判斷不需更動：其餘的分類恢復預設會讓一個按鈕涵蓋多種不同設定，且無證據顯示使用者需要。 |
| 62-2 | Esc 關閉不觸發回呼 | P1 | 85 | S | [62](62-alerts-errors-and-feedback.md) | da5551de2, 9f05d000e | **Fixed**<br>修正 按 Esc 關閉提示視窗後，等待回應的流程卡住的問題。<br>Fixed flows getting stuck when an alert was closed with Esc. | |
| 63-1 | 錯誤回報入口缺失／只下載檔案 | P1 | 85 | M | [63](63-help-and-support-entry-points.md) | 部分：d85d30d8d, 9b7731a49, f5498bc34 | **Added**<br>新增 #821 錯誤視窗的「錯誤回報」按鈕，可直接儲存錯誤回報檔案。<br>Added a Bug Report button to the #821 error dialog that saves the bug report file.<br>**Added**<br>新增 網頁版「說明」選單的「錯誤回報」項目。<br>Added Bug Report to the Help menu of the web version, so the error messages that point to it can be followed.<br>**Added**<br>新增 錯誤回報檔案儲存後的說明，提示附上檔案並可直接聯絡客服。<br>Added a message after saving a bug report that names the file to attach and offers Contact Support. | |
| 72-2 | focus 多數不可見、三套樣式 | P1 | 85 | S～M | [72](72-accessibility.md) | 85696b941, b83d56eca, f07facff6, 8869c3d6d, e37e44ba4 | **Fixed**<br>修正 首次設定、登入視窗與首頁用鍵盤操作時看不到焦點位置的問題。<br>Fixed keyboard focus being invisible in first-time setup, the sign-in dialog and the home page.<br>**Fixed**<br>修正 使用鍵盤切換焦點時看不到目前位置的問題。<br>Fixed keyboard focus being invisible on most editor buttons and sliders.<br>**Fixed**<br>修正 右側面板的數值欄位與字型選單取得焦點時看不出位置的問題。<br>Fixed right panel number fields and font menus giving no visible sign of keyboard focus; they now show a blue underline. | |
| 72-4 | 頂列／左工具列／文件設定鍵盤不可達 | P1 | 85 | M | [72](72-accessibility.md) | 6a0244e08, e50eec510 | **Fixed**<br>修正 縮放控制與主選單按鈕無法用鍵盤操作的問題。<br>Fixed the zoom controls and the main menu button not being usable with the keyboard.<br>**Fixed**<br>修正 分頁列與文件設定中的齒輪圖示無法用鍵盤操作的問題。<br>Fixed the document tab strip and the Document Settings gear icons not being reachable or usable by keyboard. | |
| 11-2 | 雲端載入失敗顯示成「沒有檔案」 | P1 | 84 | S | [11](11-welcome-tabs-content.md) | abac448a7, a6bcabdee | **Fixed**<br>修正 雲端檔案載入失敗時誤顯示為沒有檔案的問題，現在顯示錯誤並可重試。<br>Fixed My Cloud showing an empty cloud when the file list failed to load; it now shows the error with a Retry button. | |
| 05-3 | 空白／多餘空白的驗證與錯誤訊息；按鈕變「重試」 | P1 | 82 | S | [05](05-machine-ip-connection-test.md) | f5230123c | **Fixed**<br>修正 IP 留空或帶空白時誤報無法連線並顯示「重試」的問題。<br>Fixed an empty IP or one with stray spaces being reported as a failed connection; a malformed address now gets an inline message. | |
| 10-1 | 「開始創作」落在歡迎頁、新手無引導 | P1 | 82 | S／M | [10](10-welcome-page.md) | ad9581eb0, 371db6cf1 | **Added**<br>新增 首頁頂端「開始」區塊；網頁版首次設定完成後直接進入編輯器。<br>Added a Start section at the top of the home page; on the web, finishing first-time setup now opens the editor directly. | |
| 24-1 | 教學詢問取決於載入瞬間是否探索到機器 | P1 | 82 | S | [24](24-new-user-tutorial.md) | 69ed78d4b | **Fixed**<br>修正 新使用者是否被詢問要看教學，取決於啟動時是否剛好找到機器的問題。<br>Fixed new users being offered the tutorial only if a machine happened to be found at startup. | |
| 31-2 | 無高功率就地警告＋「雷試管」錯字 | P1 | 82 | S | [31](31-laser-parameters-and-presets.md) | 0326ad51d, 4a7bedbe0 | **Fixed**<br>修正 高功率警告中「雷射管」誤植為「雷試管」的問題。<br>Fixed a typo for laser tube in the Traditional Chinese high-power warning.<br>**Added**<br>新增 功率超過 70% 時，參數面板會即時提醒雷射管耗損較快。<br>Added an inline note under the power setting when power is above 70%, explaining that it wears the laser tube faster. | |
| 34-1 | 向量化 vs 勾勒輪廓 | P1 | 82 | S（文案）／M–L（對話框） | [34](34-image-editing.md) | 877f26dcf | **Changed**<br>變更 向量化與勾勒輪廓會說明結果與原圖的處理，向量化後自動選取新路徑。<br>Trace and Outline now explain what they produce and what happens to the original image, and Trace leaves the new path selected. | |
| 41-1 | 成品全部丟在 (0,0)、不選取 | P1 | 82 | M | [41](41-generators.md) | 89aa0a1a8, 3f2cb3ba2 | **Changed**<br>變更 從產生器匯入的物件現在會自動全部選取，可直接一起移動。<br>Objects imported from the QR code, puzzle, keychain and stamp generators are now selected after import, so they can be moved together.<br>**Changed**<br>變更 產生器匯入的成品會整組放在目前可見工作區的中央，而非原點。<br>Generator results are now placed together in the middle of the visible work area instead of at the canvas origin. | |
| 42-2 | 未登入流程：可按的生成鈕、無脈絡登入框、贈點未露出 | P1 | 82 | S–M | [42](42-ai-generate.md) | 4cbe9cdc5 | **Changed**<br>變更 未登入時 AI 創作的按鈕改為「登入後生成」，歷史紀錄也提供登入按鈕。<br>Changed AI Create to show a Sign in to generate button and a Sign In button in History while signed out. | |
| 44-1 | 沒有圖例、紅線蓋住雕刻 | P1 | 82 | S–M | [44](44-path-preview-and-time-estimate.md) | e2876f8b0 | **Added**<br>新增 路徑預覽的路徑圖例，並以淡色顯示點陣雕刻內的移動路徑。<br>Added a path legend to Path Preview and drew travel inside raster engravings faint so it no longer hides the engraving. | |
| 51-3 | 遮罩擋住編輯器、關掉看不到進度 | P1 | 82 | M | [51](51-machine-dashboard.md) | ca91408c9 | **Fixed**<br>修正 儀表板開啟時按 F2 沒有任何提示、按 F1 會在背後開始預覽外框的問題。<br>Fixed F2 giving no feedback and F1 starting framing behind the Dashboard while it was open. | |
| 04-2 | 選連接方式沒有說明；USB 排最後、名稱易混淆 | P1 | 80 | S–M | [04](04-connection-type-and-guides.md) | 03b310127 | **Added**<br>新增 各連接方式的說明，支援 USB 的機型將 USB 排在最前並標示「最簡單」。<br>Added a short description to each connection type; USB comes first where the model supports it and is marked Easiest. | |
| 05-2 | 轉圈遮罩蓋住清單、「密碼驗證中」 | P1 | 80 | S | [05](05-machine-ip-connection-test.md) | 部分：233fd2818 | **Fixed**<br>修正 首次設定機器時，相機檢查會跳出連線中遮罩蓋住檢查清單的問題。<br>Fixed the camera check during first-time machine setup covering the checklist with a connecting overlay. | 先前已修正：測試相機連線時已不再顯示轉圈遮罩，密碼對話框與警示照常顯示。 |
| 06-3 | 返回／跳過／重新整理／上一頁行為不一致（含兩個死路） | P1 | 80 | M | [06](06-first-run-flow-overall.md) | ad9581eb0, 85696b941, 03b310127 | **Fixed**<br>修正 機器設定各頁「返回」行為不一致且可能走進死路的問題。<br>Fixed Back behaving differently on each machine setup page, including dead ends; setup pages now share Back and Set Up Later. | |
| 06-6 | 桌面版可自動探索卻要手抄 IP | P1 | 80 | M–L | [06](06-first-run-flow-overall.md) | 9d510fd75, 6e2229204, 99d1a3822, 20acb7720 | **Added**<br>新增 輸入 IP 頁列出已在網路上找到的機器，點選即可開始測試。<br>Added a list of machines already found on your network to the IP page; picking one fills in its address and tests it.<br>**Added**<br>新增 桌面版首次設定時列出網路上找到的機器，點選即可直接測試連線。<br>Added a list of machines found on your network to the desktop app's first-run machine picker, so you can test one without typing its IP. | |
| 10-3 | 網頁版預設是不能點的雲端登入空狀態 | P1 | 80 | S | [10](10-welcome-page.md) | 371db6cf1, ac9474baf | **Fixed**<br>修正 未登入時「我的雲端」只叫人登入卻無法點擊的問題，現在說明好處並提供登入按鈕。<br>Fixed the signed-out My Cloud card asking you to sign in with no way to do so; it now explains why and has a Sign In or Sign Up button. | |
| 10-4 | 網頁版沒有最近檔案／復原 | P1 | 80 | L | [10](10-welcome-page.md) | e400b1fb0, f7bda6d11, 4217336e4, 42a30b445, b8854c651, ede107a17 | **Added**<br>新增 網頁版可選擇在此瀏覽器保留專案：重新整理或當機後可復原草稿，「最近的檔案」可再次開啟開啟過或儲存過的專案。<br>On the web you can choose to keep projects in this browser: recover a draft after a reload or crash, and reopen opened or saved projects from Recent Files.<br>**Changed**<br>變更 網頁版「重設 Beam Studio」也會移除此瀏覽器保留的草稿與副本。<br>Resetting Beam Studio on the web also removes the drafts and copies kept in this browser. | PRD：`docs/prd/web-recent-files-and-draft-recovery.md`（rollout 1–2 已實作，僅網頁版）。預設不儲存，使用者選擇後才保留；上限每個專案 50 MiB、合計 100 MiB、最多 10 筆。瀏覽器驗證時發現並修正兩個問題：從首頁開啟檔案後畫布是空的（首頁上線時就有的問題，不是這一輪造成的）；復原草稿後復原／重做會出錯，連按兩次 Enter 會載入兩次。未做：各瀏覽器與版本、離線、平板的實測（rollout 3）。 |
| 25-1 | 換機型：無確認、無警告、不可復原 | P1 | 80 | M | [25](25-document-settings.md) | a69510aed | **Added**<br>新增 文件設定縮小工作範圍時，若有圖稿會超出範圍則先提示確認。<br>Added a confirmation in Document Settings when a smaller work area would leave artwork outside it, showing how many objects are affected. | |
| 33-1 | 字級單位 px | P1 | 80 | M | [33](33-text-editing.md) | 5940166df, 9bed0a3f1 | **Changed**<br>變更 字級欄位改以 mm 或 inch 顯示，並說明實際字高會隨字型而異。<br>Changed the font size field to show millimetres or inches instead of pixels, with a hint that letter height depends on the font. | |
| 40-4 | 元素全插在 (0,0) 並重疊 | P1 | 80 | M | [40](40-elements-library.md) | ad4257236 | **Fixed**<br>修正 從元素庫插入的物件總是疊在工作範圍左上角的問題。<br>Fixed elements inserted from the Elements library always landing stacked in the top-left corner of the work area. | |
| 43-2 | 網頁版無自動儲存／復原 | P1 | 80 | M | [43](43-file-open-save-import-export.md) | 部分：47ba5a63a, e400b1fb0, f7bda6d11, 4217336e4, 42a30b445, b8854c651, 910f35d14, ede107a17 | **Added**<br>新增 偏好設定中的「開啟目前的自動儲存資料夾」按鈕。<br>Added an Open current Auto Save folder button in Preferences so auto-saved files are easy to find.<br>**Added**<br>新增 網頁版可選擇在此瀏覽器保留專案：重新整理或當機後可復原草稿，「最近的檔案」可再次開啟開啟過或儲存過的專案。<br>On the web you can choose to keep projects in this browser: recover a draft after a reload or crash, and reopen opened or saved projects from Recent Files.<br>**Added**<br>新增 桌面版在當機、斷電或強制結束後重新啟動時，第一個開啟的編輯分頁會提示尚未儲存的自動儲存備份，可選擇復原或捨棄。<br>Added a recovery notice on desktop: after a crash, power cut or force quit, the first editor tab you open offers the Auto Save backups of unsaved work, with Restore and Discard. | 未驗證：尚未在桌面版實際執行，桌面版的復原提示只以單元測試確認；手動驗收步驟見 `docs/prd/web-recent-files-and-draft-recovery.md` 的情境 D1。未做：尚未回應的備份仍可能被自動儲存的輪替刪除；復原會在顯示提示的分頁開啟，不另開新分頁；只有畫面程序當機時，要到下次啟動才會提示。 |
| 50-3 | 清單缺機型／IP／韌體 | P1 | 80 | S | [50](50-device-selection-and-connection-status.md) | cb7e90b4f | **Added**<br>新增 機器清單每列顯示機型、IP 位址或 USB 與韌體版本。<br>Added the model, IP address or USB connection, and firmware version to each machine in the machine list. | |
| 51-1 | 停止無確認 | P1 | 80 | S | [51](51-machine-dashboard.md) | 4bee4a6e2 | **Changed**<br>變更 停止已暫停的工作前會先確認，執行中的工作仍可一鍵停止。<br>Stopping a job that is already paused now asks for confirmation first; a running job still stops with one click. | |
| 62-9 | 假的「取消」鈕（含韌體更新） | P1 | 80 | S | [62](62-alerts-errors-and-feedback.md) | f6894bd9c, 2e96a197f, aaa9a1f6b, 08a9a7349, 9cfec7ed0 | **Fixed**<br>修正 進度視窗的「取消」無法真正取消的問題，韌體更新時改提示勿關閉機器電源。<br>Fixed progress dialogs showing a Cancel button that did not cancel; firmware updates now warn not to turn off the machine.<br>**Fixed**<br>修正 按 Esc 會讓無法取消的進度視窗消失、韌體更新可重複送出的問題。<br>Fixed Esc hiding progress bars that cannot be cancelled, and a second firmware update starting while one was still running. | |
| 62-1 | 首次啟動 5 連發對話框 | P1 | 80 | M | [62](62-alerts-errors-and-feedback.md) | 部分：0563adf5e | **Changed**<br>變更 第一次進入編輯器時只保留錯誤回報詢問，也不顯示公告；教學、相機校正、手勢與 FLUX 101 提示不再自動跳出。<br>A first visit to the editor now asks only the existing error-reporting question and shows no announcements; the tutorial, camera calibration, gesture and FLUX 101 prompts no longer pop up. | 待產品負責人決定：錯誤回報同意仍在第一次進入編輯器時詢問，`docs/prd/machine-newcomer-checklist.md` 依建議保留在這裡，是否移到機器設定流程，產品負責人尚未確認。更新版本後再次開啟時，仍可能依序出現更新說明、桌面版一次性的路徑引擎詢問與公告。 |
| 70-1 | 平板拿到滑鼠尺寸桌面版（0/74 控制項 ≥44px） | P1 | 80 | M（第一階段） | [70](70-mobile-and-responsive.md) | 部分：89e670874 | **Fixed**<br>修正 觸控平板上左側繪圖工具按鈕太小、不易點選的問題。<br>Fixed the left drawing-tool buttons being too small to tap reliably on touch tablets. | |

## 依報告列出

### [01 語言選擇（首次啟動第一頁）](01-language-selection.md)

| ID | 問題 | 嚴重度 | 信心 | 成本 | Commit | Changelog | 備註 |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 01-1 | 沒有品牌：logo 被 `display:none`，網頁版 404 | P2 | 72 | S | 85696b941 | **Added**<br>新增 首次啟動歡迎畫面，顯示 Beam Studio 標誌與「歡迎使用 Beam Studio」標題。<br>Added a first-run welcome screen showing the Beam Studio logo and a Welcome to Beam Studio heading. | |
| 01-3 | 設定中途離開後從語言頁重來 | P2 | 65 | S–M | d2b6c5a1b | **Added**<br>新增 首次設定中斷後，可在首頁繼續上次的設定或重新開始。<br>Added a way to continue an interrupted first-time machine setup, or start it over, from the welcome page. | |
| 01-2 | 語言已猜對時是多餘的一步，應併入歡迎頁 | P2 | 60 | S–M | 85696b941 | **Changed**<br>變更 語言選擇併入歡迎畫面，不再是首次啟動的獨立步驟。<br>Language selection is now part of the welcome screen instead of a separate first-run step. | |
| 01-4 | 無焦點樣式、下拉無名稱、`lang` 寫死 `en` | P2 | 58 | S | 85696b941 | **Fixed**<br>修正 首次啟動畫面按鈕無焦點外框、語言選單無名稱，且頁面語言固定為英文的問題。<br>Fixed the first-run screen lacking a visible focus ring and a named language field, and always declaring its language as English. | |
| 01-5 | 「Czech」未用當地語名稱；清單依內部代碼排序 | P3 | 88／45 | S | 12ebb73fc, d5a1d0d80 | **Fixed**<br>修正 語言清單中捷克語顯示為英文「Czech」的問題。<br>Fixed Czech appearing as Czech instead of Čeština in the language list.<br>**Changed**<br>變更 語言選單改依各語言原文名稱排序，首次啟動與偏好設定一致。<br>Changed both language pickers to list languages alphabetically by their native names, the same order on first run and in Preferences. | |
| 01-7 | 控制項小、對比不足、風格與後續頁面不一致 | P3 | 50 | S | 85696b941, f06fec596 | **Changed**<br>變更 歡迎畫面改用較大的按鈕與和偏好設定一致的語言下拉選單。<br>The welcome screen now uses larger buttons and the same language dropdown as Preferences. | |
| 01-6 | 「你／您」混用 | P3 | 40 | S | 173b8d1ea | **Fixed**<br>修正 繁體中文介面對使用者「你」「您」混用的問題。<br>Fixed Traditional Chinese text addressing the user inconsistently. | |

### [02 FLUX ID 登入牆（首次流程第二步）](02-flux-id-login-gate.md)

| ID | 問題 | 嚴重度 | 信心 | 成本 | Commit | Changelog | 備註 |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 02-1 | 重新整理後變成沒有任何控制項的空白頁 | P1 | 93 | S | 85696b941 | **Fixed**<br>修正 在登入頁重新整理後變成沒有任何按鈕的空白頁的問題。<br>Fixed reloading the sign-in page leaving a blank page with no controls. | |
| 02-2 | 登入牆在看到機器之前；「稍後登入」只有 48×19px | P1 | 78 | S～M | 85696b941 | **Changed**<br>變更 首次設定不再先要求登入，「稍後登入」改為整列寬的按鈕。<br>First-run setup no longer asks you to sign in before machine setup, and Sign In Later is now a full-width button. | |
| 02-4 | Facebook／Google／or 未翻譯 | P2 | 90 | S | 12ebb73fc, 85696b941 | **Fixed**<br>修正 登入視窗的 Facebook、Google 按鈕與「或」未翻譯的問題。<br>Fixed the Facebook and Google buttons and the or divider in the sign-in dialog not being translated. | |
| 02-6 | 上一頁會再跳一次登入牆 | P2 | 66 | S | 85696b941 | **Fixed**<br>修正 網頁版按瀏覽器上一頁會再次跳出登入視窗的問題。<br>Fixed the browser Back button reopening the sign-in dialog on the web. | |
| 02-5 | 一半控制項鍵盤碰不到；輸入框無標籤、無 autocomplete | P2 | 62 | S | 85696b941 | **Fixed**<br>修正 登入視窗部分按鈕無法用鍵盤操作、輸入框無標籤且無法自動填入的問題。<br>Fixed sign-in dialog controls unreachable by keyboard and unlabeled fields that password managers could not fill. | |
| 02-3 | 沒有說明登入的好處 | P2 | 60 | S | 12ebb73fc, 85696b941 | **Added**<br>新增 登入視窗說明登入可用雲端儲存、AI 點數與 Design Market，且不登入也能使用。<br>Added a line in the sign-in dialog explaining what an account gives you and that you can cut and engrave without one. | |
| 02-8 | 外部註冊後沒有接回來的提示 | P3 | 45 | S–M |  |  | |
| 02-7 | 英文 Log in／Sign in 混用；「登 入」多一個空白 | P3 | 42 | S | b8b6d58b0, a7180ec1c, e5c754cb2 | **Fixed**<br>修正 英文介面 Log in 與 Sign in 混用，以及中文「登入」按鈕字間多出空格的問題。<br>Fixed mixed Log in and Sign in wording in English and the extra space in the Traditional Chinese sign-in button. | |

### [03 機型選擇（兩層卡片）](03-machine-model-selection.md)

| ID | 問題 | 嚴重度 | 信心 | 成本 | Commit | Changelog | 備註 |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 03-1 | 第二層的「跳過」實際是「返回」，且沒有真正的返回 | P1 | 90 | S | 03b310127 | **Fixed**<br>修正 機型選擇頁的「跳過」實際上是返回上一層，且沒有返回按鈕的問題。<br>Fixed Skip on the machine selection page going back a level instead of skipping, with no Back button. | |
| 03-2 | 卡片與導覽按鈕都是 div，鍵盤無法操作（影響整條流程） | P1 | 70 | S–M | 0aee5d35b, f7aa9859f | **Fixed**<br>修正 機型卡片與首次設定的返回、下一步、跳過按鈕無法用鍵盤操作的問題。<br>Fixed machine cards and the Back, Next and Skip buttons in machine setup not working with the keyboard. | |
| 03-3 | 跳過後沒有說明；`setup_later` 文案未使用；略過者不會被問教學 | P2 | 72 | S～M | 部分：ad9581eb0 | **Changed**<br>變更 首次設定的每一頁都提供「稍後再設定」，並顯示目前步驟。<br>Every first-run setup page now offers Set Up Later and shows the current step. | 設計師判斷不需更動：其餘部分不另加提示，略過設定後首頁會持續顯示「連接機器」卡片，可隨時回到設定。 |
| 03-4 | 所選機型最後不被採用；兩層可攤平或以自動探索取代 | P2 | 62 | S～L | 03b310127 | **Changed**<br>變更 機型選擇改為單一頁面列出所有機型照片，並提示查看機器銘牌。<br>Machine selection now lists every model with its photo on one page, with a hint to check the nameplate. | |
| 03-5 | 「Series」寫死英文 | P3 | 55 | S | 03b310127 | **Fixed**<br>修正 中文介面機型卡片顯示英文「Series」的問題。<br>Fixed machine cards showing an untranslated Series label. | |
| 03-6 | 連線方式頁返回會掉回第一層 | P3 | 50 | S | 03b310127 | **Fixed**<br>修正 從連線方式頁按「返回」後回到系列選單，需重新選系列的問題。<br>Fixed Back on the connection type page returning to the series list instead of the machine list. | |
| 03-7 | 網頁版沒有 Promark 也沒有指引；`model` 參數不驗證 | P3 | 45 | S | 03b310127, b83d56eca | **Added**<br>新增 網頁版機型選擇頁說明 Promark 需使用桌面版，並附下載連結。<br>Added a note on the web machine selection page that Promark needs the desktop app, with a download link. | |

### [04 連接方式選擇與各連線教學頁](04-connection-type-and-guides.md)

| ID | 問題 | 嚴重度 | 信心 | 成本 | Commit | Changelog | 備註 |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 04-1 | 步驟是 12px 淺灰字（對比 2.68:1），層級低於疑難排解 | P1 | 85 | S | 03b310127 | **Fixed**<br>修正 連線教學步驟字小色淡、比「遇到問題？」區塊還不醒目的問題。<br>Fixed connection guide steps being small, low-contrast text; they are now readable body text above the Having trouble? section. | |
| 04-2 | 選連接方式沒有說明；USB 排最後、名稱易混淆 | P1 | 80 | S–M | 03b310127 | **Added**<br>新增 各連接方式的說明，支援 USB 的機型將 USB 排在最前並標示「最簡單」。<br>Added a short description to each connection type; USB comes first where the model supports it and is marked Easiest. | |
| 04-4 | zh-TW Ador 有線教學缺第 2 步 | P2 | 92 | S | 12ebb73fc | **Fixed**<br>修正 繁體中文版 Ador 有線網路教學缺少第 2 步的問題。<br>Fixed the Traditional Chinese Ador wired network guide missing its second step. | |
| 04-3 | 摺疊內容的 1/2/3 擠成一段 | P2 | 88 | S | 03b310127 | **Fixed**<br>修正 連線教學「遇到問題？」展開內容的編號項目擠成一段的問題。<br>Fixed numbered points under Having trouble? in the connection guides running together into one paragraph. | |
| 04-5 | 文字「網路」vs 圖上「Network」；選單名稱三種寫法 | P2 | 68 | S～M | 12ebb73fc, b83d56eca, ac9474baf | **Fixed**<br>修正 連線教學的選單名稱與觸控面板上的英文標示對不起來的問題。<br>Fixed connection guides naming touch panel menus differently from the panel; they now quote its labels and spell Wi-Fi consistently. | |
| 04-9 | 導覽按鈕與連結鍵盤不可用 | P2 | 70 | S | 0aee5d35b, 03b310127 | **Fixed**<br>修正 連線教學頁的按鈕與說明文章連結無法用鍵盤操作的問題。<br>Fixed the buttons and article link on connection guide pages not being usable with the keyboard. | |
| 04-7 | 教學頁與 IP 頁可合併，減少來回 | P2 | 66 | M | af62ee633 | **Added**<br>新增 Wi-Fi 連線教學的第三步，提醒記下機器的 IP 位址。<br>Added a Wi-Fi setup step reminding you to note the machine's IP address in case it is not listed on the next screen. | |
| 04-6 | 網路線直連說明最少、全靠外部文章 | P2 | 60 | M | 03b310127, 98343d3ce | **Changed**<br>變更 連接方式頁將網路線直連標示為「進階」，並註明需開啟網路共享。<br>Direct Connection is now marked Advanced on the connection type page and says it needs network sharing on the computer.<br>**Added**<br>新增 網路線直連教學的疑難排解，說明 IP 空白或為 169.254 時的處理方式。<br>Added troubleshooting help to the Direct Connection guide for a blank wired IP or one starting with 169.254. | |
| 04-8 | 標點、用詞、「聯繫客服」無入口 | P3 | 45 | S | 部分：3f72d75df, b83d56eca, bc4d1c57c | **Fixed**<br>修正 連線教學中標點、單位寫法與用詞不一致的問題。<br>Fixed inconsistent punctuation, units and wording in the connection guides.<br>**Fixed**<br>修正 連線教學中「聯絡 FLUX 客服」沒有入口的問題，並統一步驟的標點與用詞。<br>Fixed the connection guides telling you to contact FLUX Support without a way to do it, and made the steps' punctuation and wording consistent. | 待產品負責人決定：路由器那一句原本寫可向 FLUX 客服購買，現在改為請 FLUX 客服協助確認或挑選合適的路由器，FLUX 是否銷售路由器需產品確認。未做：USB 教學的「點選下一步」步驟仍保留；相機校正字串中的「Click Next」不在連線教學的範圍。 |

### [05 輸入機器 IP 與連線測試](05-machine-ip-connection-test.md)

| ID | 問題 | 嚴重度 | 信心 | 成本 | Commit | Changelog | 備註 |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 05-1 | 相機檢查可無回饋卡住 2–7 分鐘，且擋住完成 | P0 | 92 | S–M | 85d53c070, 7255d3e95, f5230123c | **Fixed**<br>修正 相機檢查可能卡住數分鐘並擋住「開始創作」的問題。<br>Fixed a slow camera check blocking Start Creating for minutes; setup can now be finished while it is still running. | |
| 05-3 | 空白／多餘空白的驗證與錯誤訊息；按鈕變「重試」 | P1 | 82 | S | f5230123c | **Fixed**<br>修正 IP 留空或帶空白時誤報無法連線並顯示「重試」的問題。<br>Fixed an empty IP or one with stray spaces being reported as a failed connection; a malformed address now gets an inline message. | |
| 05-4 | 連不上時沒有可行的下一步；ConnectionIssueGuide 未接上 | P1 | 78 | S～M | f5230123c, 9d510fd75 | **Added**<br>新增 連線失敗時的檢查清單，可直接用手機熱點測試或查看更多疑難排解。<br>Added a checklist when the connection test fails, with buttons to test with a phone hotspot or open more troubleshooting. | |
| 05-2 | 轉圈遮罩蓋住清單、「密碼驗證中」 | P1 | 80 | S | 部分：233fd2818 | **Fixed**<br>修正 首次設定機器時，相機檢查會跳出連線中遮罩蓋住檢查清單的問題。<br>Fixed the camera check during first-time machine setup covering the checklist with a connecting overlay. | 先前已修正：測試相機連線時已不再顯示轉圈遮罩，密碼對話框與警示照常顯示。 |
| 05-7 | 成功後 Enter 重跑測試；主按鈕不能聚焦 | P2 | 75 | S | 0aee5d35b, f5230123c, d6eff4d8a | **Fixed**<br>修正 連線成功後按 Enter 會重新測試、無法用鍵盤按「開始創作」的問題。<br>Fixed Enter restarting the test after a successful connection, and Start Creating not being reachable by keyboard. | |
| 05-8 | 「開始創作」落在歡迎頁且看不到機器 | P2 | 74 | S | ad9581eb0, 723820c52 | **Changed**<br>變更 網頁版首次設定完成後，「開始創作」直接進入畫布而非歡迎頁。<br>On the web, Start Creating at the end of first-time setup now opens the canvas instead of the welcome page.<br>**Changed**<br>變更 桌面版首次設定完成按「開始創作」後，會直接開啟新的編輯分頁。<br>Changed the desktop app to open an editor tab right after first-run machine setup when you press Start Creating. | |
| 05-6 | `OK ✅`／`Fail` 寫死、成功訊息太小、標題不變 | P2 | 72 | S–M | f5230123c, 9d510fd75, ac9474baf | **Fixed**<br>修正 連線檢查結果顯示未翻譯的 OK 與 Fail，且成功後標題不變的問題。<br>Fixed connection check results showing untranslated OK and Fail; each check now has a status icon and the title names the connected machine. | |
| 05-5 | 「確認 IP」10 秒無回饋；測試中可改輸入、不能取消 | P2 | 70 | S | f5230123c, 9d510fd75 | **Added**<br>新增 連線測試中的「停止測試」按鈕，測試期間 IP 欄位不可修改。<br>Added a Stop Test button while the connection test runs, and the IP field is locked until it ends. | |
| 05-9 | 網頁版在驗證前就改寫 `host`；IP 檢查過於寬鬆 | P2 | 55 | M | f5230123c, 9d510fd75 | **Fixed**<br>修正 網頁版連線測試失敗後，仍將該 IP 留作機器位址的問題。<br>Fixed the web version keeping an address that failed the connection test, and showing any answering address as passed. | |
| 05-10 | 示意圖太小、沒有文字說明 | P3 | 55 | S | 部分：f5230123c | **Added**<br>新增 輸入 IP 頁標題下的說明，告訴您在觸控面板哪裡找到 IP。<br>Added a line on the IP page explaining where to find the IP address on the touch panel. | 設計師判斷不需更動：其餘部分不放大示意圖，已加的文字已說明 IP 位置，放大會擠壓 IP 欄位與機器清單。 |

### [06 首次設定流程整體（漏斗視角）](06-first-run-flow-overall.md)

| ID | 問題 | 嚴重度 | 信心 | 成本 | Commit | Changelog | 備註 |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 06-3 | 返回／跳過／重新整理／上一頁行為不一致（含兩個死路） | P1 | 80 | M | ad9581eb0, 85696b941, 03b310127 | **Fixed**<br>修正 機器設定各頁「返回」行為不一致且可能走進死路的問題。<br>Fixed Back behaving differently on each machine setup page, including dead ends; setup pages now share Back and Set Up Later. | |
| 06-6 | 桌面版可自動探索卻要手抄 IP | P1 | 80 | M–L | 9d510fd75, 6e2229204, 99d1a3822, 20acb7720 | **Added**<br>新增 輸入 IP 頁列出已在網路上找到的機器，點選即可開始測試。<br>Added a list of machines already found on your network to the IP page; picking one fills in its address and tests it.<br>**Added**<br>新增 桌面版首次設定時列出網路上找到的機器，點選即可直接測試連線。<br>Added a list of machines found on your network to the desktop app's first-run machine picker, so you can test one without typing its IP. | |
| 06-2 | 步驟順序：語言、登入排在連機器之前 | P1 | 75 | M | 85696b941 | **Changed**<br>變更 首次啟動改以歡迎畫面開始，不必先登入即可設定機器。<br>First launch now opens on a welcome screen, and signing in is no longer required before setting up a machine. | |
| 06-1 | 全程沒有進度指示 | P1 | 72 | S–M | ad9581eb0 | **Added**<br>新增 機器設定頁面頂端的進度步驟：選擇機器、連線、完成。<br>Added a progress indicator to the machine setup pages: Select Machine, Connect, Done. | |
| 06-4 | 成功後落在歡迎頁＋連續彈窗；略過者沒有教學 | P1 | 72 | M | 部分：ad9581eb0, 0563adf5e | **Changed**<br>變更 網頁版首次連上機器後直接進入畫布，不再先經過歡迎頁。<br>First-time web users who connect a machine now land on the canvas instead of the welcome page.<br>**Changed**<br>變更 第一次進入編輯器時只保留錯誤回報詢問，也不顯示公告；教學、相機校正、手勢與 FLUX 101 提示不再自動跳出。<br>A first visit to the editor now asks only the existing error-reporting question and shows no announcements; the tutorial, camera calibration, gesture and FLUX 101 prompts no longer pop up. | 待產品負責人決定：其餘的錯誤回報同意仍在第一次進入編輯器時詢問，`docs/prd/machine-newcomer-checklist.md` 依建議保留，產品負責人尚未確認是否移到設定流程；首頁顯示已連線機器的狀態卡同 10-M3，未做。 |
| 06-5 | 只用鍵盤走不完 | P2 | 70 | S–M | 0aee5d35b, f7aa9859f | **Fixed**<br>修正 無法只用鍵盤完成機器設定流程的問題。<br>Fixed machine setup not being completable with the keyboard alone. | |
| 06-7 | 日後新增機器要離開編輯器並重新載入 | P2 | 62 | M–L | 563abfeb0, 43cb00d22, c71041f10, c440e3a46, 637a458cc, 1d1a8734c | **Changed**<br>變更 從編輯器的「機器 > 新增機器…」新增機器時，不會再離開目前的設計：在對話框中完成連線，按下「使用」後才切換機器。<br>Adding a machine from the editor no longer leaves your design: you connect it in a dialog, and the machine changes only when you choose Use.<br>**Fixed**<br>修正 網頁版在一個分頁切換機器時，其他已開啟的分頁也跟著換機器的問題。<br>On web, switching machine in one tab no longer moves other open tabs to that machine. | PRD：`docs/prd/in-editor-machine-setup.md`（rollout 1–2 已實作）。未做：Promark 仍交回整頁設定流程。對話框內不做相機檢查。未驗證：真機切換與授權提示、切換後的相機、兩個分頁各連不同機器。 |
| 06-9 | 沒有漏斗事件 | P2 | 40 | M |  |  | |
| 06-8 | 三套樣式、兩種稱謂 | P3 | 45 | S–M | 173b8d1ea, ad9581eb0 | **Fixed**<br>修正 繁體中文介面稱呼使用者時「你」「您」混用的問題。<br>Fixed Traditional Chinese text mixing two forms of address for the user. | 首次設定各頁已共用同一個頁面框架（`SetupPageLayout`），按鈕與版面樣式在 98-21 至 98-30 的設計精修中統一。 |

### [10 歡迎使用首頁（Welcome Page）](10-welcome-page.md)

| ID | 問題 | 嚴重度 | 信心 | 成本 | Commit | Changelog | 備註 |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 10-1 | 「開始創作」落在歡迎頁、新手無引導 | P1 | 82 | S／M | ad9581eb0, 371db6cf1 | **Added**<br>新增 首頁頂端「開始」區塊；網頁版首次設定完成後直接進入編輯器。<br>Added a Start section at the top of the home page; on the web, finishing first-time setup now opens the editor directly. | |
| 10-3 | 網頁版預設是不能點的雲端登入空狀態 | P1 | 80 | S | 371db6cf1, ac9474baf | **Fixed**<br>修正 未登入時「我的雲端」只叫人登入卻無法點擊的問題，現在說明好處並提供登入按鈕。<br>Fixed the signed-out My Cloud card asking you to sign in with no way to do so; it now explains why and has a Sign In or Sign Up button. | |
| 10-2 | 首屏導購 21% vs 創作 0.47% | P1 | 72 | M | 部分：371db6cf1, 1a55001b8 | **Changed**<br>變更 首頁只保留「新增專案」為黃色主按鈕，「選購 FLUX 商品」改為外連文字連結。<br>The home page now keeps yellow for New Project only; Shop FLUX Products is a plain external link and Sign In uses an outlined button. | 待產品負責人決定：其餘部分是首頁促銷橫幅占多少空間，屬商店與促銷的比重。 |
| 10-4 | 網頁版沒有最近檔案／復原 | P1 | 80 | L | e400b1fb0, f7bda6d11, 4217336e4, 42a30b445, b8854c651, ede107a17 | **Added**<br>新增 網頁版可選擇在此瀏覽器保留專案：重新整理或當機後可復原草稿，「最近的檔案」可再次開啟開啟過或儲存過的專案。<br>On the web you can choose to keep projects in this browser: recover a draft after a reload or crash, and reopen opened or saved projects from Recent Files.<br>**Changed**<br>變更 網頁版「重設 Beam Studio」也會移除此瀏覽器保留的草稿與副本。<br>Resetting Beam Studio on the web also removes the drafts and copies kept in this browser. | PRD：`docs/prd/web-recent-files-and-draft-recovery.md`（rollout 1–2 已實作，僅網頁版）。預設不儲存，使用者選擇後才保留；上限每個專案 50 MiB、合計 100 MiB、最多 10 筆。瀏覽器驗證時發現並修正兩個問題：從首頁開啟檔案後畫布是空的（首頁上線時就有的問題，不是這一輪造成的）；復原草稿後復原／重做會出錯，連按兩次 Enter 會載入兩次。未做：各瀏覽器與版本、離線、平板的實測（rollout 3）。 |
| 10-M1 | 從範例開始 | — | 68 | S–M | 96a851ae1 | **Added**<br>新增 首頁「開啟範例」卡片，可直接開啟適用於目前機型的雷射設計。<br>Added an Open an Example card on the home page that opens a ready-made laser design for your machine. | |
| 10-7 | AI 點數訊息模糊、登入後看不到點數 | P2 | 58 | S | 769455db8 | **Added**<br>新增 登入後在首頁個人資訊區顯示 AI 點數餘額。<br>Added the AI credit balance to the profile box on the home page when signed in. | |
| 10-5 | 輪播不能暫停、無指示、無障礙缺失 | P2 | 58 | S | 371db6cf1, f07facff6 | **Fixed**<br>修正 首頁橫幅輪播切換過快、無法暫停且無法用鍵盤或螢幕閱讀器操作的問題。<br>Fixed home page banners rotating too fast, not pausing, and not working with a keyboard or screen reader. | |
| 10-6 | 橫幅語言錯配、無 UTM | P2 | 50 | S＋M |  |  | 待產品負責人決定：UTM 追蹤屬行銷的資料收集，橫幅依地區或語言顯示及內容組合由行銷與橫幅 API 決定。 |
| 10-8 | 導覽不可聚焦、外連混在分頁裡 | P2 | 52 | S | 371db6cf1, 1a55001b8 | **Fixed**<br>修正 首頁側邊選單無法用鍵盤操作，且外部網站連結沒有標示的問題。<br>Fixed the home page side menu not being usable by keyboard and external links not being marked as such. | |
| 10-9 | 網頁版歡迎頁沒有設定／機器入口 | P2 | 50 | S–M | 371db6cf1, 4c67502dd | **Added**<br>新增 尚未設定機器時，首頁顯示「連接機器」入口。<br>Added a Connect a Machine card on the home page while no machine has been set up.<br>**Added**<br>新增 網頁版首頁上方的偏好設定按鈕。<br>Added a Preferences button to the top of the web home page. | |
| 10-M2 | 拖放開啟 | — | 55 | S | 42893fcf1 | **Fixed**<br>修正 將檔案拖曳到首頁時瀏覽器會離開應用程式直接開啟檔案的問題。<br>Fixed dropping a file on the home page leaving the app; the file now opens in the editor. | |
| 10-10 | 分頁狀態不保留 | P3 | 45 | S | 部分：3c3150ccf | **Changed**<br>變更 回到歡迎頁時，會停留在這次使用中上次選擇的分頁。<br>The welcome page now opens on the tab you last picked in this session. | 未做：以網址參數 `?tab=` 直接連到某個分頁，需先讓頁面比對忽略網址參數。 |
| 10-M3／M4 | 機器狀態卡／新功能卡 | — | 45 | M |  |  | |

### [11 歡迎頁各分頁內容](11-welcome-tabs-content.md)

| ID | 問題 | 嚴重度 | 信心 | 成本 | Commit | Changelog | 備註 |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 11-1 | FLUX 101 播放器非 16:9、封面被裁切 | P1 | 92 | S | 04f28c505 | **Fixed**<br>修正 首頁 FLUX 101 播放器未維持 16:9，影片封面被裁切的問題。<br>Fixed the FLUX 101 player on the home page not keeping a 16:9 shape, which cropped the video cover. | |
| 11-2 | 雲端載入失敗顯示成「沒有檔案」 | P1 | 84 | S | abac448a7, a6bcabdee | **Fixed**<br>修正 雲端檔案載入失敗時誤顯示為沒有檔案的問題，現在顯示錯誤並可重試。<br>Fixed My Cloud showing an empty cloud when the file list failed to load; it now shows the error with a Retry button. | |
| 11-3 | FLUX 101 沒講看課有點數 | P2 | 60 | S | afc334d68, a6bcabdee | **Added**<br>新增 FLUX 101 分頁說明每看完一堂可得 AI 點數，未登入時提供「登入後入帳」。<br>Added a note on the FLUX 101 tab that each finished lesson earns AI credits, with a Sign in to collect link when signed out. | |
| 11-4 | 說明中心無搜尋、未依機型排序 | P2 | 62 | S–M | 部分：aea02b180, a6bcabdee | **Added**<br>新增 說明中心搜尋框，並將 Beam Studio 與目前機型的指南排在最前面。<br>Added a search field to the Help Center tab and moved the Beam Studio and current machine guides to the top. | 需後端、韌體或其他團隊配合：其餘的常見問題快速連結，需客服團隊提供各語系的說明中心文章清單。 |
| 11-M2 | FLUX 101「繼續學習」卡 | — | 58 | S–M | 50155ce6b, a6bcabdee | **Added**<br>新增 首頁「開始」區塊的 FLUX 101 下一堂課卡片，課程完成後隱藏。<br>Added a FLUX 101 card to the home page Start section that opens your next lesson until the course is complete. | |
| 11-5 | 最近檔案無空／載入狀態、檔案無聲消失 | P2 | 55 | M | 6ff967ec3, a6bcabdee, 69faebcd1 | **Changed**<br>變更 最近的檔案逐張載入、顯示所在資料夾，清單為空時顯示說明。<br>Recent Files now loads cards one by one, shows each file's folder, and explains what appears there when empty.<br>**Fixed**<br>修正 最近的檔案中找不到或無法讀取的檔案會直接消失的問題。<br>Fixed Recent Files silently hiding files that were moved or unreadable; they now show their state with a Remove from list button. | |
| 11-6 | 開檔要雙擊且無提示 | P2 | 50 | S | c63acc487 | **Changed**<br>變更 首頁的最近檔案與雲端檔案改為單擊即開啟。<br>Recent and cloud files on the home page now open with a single click. | |
| 11-7 | 日期格式寫死美式 | P3 | 55 | S | 部分：60fd5e500 | **Fixed**<br>修正 檔案日期固定使用美式格式，未依介面語言顯示的問題。<br>Fixed file dates always using the US format instead of the interface language's format. | 設計師判斷不需更動：其餘的相對日期只是加分項，日期已依介面語言顯示，不會混淆日月順序。 |
| 11-9 | 雲端文案與額度標示 | P3 | 48 | S | 部分：359a03299, a6bcabdee | **Changed**<br>變更 雲端免費額度改為「已使用 3／5 個免費檔案」，額滿時提示並提供升級連結。<br>My Cloud now shows the free allowance as files used out of the limit, warns at the limit and offers an Upgrade link. | 複查後不建議處理：其餘只剩載入中改用骨架卡；目前載入時顯示文字提示，改成骨架卡的效益有限。 |
| 11-8 | 「追蹤我們」的位置與定位 | P3 | 42 | S | 部分：b60965d4c, a6bcabdee | **Changed**<br>變更 首頁選單將 FLUX 101 與說明中心移到「追蹤我們」之前。<br>The home page menu now lists FLUX 101 and Help Center ahead of Follow Us. | |
| 11-M3 | Design Market App 內預覽 | — | 40 | M–L |  |  | |

### [12 Beamy AI 助理](12-beamy-assistant.md)

| ID | 問題 | 嚴重度 | 信心 | 成本 | Commit | Changelog | 備註 |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 12-3 | 切分頁對話消失、要重新載入 | P2 | 72 | S | 部分：aca887056 | **Fixed**<br>修正 歡迎頁切換分頁後 Beamy 對話內容消失的問題。<br>Fixed the Beamy conversation on the welcome page being lost after switching to another tab. | 先前已修正：切換分頁時已保留 Beamy 對話，首頁與編輯器共用對話則取決於第三方聊天服務。 |
| 12-1 | 入口只寫「Beamy」 | P2 | 66 | S | 17639f7b1 | **Changed**<br>變更 Beamy 入口改名為「問 Beamy」，工具列提示註明為 AI 助理。<br>Changed the Beamy entry to read Ask Beamy, with the toolbar tip naming it an AI assistant. | |
| 12-2 | 中文介面下全英文、免責聲明重複且對比不足 | P2 | 68 | S＋S–M | 部分：268996215 | **Fixed**<br>修正 Beamy 免責聲明對比不足且會遮住聊天輸入框的問題。<br>Fixed the Beamy disclaimer having low contrast and covering the chat input; it now has its own row below the chat. | |
| 12-M1 | 載入／失敗狀態 | — | 55 | S | b9b486e76 | **Added**<br>新增 Beamy 連線中、載入過久與離線時的提示，並可重試或前往說明中心。<br>Added connecting, slow-loading and offline messages to Beamy, with Retry and a Help Center link when loading takes long. | |
| 12-4 | 機型靠猜、看不到也改不了 | P2 | 50 | M | 09c04dbe0 | **Added**<br>新增 Beamy 上方的適用機型說明列。<br>Added a line above Beamy showing which machine family its answers are for. | |
| 12-6 | 三個求助入口沒有分工與導流 | P2 | 50 | M–L |  |  | 設計師判斷不需更動：「說明中心」已有文章搜尋與聯絡客服，在對話下方加一列會與聊天輸入框搶位置。 |
| 12-5 | 露出第三方標誌 | P3 | 38 | S |  |  | |
| 12-7 | 偶發輸入框異常 | P3 | 35 | S（驗證） | 部分：b9b486e76 | 見 12-M1。 | 需後端、韌體或其他團隊配合：載入完成前已改顯示自己的載入畫面（12-M1）；其餘只剩請 QA 在一般瀏覽器與桌面版重複開啟，確認輸入框異常是否重現，不需修改程式。 |

### [20 編輯器整體版面與頂列（Top Bar）](20-editor-layout-and-topbar.md)

| ID | 問題 | 嚴重度 | 信心 | 成本 | Commit | Changelog | 備註 |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 20-3 | 開始工作沒有視覺權重與文字 | P1 | 74 | S–M | 636ff76e9, da56ca07d | **Changed**<br>變更 外框預覽與開始工作按鈕的提示，加註 F1 與 F2 快捷鍵。<br>The Framing and Start Job tooltips now show their F1 and F2 shortcuts.<br>**Changed**<br>變更 視窗夠寬時，「準備工作檔」按鈕改為顯示文字的藍色按鈕。<br>Changed the Prepare Job File button into a labelled blue button on windows 1024 px wide and wider. | |
| 20-2 | 首次進入連續 3～5 個彈窗 | P1 | 76 | M | 部分：92193637d, 0563adf5e | **Changed**<br>變更 桌面版完成 Ador 或 Promark 設定後，首次開啟不再詢問是否校正相機。<br>Changed the desktop app to stop asking new users to calibrate the camera when machine setup has already taken care of it.<br>**Changed**<br>變更 第一次進入編輯器時只保留錯誤回報詢問，也不顯示公告；教學、相機校正、手勢與 FLUX 101 提示不再自動跳出。<br>A first visit to the editor now asks only the existing error-reporting question and shows no announcements; the tutorial, camera calibration, gesture and FLUX 101 prompts no longer pop up. | 待產品負責人決定：其餘只剩錯誤回報同意的位置，仍在第一次進入編輯器時詢問；`docs/prd/machine-newcomer-checklist.md` 依建議保留，產品負責人尚未確認是否移到設定流程。 |
| 20-1 | 空白畫布零引導 | P1 | 70 | M | a7f709ad1 | **Added**<br>新增 空白新畫布左上角的提示，說明如何拖入檔案、匯入圖片或加入元素。<br>Added a hint on a new blank canvas explaining how to drop a file, import an image or add a shape from Elements. | |
| 20-6 | 復原／重做／刪除無停用態 | P2 | 80 | S | 388279d6f, cd5524cc8 | **Fixed**<br>修正 頂列復原、重做與刪除按鈕在無法使用時仍顯示為可用的問題。<br>Fixed the top bar Undo, Redo and Delete buttons looking available when there is nothing to undo, redo or delete.<br>**Fixed**<br>修正 網頁版編輯選單的復原與重做在無步驟時仍可點選的問題。<br>Fixed Undo and Redo in the web Edit menu staying enabled when there was nothing to undo or redo. | 桌面版原生「編輯」選單的復原與重做維持可點選：它也負責把 ⌘Z 交給文字輸入框，停用後會攔下這個按鍵。 |
| 20-5 | 首頁、選擇機器無 tooltip | P2 | 72 | S | 部分：bd408f88c | **Added**<br>新增 「選擇機器」按鈕的提示，顯示目前使用的機器。<br>Added a tooltip to the Select Machine button that names the current machine. | 設計師判斷不需更動：其餘的加大「首頁」與復原按鈕間距會破壞 320 px 手機版面，現有 12 px 已足夠。 |
| 20-4 | 按鈕為 `<div>`，鍵盤不可達 | P2 | 86 | M | 6a0244e08, 0b2745bd0 | **Fixed**<br>修正 頂列與左側工具列按鈕無法用鍵盤操作的問題。<br>Fixed the top bar and left toolbar buttons not being reachable or usable with the keyboard.<br>**Fixed**<br>修正 文字工具的變體選單無法以鍵盤開啟與操作的問題。<br>Fixed the Text tool's variant menu not being reachable or usable from the keyboard. | |
| 20-8 | 三種「預覽」命名混淆 | P2 | 58 | S |  |  | 設計師判斷不需更動：混淆是推測而非實際觀察，改名會牽動約 10 處文案、教學與客服文章。 |
| 20-7 | 點擊目標偏小 | P2 | 62 | S | ca9c5ce67 | **Fixed**<br>修正 縮放按鈕點擊範圍過小的問題。<br>Fixed the zoom buttons having a click area that was too small. | |
| 20-9 | 檔名不可互動 | P3 | 50 | M |  |  | 設計師判斷不需更動：網頁版存檔是下載副本，與「我的雲端」改名不同，合成一個檔名欄位會誤導使用者。 |

### [21 主選單與快捷鍵](21-main-menu-and-shortcuts.md)

| ID | 問題 | 嚴重度 | 信心 | 成本 | Commit | Changelog | 備註 |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 21-5 | 放大／縮小被做成核取方塊 | P2 | 84 | S | baecb8687, ef65e1ba1 | **Fixed**<br>修正 檢視選單中放大、縮小與符合視窗被顯示成勾選項目的問題。<br>Fixed Zoom In, Zoom Out and Fit to Window appearing as checkbox options in the View menu.<br>**Changed**<br>變更 檢視選單的自動縮放選項名稱，與「配合視窗尺寸」動作區分。<br>Renamed the View menu's auto-fit setting to Auto-fit on Resize so it is no longer confused with Fit to Window. | |
| 21-8 | 桌面版選單寫死英文 | P2 | 88 | S |  |  | 先前已修正：這些英文選單項目只存在於隱藏的快捷鍵或開發模式，一般使用者看不到。 |
| 21-3 | 編輯缺刪除／全選／對齊；無重設檢視 | P2 | 73 | S | 14ba52c0e, 810a1288a | **Added**<br>新增 網頁版編輯選單的「刪除」項目。<br>Added Delete to the Edit menu in the web version.<br>**Added**<br>新增 編輯選單的「全選」，並在刪除、全選與配合視窗尺寸旁顯示快捷鍵。<br>Added Select All to the Edit menu and shortcut hints next to Delete, Select All and Fit to Window. | |
| 21-2 | 文件設定、旋轉軸設定位置不當；工具過空 | P1 | 70 | M |  |  | 設計師判斷不需更動：「文件設定」與「旋轉軸設定」彼此相關且已有其他入口，只搬其一會拆散相關控制項。 |
| 21-1 | 沒有 App 內快捷鍵一覽 | P1 | 72 | M | 90c0bf49d | **Added**<br>新增 說明選單的快捷鍵一覽，離線也能查看目前系統的快捷鍵。<br>Added an in-app keyboard shortcut reference to the Help menu that works offline and shows the keys for your system. | |
| 21-10 | 用詞不一致 | P3 | 68 | S | ffa86a698, 80cba5332, 2e0e35f8e | **Fixed**<br>修正 選單用詞「打開」與「新增檔案」，統一為「開啟」與「開新檔案」。<br>Fixed inconsistent Traditional Chinese menu wording for Open and New.<br>**Fixed**<br>修正 編輯選單「群組」與矩形工具提示用詞不一致的問題。<br>Fixed inconsistent Traditional Chinese wording for Group in the Edit menu and for the Rectangle tool tooltip. | |
| 21-7 | 選單入口無標籤 | P2 | 63 | S | 20b25bc5a | **Fixed**<br>修正 平板與手機版選單按鈕及項目無法以鍵盤與報讀器操作的問題。<br>Fixed the tablet and phone menu drawer not being usable with a keyboard or a screen reader. | |
| 21-4 | 網頁／桌面快捷鍵分歧 | P2 | 66 | S | 90c0bf49d | **Added**<br>新增 快捷鍵一覽中網頁版與桌面版按鍵不同時並列兩者。<br>Added both apps' keys to the shortcut reference where the web and desktop apps differ. | |
| 21-6 | 範例檔 3～4 層 | P2 | 68 | M | 部分：a28fee0b0 | **Fixed**<br>修正 網頁版範例選單顯示其他機型範例檔的問題。<br>Fixed the web Examples menu listing example files meant for other machine models. | 待產品負責人決定：建議的範例縮圖對話框，實際上已由首頁與元素面板的「範本」分頁（40-M1）及首頁的「開啟範例」滿足；其餘是選單層數，「檔案」>「範例」是否改為開啟範本、材質測試是否移到「工具」，需產品負責人決定。 |
| 21-9 | 單鍵快捷鍵非慣例、無 Ctrl+Y | P3 | 52 | S | 8f3820c2f | **Added**<br>新增 Windows 與 Linux 上以 Ctrl+Y 重做的快捷鍵。<br>Added Ctrl+Y as a Redo shortcut on Windows and Linux. | |

### [22 左側工具列與繪圖工具](22-left-toolbar-and-drawing-tools.md)

| ID | 問題 | 嚴重度 | 信心 | 成本 | Commit | Changelog | 備註 |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 22-2 | 選中狀態只有灰變黑 | P2 | 74 | S | d25437694, f912df6e7 | **Fixed**<br>修正 螢幕閱讀器無法得知左側工具列目前選取哪個工具的問題。<br>Fixed screen readers not announcing which drawing tool is selected in the left toolbar.<br>**Fixed**<br>修正 左側工具列目前選取的工具與已開啟面板不易辨識的問題。<br>Fixed the left toolbar making it hard to see which tool is selected and which panel is open. | |
| 22-5 | 低高度視窗底部被裁、無捲動線索 | P2 | 78 | S | 8a72b6451 | **Fixed**<br>修正 視窗較矮時左側工具列底部按鈕被裁切且沒有捲動提示的問題。<br>Fixed the left toolbar cutting off its bottom buttons on short windows without any sign that it scrolls. | |
| 22-4 | 多邊形提示時機錯誤、鋼筆無提示 | P2 | 72 | S–M | 93bce5735 | **Added**<br>新增 選擇多邊形與鋼筆工具時立即顯示操作提示。<br>Added usage hints that appear as soon as the Polygon or Pen tool is chosen. | |
| 22-3 | 方塊與橢圓拖曳模型相反 | P2 | 66 | S | a6ee07e95 | **Changed**<br>變更 橢圓改為從一角拖曳到對角繪製；按住 Alt（Mac 為 Option）從中心繪製，按住 Shift 畫出正圓或正方形。<br>Drag an Oval from corner to corner, just like a Rectangle. Hold Alt (Option on Mac) to draw either shape from its centre. Hold Shift for a circle or square. | |
| 22-1 | 無分組、無文字 | P2 | 64 | S／M | 6415d883d | **Changed**<br>變更 左側工具列以分隔線區隔繪圖工具，較易辨識。<br>Changed the left toolbar to set the drawing tools apart with thin divider lines. | |
| 22-6 | 原生 title tooltip | P3 | 60 | S–M | b5ac77469 | **Changed**<br>變更 左側工具列提示改為即時顯示名稱與快捷鍵，鍵盤聚焦時也會出現。<br>Changed the left toolbar tips to show each tool's name and shortcut quickly, including on keyboard focus. | |
| 22-9 | FLUX 101 徽章無說明 | P3 | 58 | S | 8818ae8f4 | **Fixed**<br>修正 FLUX 101 按鈕上的數字徽章沒有說明的問題。<br>Fixed the number badge on the FLUX 101 toolbar button not explaining that it counts the lessons left. | |
| 22-7 | 文字方塊藏在長按 | P3 | 55 | S | 部分：ce5d1a205 | **Added**<br>新增 文字工具可用向下方向鍵開啟選單，提示也說明如何選擇文字方塊。<br>Added keyboard access to the Text tool chooser with Down Arrow, and a tip explaining how to pick Text Box. | 待產品負責人決定：其餘的「再點一次使用中的文字工具就開啟選單」需產品負責人決定。 |
| 22-8 | 連續繪製開關難找 | P3 | 48 | S–M |  |  | |

### [23 畫布互動](23-canvas-interaction.md)

| ID | 問題 | 嚴重度 | 信心 | 成本 | Commit | Changelog | 備註 |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 23-1 | 超出工作範圍無警示 | P1 | 76 | M | 6a8e4fb4f, 5fa7b5645 | **Added**<br>新增 開始工作前若有物件超出工作範圍，會提示確認。<br>Added a warning before starting a job when objects extend outside the work area. | |
| 23-2 | 計算時間藏在下拉、與縮放互斥 | P1 | 72 | M | 599678212 | **Changed**<br>變更 「計算時間」改為縮放控制旁的常駐按鈕，不再需要切換模式。<br>Estimate time is now a button always shown next to the zoom control, instead of a mode that replaced zoom. | |
| 23-3 | 滾輪行為以 OS 猜測、⌘／Ctrl＋滾輪不縮放 | P2 | 68 | S–M | c23384a8d | **Added**<br>新增 Mac 上按住 ⌘ 並滾動滑鼠滾輪即可縮放畫布。<br>Added zooming the canvas with Cmd and the scroll wheel on Mac. | |
| 23-5 | 右鍵選單無快捷鍵、缺對齊／翻轉 | P2 | 65 | S–M | eaae040b1 | **Added**<br>新增 畫布右鍵選單顯示快捷鍵，並加入水平翻轉與垂直翻轉。<br>Added keyboard shortcut hints and Horizontal and Vertical Flip to the canvas right-click menu. | |
| 23-4 | 未填色圖形內部選不到 | P2 | 64 | M | ccdd7b6d2 | **Fixed**<br>修正 畫布縮小時難以點選未填色圖形外框的問題。<br>Fixed unfilled shapes being hard to select by their outline when the canvas is zoomed out. | |
| 23-6 | 尺規預設關閉、刻度太小 | P2 | 62 | S／M | e4a71f1cc | **Changed**<br>變更 新安裝時預設顯示尺規（手機寬度的網頁版除外）。<br>Rulers are now shown by default on new installs, except on phone-width screens in the web app. | |
| 23-7 | 復原無回饋、部分操作不可復原 | P2 | 60 | M |  |  | 設計師判斷不需更動：通用的「已復原」提示說不出改了什麼，具名提示需要目前不存在的指令翻譯名稱。 |
| 23-8 | 控制點落在可視範圍外 | P3 | 50 | S–M | 887870bd8 | **Added**<br>新增 檢視選單的「縮放至選取範圍」，讓選取物件與控制點完整顯示。<br>Added Zoom to Selection to the View menu, which brings the selected objects and their handles fully into view. | |
| 23-9 | 縮放百分比基準不明 | P3 | 48 | S |  |  | |

### [24 新手教學、介面介紹與手勢教學](24-new-user-tutorial.md)

| ID | 問題 | 嚴重度 | 信心 | 成本 | Commit | Changelog | 備註 |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 24-1 | 教學詢問取決於載入瞬間是否探索到機器 | P1 | 82 | S | 69ed78d4b | **Fixed**<br>修正 新使用者是否被詢問要看教學，取決於啟動時是否剛好找到機器的問題。<br>Fixed new users being offered the tutorial only if a machine happened to be found at startup. | |
| 24-4 | 對話框缺上一步／跳過／完成 | P2 | 78 | S | dc9a4798b, d309967fb | **Changed**<br>變更 教學最後一步的按鈕改為「完成」。<br>Changed the button on the last tutorial step to read Done instead of Next.<br>**Added**<br>新增 介面導覽的跳過、上一步與下一步按鈕，並支援方向鍵與 Esc。<br>Added Skip tour, Back and Next buttons to the Interface Tour, with arrow-key and Esc support. | |
| 24-3 | 介面介紹是 17 步名詞巡禮 | P1 | 68 | M | b7c805049 | **Changed**<br>變更 介面導覽改為四張說明卡，直接指向圖片、圖層、工作預覽與說明入口。<br>Changed the Interface Tour to four short cards that point at Image, Layers, Path Preview and where to get help. | |
| 24-6 | 導覽結束接連續彈窗、無起手動作 | P2 | 66 | S–M | 部分：0563adf5e | **Changed**<br>變更 第一次進入編輯器時只保留錯誤回報詢問，也不顯示公告；教學、相機校正、手勢與 FLUX 101 提示不再自動跳出。<br>A first visit to the editor now asks only the existing error-reporting question and shows no announcements; the tutorial, camera calibration, gesture and FLUX 101 prompts no longer pop up. | 複查後不建議處理：介面導覽已不在啟動時自動詢問，從「說明」開啟的導覽結束後也不會接著跳出其他視窗；其餘只剩最後一張卡沒有起手動作的按鈕，空白畫布已有 20-1 的提示說明如何拖入檔案、匯入圖片或加入元素。 |
| 24-2 | 新手教學必須連真機並送出工作 | P1 | 72 | L | 部分：2bc05078a, a6061feb7 | **Fixed**<br>修正 新手教學中取消選擇機器時，沒有提示已跳過教學的問題。<br>Fixed the start tutorial ending silently when the machine picker is cancelled; it now says how to start it again.<br>**Changed**<br>變更 找不到機器的提示改為引導使用者跳過並開啟介面導覽。<br>Changed the No machine found message to explain how to explore the interface with the Interface Tour instead. | |
| 24-5 | 位置寫死像素、露出隱形方塊 | P2 | 70 | M | 1940cfebe | **Fixed**<br>修正 介面導覽位置跑掉，且會在畫布外建立隱形方塊的問題。<br>Fixed the Interface Tour pointing at the wrong place and creating a hidden rectangle outside the canvas. | |
| 24-7 | 入口分散、用詞不一 | P3 | 56 | S／M | 8e9b17e1f | **Changed**<br>變更 新手教學的畫矩形與選擇參數步驟說明，與工具列用詞一致。<br>Changed the Getting Started tutorial's rectangle and preset steps to match the toolbar names and describe what to choose. | |

### [25 文件設定（Document Settings）](25-document-settings.md)

| ID   | 問題                         | 嚴重度 | 信心  | 成本  | Commit | Changelog | 備註 |
| ---- | -------------------------- | --- | --- | --- | ------ | --------- | --- |
| 25-2 | 寫死英文（Roller／Chuck／Scale／Φ） | P2 | 90 | S | 部分：2afab5077, 5f7000f70, 08a92d9a4, 2ab19b79e | **Fixed**<br>修正 文件設定中旋轉軸與自動送料的「Scale」未翻譯的問題。<br>Fixed the Scale label under rotary and auto feeder in Document Settings always showing in English.<br>**Fixed**<br>修正 文件設定旋轉軸與穿透模式摘要只顯示 Φ、Y 符號而未翻譯的問題。<br>Fixed the rotary and passthrough summaries in Document Settings showing untranslated symbols instead of Object Diameter and Object Length.<br>**Fixed**<br>修正 旋轉軸類型「Roller」、「Chuck」在文件設定與旋轉軸設定中未翻譯的問題，繁體中文顯示為「滾輪式」、「夾爪式」。<br>Fixed the rotary types Roller and Chuck always showing in English in Document Settings and Rotary Setup. | 未做：兩種旋轉軸的示意圖。 |
| 25-1 | 換機型：無確認、無警告、不可復原 | P1 | 80 | M | a69510aed | **Added**<br>新增 文件設定縮小工作範圍時，若有圖稿會超出範圍則先提示確認。<br>Added a confirmation in Document Settings when a smaller work area would leave artwork outside it, showing how many objects are affected. | |
| 25-4 | 解析度靜默覆寫所有圖層 | P2 | 74 | S | a90eccb1e, e91236e57 | **Changed**<br>變更 文件設定的解析度欄位名稱改為「全部圖層的解析度」。<br>Changed the Document Settings resolution label to Resolution for all layers, since saving it applies to every layer.<br>**Added**<br>新增 文件設定統一圖層解析度前的確認，並可改回「混合」。<br>Added a confirmation before Document Settings replaces mixed layer resolutions with one value; Mixed stays selectable until you save. | |
| 25-3 | 「機器」命名、無尺寸、無常駐顯示 | P2 | 72 | S–M | c3f1e53b9 | **Changed**<br>變更 文件設定的「機器」改為「機型」，並在各機型旁顯示工作範圍尺寸。<br>Document Settings now calls the field Machine model and shows each model's work area size next to its name. | |
| 25-6 | 專有名詞無解釋 | P2 | 66 | S–M | 部分：5858b9487 | **Changed**<br>變更 文件設定的自動內縮說明改為點擊顯示，並新增目前位置的說明。<br>Document Settings now explains Auto Shrink in a popover with a Learn More link and explains the Current Position start option. | 設計師判斷不需更動：其餘的旋轉軸、廣域雕刻與二極體雷射說明由設計師延後；「開蓋模式」（Open Bottom）的用語待產品負責人決定。 |
| 25-5 | 區塊標題與層級不一致                 | P2  | 62  | S–M |        |           | 設計師判斷不需更動：設計師未見實際的瀏覽問題，重新分組或加標題只會增加掃視與捲動。 |
| 25-7 | 工作原點九宮格無標籤 | P3 | 60 | S | 071b1c4bd | **Fixed**<br>修正 文件設定中工作原點九個選項沒有位置名稱的問題。<br>Fixed the nine job origin options in Document Settings having no position names for tooltips and screen readers. | |
| 25-8 | 與新檔案預設值的關係不明 | P3 | 50 | S–M | 378ed3df1 | **Added**<br>新增 文件設定提示：儲存解析度時也會變更新圖層的預設解析度。<br>Added a note in Document Settings saying that saving a resolution also changes the default resolution for new layers. | |

### [30 圖層面板（Layer Panel）](30-layer-panel.md)

| ID | 問題 | 嚴重度 | 信心 | 成本 | Commit | Changelog | 備註 |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 30-9 | 麵包屑不更新圖層（bug） | P2 | 90 | S | b359078f1 | **Fixed**<br>修正 物件移到其他圖層後，畫布上方的圖層名稱未更新的問題。<br>Fixed the layer name above the canvas not updating after the selected object was moved to another layer or its layer was renamed. | |
| 30-3 | 刪除無確認／搬移反而確認 | P1 | 76 | S | 09ebb4a77 | **Changed**<br>變更 刪除圖層後顯示可復原的提示，搬移物件到其他圖層不再額外確認。<br>Changed layer deletion to show a message with an Undo button, and moving objects to another layer no longer asks for confirmation. | |
| 30-4 | 圖示按鈕無 tooltip／aria | P2 | 85 | S | 918ee04cc, 262617019 | **Fixed**<br>修正 圖層面板與分頁上的圖示按鈕沒有提示文字與無障礙名稱的問題。<br>Fixed icon buttons in the layer panel and panel tabs having no tooltip or screen-reader label.<br>**Fixed**<br>修正 參考圖層的模組圖示沒有提示文字與無障礙名稱的問題。<br>Fixed the reference layer icon in the layer list having no tooltip or screen-reader name. | |
| 30-1 | 圖層列無加工摘要、無順序說明 | P1 | 78 | M | 部分：215dfe7a5 | **Added**<br>新增 圖層清單上方的說明，提示圖層通常由上到下依序加工。<br>Added a caption above the layer list explaining that layers normally run from top to bottom. | 需先撰寫 PRD：其餘的各圖層加工摘要需先撰寫 PRD。 |
| 30-2 | 選物件跳分頁、物件分頁無圖層資訊 | P1 | 75 | M | ab6b3683e | **Added**<br>新增 物件面板上方的圖層欄位，可直接查看並切換所選物件的圖層。<br>Added a Layer row at the top of the object panel to see and change which layer the selected objects are on. | |
| 30-7 | × 關掉圖層面板後空白 | P2 | 78 | S | 811eecb47 | **Changed**<br>變更 停靠中的圖層與物件分頁不再顯示關閉按鈕，避免誤關參數面板。<br>Changed the docked Layers and Objects tabs to have no close button, so the parameter panels cannot be closed by accident. | |
| 30-6 | 重新命名流程 | P2 | 80 | S–M | 部分：b3e94452d | **Fixed**<br>修正 重新命名圖層時輸入框未取得焦點、名稱重複會關閉對話框的問題。<br>Fixed the rename layer dialog not focusing its input and closing when the new name was already taken. | 設計師判斷不需更動：其餘的列內直接編輯省不了多少，反而讓可拖曳、可多選的圖層列更複雜。 |
| 30-5 | 刪除／複製／鎖定只在右鍵 | P2 | 70 | M | 4916b0840 | **Added**<br>新增 圖層列尾端的「⋯」選單按鈕，不用右鍵也能刪除、複製或鎖定圖層。<br>Added a menu button at the end of each layer row, so layers can be deleted, duplicated or locked without right-clicking. | |
| 30-10 | 鎖定／隱藏回饋弱 | P2 | 65 | S–M | 9e188d378 | **Fixed**<br>修正 隱藏的圖層不易辨識、顯示切換鈕無法以鍵盤與螢幕閱讀器操作的問題。<br>Fixed hidden layers being hard to tell apart and the show/hide control not working as a proper toggle for keyboard and screen-reader users. | |
| 30-8 | 分頁列溢出與截斷 | P3 | 70 | S | 83c148996 | **Changed**<br>變更 右側面板分頁固定顯示「圖層」與「物件」，快捷鍵改在滑鼠提示中顯示。<br>Changed the right panel tabs to always read Layers and Objects, with the shortcut keys shown in the tooltip. | |
| 30-11 | 文案與細節 | P3 | 55 | S | 938cd9943, 340f7f0e8 | **Changed**<br>變更 圖層名稱改為靠左對齊，長短名稱更容易對照。<br>Changed layer names in the layer list to align to the left instead of the centre. | |

### [31 雷射參數面板與預設管理](31-laser-parameters-and-presets.md)

| ID | 問題 | 嚴重度 | 信心 | 成本 | Commit | Changelog | 備註 |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 31-1 | 高度算錯：空白捲動、欄位在折線下 | P1 | 88 | S–M | 17136b7f0, 324e95cb4, b79303aa3 | **Fixed**<br>修正 圖層面板參數區下方多出大段空白捲動的問題。<br>Fixed the layer panel scrolling past a large empty area below the last laser parameter.<br>**Fixed**<br>修正 捲動參數時看不到目前編輯的是哪個圖層的問題。<br>Fixed the layer name scrolling out of view while editing laser parameters, so it is always clear which layer they belong to.<br>**Fixed**<br>修正 圖層清單過高、參數需捲動才看得到的問題，清單與參數現在各自捲動。<br>Fixed the layer list taking too much room: the list and the layer parameters now scroll separately and new users get a shorter list. | |
| 31-2 | 無高功率就地警告＋「雷試管」錯字 | P1 | 82 | S | 0326ad51d, 4a7bedbe0 | **Fixed**<br>修正 高功率警告中「雷射管」誤植為「雷試管」的問題。<br>Fixed a typo for laser tube in the Traditional Chinese high-power warning.<br>**Added**<br>新增 功率超過 70% 時，參數面板會即時提醒雷射管耗損較快。<br>Added an inline note under the power setting when power is above 70%, explaining that it wears the laser tube faster. | |
| 31-11 | 單位與標籤對比不足 | P2 | 85 | S | d13c71efe, c051d54da | **Fixed**<br>修正 右側面板單位、參數標籤與區段標題文字顏色過淺、不易閱讀的問題。<br>Fixed units, parameter labels and section titles in the right panel being too light to read comfortably.<br>**Fixed**<br>修正 參數欄位單位字太小、長數值被遮住的問題。<br>Fixed parameter units that were too small to read and long values that were cut off in the parameter fields. | |
| 31-9 | 兩顆「+」、存預設無標示 | P2 | 80 | S | 81030acc4, b1a52e645 | **Fixed**<br>修正 參數面板的「＋」新增參數按鈕沒有提示文字與無障礙名稱的問題。<br>Fixed the button that saves current parameters as a preset having no tooltip or accessible name.<br>**Changed**<br>變更 儲存預設參數按鈕改為儲存圖示，並標示「將目前參數另存為預設」。<br>Changed the save-preset button to a save icon labelled 'Save current settings as a preset', so it no longer looks like Add Layer. | |
| 31-3 | 核心參數無說明、無材質測試入口 | P1 | 72 | M | cfd6d6cd0 | **Added**<br>新增 功率、速度、DPI、執行次數、吹氣與紋理的說明按鈕，以及材質測試產生器連結。<br>Added help buttons for Power, Speed, DPI, Pass Count, Air Assist and Texture, and a Material Test Generator link under the preset list. | |
| 31-6 | 速度滑桿線性刻度 | P2 | 78 | S–M |  |  | 設計師判斷不需更動：精確低速可在數字欄輸入，非線性刻度會讓每個機型熟悉的滑桿位置改變。 |
| 31-7 | 向量限速警告不清楚 | P2 | 75 | S | 0e37916a8 | **Changed**<br>變更 向量限速警告改寫為說明上限，並新增「開啟偏好設定」按鈕。<br>The vector cutting speed warning now explains the cap and offers an Open Preferences button that goes straight to the setting. | |
| 31-8 | 混合值滑桿誤導 | P2 | 72 | S–M | 944602569 | **Fixed**<br>修正 選取多個數值不同的圖層時，滑桿把手仍停在其中一個數值而造成誤解的問題。<br>Fixed sliders showing one layer's value when the selected layers have different values; the rail is now empty and the heading shows the layer count. | |
| 31-5 | 輸入被靜默修正 | P2 | 70 | S–M | 部分：0cf04257f, 22086bfba | **Fixed**<br>修正 參數面板的數值輸入框沒有無障礙名稱的問題。<br>Fixed number inputs in the parameter panel having no accessible name for screen readers.<br>**Fixed**<br>修正 圖層參數輸入超出範圍時被默默改成上下限、拖曳滑桿時數字不即時更新的問題。<br>Fixed layer parameter fields silently changing an out-of-range number to the limit, and the number not following the slider while dragging. | 設計師判斷不需更動：其餘的滑過時顯示步進按鈕經設計師否決。功率與速度的超出範圍提示見 62-10。手機版的數字鍵盤沒有 Enter 與離開欄位的時機，關閉時仍會直接改成上下限，沒有提示。 |
| 31-4 | 預設下拉結構與命名 | P2 | 70 | M | 4a0d22db9, 30c7d6cf2, 753cdf138 | **Fixed**<br>修正 內建雕刻參數名稱誤用「刻印」、與其他地方用語不一致的問題。<br>Fixed the Chinese name of the built-in engraving presets not matching the term used elsewhere in the app.<br>**Changed**<br>變更 參數面板預設下拉選單的標題改為「預設」，並修正材質測試的「雕刻」用詞。<br>Changed the heading above the preset list to 'Preset' and named the list for screen readers.<br>**Changed**<br>變更 預設清單可搜尋，並依材質分組，自訂預設列在「我的預設」。<br>The preset list can be searched and is grouped by material, with custom presets under My presets. | 搜尋與分組隨 81-1 的材質選擇器完成。 |
| 31-10 | 管理參數對話框 | P2 | 75 | M | 8e26047da, 7726a392e, a3345fe98, f4049457c | **Fixed**<br>修正 管理參數中的顯示／隱藏圖示沒有提示文字且無法用鍵盤操作的問題。<br>Fixed the show/hide icon in Manage Parameters having no tooltip and not working from the keyboard.<br>**Added**<br>新增 管理參數可將內建預設複製為自訂預設，並在放棄未儲存的變更前先確認。<br>Added Duplicate as custom for built-in presets in Manage Parameters, a taller preset list, and a confirmation before unsaved preset changes are discarded. | |
| 31-12 | 執行次數 0 | P2 | 60 | S | 80a399f9a | **Added**<br>新增 執行次數設為 0 時，提示該圖層不會加工。<br>Added a note when Pass Count is 0, explaining that the layer will be skipped. | |
| 31-13 | 機型差異無說明 | P2 | 60 | M | ba2851672 | **Changed**<br>變更 二極體雷射預設未啟用二極體時改為停用並說明原因，模組切換與合併確認會寫出目標。<br>Changed the diode preset to stay disabled with a reason until Diode Laser is on, and module and merge confirmations now name the destination. | |
| 31-14 | 零散文案與字串切片 | P3 | 50 | S | 05fa9e935 | **Changed**<br>變更 英文介面的次數單位改為「×」，並修正參數設定視窗標題。<br>Changed the English pass count unit to '×' and gave the parameter settings dialog a proper title. | |

### [32 物件面板（Object Panel）](32-object-panel.md)

| ID | 問題 | 嚴重度 | 信心 | 成本 | Commit | Changelog | 備註 |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 32-1 | 區段標題寫死英文 | P2 | 92 | S | 7f80202fa, 3e2cf2c18 | **Fixed**<br>修正 物件面板的區段標題未翻譯、只顯示英文的問題。<br>Fixed the object panel section headings showing in English regardless of the selected language.<br>**Fixed**<br>修正 物件面板區段標題過小、未翻譯，且線段顯示空白選項標題的問題。<br>Fixed object panel section headings that were tiny, untranslated for 3D objects, and shown empty for lines and open paths. | |
| 32-2 | 「位移複製」錯譯 | P1 | 85 | S | ac9474baf, 3ca87ee1d | **Fixed**<br>修正 「位移複製」名稱錯誤的問題，按鈕、選單與對話框統一為「輪廓偏移」。<br>Fixed the Traditional Chinese name of Offset, now the same on the button, menu and dialog.<br>**Changed**<br>變更 物件面板「輪廓偏移」按鈕的提示，改為說明此功能的用途。<br>Changed the Offset button tooltip in the object panel to explain that it creates a larger or smaller outline of the shape. | |
| 32-3 | 路徑編輯面板殘留、Esc 後節點不收 | P1 | 88 | S–M | f97c43eb9, 25bdaab7f, 0ace268eb, 44b64941b | **Fixed**<br>修正 結束節點編輯後「路徑編輯」面板未關閉、按 Esc 後節點仍顯示的問題。<br>Fixed the Path Edit panel staying open after node editing and nodes staying visible after pressing Esc.<br>**Fixed**<br>修正 編輯節點時切換工具，路徑節點仍殘留在畫布上的問題。<br>Fixed path nodes staying on the canvas when switching to another tool or pressing a tool shortcut while editing nodes.<br>**Added**<br>新增 路徑編輯面板的「完成」按鈕，可直接結束節點編輯。<br>Added a Done button to the Path Edit panel that finishes node editing and keeps the path selected. | |
| 32-4 | 路徑編輯面板缺提示與按鈕 | P2 | 80 | M | d4c57f11f | **Fixed**<br>修正 路徑編輯面板節點類型未翻譯、桌面版缺少刪除鈕與操作提示的問題。<br>Fixed untranslated node type names in the Path Edit panel, and added the Delete button and an editing hint on desktop. | |
| 32-6 | 動作按鈕名稱與 tooltip | P2 | 72 | S–M | ac9474baf, 66825e6cd, b30c64b23, 1c9f40432 | **Changed**<br>變更 物件面板與選單的「解散非連續路徑」改名為「拆成獨立路徑」。<br>The Traditional Chinese name of Decompose, on the object panel and in the menu, now says it splits a path into separate paths.<br>**Changed**<br>變更 物件面板「橋接」、「自動對位」與「智慧排版」按鈕的提示，說明各功能用途。<br>Changed the Tabs, Auto Fit and Smart Nest tooltips in the object panel to explain what each button does.<br>**Added**<br>新增 拆成獨立路徑、解散圖檔與路徑最佳化按鈕的說明提示。<br>Added tooltips explaining what Decompose, Disassemble and Simplify do in the object panel. | |
| 32-5 | 陣列預設值與用詞 | P2 | 75 | S–M | ac9474baf, 3cebcb637 | **Fixed**<br>修正 陣列對話框欄列用詞不一致的問題，改為「欄數」「列數」。<br>Fixed the Grid Array dialog's column label, which now reads Columns instead of Cols.<br>**Changed**<br>變更 陣列的預設間隔改為物件尺寸加 2 mm，預覽不再重疊。<br>Array spacing now starts at the selected object's size plus 2 mm, so the first preview no longer overlaps. | |
| 32-10 | 填充的呈現與說明 | P2 | 62 | S–M | c1f7bda50 | **Added**<br>新增 填充按鈕的說明提示，說明開啟與關閉填充的加工差異。<br>Added a tooltip on Infill explaining that it engraves the interior, while turning it off follows the outline. | |
| 32-8 | 數字輸入能力 | P2 | 65 | M | 25ab7a2b6 | **Added**<br>新增 物件位置、尺寸與旋轉欄位可輸入算式，例如 50+10。<br>Added arithmetic entry to the object position, size and rotation fields, so typing 50+10 sets 60. | |
| 32-7 | 座標基準與線段長度 | P2 | 60 | M |  |  | 設計師判斷不需更動：多數使用者以拖曳與對齊按鈕定位，九點基準選擇器會讓 X/Y 取決於另一個控制項。 |
| 32-9 | 空狀態與分頁標題 | P3 | 70 | S | 4237b6801 | **Added**<br>新增 未選取物件時，物件面板會提示在畫布上選取物件。<br>Added a hint in the empty Objects panel telling you to select an object on the canvas. | |

### [33 文字編輯](33-text-editing.md)

| ID | 問題 | 嚴重度 | 信心 | 成本 | Commit | Changelog | 備註 |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 33-3 | 字體／字型用詞混亂 | P2 | 78 | S | 80cba5332, 3f72d75df | **Fixed**<br>修正 「字體」與「字型」混用的問題，統一以「字型」與「字型樣式」區分。<br>Fixed mixed Traditional Chinese terms for font and font style, now used consistently. | |
| 33-1 | 字級單位 px | P1 | 80 | M | 5940166df, 9bed0a3f1 | **Changed**<br>變更 字級欄位改以 mm 或 inch 顯示，並說明實際字高會隨字型而異。<br>Changed the font size field to show millimetres or inches instead of pixels, with a hint that letter height depends on the font. | |
| 33-2 | 缺字提示太晚 | P1 | 75 | M | 部分：f1b7a2fa0, f754154e3 | **Changed**<br>變更 文字轉路徑的替換字型提示會列出目前字型無法顯示的字元。<br>Changed the font substitution prompt when converting text to paths to list the characters the current font cannot display.<br>**Added**<br>新增 字型選單下方提示目前字型無法顯示的字元。<br>Added a note under the font picker naming the characters the selected font cannot display. | |
| 33-4 | 行距／字距／直書無標籤無單位 | P2 | 72 | S–M | 54a0b0926, efad99d10 | **Fixed**<br>修正 文字行距、字距、直書與填充按鈕無法被螢幕閱讀器辨識的問題。<br>Fixed screen readers not announcing the line spacing, letter spacing, vertical text and infill controls in the object panel.<br>**Fixed**<br>修正 行距與字距欄位沒有顯示單位的問題。<br>Fixed the line spacing and letter spacing fields not showing their units. | |
| 33-6 | 路徑文字入口與圖層變更 | P2 | 72 | M | 7b4d6dfa0, e70a0a68a | **Fixed**<br>修正 路徑文字的文字偏移欄位未顯示百分比單位的問題。<br>Fixed the Text Offset field for text on a path not showing that its value is a percentage.<br>**Added**<br>新增 將文字放到路徑上時，提示文字已移至哪個圖層的訊息。<br>Added a message naming the layer that text moves to when it is placed on a path, since it then uses that layer's settings. | |
| 33-5 | 字體清單分組與圖片名稱 | P2 | 68 | M | 5a575739c | **Fixed**<br>修正 字體清單在沒有使用紀錄時出現空白標題、預覽圖載入失敗時沒有字體名稱的問題。<br>Fixed the font list showing an empty Recently Used header and nameless entries when a font preview image fails to load. | |
| 33-8 | Google Fonts 預覽與未翻譯 | P3 | 70 | S–M | 3d1741e3b, 81906a82d | **Fixed**<br>修正 Google Fonts 面板的字型分類與樣式數量未翻譯的問題。<br>Fixed the Google Fonts panel showing font categories and style counts in English regardless of the interface language.<br>**Added**<br>新增 Google 字型面板的預覽文字欄位，預設帶入選取的文字。<br>Added a preview text field to the Google Fonts dialog, pre-filled with the selected text. | |
| 33-7 | 編輯中尺寸不更新 | P3 | 65 | S | 50869ea67 | **Fixed**<br>修正 輸入文字時物件面板的寬高不會即時更新的問題。<br>Fixed the object panel width and height not updating while typing text. | |
| 33-9 | 超出工作範圍無提示 | P3 | 50 | M |  |  | 設計師判斷不需更動：這是通用的超出工作範圍機制，由 23-1 處理，在此另做會重複建置。 |

### [34 圖片編輯](34-image-editing.md)

| ID | 問題 | 嚴重度 | 信心 | 成本 | Commit | Changelog | 備註 |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 34-5 | 「銳／鋭」混用與滑桿無說明 | P2 | 88 | S | 0326ad51d, ac9474baf, b35b19b30, 981c940fc | **Fixed**<br>修正 銳化相關文字混用「鋭」字的問題，「原圖比較」改為「按住看原圖」。<br>Fixed mixed spellings in Traditional Chinese sharpen labels, and the Compare button now says Hold to See Original.<br>**Changed**<br>變更 銳化對話框的滑桿會標示範圍與半徑單位，並附上操作說明。<br>The Sharpen dialog sliders now show their ranges and the radius unit, with a short hint on how to use them. | |
| 34-1 | 向量化 vs 勾勒輪廓 | P1 | 82 | S（文案）／M–L（對話框） | 877f26dcf | **Changed**<br>變更 向量化與勾勒輪廓會說明結果與原圖的處理，向量化後自動選取新路徑。<br>Trace and Outline now explain what they produce and what happens to the original image, and Trace leaves the new path selected. | |
| 34-2 | 漸層／臨界值無說明 | P1 | 74 | S–M | 91e086cf6, 30c833bae | **Added**<br>新增 圖片「漸層」與「臨界值」選項的說明圖示。<br>Added help icons that explain the Gradient and Threshold options for images. | |
| 34-3 | AI 功能無標示、直接跳登入 | P2 | 78 | S–M | 部分：c2542a964 | **Changed**<br>變更 未登入時使用 AI 去背或生成式放大，登入視窗會說明是哪個 AI 工具需要帳號。<br>Changed the sign-in dialog to name the AI image tool that needs your FLUX account when opened from Background Removal or Generative Upscale. | 待產品負責人決定：其餘的 AI 標示、提示中的點數價格、登入前的說明與試用文案需產品負責人決定。 |
| 34-4 | 裁剪四顆按鈕、無尺寸 | P2 | 75 | M | 3b0e7be05, 7213dd9b7 | **Changed**<br>變更 裁剪對話框改為統一版面，並顯示目前的裁剪尺寸。<br>The Crop dialog now uses one clear layout on all devices and shows the current crop size. | |
| 34-8 | 編輯圖片返回即放棄 | P2 | 70 | S | 部分：4dad425c7 | **Changed**<br>變更 編輯圖片後按返回或 Esc 時，會先確認是否放棄修改。<br>Leaving Edit Image with unapplied edits now asks whether to discard them instead of dropping them silently. | 設計師判斷不需更動：其餘的改名「回到 Beam Studio」會打破六個全視窗面板的一致，放棄提示已保護編輯。 |
| 34-6 | 曲線無軸無說明 | P2 | 75 | M | d16edfb96 | **Added**<br>新增 曲線對話框的操作說明與「重設」按鈕。<br>Added a short guide and a Reset button to the Curve dialog. | |
| 34-7 | 動作分組 | P2 | 68 | S–M |  |  | 設計師判斷不需更動：報告未觀察到找不到動作的情形，重新分組會移動日常使用者熟悉的控制項。 |
| 34-9 | 色彩反轉與透明底 | P3 | 60 | S–M | 8afd59801 | **Added**<br>新增 反轉色彩後圖片變成空白時，提示可用復原還原的訊息。<br>Added a message when inverting colors leaves an image blank, pointing to Undo to restore it. | |
| 34-10 | 向量化結果龐大無進度 | P3 | 50 | M |  |  | 設計師判斷不需更動：已有可取消的處理進度，自動簡化會默默改變輸出，且已有「路徑最佳化」可用。 |

### [40 元素庫（Elements Panel）](40-elements-library.md)

| ID | 問題 | 嚴重度 | 信心 | 成本 | Commit | Changelog | 備註 |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 40-2 | 官方搜尋範例未登入時搜不到、空狀態怪拼字 | P1 | 90 | S | ac9474baf, 34ec0eb83, 122ef9c93 | **Fixed**<br>修正 未登入時元素搜尋範例搜不到結果，且無結果時要使用者檢查拼字的問題。<br>Fixed Elements search examples that found nothing when signed out, and the no-results message blaming spelling.<br>**Fixed**<br>修正 未登入時元素庫搜尋無結果未提示登入、登入後須重新輸入關鍵字的問題。<br>Fixed element searches while signed out not mentioning that signing in finds more icons, and needing the keyword retyped after signing in. | |
| 40-3 | `ballon` 錯字，balloon 無結果 | P2 | 92 | S | dd782f1fe, 35634dc0c | **Fixed**<br>修正 元素庫搜尋「balloon」找不到氣球圖案的問題。<br>Fixed searching the element library for "balloon" returning no built-in balloon icons.<br>**Fixed**<br>修正 元素庫搜尋 decoration、elements 或複數單字（如 flowers）時找不到內建圖示的問題。<br>Fixed Elements library searches for decoration, elements or plural words such as flowers finding no built-in icons. | |
| 40-1 | 不能用中文搜尋（短期：placeholder＋錯誤文案） | P1 | 85 | S／M | ac9474baf, d0d50426d, 1e2da8042, a786eae92, 1552de3ee, 2e0225873, f0e4f00be, 4fd6db529, be9015f7f | **Fixed**<br>修正 元素搜尋輸入中文時只顯示「無效的字元」的問題，改為說明目前僅支援英文關鍵字。<br>Fixed Elements search rejecting non-English input as invalid characters; it now says only English keywords are supported.<br>**Added**<br>新增 元素庫搜尋框的提示文字，說明需輸入英文關鍵字。<br>Added a hint in the element library search box explaining that searches use English keywords.<br>**Added**<br>新增 元素庫可用介面語言的完整類別名稱搜尋內建圖示，例如「角落」。<br>Added searching the Elements library by a full category name in the interface language, such as Corner, to find built-in icons.<br>**Added**<br>新增 元素庫可用各種介面語言的日常用語搜尋內建圖示，例如在繁體中文輸入「花」或「貓咪」；登入後也會一併搜尋更多圖示。<br>Added searching the Elements library with everyday words in any interface language, such as 花 or 貓咪 in Traditional Chinese; when signed in, more icons are searched as well. | 22 種非英文介面語言的關鍵字表都已填寫，由翻譯產生，沒有請母語者審閱。介面語言的詞與英文關鍵字意思不同時以介面語言為準，例如法文「chat」會找到貓。未驗證：登入後的 Noun Project 搜尋只以模擬的回應測試。 |
| 40-4 | 元素全插在 (0,0) 並重疊 | P1 | 80 | M | ad4257236 | **Fixed**<br>修正 從元素庫插入的物件總是疊在工作範圍左上角的問題。<br>Fixed elements inserted from the Elements library always landing stacked in the top-left corner of the work area. | |
| 40-5 | 插入即關閉抽屜 | P2 | 70 | S | c95a9979a | **Changed**<br>變更 寬螢幕上插入元素後元素庫保持開啟，可連續加入多個元素，並新增關閉按鈕。<br>Changed the Elements library to stay open after an insert on wide windows so several elements can be added in a row, with a new Close button. | |
| 40-6 | 登入框無脈絡、社群按鈕未翻譯 | P2 | 62 | S–M | 部分：85696b941, 6887383f3 | **Fixed**<br>修正 登入視窗的 Facebook、Google 登入按鈕與「或」未翻譯的問題。<br>Fixed the Facebook and Google sign-in buttons and the or divider in the sign-in dialog not being translated.<br>**Changed**<br>變更 從元素庫登入橫幅開啟登入視窗時，會顯示登入可取得的免費圖示。<br>Changed the sign-in dialog opened from the Elements library banner to repeat that signing in unlocks over 10,000 free icons. | 待產品負責人決定：其餘只剩元素庫的登入橫幅看過幾次後是否收起，需產品負責人決定。 |
| 40-8 | 主分類藏在下拉 | P2 | 60 | S |  |  | 設計師判斷不需更動：下拉選單一次列出所有分類，改成標籤列在 400 px 抽屜裡，長譯名會被藏到橫向捲動。 |
| 40-7 | 縮圖過小、無名稱、不可鍵盤操作 | P2 | 65 | S–M | e2185a2d9 | **Fixed**<br>修正 元素庫縮圖沒有名稱、無法用鍵盤選取與插入的問題。<br>Fixed Elements library thumbnails having no names and not being usable with the keyboard. | |
| 40-M1 | 缺專案範本 | — | 60 | L | daa6f6d3e, 9c4e83f0d, 4d04e2832, 84b52cefc | **Added**<br>新增 歡迎頁的「範本」分頁：依機型瀏覽可直接開啟的專案，並標示哪些是機型範例。<br>Welcome page: new Templates tab to browse ready-to-open projects by machine model, with machine examples clearly labeled.<br>**Added**<br>新增 元素面板的「範本」分頁，專案一律在新分頁開啟，不影響目前的設計。<br>Elements panel: new Templates tab; projects always open in a new tab and leave your current design untouched. | PRD：`docs/prd/project-templates.md`。目前只有各機型的範例檔；自製範本（書籤、禮物吊牌等）需要圖稿授權與逐機型、逐材質的實測，尚未提供。 |
| 40-9 | 子分類命名 | P3 | 50 | S | 38e1bd8c5 | **Changed**<br>變更 元素庫部分子分類名稱，例如「花圈」、「陸上動物」、「對話框」，更清楚表達內容。<br>Changed several Elements sub-category names, such as Wreaths, Land Animals and Speech Bubbles, to say what they contain. | |
| 40-M3 | 無法選切割／雕刻 | — | 50 | S–M |  |  | 設計師判斷不需更動：插入後關閉物件面板的「填充」即可得到切割外框，懸停按鈕在觸控與鍵盤下無法使用。 |
| 40-M2 | 無收藏／我的素材 | — | 55 | M–L | 9d64e4c60, 8611bc4ec, b5386914d, 2501ba0c0, 6826a5cb3, 1d5268367, fe6e84dac | **Added**<br>新增 「元素」的「我的素材」：可在「圖示」選擇收藏，也能把選取的向量圖稿存成素材，以原尺寸再次插入。<br>Elements has a new My Assets tab: keep icons as favorites, and save selected vector artwork to insert again at its original size.<br>**Added**<br>新增 登入後也能收藏線上圖示；收藏只保留在此裝置，並依帳號分開。<br>When signed in you can favorite online icons too; favorites stay on this device and are kept per account. | PRD：`docs/prd/favorites-and-my-assets.md`。只存在本機（localStorage，瀏覽器上限約 5 MB），只支援向量圖稿，單一素材上限 1 MiB。瀏覽器驗證時發現從左側工具列開啟「元素」會清除選取，導致「儲存選取物件」無法使用，已修正並重測（fe6e84dac）。未驗證：線上圖示收藏（需登入）、桌面版安裝檔、平板。 |
| 40-10 | 最近使用造成位移、Esc 不一致 | P3 | 45 | S |  |  | |

### [41 產生器（盒子／條碼／拼圖／鑰匙圈／印章／材質測試）](41-generators.md)

| ID | 問題 | 嚴重度 | 信心 | 成本 | Commit | Changelog | 備註 |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 41-1 | 成品全部丟在 (0,0)、不選取 | P1 | 82 | M | 89aa0a1a8, 3f2cb3ba2 | **Changed**<br>變更 從產生器匯入的物件現在會自動全部選取，可直接一起移動。<br>Objects imported from the QR code, puzzle, keychain and stamp generators are now selected after import, so they can be moved together.<br>**Changed**<br>變更 產生器匯入的成品會整組放在目前可見工作區的中央，而非原點。<br>Generator results are now placed together in the middle of the visible work area instead of at the canvas origin. | |
| 41-4 | 入口不可見（無標籤圖示＋純文字清單＋無其他入口） | P1 | 75 | S–M | 部分：6ae3f60b3 | **Added**<br>新增 工具選單的「產生器」，並在產生器清單顯示各項說明。<br>Added a Generators submenu to the Tools menu and a one-line description for each generator in the Generators list. | 設計師判斷不需更動：依設計師定稿（Z09-b），範圍限定為選單與說明；其餘的圖卡式抽屜、歡迎頁與空白畫布的入口、工具列文字標籤沒有做。 |
| 41-2 | 切割圖層用預設參數、無提示 | P1 | 78 | M | b641264de | **Added**<br>新增 產生器匯入切割圖層後的提示，提醒確認預設的功率與速度。<br>Added a notice after generator imports that lists the cut layers using default settings and opens them for review. | |
| 41-6 | Code Generator 命名與提示不一致 | P2 | 72 | S | ac9474baf, 8335f1073 | **Fixed**<br>修正 提示文字的產生器名稱與選單不一致的問題，中文名稱改為「QR Code／條碼產生器」。<br>Fixed a tip that sent users to a Barcode Generator; it now names the Code Generator as the menu does.<br>**Fixed**<br>修正 QR Code／條碼產生器在多種語言中名稱與提示不一致的問題。<br>Fixed the QR code and barcode generator having different names in the Generators panel and in the tips. | |
| 41-5 | 確認按鈕四種說法（含「匯出」） | P2 | 60 | S | ac9474baf, a628b3e6f | **Fixed**<br>修正 材質測試產生器的按鈕寫成「匯出」的問題，改為與其他產生器相同的「匯入至畫布」。<br>Fixed the Material Test Generator button saying Export; it and the Code Generator button now say Import to Canvas.<br>**Changed**<br>變更 盒子產生器最後一步的按鈕文字為「匯入至畫布」。<br>Changed the box generator's final button to read Import to Canvas, matching the other generators. | |
| 41-10 | QR／條碼無尺寸、無單位、容錯預設低 | P2 | 70 | S–M | 0b281a8b3, 9ef065cff | **Added**<br>新增 QR 碼邊長設定與條碼圖案尺寸顯示，並調整預設容錯率與條碼高度。<br>Added a side length for QR codes and an artwork size readout for barcodes, with 15% error correction and 30 mm bars by default. | |
| 41-3 | 匯入後不可回頭編輯、不記參數 | P2 | 70 | S–M／L | 部分：53bc99f36 | **Added**<br>新增 產生器會記住上次匯入的設定，並提供「還原為預設值」按鈕。<br>Added remembered settings from the last import in the generators, plus a Reset to default button. | 需先撰寫 PRD：其餘的重新編輯已匯入的產生器物件需先撰寫 PRD；重新載入後仍記得設定經設計師否決，材質測試也不記設定。 |
| 41-7 | 材質測試直接改畫布、對話框遮預覽 | P2 | 68 | S／M–L | 00db4294c, ec7202e34 | **Changed**<br>變更 材質測試對話框改至右上角，可切換檢視畫布，取消時還原原本的畫面與選取。<br>The material test dialog now opens at the top right, can be reduced to view the canvas, and Cancel restores your earlier view and selection. | |
| 41-8 | 材質測試行列標示與切割預設 | P2 | 55 | S | 部分：1c429d8d1, 2c1fa2367 | **Fixed**<br>修正 材質測試產生器的行列標題與實際排列方向相反的問題。<br>Fixed the material test generator's row and column headings naming the wrong direction of the grid. | 需後端、韌體或其他團隊配合：其餘的切割模式較低速度範圍與 5×5 切割預設，需硬體團隊提供各機型的數值。 |
| 41-9 | 關閉行為不一致 | P3 | 50 | S | c8bb8d4d8 | **Fixed**<br>修正 點擊盒子、條碼與材質測試產生器外側會直接關閉並遺失設定的問題。<br>Fixed the box, QR and barcode, and material test generators closing and losing settings when clicking outside the dialog. | |
| 41-11 | 盒子默默改值、命名 | P3 | 48 | S | 部分：6d0075dc8, 7ba9e26dc | **Fixed**<br>修正 盒子產生器在尺寸超出上限時默默改值、工作區單位誤標為 mm² 及選項名稱難懂的問題。<br>Fixed the box generator silently changing a dimension that was over the limit, showing the work area in mm², and using hard-to-read option names.<br>**Fixed**<br>修正 盒子產生器的尺寸欄位在輸入過程中被改回原值，導致無法輸入「120」這類數值、範圍提示與欄位數字不一致的問題。<br>Fixed box generator dimension fields resetting while you type, which made values such as “120” impossible to enter and could leave a limit note that did not match the field. | 未做：把第二層的排版預覽併入主對話框。另外，逐位輸入寬度時每一次按鍵都會立即套用：輸入「120」的第一位「1」時，盒子小到無法使用指接榫，接合方式會改為平接並顯示警示，數字輸入完成時警示已消失，接合方式也不會改回；指接榫長度同樣會被限制。這是原本就有的行為，這一輪沒有修；要改為離開欄位時才套用，或記住使用者選的接合方式，需設計決定。 |
| 41-12 | 拼圖／鑰匙圈／印章細節 | P3 | 45 | S |  |  | |
| 41-M1 | 缺新手題材產生器 | — | 50 | L | d3aea44f2, 3bee2ea91, 3a8ac9df0 | **Added**<br>新增 杯墊產生器：選擇圓形或圓角正方形與尺寸，即可匯入含葉子圖案與文字的雕刻與切割設計。<br>Added the Coaster Generator: choose a round or rounded-square size and import a ready engrave-and-cut design with a leaf and optional text.<br>**Added**<br>新增 名牌產生器：將名稱自動縮放至指定尺寸的名牌，可加上兩個安裝孔。<br>Added the Nameplate Generator: fit a name to a plate of the size you choose, with optional mounting holes. | PRD：`docs/prd/beginner-generators.md`。未驗證：儲存成 .beam 再開啟、工作預覽中的切割順序、手機與平板版面、實體樣品、中日韓字型的名牌。 |
| 41-M2 | 匯入後缺下一步引導 | — | 45 | M |  |  | |

### [42 AI 創作（AI Generate）與點數／訂閱提示](42-ai-generate.md)

| ID | 問題 | 嚴重度 | 信心 | 成本 | Commit | Changelog | 備註 |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 42-1 | 雷射友善預設關、換樣式被重設、無說明 | P1 | 88 | S | 部分：cda0d3b5f, 2e96a197f | **Changed**<br>變更 AI 創作的「雷射友善」預設開啟、換樣式時不再被關閉，並在下方說明其作用。<br>AI Create now turns Laser-Friendly on by default, keeps it when the style changes, and explains what it does. | 設計師判斷不需更動：其餘的依圖層切換預設值經設計師否決，風格排序與標記屬 FLUX AI 伺服器的設定。 |
| 42-3 | 未登入歷史顯示 403 原文；錯誤訊息寫死英文 | P2 | 85 | S | 93eceb271, aef345f3d | **Fixed**<br>修正 未登入時 AI 生成紀錄顯示錯誤代碼，且錯誤訊息未翻譯的問題。<br>Fixed AI Generate history showing a raw error code when signed out, and its error messages appearing only in English.<br>**Fixed**<br>修正 AI 創作匯入圖片失敗時顯示英文原始錯誤或毫無提示的問題。<br>Fixed AI Create showing a raw English error, or nothing at all, when importing a generated image failed. | |
| 42-2 | 未登入流程：可按的生成鈕、無脈絡登入框、贈點未露出 | P1 | 82 | S–M | 4cbe9cdc5 | **Changed**<br>變更 未登入時 AI 創作的按鈕改為「登入後生成」，歷史紀錄也提供登入按鈕。<br>Changed AI Create to show a Sign in to generate button and a Sign In button in History while signed out. | |
| 42-4 | 點數單位與餘額標示不清 | P2 | 66 | S | 8e61ee323, c5962c999 | **Changed**<br>變更 AI 創作底部標示所需 AI 點數與 AI 點數餘額，並註明購買頁會另開。<br>Changed the AI Create footer to label the AI credits required and your AI credit balance, and to say the purchase page opens outside the app. | |
| 42-6 | 只有點陣圖、匯入後無下一步 | P2 | 60 | M | 部分：fe4327c35 | **Added**<br>新增 關閉 AI 創作時圖片生成完成，會顯示通知並可直接檢視結果。<br>Added a notice when an AI image finishes generating while AI Create is closed, with a View results action. | 設計師判斷不需更動：其餘的分開匯入按鈕與匯入後的提示列經設計師取消；使用條款連結待產品負責人決定。 |
| 42-5 | 兩種點數混淆、寫死英文、帳號框標題誤用 | P2 | 58 | S | b4ea59873, e91a23729 | **Fixed**<br>修正 點頭像時帳號視窗仍顯示「登入完成」且點數標籤未翻譯的問題。<br>Fixed the account dialog greeting you as just signed in every time, and its untranslated credit labels. | |
| 42-7 | 表單用語、重設圖示、提示詞無範例 | P3 | 52 | S | 部分：405624c39 | **Changed**<br>變更 AI 創作的重設改為需確認的「重設表單」按鈕，「重新生成」改名為「套用這組設定」。<br>Changed AI Create's reset into a confirmed Reset form button and renamed Recreate in history to Reuse settings. | 待產品負責人決定：其餘的功能改名需產品負責人決定；提示詞範例屬 FLUX AI 伺服器的樣式設定，解析度提示沒有做。 |
| 42-M1 | 無免費第一張圖／範例成品 | — | 55 | S～L |  |  | 待產品負責人決定：免登入送一張圖是定價與促銷決策且需伺服器匿名額度，範例成品需其他團隊提供。 |
| 42-M2 | 無法從畫布物件發起 AI | — | 55 | M | 部分：f4e86cb78, d0ef6f9c3 | **Added**<br>新增 「在 AI 創作中使用」，可將選取的點陣圖加入 AI 創作作為參考圖片。<br>Added Use in AI Create, which adds the selected bitmap to AI Create as a reference image to review before generating. | |
| 42-M3 | 生成中無法取消 | — | 45 | M |  |  | |
| 42-8 | FLUX+ 提示半下架、拼接文案 | P3 | 40 | S |  |  | |

### [43 檔案流程（開啟／儲存／匯入／匯出）](43-file-open-save-import-export.md)

| ID | 問題 | 嚴重度 | 信心 | 成本 | Commit | Changelog | 備註 |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 43-5 | 拖進 `.js` 會被執行（安全）；拖放無落點提示 | P1 | 88 | S | 8d2f0555e, c3768b5de | **Fixed**<br>修正 開啟或拖入 .js 檔時會直接執行其中程式碼的問題，現視為不支援的檔案格式。<br>Fixed opened or dropped .js files being run as code; they are now rejected as an unsupported file type.<br>**Added**<br>新增 將檔案拖曳到畫布上時會顯示放置區域的外框與提示。<br>Added an outline and hint over the work area while a file is dragged onto it. | |
| 43-2 | 網頁版無自動儲存／復原 | P1 | 80 | M | 部分：47ba5a63a, e400b1fb0, f7bda6d11, 4217336e4, 42a30b445, b8854c651, 910f35d14, ede107a17 | **Added**<br>新增 偏好設定中的「開啟目前的自動儲存資料夾」按鈕。<br>Added an Open current Auto Save folder button in Preferences so auto-saved files are easy to find.<br>**Added**<br>新增 網頁版可選擇在此瀏覽器保留專案：重新整理或當機後可復原草稿，「最近的檔案」可再次開啟開啟過或儲存過的專案。<br>On the web you can choose to keep projects in this browser: recover a draft after a reload or crash, and reopen opened or saved projects from Recent Files.<br>**Added**<br>新增 桌面版在當機、斷電或強制結束後重新啟動時，第一個開啟的編輯分頁會提示尚未儲存的自動儲存備份，可選擇復原或捨棄。<br>Added a recovery notice on desktop: after a crash, power cut or force quit, the first editor tab you open offers the Auto Save backups of unsaved work, with Restore and Discard. | 未驗證：尚未在桌面版實際執行，桌面版的復原提示只以單元測試確認；手動驗收步驟見 `docs/prd/web-recent-files-and-draft-recovery.md` 的情境 D1。未做：尚未回應的備份仍可能被自動儲存的輪替刪除；復原會在顯示提示的分頁開啟，不另開新分頁；只有畫面程序當機時，要到下次啟動才會提示。 |
| 43-1 | 網頁版「儲存」＝下載「未命名」 | P1 | 72 | M | 2d7503fcf | **Changed**<br>變更 網頁版第一次儲存時會詢問檔名，之後以同一名稱下載並顯示為文件標題。<br>Changed web Save to ask for a file name the first time, then download under that name and show it as the document title. | |
| 43-3 | 範例檔難找、載入後「未命名」 | P1 | 76 | S–M | f7cad13e5, 1e10ff502 | **Fixed**<br>修正 範例檔下載失敗時沒有任何提示，且開啟後被誤標為未儲存的問題。<br>Fixed example files failing to download without any message, and freshly opened examples being marked as having unsaved changes.<br>**Changed**<br>變更 開啟範例檔後會成為以範例名稱命名的新文件，不再覆蓋原本開啟的檔案。<br>Opening an example now starts a new document named after the example instead of keeping the previous file's name and location. | |
| 43-6 | 未儲存提醒：無檔名、主按鈕在左 | P2 | 74 | S | 550229122, 580174085 | **Fixed**<br>修正 未儲存提醒中選擇儲存後取消存檔，原本的操作會卡住的問題。<br>Fixed the pending action getting stuck when you chose Save in the unsaved-changes prompt and then cancelled saving.<br>**Changed**<br>變更 未儲存提醒會顯示檔案名稱，並將「儲存」按鈕移至右側。<br>The unsaved-changes prompt now names the document and places Save on the right with Don't Save on the left. | |
| 43-4 | 「打開」兼匯入、無快捷鍵 | P2 | 70 | S | 7cb13ab21 | **Added**<br>新增 「檔案」>「匯入」（⌘I），只把圖稿加入目前畫布，開啟場景前會先詢問是否儲存。<br>Added File > Import (Cmd/Ctrl+I) to add artwork to the current design; opening a scene over unsaved work now asks first. | |
| 43-9 | SVG 解析錯誤被 skip 旗標吃掉 | P2 | 68 | S | fd86ee34c | **Fixed**<br>修正 匯入損毀的 SVG 時，關閉匯入警告後完全沒有任何提示的問題。<br>Fixed importing a damaged SVG showing no message at all when the large-file import warning had been turned off. | |
| 43-7 | 匯出無說明／無選項／空畫布無回饋 | P2 | 66 | S–M | 66c8e4e7c | **Changed**<br>變更 匯出選單名稱更清楚，匯出 BVG 不再取代目前檔案，空白畫布不再匯出空白圖片。<br>Clarified the Export menu; exporting BVG no longer replaces the open file, and exporting an empty canvas as an image asks for objects first. | |
| 43-8 | SVG 分層、DXF 單位對話框難懂 | P2 | 62 | S–M | b63b5446f, f0b84be89, 632a84e08, 2688f875a, e7ecd1b60, 8057e2f2a | **Changed**<br>變更 匯入 DXF 改為選擇圖面單位並預覽匯入尺寸，SVG 分層選項附上說明。<br>Changed DXF import to pick a drawing unit with a size preview, and explained each SVG layering choice. | |
| 43-10 | 雲端入口無價值說明、流程粗糙 | P2 | 60 | S | 85696b941, 2c84fe50a | **Added**<br>新增 登入視窗中說明登入用途的一行文字，例如雲端儲存與 AI 點數。<br>Added a line to the sign-in dialog explaining what an account is for, such as cloud storage and AI credits.<br>**Fixed**<br>修正 儲存新檔到雲端時命名前就出現上傳進度，且失敗訊息難以理解的問題。<br>Fixed Save to Cloud showing the upload progress before the file was named, and unclear messages when saving failed. | |
| 43-11 | 檔名不能就地改、只有星號 | P3 | 48 | S |  |  | |
| 43-12 | 用字與字串品質 | P3 | 45 | S | 0326ad51d, 80cba5332, db4b75e9a, a5ea43c38 | **Fixed**<br>修正 中文介面中檔案相關用字不一致的問題，統一為「開啟」「儲存」與「…」。<br>Fixed inconsistent Chinese wording for file actions, now using one term each for open and save and a proper ellipsis.<br>**Fixed**<br>修正 儲存對話框標題誤寫為「匯出場景」，以及不支援的檔案格式訊息沒有說明可用格式的問題。<br>Fixed the Chinese save dialog being titled "Export Scene", and the unsupported file message not saying which file types work. | 未驗證：「儲存場景」是桌面版系統儲存對話框的標題，只在桌面版看得到；不支援檔案的訊息已在瀏覽器中以匯入、開啟與拖放確認。 |

### [44 路徑預覽與時間預估](44-path-preview-and-time-estimate.md)

| ID | 問題 | 嚴重度 | 信心 | 成本 | Commit | Changelog | 備註 |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 44-7 | 時間格式三種、兩個數值、NaN、寫死單位 | P2 | 84 | S | b830adc81, b480888ac | **Fixed**<br>修正 路徑預覽的時間單位未翻譯，以及載入中顯示 NaN 的問題。<br>Fixed path preview times using untranslated units and showing NaN while the preview was loading.<br>**Fixed**<br>修正 路徑預覽的切割時間與移動時間加總不等於總時間的問題。<br>Fixed Path Preview cut and travel times not adding up to the total time estimate. | |
| 44-1 | 沒有圖例、紅線蓋住雕刻 | P1 | 82 | S–M | e2876f8b0 | **Added**<br>新增 路徑預覽的路徑圖例，並以淡色顯示點陣雕刻內的移動路徑。<br>Added a path legend to Path Preview and drew travel inside raster engravings faint so it no longer hides the engraving. | |
| 44-3 | Esc／再點一次都出不去 | P2 | 80 | S | 部分：6fa04068c | **Fixed**<br>修正 路徑預覽無法用 Esc 或再按一次按鈕離開的問題。<br>Fixed Path Preview not closing with Esc or a second click on its button. | 設計師判斷不需更動：其餘的圖示改樣式不需要，已有三種具名的退出方式，文字按鈕會加寬左側工具列。 |
| 44-2 | 預估時間入口太深、與縮放互斥 | P1 | 78 | M | 64f4f9599, 599678212 | **Fixed**<br>修正 畫布右下角的預估時間無法用鍵盤操作的問題。<br>Fixed the canvas time estimate not being usable with the keyboard.<br>**Changed**<br>變更 計算時間按鈕會顯示計算進度與「約」的預估時間，編輯後自動清除舊結果。<br>The Estimate time button now shows progress and an approximate time, and clears the old result after any edit. | |
| 44-6 | 平移縮放無邊界 | P2 | 76 | S–M | 77688ddbf | **Fixed**<br>修正 路徑預覽平移或縮放後機器工作區域可能完全移出畫面的問題。<br>Fixed the machine bed in Path Preview being panned or zoomed completely out of view. | |
| 44-5 | 時間軸停在終點、無標示、控制過小 | P2 | 70 | S–M | 8e99efb46, 96f82ca4c | **Changed**<br>變更 路徑預覽時間顯示為已播放／總時間，並讓播放控制可用鍵盤操作。<br>The path preview now shows elapsed and total time, and its play controls can be used with the keyboard.<br>**Fixed**<br>修正 螢幕閱讀器無法讀出路徑預覽時間軸與播放速度數值的問題。<br>Fixed screen readers not announcing the Path Preview timeline position and playback speed. | |
| 44-4 | 「從這裡開始」層級過高、終點無反應 | P2 | 66 | S–M | 9ad84f6c0 | **Changed**<br>變更 路徑預覽的「從這裡開始」改為「傳送到機器…」，並說明將傳送的內容與無法使用的原因。<br>Changed Path Preview's Start Here to Send to Machine…, with a hint explaining what will be sent or why it is unavailable. | |
| 44-8 | 空畫布點入口無回饋 | P3 | 58 | S | 8951391d4 | **Fixed**<br>修正 網頁版找不到機器時，「工作預覽」按鈕停用卻沒有說明原因的問題。<br>Fixed the web Path Preview button giving no reason when it was unavailable because no machine was found. | |
| 44-9 | 「色彩反轉」用途不明 | P3 | 40 | S |  |  | |

### [45 進階編輯工具](45-advanced-edit-tools.md)

| ID | 問題 | 嚴重度 | 信心 | 成本 | Commit | Changelog | 備註 |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 45-1 | 偏移預覽不更新、確認套用舊結果 | P0 | 97 | S | 75d16c911, 08db75c54 | **Fixed**<br>修正 偏移對話框切換方向或邊角後預覽未更新，確認時套用舊結果的問題。<br>Fixed the Offset dialog preview not updating after changing direction or corner, so Confirm applied the old result. | |
| 45-7 | 物件面板英文小字標題、布林只有圖示 | P2 | 85 | S | 7f80202fa, 33a9a5097 | **Fixed**<br>修正 物件面板的區段標題未翻譯、只顯示英文的問題。<br>Fixed the object panel section headings showing in English regardless of the selected language.<br>**Fixed**<br>修正 物件工具列圖示無法以鍵盤得知名稱的問題。<br>Fixed object toolbar icons whose names could not be seen when reached with the keyboard. | |
| 45-4 | 陣列預設重疊、間隔語意 | P2 | 80 | S–M | ac907dc40, 4feac34a6 | **Added**<br>新增 陣列顯示整體尺寸與超出工作範圍提示，並在複本過多時先確認。<br>Added the array's total size with an out-of-work-area warning, and a confirmation before creating very large arrays.<br>**Changed**<br>變更 建立大量陣列前的確認視窗，預設焦點改為「取消」。<br>The question before creating a large array now has Cancel focused by default. | |
| 45-2 | 同功能多個名字、行列混用 | P1 | 78 | S | 部分：ac9474baf, 9f32184a5, d442d2cba | **Fixed**<br>修正 偏移、智慧排版與陣列欄列在不同位置名稱不一致的問題，例如統一為「輪廓偏移」。<br>Fixed Offset, Smart Nest and array rows and columns having different names in different places.<br>**Fixed**<br>修正 材質測試與曲面雕刻中行、列、欄用詞不一致的問題。<br>Fixed inconsistent row and column names in the material test and curve engraving tools, and renamed the array title and nesting Start button.<br>**Changed**<br>變更 智慧排版的離開按鈕改為「完成」。<br>Changed the button that leaves Smart Nest to Done. | 待產品負責人決定：其餘只剩「智慧排版」是否改名為「自動排版」，需產品負責人決定。 |
| 45-6 | 停用不說明原因 | P2 | 76 | S | 部分：f52473fd8, 2ab19b79e | **Fixed**<br>修正 旋轉軸設定在僅支援滾輪的機型上顯示無法使用欄位的問題。<br>Fixed Rotary Setup showing unusable fields on roller-only machines and not explaining why settings were disabled.<br>**Fixed**<br>修正 旋轉軸類型「Roller」、「Chuck」在文件設定與旋轉軸設定中未翻譯的問題，繁體中文顯示為「滾輪式」、「夾爪式」。<br>Fixed the rotary types Roller and Chuck always showing in English in Document Settings and Rotary Setup. | 需後端、韌體或其他團隊配合：其餘的「旋轉比例」說明需韌體確認其定義；停用的選單項目仍沒有說明原因。 |
| 45-5 | 智慧排版無參數 | P2 | 74 | M | 部分：61458db41 | **Added**<br>新增 智慧排版設定面板，可設定間距與是否允許旋轉。<br>Added a Smart Nest setup panel with spacing and an option to allow rotation. | |
| 45-3 | 工具入口分散 | P1 | 72 | M | c47dafefb | **Added**<br>新增 編輯選單的「陣列」與「智慧排版」，可依選取物件直接開啟。<br>Added Array and Smart Nest to the Edit menu, available whenever the selected objects support them. | |
| 45-8 | 精準對位前置條件與 Step 4 自動選機器 | P2 | 70 | S／L | f660ed20b, 4286b44c7, 00139aea2, f1f3909fd | **Fixed**<br>修正 列印並切割的步驟進度未翻譯的問題。<br>Fixed the Print and Cut step counter always showing in English.<br>**Changed**<br>變更 列印並切割在按下預覽並對位時才選擇機器，並在匯出 PDF 前以其為主要按鈕。<br>Changed Print and Cut to choose the machine only when you press Preview and Align, and to highlight Export PDF until the PDF is exported. | |
| 45-10 | 對話框版型與動詞不一致 | P2 | 68 | M | f0262e7a8 | **Changed**<br>變更 陣列與偏移對話框的主要按鈕改為「建立」。<br>Changed the main button of the Array and Offset dialogs to Create. | |
| 45-9 | 廣域雕刻入口與用語 | P2 | 64 | S–M | 1669a95d0, 08a92d9a4 | **Changed**<br>變更 廣域雕刻面板用詞更清楚，各選項說明改放在開關下方。<br>Changed the Passthrough panel wording and placed each option's explanation under its switch; the mobile tab appears only when Passthrough is on. | |
| 45-11 | English 文案與 key | P3 | 50 | S | 88e062c58 | **Fixed**<br>修正 偏移無法套用時提示訊息列出錯誤物件類型的問題。<br>Fixed the offset message listing the wrong object types, and a spelling mistake in a curve engraving error. | |

### [50 機器選擇與連線狀態](50-device-selection-and-connection-status.md)

| ID | 問題 | 嚴重度 | 信心 | 成本 | Commit | Changelog | 備註 |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 50-2 | 選擇器只露出 5 台且隱藏捲軸 | P1 | 93 | S | 部分：986ec2817 | **Fixed**<br>修正 選擇機器清單只顯示 5 台且隱藏捲軸的問題，清單現可隨視窗加高。<br>Fixed the machine picker showing only five machines with a hidden scrollbar; the list now grows with the window. | 設計師判斷不需更動：其餘的搜尋與數量不需要，可見的捲軸已解決看不到機器的問題。 |
| 50-1 | 頂列沒有連線／機器狀態 | P1 | 88 | S–M | 4e957521c, ec8b35058, 8056d1130 | **Added**<br>新增 頂列機器按鈕的連線狀態燈號與工作進度。<br>Added a status light and job progress to the machine button in the top bar, and a hint when the selected machine can no longer be found.<br>**Added**<br>新增 頂列機器按鈕的提示會顯示機型與 IP 位址或 USB。<br>Added the machine model and its IP address or USB to the tooltip of the top-bar machine button. | |
| 50-3 | 清單缺機型／IP／韌體 | P1 | 80 | S | cb7e90b4f | **Added**<br>新增 機器清單每列顯示機型、IP 位址或 USB 與韌體版本。<br>Added the model, IP address or USB connection, and firmware version to each machine in the machine list. | |
| 50-6 | #821 指向不存在的選單 | P2 | 85 | S | ffa86a698, d85d30d8d | **Fixed**<br>修正 #821 連線錯誤指向網頁版不存在選單的問題，訊息視窗改附「錯誤回報」按鈕。<br>Fixed error #821 pointing to a menu missing on the web; the message now has a Bug Report button. | |
| 50-4 | 狀態顏色語意與文案 | P2 | 72 | S | 938cd9943, ac9474baf, 2369a6c21 | **Fixed**<br>修正 部分機器狀態顯示英文或難懂名稱的問題，如「動作模式」改為「使用中（預覽／校正）」。<br>Fixed unclear or untranslated machine statuses, such as Maintain mode now reading In use (preview / calibration).<br>**Changed**<br>變更 機器狀態顏色：只有「就緒」顯示綠色，已完成或已中止的工作改為橘色。<br>Machine status colours now show green only when a machine is ready; completed or aborted jobs show in orange. | |
| 50-9 | 選擇器沒有「找不到機器」出口 | P2 | 75 | S–M | 7de266bdb, 41aecfe04 | **Added**<br>新增 機器清單下方的「找不到您的機器？」與「新增或設定機器」入口。<br>Added "Can't find your machine?" and Machine Setup links below the machine list. | |
| 50-5 | 連線成功無回饋、不能取消 | P2 | 70 | S | a947f3003, dab5e986d | **Added**<br>新增 選擇機器連線成功時顯示提示，連線過久時可取消並保留原本的機器。<br>Added a confirmation when a chosen machine connects, and a Cancel button when connecting takes longer than 3 seconds.<br>**Added**<br>新增 連線機器較久時，依網路或 USB 連線方式顯示檢查提示。<br>Added a network- or USB-specific hint when connecting to a machine takes longer than usual. | |
| 50-7 | 沒有關閉鈕、取消仍重連 | P3 | 55 | S | 690327a4a | **Changed**<br>變更 關閉機器清單時會結束目前操作，不再自動重新連線原本的機器。<br>Closing the machine list now ends the current action instead of reconnecting the previously selected machine. | |
| 50-8 | 選單與選擇器排序不一致 | P3 | 50 | S | 890727dc6, 6db7fe801 | **Fixed**<br>修正 機器選單中機器排序與機器選擇視窗不一致的問題。<br>Fixed the Machines menu sorting machines differently from the machine picker. | |
| 50-10 | 無法中斷連線、看不出誰佔用 | P3 | 45 | M |  |  | |

### [51 機器儀表板（Dashboard／儀表版）](51-machine-dashboard.md)

| ID | 問題 | 嚴重度 | 信心 | 成本 | Commit | Changelog | 備註 |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 51-4 | 刪除圖示不存在，檔案刪不掉 | P1 | 92 | S | 0fe758a5b, 70015fa86, 70d894c38 | **Fixed**<br>修正 儀表板中無法刪除機器上檔案的問題，選取檔案後會顯示刪除按鈕。<br>Fixed files on the machine not being deletable from the Dashboard; the delete button shows again on the selected file.<br>**Fixed**<br>修正 機器儀表板的上傳與下載按鈕沒有文字提示，且刪除檔案前未告知無法復原的問題。<br>Fixed the dashboard's upload and download buttons having no tooltip, and the delete-file confirmation not saying the deletion cannot be undone.<br>**Changed**<br>變更 機器檔案的刪除按鈕移至檔案工具列，確認視窗會顯示完整路徑。<br>Changed machine file deletion to a Delete button in the File toolbar, with a confirmation that shows the file's full path. | |
| 51-7 | 「儀表版」錯字與狀態文案錯置 | P2 | 85 | S | 0326ad51d, ac9474baf, c91b9d035, 3cb9591c1, 0eeeb5bf0 | **Fixed**<br>修正 選單「儀表板」錯字，以及英文介面將機器被佔用顯示為 Maintaining 的問題。<br>Fixed a typo in the Chinese Dashboard menu name and the English occupied status reading Maintaining.<br>**Fixed**<br>修正 機器儀表板在恢復工作時顯示「啟動中」，且開始按鈕與其他地方名稱不一致的問題。<br>Fixed the dashboard showing Starting while a job resumes, and its start button using a different name than the rest of the app.<br>**Fixed**<br>修正 機器在「準備中」狀態時，儀表板標題顯示為「已完成」的問題。<br>Fixed the Dashboard title reading Completed while the machine is preparing. | 需後端、韌體或其他團隊配合：狀態 68 時機器實際在做什麼尚未與韌體確認，「準備中」只和選擇機器清單的用詞一致。 |
| 51-1 | 停止無確認 | P1 | 80 | S | 4bee4a6e2 | **Changed**<br>變更 停止已暫停的工作前會先確認，執行中的工作仍可一鍵停止。<br>Stopping a job that is already paused now asks for confirmation first; a running job still stops with one click. | |
| 51-3 | 遮罩擋住編輯器、關掉看不到進度 | P1 | 82 | M | ca91408c9 | **Fixed**<br>修正 儀表板開啟時按 F2 沒有任何提示、按 F1 會在背後開始預覽外框的問題。<br>Fixed F2 giving no feedback and F1 starting framing behind the Dashboard while it was open. | |
| 51-12 | 頂列沒有儀表板入口 | P1 | 78 | S–M | 348795e90 | **Added**<br>新增 點選頂列機器按鈕可開啟機器選單，快速進入儀表板與機器資訊。<br>Added a machine menu on the top-bar machine button with quick access to Dashboard and Machine Info. | |
| 51-2 | 沒有總覽 | P1 | 75 | M |  |  | 待產品負責人決定：含紀錄與重做上一份工作的總覽與 Work Manager PRD 重疊，由其負責人決定。 |
| 51-6 | 相機分頁無狀態、背景串流 | P2 | 80 | S–M | 17a7a9818, 4822024a4 | **Fixed**<br>修正 切換離開儀表板相機分頁後，相機仍持續在背景串流的問題。<br>Fixed the dashboard camera continuing to stream in the background after switching away from the camera tab.<br>**Added**<br>新增 機器面板相機分頁的連線中、無法取得畫面與重試狀態。<br>Added connecting, failure and Retry states to the machine dashboard's Camera tab. | |
| 51-5 | 檔案分頁操作靠猜 | P2 | 78 | M | 6cd2c2d3c, f2b910abb | **Fixed**<br>修正 在儀表板拖入非工作檔或下載檔案失敗時沒有任何提示的問題。<br>Fixed the dashboard giving no message when a dropped file is not a task file or a file download from the machine fails.<br>**Added**<br>新增 機器檔案列表下方顯示所選項目的完整名稱，並提供開啟或預覽按鈕。<br>Added a row under the machine file grid that shows the selected item's full name with an Open or Preview button. | |
| 51-11 | 完成／出錯無通知 | P2 | 65 | M |  |  | 設計師判斷不需更動：開啟「通知」後，完成、中止與出錯暫停時已會發出系統通知，App 內提示會重複。 |
| 51-9 | 進度與錯誤呈現 | P2 | 60 | M | d28dbfcd5 | **Changed**<br>變更 機器回報未知錯誤時，改為說明錯誤並提示聯絡 FLUX 客服提供錯誤代碼。<br>Unknown machine errors now explain that the error is unknown and ask you to contact FLUX Support with the code. | |
| 51-8 | 從檔案開始跳過檢查 | P2 | 55 | S–M | 7c7843959, 3517e67ff | **Fixed**<br>修正 從機器檔案開始工作時，可能啟動到非預覽中檔案的問題。<br>Fixed Start Job in the Dashboard sometimes starting a different file from the machine file being previewed. | |
| 51-10 | 尺寸固定、無障礙 | P3 | 50 | S–M | 964202f12 | **Fixed**<br>修正 機器檔案列表與路徑列無法以鍵盤操作的問題。<br>Fixed the machine file grid and its folder path not being usable with the keyboard. | |
| 51-13 | 沒有工作紀錄 | P3 | 50 | M–L | e9579585f, 221ecd731, 8957e88a5, d072edec5, 24fdad9c4, 2fc489399, e8f6c35ae | **Added**<br>新增 工作紀錄：可在「檔案 > 工作管理員…」、儀表板或「開始工作」旁的選單查看送出過的工作與結果，並重送上一個工作，不必重新開啟設計檔。<br>Added job history: see past jobs and their results from File > Work Manager…, the Dashboard or the menu next to Go, and resend the last job without reopening the design.<br>**Added**<br>新增 偏好設定的「保留的已結束工作數」（預設 30，設為 0 即關閉工作紀錄）。<br>Added "Finished jobs to keep" to Preferences (default 30; 0 turns job history off).<br>**Fixed**<br>修正 用鍵盤開啟「開始工作」旁的選單後，方向鍵無法在項目間移動的問題。<br>Fixed the arrow keys not moving through the menu next to Go after opening it from the keyboard. | PRD：`docs/prd/job-history-and-resend.md`（rollout 1a、1b 已實作）。紀錄存在這台電腦或這個瀏覽器（IndexedDB）。重送的工作會計入維護用量。未做：佇列；由 App 保存、逐一手動放行的佇列不需韌體，只有存在機器上的佇列需韌體支援。未驗證：真機上的實際送出與結果追蹤。 |

### [52 機器選單與維護](52-machine-menu-and-maintenance.md)

| ID | 問題 | 嚴重度 | 信心 | 成本 | Commit | Changelog | 備註 |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 52-3 | 手動刷主板與一般更新並列無警示 | P1 | 70 | S–M | 0f15fd540 | **Changed**<br>變更 手動更新電路板韌體前會顯示目標機器與警示，且只接受 .bin 檔案。<br>Changed manual board firmware updates to name the target machine, show a warning, and accept only .bin files. | |
| 52-1 | 選單結構過深、常用與危險混雜 | P1 | 78 | M | c76321960, 6db7fe801 | **Changed**<br>變更 機器選單：常用項目在前，日誌與手動更新電路板移至「進階」，並標示目前選取的機器。<br>Changed the Machines menu: common items come first, logs and manual board updates moved to Advanced, and the selected machine is marked. | |
| 52-2 | 新手必做事項無可追蹤清單；四連彈窗 | P1 | 72 | M | 29f2e254e, 9a0ee7923, 0563adf5e, ff10763ab, 2b12bb3d2, 3550defe6, 11e7077de, dfaec8127 | **Fixed**<br>修正 首次使用時的相機校正提示中，選單路徑少了「校正」一層的問題。<br>Fixed the first-run camera calibration prompt giving a menu path that skipped the Calibration submenu.<br>**Added**<br>新增 「機器入門清單」：可從機器選單與「說明」開啟，依機器列出校正相機、對焦並試雕、查看維護檢查表，可標為已完成或略過，進度保存在這台裝置。<br>Added a Machine checklist for each machine, from the machine menu and Help: calibrate the camera, focus and make a test engraving, review the maintenance checklist. Mark steps done or skip them; progress stays on this device.<br>**Changed**<br>變更 第一次進入編輯器時只保留錯誤回報詢問，不再自動跳出教學、相機校正、手勢與 FLUX 101 提示；Promark 設定頁可直接「開始創作」或選擇「校正相機」。<br>Entering the editor no longer pops up the tutorial, camera calibration, gesture or FLUX 101 prompts; a first visit asks only the existing error-reporting question. The Promark settings page offers Start Creating! and Calibrate Camera side by side.<br>**Fixed**<br>修正 在編輯器上開啟的對話框中，空白鍵無法按下按鈕或切換開關的問題。<br>Fixed Space not pressing buttons or toggling switches in dialogs opened over the editor. | PRD：`docs/prd/machine-newcomer-checklist.md`（rollout 1–2 與指南銜接已實作）。行為改變：首次進入編輯器不再自動提供教學、相機校正、手勢教學與 FLUX 101，改由清單引導。未驗證：完成一次真實的相機校正、同名機器、兩個分頁同步、Promark（僅桌面版）。 |
| 52-5 | 維護檢查表空狀態與本機儲存 | P2 | 74 | S–L | 部分：b56ff98c8, feed89c43, eb84d6ab2, 2d46ddd73 | **Added**<br>新增 維護檢查表說明維護紀錄只儲存在本機。<br>Added a note in the maintenance checklist saying where its records are saved.<br>**Changed**<br>變更 維護檢查表在尚未有任何紀錄時，改為說明如何開始追蹤，不再顯示 0 分的健康度。<br>The maintenance checklist now explains how to start tracking when nothing has been recorded yet, instead of showing a zero health score. | 待產品負責人決定：其餘的新機器起算日設定、帳號同步，以及扳手上「尚未設定」的提示點，需產品負責人決定。首次使用的說明寬 280 px：繁體中文、簡體中文、日文、韓文與英文在選擇機器旁排成兩行，引號內的名稱不會被拆開；德文在 1280 px 寬時排成三行，700 px 寬時掉到選擇機器下方。 |
| 52-4 | 日誌 9 個英文子項 | P2 | 75 | M | 5e458e4f3, 2e9bb2e4a | **Fixed**<br>修正 下載機器日誌時進度視窗顯示未翻譯英文的問題。<br>Fixed the progress window showing untranslated English while downloading a machine log.<br>**Changed**<br>變更 機器日誌選單的英文名稱為「Export Machine Logs」。<br>Changed the machine log submenu name to Export Machine Logs. | |
| 52-7 | 網路檢測命名與 IP 帶入 | P3 | 68 | S | ae15ba330 | **Changed**<br>變更 網路檢測統一名稱，並自動帶入目前選取機器的 IP。<br>Changed Network Test to use one name everywhere and prefill the selected machine's IP. | |
| 52-6 | 機器資訊型號代碼、不能複製 | P3 | 62 | S | 646f0e950 | **Added**<br>新增 機器資訊顯示產品名稱，並可一鍵複製機器資訊。<br>Added the product name and a Copy Info button to Machine Info. | |
| 52-8 | 命名零碎不一致 | P3 | 58 | S | 0326ad51d, e17b5dcea | **Fixed**<br>修正 選單「校正相機（開蓋模式）」名稱用字錯誤與全形半形括號混用的問題。<br>Fixed the wrong word and mixed brackets in the Chinese name of Calibrate Camera (Open Bottom).<br>**Fixed**<br>修正 行動版校正項目標示為未翻譯英文「PC Only」的問題。<br>Fixed the untranslated PC Only mark on calibration items in the mobile menu, and renamed Machine Setup to Add or Set Up a Machine. | |
| 52-9 | 沒有搜尋／指令面板 | P3 | 55 | M | 3127f3f4f, 58699aaf0, 335836dc5, 92ba237c8, a9d2ded4a | **Added**<br>新增 「在 Beam Studio 中搜尋」：從選單或快捷鍵（網頁版 ⌘/ 或 Ctrl+/，桌面版 ⌘K 或 Ctrl+K）搜尋指令、機器功能、偏好設定與說明文章，並顯示所在選單位置。<br>Added Find in Beam Studio: search commands, machine actions, preferences and help articles from the menu or a shortcut (⌘/ or Ctrl+/ on web, ⌘K or Ctrl+K in the desktop app), with each result's menu location. | PRD：`docs/prd/command-palette.md`。網頁版的 ⌘K 維持開啟偏好設定。未驗證：各作業系統與鍵盤配置下的快捷鍵、輸入法、螢幕報讀、桌面版原生選單。 |
| 52-10 | 改名／密碼／網路無入口 | P3 | 40 | M |  |  | |

### [53 開始工作流程](53-job-start-flow.md)

| ID | 問題 | 嚴重度 | 信心 | 成本 | Commit | Changelog | 備註 |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 53-1 | 一鍵中止別人的工作 | P1 | 76 | S–M | 部分：a6f8b4acb, 0eeeb5bf0, ce092e03a | **Changed**<br>變更 機器使用中的詢問依情況分為三種（結束相機預覽、中斷其他連線、停止進行中的工作），按鈕直接寫出動作，預設選「取消」。<br>The machine-in-use prompt is now three separate questions (end the camera preview, disconnect another connection, stop a job in progress), each with a button that names the action and Cancel as the default. | 待產品負責人決定：是否仍提供停止別人進行中的工作（Work Manager PRD 的 D7）。`docs/prd/work-manager.md` 把 D7 列在已決定的事項，`docs/prd/job-history-and-resend.md` 則記錄產品負責人尚未確認。停止按鈕沒有紅色的危險樣式，因為共用的提示視窗只有一般與主要兩種按鈕；背景工作讓出機器時的提示仍是「是／否」。另有兩個原本就有的小問題沒有處理：沒有預設按鈕的提示視窗，焦點停在視窗本身，按 Enter 不會關閉；取消詢問後焦點回到整個頁面，而不是「開始工作」按鈕。 |
| 53-4 | 高功率打字確認與錯字 | P2 | 72 | S | 0326ad51d, 04a8c4d8f, 86bf45929 | **Fixed**<br>修正 「功率過高」警告中的錯字與英文文法錯誤。<br>Fixed a typo and grammar errors in the Power Too High warning.<br>**Changed**<br>變更 高功率確認視窗現在會列出功率超過 70% 的圖層與功率。<br>The high-power confirmation now lists each layer above 70% power with its power value. | |
| 53-3 | 「開始工作」名實不符 | P2 | 66 | S | 7eff48c57 | **Changed**<br>變更 上方工具列的執行按鈕名稱為「準備工作檔」，與實際啟動雷射的「開始工作」區分。<br>Changed the top bar's play button name to Prepare Job File, so it is not confused with the Dashboard's Start Job. | 2026-12-11：產品負責人決定繁體中文與其他語言改回原本的「開始工作」，英文維持 Go（91-1）；上面的更新說明以 91-1 為準。 |
| 53-5 | 停用／無反應沒有解釋 | P2 | 66 | S | d805d780f, a0ac056d5, dbeffa7ca | **Fixed**<br>修正 「準備工作檔」按鈕停用時沒有說明原因、按 F2 仍會觸發的問題。<br>Fixed the unavailable Prepare Job File button giving no reason, and F2 still reacting while it was unavailable. | |
| 53-8 | 連線失敗仍開儀表板 | P2 | 55 | S | 0f74142a9 | **Fixed**<br>修正 連線機器失敗後仍會開啟儀表板的問題。<br>Fixed the Dashboard opening after Start failed to connect to the machine. | |
| 53-2 | 警告逐一彈出、阻擋排最後 | P2 | 68 | M–L | 部分：d01c758f8 | **Changed**<br>變更 開始工作時會先檢查無法執行的問題，再顯示其他提醒。<br>Starting a job now reports problems that block it before showing any other warning. | |
| 53-9 | 錯誤指引不可執行 | P3 | 62 | S | 部分：938cd9943, 2381343dc, a7cf58dcf | **Fixed**<br>修正 #814 等韌體更新訊息一律寫 Beambox 且選單路徑為英文的問題。<br>Fixed Chinese firmware-update messages such as #814 naming Beambox for every machine and showing the menu path in English.<br>**Changed**<br>變更 工作範圍不相容的錯誤訊息改寫，並可直接開啟文件設定。<br>The work area mismatch error now explains the problem and can open Document Settings directly. | 複查後不建議處理：#830 已在 62-6 改寫，錯誤細節只在有內容時另起一行，不需再收進可展開的技術細節；#804 已可直接開啟文件設定，在那裡縮小工作範圍時會先列出受影響的物件（25-1），一鍵切換反而會略過這個提醒。 |
| 53-6 | 「正在上傳 fcode」 | P3 | 60 | S | 部分：ac9474baf, 2e5534909, 70d19bcaa, 8e40aca66 | **Fixed**<br>修正 計算工作時進度顯示「正在上傳 fcode」的問題，改為「即將完成…」。<br>Fixed the progress message saying Uploading FCode before anything is uploaded; it now says Almost done.<br>**Fixed**<br>修正 計算失敗的錯誤訊息中，後端說明文字顯示不完整的問題。<br>Fixed calculation and Dashboard error messages hiding parts of the backend's explanation.<br>**Changed**<br>變更 工作計算失敗時的錯誤訊息，先說明無法計算並建議處理方式，再列出技術細節。<br>Changed the job calculation error to say the job couldn't be calculated and what to try, followed by the technical detail. | 未做：沒有可展開的技術細節區塊，後端原文以第二行顯示；也沒有另加「回報問題」按鈕。 |
| 53-7 | toast 蓋住檔名 | P3 | 58 | S |  |  | 設計師判斷不需更動：只有網頁版會重疊約 3 秒，移動共用訊息位置會影響全 App 約 32 處提示。 |
| 53-10 | 送出前看不到時間 | P3 | 55 | M–L |  |  | 設計師判斷不需更動：送出前已可手動預估時間，44-2 會讓它常駐顯示，背景自動估算需完整轉檔。 |
| 53-11 | 外框預覽未串入流程 | P3 | 50 | M |  |  | 設計師判斷不需更動：編輯器按 F1 即可外框預覽，在儀表板外框預覽於非 Promark 機型未經硬體驗證。 |
| 53-12 | 沒有排隊 | P3 | 45 | L | 部分：7821dd178, 2a3ea8756, 64a987a71 | 見 81-8(a)。 | 待產品負責人決定：短期建議的「完成後通知我」已由 81-8(a) 完成；其餘的佇列同 81-5。 |

### [54 畫布上的相機預覽](54-camera-preview.md)

| ID | 問題 | 嚴重度 | 信心 | 成本 | Commit | Changelog | 備註 |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 54-2 | 工作中點預覽 → 問是否終止任務 | P1 | 72 | S | d632a5b66, b6a74018d | **Fixed**<br>修正 機器工作中點相機預覽時，會詢問是否終止工作的問題。<br>Fixed Camera Preview offering to abort the job when the machine was running or paused; it now shows a notice with Open Dashboard. | |
| 54-3 | 模式以硬體命名、純圖示 | P2 | 68 | S–M | 73e92e5fb | **Changed**<br>變更 相機預覽工具列按鈕改以用途命名，並可用鍵盤操作。<br>Changed the camera preview toolbar buttons to be named for what they do and made them usable with the keyboard. | |
| 54-1 | 點一下機器就動，無事前說明 | P2 | 62 | S | 5ae7788bd | **Added**<br>新增 每台機器首次啟動相機預覽前，提示雷射頭將會移動。<br>Added a one-time notice before the first Camera Preview on a machine, saying the laser head will move. | |
| 54-5 | 失敗訊息與門蓋流程 | P2 | 64 | S–M | 76a102646 | **Changed**<br>變更 相機預覽錯誤訊息將原始錯誤收進技術細節，門蓋開啟時提示關門後再拍照。<br>Changed camera preview errors to tuck the raw error under Technical details and to say to close the door and select the camera button again. | |
| 54-4 | 進度只有 toast、停止藏在 tooltip | P2 | 66 | M | 996007612 | **Added**<br>新增 多張區域拍攝時顯示張數進度與「拍完這張後停止」按鈕。<br>Added a photo count and a Stop after this photo button while a multi-photo camera preview is being captured. | |
| 54-7 | 預覽照片沒有拍攝時間 | P3 | 58 | S–M | 776c2f8d0 | **Added**<br>新增 畫布右下角顯示相機預覽照片的拍攝時間。<br>Added the time a camera preview photo was taken to the canvas controls at the bottom right. | |
| 54-6 | 清除無復原、結束文案術語 | P3 | 52 | S |  |  | 設計師判斷不需更動：「清除預覽」只清相機照片不動圖稿，結束訊息為各機型共用，改寫會對多數機型不正確。 |
| 54-9 | 沒有快捷鍵與頂列入口 | P3 | 50 | S |  |  | 設計師判斷不需更動：快捷鍵一按就可能讓 beamo II 的雷射頭移動，頂列重複入口也不需要。 |
| 54-8 | 自動全範圍拍照缺說明 | P3 | 45 | S | 部分：b0edd0dd5, e0edb98bd, 3fd1dcd8b | **Added**<br>新增 設定 > 相機「自動全範圍拍照」開關的說明，標明會自動拍照的機型與時機，以及 beamo II 拍攝時雷射頭會移動。<br>Added a description to the Auto Full-Area Preview switch in Settings > Camera, saying which machines take the photo, when, and that the laser head moves on beamo II. | 未做：說明沒有列出較細的條件（文件的工作範圍須是該機型、在一般編輯模式、未開啟工作原點、Beam Studio 在前景、沒有開啟對話框或手動預覽，部分機型需先完成廣角相機校正）；頂列也沒有「自動預覽中」的狀態。`docs/prd/auto-full-area-preview.md` 寫預設開啟，程式實際預設關閉。 |

### [60 偏好設定（Preferences / Settings）](60-preferences.md)

| ID | 問題 | 嚴重度 | 信心 | 成本 | Commit | Changelog | 備註 |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 60-1 | 重置按鈕後果不明、原生 confirm、中英不一致 | P1 | 85 | S | 部分：04a8c4d8f, ffa86a698, f367459cb, ac9474baf | **Changed**<br>變更 「重設 Beam Studio」改用 App 內對話框確認，說明會清除與保留的資料，預設選「取消」。<br>Reset Beam Studio now asks in an in-app dialog that lists what is cleared and kept, with Cancel as the default. | 設計師判斷不需更動：其餘的分類恢復預設會讓一個按鈕涵蓋多種不同設定，且無證據顯示使用者需要。 |
| 60-2 | 設定名稱是術語、沒有說明 | P1 | 74 | M | ac9474baf, 40bbd7f30, cd2ca4b99, e0edb98bd, 3fd1dcd8b | **Changed**<br>變更 偏好設定中數個項目改為說明用途的名稱，如「漸層雕刻加速」「限制切割速度上限」。<br>Changed several Preferences item names to say what they do, such as Faster Gradient Engraving and Limit Cutting Speed.<br>**Changed**<br>變更 偏好設定中四個設定加上說明文字，點陣圖品質與文字轉換選項改為易懂名稱。<br>Changed four Preferences settings to show a short description, and renamed the bitmap quality and text converter options to say what they do. | 偏好設定中有說明文字的四個開關（自動全範圍拍照、分享 Beam Studio 分析、曲線錨點最佳化、限制切割速度上限），在手機上改為留在標籤那一行的行尾，不再掉到說明下方（e0edb98bd）；說明按鈕也對齊標籤那一行，不再低 9 px（3fd1dcd8b）。兩者與 54-8、60-10 同一修正。 |
| 60-4 | 數值靜默夾限 | P2 | 78 | S–M | 74db09d9c | **Added**<br>新增 偏好設定數值欄位下方顯示允許範圍，並說明超出範圍時調整後的數值。<br>Added the allowed range under number fields in Preferences, and a note saying what an out-of-range value was set to. | |
| 60-3 | 兩種說明圖示行為不一 | P2 | 70 | S | f0eb22880, f6227e8c4 | **Changed**<br>變更 偏好設定的說明圖示統一為可用鍵盤開啟的說明視窗，說明中心連結改在視窗內。<br>Changed Preferences help icons to one keyboard-accessible help button that opens in place, with the Help Center link inside it. | |
| 60-6 | 分類名稱與標題不一致 | P2 | 62 | S | ac9474baf, a070d526f | **Changed**<br>變更 偏好設定分類改名為「雕刻」「切割與路徑」「機型與模組」。<br>Changed the Preferences categories to Engraving, Cutting & Paths, and Machines & Modules.<br>**Changed**<br>變更 偏好設定視窗標題與選單一致，機器與模組頁會先顯示目前文件的機型。<br>Changed the Preferences dialog title to match its menu item, and Machines & Modules now opens on the current document's model. | |
| 60-5 | IP 清單無標示、錯誤清空輸入 | P2 | 72 | M | e1416499c, f6fd4c1fe | **Fixed**<br>修正 偏好設定中新增與移除 IP 位址的按鈕沒有文字提示的問題。<br>Fixed the add and remove IP address buttons in Preferences having no tooltip or accessible name.<br>**Fixed**<br>修正 輸入錯誤的機器 IP 時跳出視窗並清空輸入內容的問題。<br>Fixed an invalid machine IP address in Preferences being wiped with a popup; it now stays in place with an inline error. | |
| 60-7 | 無搜尋、訊息不帶深連結 | P2 | 66 | M | 51ec3a090 | **Added**<br>新增 匯出時的切割限速警告加入「開啟偏好設定」按鈕，可直接前往設定。<br>Added an Open Preferences button to the cutting speed limit warning shown when exporting, which stops that export and opens the setting. | |
| 60-10 | 隱私設定說明不足 | P2 | 60 | S | 部分：fa7b4e857, d4af18398, dc44b3794, e0edb98bd | **Added**<br>新增 偏好設定隱私權分類中的隱私權政策連結。<br>Added a Privacy Policy link to the Privacy section of Preferences.<br>**Added**<br>新增 隱私權設定中兩個選項的說明，寫明會傳送哪些資料給 FLUX 與傳送時機。<br>Added descriptions to the two Privacy settings saying what is sent to FLUX and when. | 待產品負責人決定：「分享 Beam Studio 分析」實際控制的是 Sentry 錯誤回報與機器資訊（網頁版另含效能追蹤），不是使用分析，名稱沒有改。另外，桌面版的主程序每次啟動都會初始化 Sentry，不受這個開關控制（`apps/app/src/node/electron-main.ts` 第 43 行）。 |
| 60-8 | 作用範圍未標示 | P2 | 58 | S／L | f24d1a5fb | **Added**<br>新增 機器與模組設定的適用範圍說明，標示新文件預設值與偏移量的儲存位置。<br>Added notes in Machines & Modules saying which settings are new-document defaults and where module offsets are saved. | |
| 60-9 | 未套用變更靜默丟棄 | P3 | 55 | S | 06bc5f572 | **Changed**<br>變更 以 X 或 Esc 關閉偏好設定時，若有未套用的變更會先詢問是否放棄。<br>Changed Preferences to ask before discarding unapplied changes when closed with X or Esc, and to stay open if saving fails. | |
| 60-12 | 語言排序與名稱 | P3 | 50 | S | d5a1d0d80 | **Changed**<br>變更 偏好設定的語言選單改依各語言原文名稱排序。<br>Changed the Preferences language list to sort languages alphabetically by their native names. | |
| 60-11 | 無障礙名稱 | P3 | 45 | S | 部分：cd2ca4b99, e1416499c | **Fixed**<br>修正 偏好設定的開關與 IP 清單的新增、移除按鈕沒有無障礙名稱，螢幕報讀無法說明用途的問題。<br>Fixed switches and the add and remove IP buttons in Preferences having no accessible name for screen readers. | 未做：偏好設定側欄的項目沒有標示目前選取的語意（`SettingsSidebar.tsx`），自動儲存路徑的警告只放在圖示的 title（`SettingFormItem.tsx`）。 |

### [61 用詞與文案稽核（zh-TW／en）](61-terminology-and-copy-audit.md)

| ID | 問題 | 嚴重度 | 信心 | 成本 | Commit | Changelog | 備註 |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 61-1 | zh-TW 錯字、錯用字（17 條） | P2 | 95 | S | 0326ad51d | **Fixed**<br>修正 繁體中文介面多處錯字、錯用字與語句不通順的問題。<br>Fixed typos, wrong characters and garbled sentences in the Traditional Chinese interface. | |
| 61-2 | en 文法與拼寫（15 條） | P2 | 92 | S | 04a8c4d8f | **Fixed**<br>修正 英文介面多處文法與拼寫錯誤的問題。<br>Fixed grammar and spelling errors in the English interface. | |
| 61-3 | 中英文語意不一致（9 條） | P1 | 88 | S | ffa86a698, d85d30d8d, 40bbd7f30 | **Fixed**<br>修正 部分訊息與選單項目的中英文意思不一致的問題。<br>Fixed several messages and menu items that said different things in English and Chinese. | |
| 61-7 | 未翻譯殘留 | P2 | 80 | S | 938cd9943 | **Fixed**<br>修正 繁體中文介面仍有未翻譯英文的問題，例如機器狀態與韌體訊息。<br>Fixed untranslated English left in the Traditional Chinese interface, such as machine statuses and firmware messages. | |
| 61-10 | 按鈕文字收斂、關閉自動空格 | P2 | 70 | S／M | 2cdf43cb3, 27af36ae6 | **Fixed**<br>修正 兩個字的中文按鈕文字中間多出空格的問題。<br>Fixed two-character Chinese and Japanese button labels being shown with a space in the middle.<br>**Changed**<br>變更 輸入對話框、影像描圖與機器設定的按鈕文字，更清楚說明動作。<br>Changed several button labels, such as Trace Image in Image Trace and OK in text prompts, to say what they do. | |
| 61-4 | zh-TW 用詞表與少數派修正 | P1 | 72 | M | 80cba5332, 3f72d75df | **Changed**<br>變更 繁體中文介面統一用詞，同一概念只使用一種說法，例如「機器」「工作」「連線」。<br>The Traditional Chinese interface now uses one term per concept, such as machine, job and connection. | |
| 61-5 | en 用詞表與少數派修正 | P2 | 68 | M | b8b6d58b0, a7180ec1c | **Changed**<br>變更 英文介面統一用詞，例如一律使用 machine、job、work area、Sign In。<br>The English interface now uses one term per concept, such as machine, job, work area and Sign In. | |
| 61-8 | 直譯腔與非台灣用語 | P2 | 66 | M | 2381343dc, 3f72d75df | **Fixed**<br>修正 繁體中文介面出現直譯語句與非台灣用語的問題。<br>Fixed literal translations and non-Taiwan wording in the Traditional Chinese interface. | |
| 61-6 | 稱謂統一 | P3 | 55 | S | 173b8d1ea | **Fixed**<br>修正 繁體中文介面「您」與「你」混用的問題。<br>Fixed the Traditional Chinese interface mixing formal and informal forms of you. | |
| 61-9 | 標點與空格 | P3 | 45 | S–M | db4b75e9a, 3f72d75df | **Fixed**<br>修正 繁體中文介面標點符號與中英文間空格不一致的問題。<br>Fixed inconsistent punctuation and spacing in the Traditional Chinese interface. | |

### [62 訊息、錯誤提示與等待回饋](62-alerts-errors-and-feedback.md)

| ID | 問題 | 嚴重度 | 信心 | 成本 | Commit | Changelog | 備註 |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 62-7 | #821 中英不同義、指向不存在的選單 | P1 | 92 | S | ffa86a698, d85d30d8d | **Fixed**<br>修正 #821 錯誤訊息中英文意思不同，且要使用者到網頁版沒有的選單回報的問題。<br>Fixed error #821 saying different things in English and Chinese and pointing to a menu the web version lacks. | |
| 62-2 | Esc 關閉不觸發回呼 | P1 | 85 | S | da5551de2, 9f05d000e | **Fixed**<br>修正 按 Esc 關閉提示視窗後，等待回應的流程卡住的問題。<br>Fixed flows getting stuck when an alert was closed with Esc. | |
| 62-9 | 假的「取消」鈕（含韌體更新） | P1 | 80 | S | f6894bd9c, 2e96a197f, aaa9a1f6b, 08a9a7349, 9cfec7ed0 | **Fixed**<br>修正 進度視窗的「取消」無法真正取消的問題，韌體更新時改提示勿關閉機器電源。<br>Fixed progress dialogs showing a Cancel button that did not cancel; firmware updates now warn not to turn off the machine.<br>**Fixed**<br>修正 按 Esc 會讓無法取消的進度視窗消失、韌體更新可重複送出的問題。<br>Fixed Esc hiding progress bars that cannot be cancelled, and a second firmware update starting while one was still running. | |
| 62-6 | 20 則錯誤訊息改寫 | P1 | 76 | M | 部分：718a66e54, e24280865, c0d777431 | **Changed**<br>變更 機器忙碌與網路連線品質不佳的提示，改為說明原因與處理方式。<br>Changed the machine-busy and weak-network messages to explain what is happening and what to do.<br>**Changed**<br>變更 改寫無法開始工作、機器一般錯誤與背景服務連線錯誤訊息，說明原因與處理方式。<br>Changed the job start failure, generic machine error and background service messages to explain what failed and what to do.<br>**Changed**<br>變更 改寫找不到機器、連線逾時、密碼驗證、相機連線、冷卻水與歸零等錯誤訊息，說明原因與處理方式。<br>Changed the machine-not-found, connection timeout, password, camera connection, coolant and homing error messages to explain what happened and what to do. | 需後端、韌體或其他團隊配合：#912 與 #822 需韌體確認其意義，沒有改寫；#900、#902、#910、#920 只寫程式能確定的部分，需韌體確認。瀏覽器驗證看過 #801 與 #805，#811（密碼錯誤）沒有實際觸發。 |
| 62-3 | 錯誤／警告／資訊無視覺區別 | P2 | 75 | S | 9409675e7, a8ffa54ac | **Fixed**<br>修正 警告視窗無法顯示自訂標題的問題。<br>Fixed warning dialogs ignoring their own title and always showing Warning.<br>**Changed**<br>變更 錯誤、警告與訊息對話框會自動顯示對應的紅、橘、藍色圖示。<br>Error, warning and notice alerts now show a red, orange or blue icon so their severity is visible at a glance. | |
| 62-8 | 無進度等待無出口 | P1 | 72 | S／M | 部分：941486059, 99af080cd, df2618d99, 827100d6e, 3e55dbc7e | **Added**<br>新增 等待超過 10 秒時，進度視窗會提示處理時間比平常久。<br>Added a note in progress dialogs when a wait runs past 10 seconds, so it no longer looks frozen.<br>**Added**<br>新增 無法取消的等待視窗可在 30 秒後或按 Esc 時選擇「隱藏進度」。<br>Added a Hide Progress option to waits that cannot be cancelled, offered after 30 seconds or when Esc is pressed.<br>**Fixed**<br>修正 停止機器上的工作後，若機器遲遲未回到待命狀態，等待不會結束的問題；30 秒後會提示確認機器狀態。<br>Fixed the wait after stopping a machine's job never ending when the machine does not return to idle; after 30 seconds it now asks you to check the machine.<br>**Added**<br>新增 登入、雲端檔案、儲存等等待視窗的說明文字，不再只有轉圈。<br>Added a line of text to waits that showed only a spinner, such as sign-in, cloud files and saving. | 未做：魚眼相機預覽仍有三處等待沒有自己的說明文字，其中兩處顯示寫死的英文「Fetching leveling data...」；沒有加入真正的取消。停止工作後等待 30 秒是沿用原本的數字，不是實測值。瀏覽器驗證只看到儲存與開始工作的等待文字，雲端、FLUX 帳號、Noun Project、校正與曲面雕刻的等待沒有實際看過。 |
| 62-1 | 首次啟動 5 連發對話框 | P1 | 80 | M | 部分：0563adf5e | **Changed**<br>變更 第一次進入編輯器時只保留錯誤回報詢問，也不顯示公告；教學、相機校正、手勢與 FLUX 101 提示不再自動跳出。<br>A first visit to the editor now asks only the existing error-reporting question and shows no announcements; the tutorial, camera calibration, gesture and FLUX 101 prompts no longer pop up. | 待產品負責人決定：錯誤回報同意仍在第一次進入編輯器時詢問，`docs/prd/machine-newcomer-checklist.md` 依建議保留在這裡，是否移到機器設定流程，產品負責人尚未確認。更新版本後再次開啟時，仍可能依序出現更新說明、桌面版一次性的路徑引擎詢問與公告。 |
| 62-10 | 數值靜默修正 | P2 | 78 | S–M | 03b4dea6b | **Changed**<br>變更 圖層功率與速度輸入超出範圍時不再自動改為上下限，改為保留原值並提示允許範圍。<br>Changed layer Power and Speed to keep the previous value and show the allowed range when a typed number is out of range. | |
| 62-4 | 主按鈕位置與文字 | P2 | 70 | M |  |  | 待產品負責人決定：全面對調按鈕順序並改用動詞，會與既有 PRD 記錄的產品決定衝突。 |
| 62-11 | 連線問題引導入口與收尾 | P2 | 66 | M | 2381343dc, f5230123c, b83d56eca, 0cbe370ae, 274dc8f27 | **Added**<br>新增 IP 連線測試失敗時可直接「用手機熱點測試」，熱點測試失敗頁也新增「聯絡我們」按鈕。<br>Added Test with a Phone Hotspot to a failed IP connection test, and a Contact Us button when the hotspot test fails.<br>**Added**<br>新增 說明選單的「排解連線問題」，引導流程會顯示步驟進度並可隨時關閉。<br>Added Troubleshoot Connection to the Help menu; the guide now shows its step count and can be closed on any step. | |
| 62-5 | 錯誤代碼呈現 | P2 | 65 | M | b063c739b | **Changed**<br>變更 錯誤代碼改在說明連結旁顯示，連線錯誤提供「排解連線問題」按鈕。<br>Error alerts now show the error code next to Learn More and offer a Troubleshoot Connection button for connection errors. | |
| 62-12 | 輸入「知道了」才能繼續 | P3 | 50 | S |  |  | 設計師判斷不需更動：已有「不再顯示」選項，改成一鍵開始會讓誤按確認更容易。 |

### [63 說明與支援入口盤點](63-help-and-support-entry-points.md)

| ID | 問題 | 嚴重度 | 信心 | 成本 | Commit | Changelog | 備註 |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 63-2 | zh-TW 聯絡我們連到英文表單 | P2 | 90 | S | bc6e65f95 | **Fixed**<br>修正 繁體中文介面的「聯絡我們」開啟英文客服表單的問題。<br>Fixed Contact Us opening the English support form when the app is in Traditional Chinese. | |
| 63-1 | 錯誤回報入口缺失／只下載檔案 | P1 | 85 | M | 部分：d85d30d8d, 9b7731a49, f5498bc34 | **Added**<br>新增 #821 錯誤視窗的「錯誤回報」按鈕，可直接儲存錯誤回報檔案。<br>Added a Bug Report button to the #821 error dialog that saves the bug report file.<br>**Added**<br>新增 網頁版「說明」選單的「錯誤回報」項目。<br>Added Bug Report to the Help menu of the web version, so the error messages that point to it can be followed.<br>**Added**<br>新增 錯誤回報檔案儲存後的說明，提示附上檔案並可直接聯絡客服。<br>Added a message after saving a bug report that names the file to attach and offers Contact Support. | |
| 63-5 | 網頁版更新日誌過期、無標題 | P2 | 85 | S–M | 部分：ac9474baf, 1ccb98990, 0e96becc2, 2ac3c0ed6 | **Changed**<br>變更 「更新日誌」改名為「更新內容」。<br>Changed Change Logs to What's New.<br>**Fixed**<br>修正 未手動切換語言時，中文介面的更新日誌顯示為英文的問題。<br>Fixed the change log showing in English for Chinese users who never changed the language by hand.<br>**Fixed**<br>修正 網頁版更新內容視窗沒有標題的問題。<br>Fixed the What's New dialog having no title on the web.<br>**Fixed**<br>修正 網頁版「更新內容」仍顯示 2025 年上線公告的問題，改為與桌面版相同的更新內容。<br>Fixed What's New on the web still showing the 2025 launch notice; it now shows the same notes as the desktop app. | 未做：標題沒有加上日期，因為更新清單沒有記錄日期。網頁版沿用桌面版的清單，只在桌面版有意義的條目可標為 `desktopOnly`；相機校正與 Promark 的條目是否要在網頁版顯示，由發布更新內容的人決定。網頁版正式建置能否處理這個跨 App 的匯入，沒有以正式建置確認。 |
| 63-4 | Beamy 未列入說明、未在地化、無資料說明 | P2 | 70 | S／M | 5b107883f, 8ff0e4f19 | **Fixed**<br>修正 Beamy 對話下方的提醒文字未翻譯的問題。<br>Fixed the reminder under the Beamy chat always showing in English.<br>**Added**<br>新增 說明選單的「問 Beamy（AI 助理）」，手機版也能開啟全螢幕的 Beamy。<br>Added Ask Beamy (AI assistant) to the Help menu, opening Beamy full screen on phones too. | |
| 63-3 | 說明選單重組 | P2 | 66 | S–M | c9bef2943 | **Changed**<br>變更 說明選單依用途分組，並標示會開啟外部網頁的項目。<br>Changed the Help menu to group its items by purpose and mark the ones that open a web page. | |
| 63-6 | 關於頁缺版本與診斷資訊 | P2 | 70 | S | 部分：7e1088e07 | **Added**<br>新增 關於視窗的「複製系統資訊」按鈕，網頁版並顯示建置日期。<br>Added a Copy system info button to About, and the web version now shows its build date. | |
| 63-8 | App 內快捷鍵表 | P3 | 55 | M |  |  | 設計師判斷不需更動：常用快捷鍵已顯示在選單與工具提示，完整清單需先有尚不存在的共用快捷鍵登錄機制。 |
| 63-9 | 教學命名與無機器路徑 | P3 | 52 | S／M | 0326ad51d, ffa86a698, afe277c9f | **Fixed**<br>修正 觸控手勢說明英文名稱不精確，以及找不到教學用機器時提示語句不通順的問題。<br>Fixed the imprecise English name of Touch Gestures and the garbled Chinese prompt when no machine is found for the tutorial.<br>**Changed**<br>變更 說明選單的教學名稱為「新手教學」與「介面導覽」，提示訊息同步更新。<br>Changed the Help menu tutorial names to Getting Started Tutorial and Interface Tour, and updated the prompts that point to them. | |
| 63-7 | 回饋／評分管道 | P3 | 50 | S–M |  |  | 待產品負責人決定：是否開放問卷與恢復評分提示涉及回饋與資料收集，需產品負責人決定。 |
| 63-10 | 說明連結集中管理 | P3 | 45 | M |  |  | |

### [70 行動版／響應式](70-mobile-and-responsive.md)

| ID | 問題 | 嚴重度 | 信心 | 成本 | Commit | Changelog | 備註 |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 70-2 | 601–800px 頂列檔名與「選擇機器」疊印 | P1 | 92 | S | df9cf3cea, 22cd9838d | **Fixed**<br>修正 網頁版視窗較窄時，檔名與「選擇機器」按鈕重疊的問題。<br>Fixed the file name overlapping the Select Machine button in a narrow web window.<br>**Fixed**<br>修正 網頁版視窗寬度 601–799 px 時檔名與「選擇機器」重疊的問題。<br>Fixed the file name overlapping the Select Machine button on web windows between 601 and 799 px wide. | |
| 70-6 | 手機頂列點擊區過小；320px 復原／重做被蓋住 | P2 | 85 | S～M | 905623eef, 90604f0ce, 05827c4f1 | **Fixed**<br>修正 窄螢幕手機頂列的復原與重做按鈕被遮住的問題。<br>Fixed Undo and Redo being hidden behind other top bar buttons on narrow phones.<br>**Fixed**<br>修正 手機版頂部按鈕過小且在窄螢幕上互相重疊的問題。<br>Fixed the phone top bar buttons being too small and overlapping on narrow screens. | |
| 70-1 | 平板拿到滑鼠尺寸桌面版（0/74 控制項 ≥44px） | P1 | 80 | M（第一階段） | 部分：89e670874 | **Fixed**<br>修正 觸控平板上左側繪圖工具按鈕太小、不易點選的問題。<br>Fixed the left drawing-tool buttons being too small to tap reliably on touch tablets. | |
| 70-7 | 新插入物件被控制點蓋住、尺寸標籤被切 | P2 | 80 | S～M | 769e56542, d7ebe97b0 | **Fixed**<br>修正 行動版物件靠近畫布邊緣時，尺寸標籤被切掉的問題。<br>Fixed the size label of a selected object being cut off near the canvas edge on mobile.<br>**Fixed**<br>修正 手機上從元素庫插入的物件太小、被控制點遮住的問題。<br>Fixed elements inserted from the Elements library on phones being too small to see under their handles. | |
| 70-4 | 手機首次進編輯器連跳 4 個對話框 | P1 | 78 | S～M | 部分：d00b46b79, 0563adf5e | **Changed**<br>變更 首次在新的瀏覽器或裝置開啟編輯器時，不再自動顯示更新說明。<br>Changed the editor to no longer open the changelog on a first run in a new browser or device, only after an update.<br>**Changed**<br>變更 第一次進入編輯器時只保留錯誤回報詢問，也不顯示公告；教學、相機校正、手勢與 FLUX 101 提示不再自動跳出。<br>A first visit to the editor now asks only the existing error-reporting question and shows no announcements; the tutorial, camera calibration, gesture and FLUX 101 prompts no longer pop up. | 併入其他項目：手機第一次進入編輯器時只剩錯誤回報同意一個對話框；其餘的同意詢問位置屬 62-1，網頁版更新說明的內容與翻譯屬 63-5。 |
| 70-3 | 手機橫向變成壓扁的桌面版 | P1 | 75 | S（提示）／M（版面） | 5681e2b1c | **Added**<br>新增 手機橫向使用網頁版時，提示如何找到更多工具或轉為直向。<br>Added a one-time hint on phones held sideways explaining where to find more tools or to turn the phone upright. | |
| 70-5 | 分頁列 45% 工具藏在畫面外且無提示 | P2 | 70 | S | 27cfb3548 | **Changed**<br>變更 手機版底部工具列：復原與重做固定在最右側，並以漸層提示還有更多工具。<br>The phone toolbar now keeps Undo and Redo pinned at its right end and fades the edge where more tools are hidden. | |
| 70-8 | 首次流程手機按鈕 30px 高、對比 3.04:1 | P2 | 70 | S | ad9581eb0, 85696b941, b83d56eca | **Fixed**<br>修正 手機上首次設定的導覽按鈕太小、主要按鈕對比不足的問題。<br>Fixed the setup navigation buttons on phones being too small and the main button having low contrast. | |
| 70-9 | 全站禁止縮放＋10px 文字 | P2 | 55 | M |  |  | 併入其他項目：與 72-5 相同，小於 11 px 的文字由 71-4 處理。 |
| 70-10 | 歡迎頁手機首屏沒有「開始」 | P3 | 50 | M | 371db6cf1, 39c73e43e | **Added**<br>新增 首頁最上方的「開始」區塊，可直接新增專案、開啟檔案或連接機器。<br>Added a Start section at the top of the home page to create a project, open a file or connect a machine.<br>**Fixed**<br>修正 手機版歡迎頁的開啟與新增專案圖示按鈕沒有名稱的問題。<br>Fixed the icon-only Open and New Project buttons on the mobile welcome page having no name for screen readers. | |

### [71 視覺設計系統一致性](71-visual-design-system.md)

| ID | 問題 | 嚴重度 | 信心 | 成本 | Commit | Changelog | 備註 |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 71-3 | 網頁版語言頁 logo 404 | P1 | 95 | S | 85696b941 | **Fixed**<br>修正 網頁版首次啟動畫面的 Beam Studio 標誌無法顯示的問題。<br>Fixed the Beam Studio logo not loading on the first screen of the web version. | |
| 71-2 | 首次流程字級層級顛倒 | P1 | 78 | S～M | ad9581eb0, 03b310127 | **Fixed**<br>修正 首次設定頁面按鈕字比標題大、步驟說明字太小太淡的問題。<br>Fixed setup pages where buttons were larger than headings and step instructions were too small and faint. | |
| 71-5 | 次要文字灰全部對比不及格 | P2 | 75 | S～M | 5e1cbb041 | **Fixed**<br>修正 多個對話框與面板中的灰色提示文字對比不足、不易閱讀的問題。<br>Fixed light grey hints, placeholders and small icons in several dialogs and panels being hard to read. | |
| 71-1 | 主要按鈕 8 種長相、藍 14 種 | P1 | 72 | M | 部分：b1d6d15da | **Changed**<br>變更 統一歡迎頁與元素面板按鈕的樣式實作，外觀不變。<br>Changed the welcome page and Elements buttons to share one implementation, with no change in how they look. | |
| 71-4 | 字級 37 種、最小 9px | P2 | 60 | M～L | 部分：d31a3856c, cb5baede7 | **Changed**<br>變更 手機物件面板的說明文字與進階功率設定的單位改為較大字級。<br>The phone object panel captions and the units in advanced power settings are now slightly larger.<br>**Changed**<br>變更 FLUX 101 課程清單的點數標籤與證書上的徽章文字改為較大字級。<br>The credit tags in the FLUX 101 lesson list and the badge captions on its certificate are now slightly larger. | 未做：字級收斂為七級的整體規劃沒有做；這次把最後一批小於 11px 的文字提高到 11px，其餘 9、10px 的設定是圖示或轉圈的尺寸，不是文字。英文介面中帶點數標籤的 FLUX 101 課程名稱會換成兩行。 |
| 71-9 | 無深色模式（先做 token） | P2 | 55 | L | 部分：ce27df7cb, 5afb2ae70, 382a44b6d, 38b7b2a50, 14934bfaa, 0590fc5fe, c51c15947 | 內部變更：建立色彩 token 與新色彩的檢查，介面外觀不變，不需列入更新說明。 | 需先撰寫 PRD → 已實作第一步：`docs/prd/design-tokens-and-dark-mode.md` 的色彩 token（雙色盤清單、產生的 Sass 與 CSS 變數、新增未登記色碼就會失敗的測試）。深色外觀的切換機制已寫好，但只在開發用設定（localStorage `appearance-dev`）開啟時出現；各畫面的深色配色尚未製作，所以沒有對使用者開放。 |
| 71-6 | 圖示多套混用 | P2 | 50 | M | 部分：7c1deba81 | **Changed**<br>調整 Beamy、FLUX 101、鋼筆、維護、畫布調整、參數設定、Wi‑Fi 與儀表板資料夾圖示，線條粗細與圓角和相鄰圖示一致。<br>Redrew the Beamy, FLUX 101, Pen, maintenance, canvas zoom, preset settings, Wi‑Fi and dashboard folder icons so their line weight and corners match the icons around them. | 設計師判斷不需更動：其餘的統一網格新圖示組屬設計師的素材製作，不是工程修改。 |
| 71-10 | 舊版全域 SCSS 與分歧複本 | P2 | 45 | M～L |  |  | |
| 71-8 | 字型堆疊中文字型無效 | P3 | 45 | S |  |  | |
| 71-7 | 圓角 34／陰影 33／間距離群 156 | P3 | 40 | S（lint）＋L |  |  | |

### [72 無障礙](72-accessibility.md)

| ID    | 問題                          | 嚴重度 | 信心  | 成本  | Commit                             | Changelog                                                                                                                                                                    | 備註 |
| ----- | --------------------------- | --- | --- | --- | ---------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --- |
| 72-1  | 首次設定鍵盤死路（可聚焦元素 0）           | P0  | 95  | S   | 0aee5d35b, f7aa9859f               | **Fixed**<br>修正 首次設定無法只用鍵盤選擇機型與操作返回、下一步的問題。<br>Fixed first-time setup being impossible to complete with a keyboard alone.                                                    | |
| 72-3 | 次要文字對比 1.8–2.7:1 | P1 | 88 | S | 03b310127, d13c71efe, 3e2cf2c18 | **Fixed**<br>修正 首次設定連線教學中步驟與說明文字太淡、難以閱讀的問題。<br>Fixed faint, hard-to-read step and description text in the setup connection guides.<br>**Fixed**<br>修正 右側面板單位、參數標籤與區段標題文字顏色過淺、不易閱讀的問題。<br>Fixed units, parameter labels and section titles in the right panel being too light to read comfortably.<br>**Fixed**<br>修正 3D 物件動作區段標題未翻譯的問題。<br>Fixed the untranslated actions heading for 3D objects. | |
| 72-2 | focus 多數不可見、三套樣式 | P1 | 85 | S～M | 85696b941, b83d56eca, f07facff6, 8869c3d6d, e37e44ba4 | **Fixed**<br>修正 首次設定、登入視窗與首頁用鍵盤操作時看不到焦點位置的問題。<br>Fixed keyboard focus being invisible in first-time setup, the sign-in dialog and the home page.<br>**Fixed**<br>修正 使用鍵盤切換焦點時看不到目前位置的問題。<br>Fixed keyboard focus being invisible on most editor buttons and sliders.<br>**Fixed**<br>修正 右側面板的數值欄位與字型選單取得焦點時看不出位置的問題。<br>Fixed right panel number fields and font menus giving no visible sign of keyboard focus; they now show a blue underline. | |
| 72-4 | 頂列／左工具列／文件設定鍵盤不可達 | P1 | 85 | M | 6a0244e08, e50eec510 | **Fixed**<br>修正 縮放控制與主選單按鈕無法用鍵盤操作的問題。<br>Fixed the zoom controls and the main menu button not being usable with the keyboard.<br>**Fixed**<br>修正 分頁列與文件設定中的齒輪圖示無法用鍵盤操作的問題。<br>Fixed the document tab strip and the Document Settings gear icons not being reachable or usable by keyboard. | |
| 72-6 | 圖示按鈕無可存取名稱 | P2 | 70 | S～M | 371db6cf1, b60965d4c, 51a5f50d6, 5d6ad3723 | **Fixed**<br>修正 首頁橫幅切換鈕與 YouTube、Instagram 圖示沒有可供螢幕報讀的名稱的問題。<br>Fixed home page banner arrows and the YouTube and Instagram icons having no name for screen readers.<br>**Fixed**<br>修正 頂列、左側工具列與縮放按鈕沒有可供螢幕閱讀器讀出的名稱的問題。<br>Fixed screen readers announcing the top bar, left toolbar and zoom buttons without a name.<br>**Fixed**<br>修正 預覽、圖層參數與選單中的圖示按鈕無法用鍵盤操作且沒有名稱的問題。<br>Fixed icon buttons in camera preview, layer parameters and the drawer menu that had no name and could not be reached by keyboard. | |
| 72-8 | 表單欄位無標籤 | P2 | 68 | S | 85696b941, f5230123c, 496879689 | **Fixed**<br>修正 登入視窗、語言選單與 IP 輸入欄位沒有標籤的問題。<br>Fixed the sign-in fields, language selector and IP address field having no labels.<br>**Fixed**<br>修正 物件面板的位置、尺寸與旋轉欄位沒有無障礙名稱的問題。<br>Fixed the object panel position, size and rotation fields having no accessible names for screen readers. | |
| 72-10 | 目標 <24×24 | P2 | 65 | S | 85696b941, ca9c5ce67 | **Fixed**<br>修正 登入視窗「稍後登入」點擊範圍太小的問題。<br>Fixed the Sign In Later target in the sign-in dialog being too small to tap.<br>**Fixed**<br>修正 縮放按鈕、圖層顏色與參數滑桿的點擊範圍過小的問題。<br>Fixed zoom buttons, layer colour swatches and parameter slider thumbs having click and tap areas that were too small. | |
| 72-7 | 無地標、`lang` 錯誤、無 live region | P2 | 62 | S＋M | 85696b941, 03b310127, f5230123c, f49237111, 4463e519e, 49dbbbf22 | **Fixed**<br>修正 頁面語言標示不隨介面語言變更，以及設定頁缺少標題與狀態播報的問題。<br>Fixed the page language not following the selected language, and setup pages lacking headings and status announcements.<br>**Fixed**<br>修正 網頁版分頁標題、編輯器區域名稱與選取狀態無法被螢幕報讀軟體辨識的問題。<br>Fixed screen readers getting no page title with the file name, no named editor regions and no word on what is selected. | |
| 72-5  | 禁止縮放＋9–10px 字               | P2  | 60  | S～M |                                    |                                                                                                                                                                              | 已排入但未實作：縮放防護也保護其他畫布，照原範圍修改會讓它們誤縮放頁面，需擴大範圍並實機驗證。 |
| 72-12 | 作用中工具只靠顏色 | P3 | 55 | S | f912df6e7 | **Fixed**<br>修正 作用中的工具只以圖示深淺表示、低對比螢幕上難以辨識的問題。<br>Fixed the active drawing tool being shown only by a darker icon, which was hard to see on low-contrast screens. | |
| 72-9 | 畫布繪圖無鍵盤替代 | P2 | 50 | M | 40ba39e50, c440b1e14, 9e2306c12 | **Added**<br>新增 在畫布上以鍵盤按 M 或 C 再按 Enter 新增矩形或橢圓的功能。<br>Added keyboard drawing on the canvas: press M or C, then Enter, to add a rectangle or an oval in the middle of the view. | |
| 72-13 | Esc／focus 歸還不一致 | P3 | 50 | S | e5c754cb2, d6eff4d8a, 5d39c82c0 | **Fixed**<br>修正 關閉登入視窗或設定按鈕文字變更後，鍵盤焦點跳回頁首的問題。<br>Fixed keyboard focus jumping to the top of the page after closing the sign-in dialog or when a setup button changed.<br>**Fixed**<br>修正 以鍵盤關閉對話框後，焦點未回到原本按鈕的問題。<br>Fixed keyboard focus not returning to the button that opened a dialog or alert after it closed. | |
| 72-11 | reduced-motion 與自動輪播        | P3  | 45  | S   | 部分：371db6cf1                       | **Fixed**<br>修正 首頁橫幅無法暫停，且未遵循減少動態效果設定的問題。<br>Fixed home page banners that could not be paused and ignored the reduce motion setting.                                         | |

### [81 缺失功能與機會清單 — CPO 視角分析](81-missing-features-and-opportunities.md)

| ID | 問題 | 嚴重度 | 信心 | 成本 | Commit | Changelog | 備註 |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 81-8(a) | 首次長工作時詢問並開啟通知；網頁版補開關 | P1 | 75 | S | 7821dd178, 2a3ea8756, 64a987a71 | **Added**<br>新增 網頁版的工作完成通知開關，開啟時會請求瀏覽器通知權限，被封鎖時會提示原因。<br>Added the job notification switch to the web version; turning it on asks for browser permission and says so when notifications are blocked.<br>**Added**<br>新增 首次執行較長工作時，儀表板會詢問是否開啟工作通知。<br>Added a one-time offer in the Dashboard to turn on job notifications after starting a long job; notifications now include elapsed time and file name. | |
| 81-4(a) | 歡迎頁「範本」分頁，先放既有範例檔 | P1 | 72 | S–M |  |  | 併入其他項目：與 10-M1 相同，選單部分見 21-6，素材庫範本見 40-M1。 |
| 81-6(a) | 送出前固定顯示預估時間 | P2 | 66 | S–M |  |  | 先前已修正：送出前的儀表板預覽已固定顯示預估時間，按下「開始工作」才會執行。 |
| 81-15(a)(c) | 首次安全確認與送出前安全檢查 | P2 | 60 | S |  |  | 待產品負責人決定：首次安全頁需放進 81-3 的 PRD，送出前安全檢查需產品負責人與安全團隊核准文案。 |
| 81-12(a) | App 內快捷鍵一覽 | P2 | 62 | M |  |  | 併入其他項目：與 21-1 及 63-8 相同。 |
| 81-1 | 材質選擇器 | P1 | 74 | M | 753cdf138, e7af5acac, aaaece570, 1419aad7a | **Added**<br>新增 圖層參數的「選擇材質」：依材質、厚度與加工方式挑選預設，套用前先檢視每個圖層將套用的功率、速度與執行次數。<br>Choose material: pick a layer preset by material, thickness and process, and review each layer's power, speed and pass count before applying.<br>**Changed**<br>變更 預設清單可搜尋，並依材質分組，自訂預設列在「我的預設」。復原時預設名稱也會一併還原。<br>The preset list can be searched and is grouped by material, with custom presets under My presets. Undo now also restores the preset name. | PRD：`docs/prd/material-picker.md`。材質目錄的每一筆都標為「提案」，需材質負責人簽核（`MaterialPicker/catalogue.ts`）；不含 Lazervida、Promark、Miro UV。未驗證：Ador 與 HEXA RF 的數值、切換工作範圍、匯入舊預設、手機與平板。 |
| 81-3 | 首次作品導引 | P1 | 70 | M–L | 部分：c1b45b065, 11043af01, 56e7d6a1e, 3550defe6 | **Added**<br>新增 「首件作品指南」：機器入門清單可開啟，分四步說明安全須知、準備、擺放圖案與確認工作，可在連線機器前先閱讀。<br>The machine checklist can open a first project guide that walks through safety, preparation, placement and review in four steps, readable before a machine is connected. | 需後端、韌體或其他團隊配合：`docs/prd/first-project-guide.md` 的閱讀版已實作；實作版（帶著使用者真的做出第一件作品）的程式已寫好但關閉，需要各機型的起始圖稿、材料與對焦步驟、安全文案與實機試做簽核後才能開放。 |
| 81-5 | 重送 → 歷史 → 佇列 | P1 | 76／62／45 | M → L | 部分：e9579585f, 221ecd731, 8957e88a5, d072edec5, 24fdad9c4 | 見 51-13。 | 待產品負責人決定：重送與工作紀錄已實作（同 51-13）；佇列未做。由 App 保存、逐一手動放行的佇列不需韌體，PRD 排在向批量使用者確認需求之後；只有存在機器上的佇列需韌體支援。PRD：`docs/prd/job-history-and-resend.md`。 |
| 81-2 | 自訂參數雲端同步 | P2 | 58 | M |  |  | 需後端、韌體或其他團隊配合：自訂參數目前只存在本機，需 FLUX ID 後端提供參數的端點或欄位。 |
| 81-16(a) | Beamy 帶入錯誤上下文 | P2 | 58 | M |  |  | 需後端、韌體或其他團隊配合：Beamy 是外部 Dify 聊天機器人，需對方先宣告輸入變數，才能帶入機型與錯誤資訊。 |
| 81-15(b) | 維護 Phase 2（依使用量） | P2 | 60 | M | 部分：bdc29bfd0, 2967827b1, 48fe02fab, 830476323, 3cff2d2bc, 24fdad9c4, 365cbdce8 | **Added**<br>新增 清潔項目改在每次工作完成後到期，維護檢查表會顯示此電腦觀測到的完成工作數、使用天數與運轉時間。<br>Cleaning tasks now come due after each completed job, and the Maintenance Checklist shows the jobs, operating days and running time observed on this computer.<br>**Added**<br>新增 工作完成後若有清潔項目到期，每台機器每天最多提醒一次，可在維護檢查表中關閉。<br>When a finished job makes cleaning due, the Dashboard reminds you once a day per machine; turn it off in the Maintenance Checklist. | 待產品負責人決定：`docs/prd/maintenance-checklist-phase-2.md` 已實作工作次數與運轉時間的統計和提醒；依運轉時數到期的項目（例如每 N 小時）機制已有，但時數需 FLUX 售後服務核定，目前沒有任何項目使用。未驗證：真機、教室多人共用情境。 |
| 81-4(b) | App 內 Design Market | P1 | 55 | L |  |  | 需後端、韌體或其他團隊配合：App 內 Design Market 需要 Design Market API 與授權流程，目前都不存在。 |
| 81-14 | 行動端監看 | P2 | 50 | L |  |  | 待產品負責人決定：需先決定行動策略是 Beam Go 或 Beam Studio 行動網頁，遠端監看還需雲端中繼。 |
| 81-8(b) | 遠端推播／Email | P1 | 52 | L |  |  | 需後端、韌體或其他團隊配合：手機推播或 Email 需雲端中繼，以及 FLUX ID 或 Beam Go 後端配合。 |
| 81-7 | 多機總覽 | P2 | 48 | L |  |  | |
| 81-10 | 鎖定／教室模式 | P2 | 45 | M–L |  |  | |

### 90 追加需求（2026-12-10）

產品負責人在 2026-12-10 直接提出的需求，以及製作改動總整理時拍截圖發現的版面問題。這些不是稽核報告的內容，所以沒有信心分數；嚴重度與成本是工程估計。

| ID | 問題 | 嚴重度 | 信心 | 成本 | Commit | Changelog | 備註 |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 90-1 | 偏好設定數值欄下方的範圍提示太窄，「mm」被擠到下一行 | P3 | — | S | edd1989fb | **Fixed**<br>修正 偏好設定數值欄下方的範圍提示被擠成兩行，以及修正值出現時欄位標題會跳動的問題。<br>Fixed the range hint under number fields in Preferences wrapping onto two lines, and the field label shifting when a correction notice appears. | 拍截圖時發現，60-4 的後續。 |
| 90-2 | 手機底部工具列的「復原」「重做」文字比其他按鈕低 | P3 | — | S | 289531aa4 | **Fixed**<br>修正 手機底部工具列的「復原」與「重做」比其他按鈕低的問題。<br>Fixed Undo and Redo sitting lower than the other items in the mobile bottom bar. | 拍截圖時發現，70-6 的後續。 |
| 90-3 | 空白畫布的提示與畫布內容重疊：材質測試預覽時仍顯示；鍵盤提示壓在文件左邊框線上 | P3 | — | S | a2dcfccb8 | **Fixed**<br>修正 空白畫布的提示在材質測試等預覽顯示時仍留在畫面上的問題，並為畫布提示加上底色，不再壓在文件框線上。<br>Fixed the empty-canvas hint staying on screen over previews such as the Material Test preview, and gave canvas hints a background so they no longer sit on the document border. | 拍截圖時發現，20-1 與 72-9 的後續。 |
| 90-4 | 路徑編輯面板浮動時，操作提示與「完成」要捲動才看得到 | P3 | — | S | 1baeb3795 | **Fixed**<br>修正 路徑編輯面板浮動時，操作提示與「完成」按鈕要捲動才看得到的問題；因編輯而自動開啟的面板也不再被記進版面配置。<br>Fixed the floating Path Edit panel hiding its hint and Done button below the fold, and a panel opened by editing being saved into the layout. | 拍截圖時發現，32-3 與 32-4 的後續。使用者自己從「視窗」選單開啟的路徑編輯面板仍會保留。 |
| 90-5 | 圖層參數破版：功率、速度的數值欄掉到滑桿那一列，和滑桿重疊 | P1 | — | S | b98265ac5 | **Fixed**<br>修正 圖層參數的數值欄掉到滑桿那一列、與滑桿重疊的問題；數值欄現在固定在標題右側。<br>Fixed layer parameter fields dropping onto the slider row and overlapping the slider; each field now stays beside its title. | 在最窄、預設、最寬三種面板寬度與中、英、德、日四種語言量測過。 |
| 90-6 | 「材質測試產生器」在圖層參數的入口不好看 | P2 | — | S | d55df2858 | **Changed**<br>變更 圖層參數中的「材質測試產生器」入口改為帶圖示的工具按鈕。<br>Changed the Material Test Generator entry in the layer parameters to a tool button with its icon. | 31-9 的後續。 |
| 90-7 | 畫布物件的選取框是純藍色（#0000FF），改用 Ant Design 的藍色 | P2 | — | S | eec73a5ae | **Changed**<br>變更 畫布上的選取框、框選範圍與旋轉控制點改用 Ant Design 的藍色（#1677FF）。<br>Changed the selection box, rubber band and rotate handle on the canvas to Ant Design blue (#1677FF). | 新藍色在白底的對比是 4.1:1（原本 8.6:1），在畫布灰底是 3.6:1。節點編輯的藍色與文字選取沒有改。 |
| 90-8 | 陣列缺少環形陣列（比照 LightBurn 的 Circular Array） | P2 | — | M | ea72b4715, 8bdd27d63, 9c78baa16, 0f1ea3a66, 037b50d3a | **Added**<br>新增 陣列的「環形」模式：可設定數量、中心（可在畫布上指定）、起始與結束角度，以及是否旋轉複本。<br>Added a Circular mode to Array, with count, center (which can be picked on the canvas), start and end angle, and an option to rotate the copies. | 45-4 與 45-10 的延伸。PRD：`docs/prd/circular-array.md`。待決定：起始角度目前只和結束角度的差有作用（原物件就是起點）。外部圖片與匯入的 SVG 元件沒有實測。 |
| 90-9 | 相容模式的頂部工具列，給從 LightBurn、Silhouette Studio 轉來的使用者 | P1 | — | L | dc2058d4a, 97e2361c1, ff2611b76, 037b50d3a, c648b71f5, 28e0344df | **Added**<br>新增 標準工具列（預設關閉，可在「檢視 › 工具列」或偏好設定開啟）：開啟、儲存、匯入、復原、重做、複製、剪下、貼上、刪除，以及群組、翻轉、對齊、同寬、同高、均分。<br>Added a Standard Toolbar, off by default (View › Toolbars, or Preferences): Open, Save, Import, Undo, Redo, Copy, Cut, Paste, Delete, and Group, Flip, Align, Make Same Width, Make Same Height, Distribute.<br>**Added**<br>新增「同寬」與「同高」命令，把選取的物件改成最寬或最高那一個的尺寸。<br>Added Make Same Width and Make Same Height, which resize the selected objects to the widest or tallest one.<br>**Changed**<br>變更 頂列的執行按鈕在寬視窗改為黃色，英文標示為「Go」，中文為「準備工作」。<br>Changed the run button in the top bar to yellow on wide windows, labelled Go. | 設計來自「LightBurn 與 Silhouette 轉換痛點」報告第 4 節。PRD：`docs/prd/compatibility-toolbar.md`。網頁版已在瀏覽器檢查；桌面版那一列只用開發用的切換檢查過，沒有在 Electron 視窗、Windows 或原生選單上驗證。待決定：旋轉過的物件，同寬／同高以物件本身的寬高為準。設計中沒有實作的：首次啟動詢問、按鈕文字標籤、快捷鍵方案、觸控版。執行按鈕的名稱與顏色改掉了 53 區先前的「準備工作檔」藍色按鈕。 |
| 90-10 | 13 條標為「需先撰寫 PRD」的問題還沒有 PRD | P2 | — | L | ce9d9331a | — | 已寫 12 份 PRD 草稿（`docs/prd/`），都待產品負責人審閱，尚未實作。對應：06-7 in-editor-machine-setup、10-4 web-recent-files-and-draft-recovery、40-M1 project-templates、40-M2 favorites-and-my-assets、41-M1 beginner-generators、51-13 與 81-5 job-history-and-resend、52-2 machine-newcomer-checklist、52-9 command-palette、71-9 design-tokens-and-dark-mode、81-1 material-picker、81-3 first-project-guide、81-15(b) maintenance-checklist-phase-2。 2026-12-11：這 12 份 PRD 已交由工程師實作，結果見各自的列（06-7、10-4、40-M1、40-M2、41-M1、51-13、81-5、52-2、52-9、71-9、81-1、81-3、81-15(b)）。 |

### 91 追加需求（2026-12-11）

產品負責人在 2026-12-11 提出的需求，以及實作中發現的一個錯誤。和 90 一樣沒有信心分數。

| ID | 問題 | 嚴重度 | 信心 | 成本 | Commit | Changelog | 備註 |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 91-1 | 頂列執行按鈕的名稱改回「開始工作」 | P2 | — | S | 159e7cad5 | **Changed**<br>變更 頂列執行按鈕的名稱改回「開始工作」。<br>No change in English: the button keeps the label Go. | 英文維持 Go；其他 21 種語言都回到改名前的文字。取代 53-3 的命名。 |
| 91-2 | 標準工具列的排列按鈕應緊接在編輯按鈕之後 | P2 | — | S | 403803cf5 | **Changed**<br>變更 標準工具列的群組、翻轉、對齊等排列按鈕改為緊接在編輯按鈕之後，不再靠右。<br>Changed the Standard Toolbar so the arrange buttons follow the edit buttons instead of sitting at the right edge. | 90-9 的後續，比照 LightBurn。排列按鈕只在桌面版顯示，網頁版看不到這項變更。 |
| 91-3 | 畫布下方的圖層顏色列（比照 LightBurn、xTool、RDWorks） | P1 | — | L | ec06aeeb9, ff49d391a, 9f244ee8c, 17f87c1e9, f78d41338, 2fbcf96ac | **Added**<br>新增 畫布下方的圖層顏色列：點選顏色即可將選取的物件移到該顏色的圖層，沒有該顏色的圖層時會自動新增。可從「檢視 > 工具列」或偏好設定開啟或關閉。<br>Added a layer color bar under the canvas: click a color to move the selected objects to that color's layer, which is created if it does not exist. Turn it on or off from View > Toolbars or Preferences.<br>**Changed**<br>變更 新圖層的預設顏色改用 20 色的新色盤，飽和度較低，在白色工作區上更容易辨識；既有檔案的圖層顏色不變。<br>New layers use a 20-color default palette that is less saturated and easier to see on the white work area. Layer colors in existing files do not change. | PRD：`docs/prd/layer-color-bar.md`。預設開啟（PRD 的 7 個待決定事項都依建議實作，待產品負責人確認）。色盤參考 LightBurn 的色序並降低彩度，20 色在白底的對比都在 3:1 以上。手機（600 px 以下）、工作預覽、內雕模式不顯示。未做：工具圖層、匯入時對應到最近的顏色。未驗證：桌面版原生選單的勾選狀態、Cypress。 |
| 91-4 | 開啟自動對齊時，鋼筆點在輔助線上會出錯、加不上節點 | P1 | — | S | ee5db1bdf | **Fixed**<br>修正 開啟自動對齊時，鋼筆工具點在對齊輔助線上無法新增節點的問題。<br>Fixed the pen tool failing to add a point when the click landed on an auto-align guide. | 實作 91-2 時發現。已在瀏覽器重測：在輔助線上連點六次都加上節點。 |
| 91-5 | 設計精修後整體偏沉重剛硬：重新檢視顏色，恢復明亮輕盈並補回精緻細節 | P1 | — | L | e44116f6f, 849c0d3c3, 4ccd4fe17, f3cea56a3, 3b47131f4, dc1cec076, 74a2e1b0d, 6cad4e988, 9d5f36a46, cf07e1be5, b072bc09e, dbd58f45d, a5540eb21 | **Changed**<br>變更 進度條維持由藍到綠的漸層並加上光澤；按鈕與選單滑過時顯示淡藍底色，首頁卡片、狀態標籤與滑桿加上柔和的陰影與高光。<br>Progress bars keep their blue-to-green gradient and gain a soft gloss; buttons and menus show a pale blue wash under the pointer, and home cards, status tags and sliders get soft shadows and highlights. | 產品負責人檢視 92–99 的結果後提出。淺色外觀的主色、欄位邊線與焦點色改回精修前的數值；分六區由 Fable 比對「調整前／精修後」逐項調整，物件面板的數字改回靠左（95-R5 撤回）。精修的版面、對齊、點擊範圍與鍵盤焦點外框保留。白字在亮藍主要按鈕上是 4.10:1、欄位邊線 1.41:1，低於精修規格的對比門檻，是依產品負責人的方向做的取捨；每一項見各區報告的「第二次回饋後的調整」。未驗證：桌面版、深色外觀。 |

## 92–99 設計精修（2026-12-11）

產品負責人要求以最高標準逐像素檢視目前的介面。每一區由 Codex 以資深 UI 設計師角色審視並提出修正或重新設計，另一位設計師複審，定稿後由 Codex 以前端工程師角色實作；跨區共用的樣式在最後一輪統一處理（commit 4911ca76f）。這些項目沒有信心分數；「優先」是設計師的判斷。每一區的作法與驗收條件見各自的報告。

圖層參數面板在實作後由產品負責人檢視，認為對比雖然足夠但外觀偏硬；因此由 Fable 重做該面板（94-20、94-21、94-23、94-24、94-46、94-48），並把共用樣式裡同一批灰色一併調淡（G-7、G-8、G-15：欄位邊線、底線與關閉的開關）。這三項靜止時的對比低於設計規格的 3:1，是刻意的取捨，下表標為「部分完成」。

產品負責人接著檢視全部八區，指出精修為了對比讓顏色變得沉重剛硬、進度條的漸層不見了、物件面板的顏色與改成靠右的數字不如原本（91-5）。因此淺色外觀的共用色彩改回原本的亮藍（`#1677ff`）與淺色欄位邊線（`#d9d9d9`，底線 `#e6e6e6`），再分六區由 Fable 逐畫面比對「調整前／精修後」，把變重的顏色調回並補上細節（漸層進度條、光澤、柔和陰影、淡藍滑過）；精修的版面、對齊、點擊範圍與鍵盤焦點外框保留。受影響的項目在下表備註欄以「91-5」標示；各區報告的「第二次回饋後的調整」一節列出每一項的作法與知情低於對比標準的地方，和原規格的色碼、字重或對齊不一致時以該節為準。下面的更新說明已改成調整後的結果。

### 共用樣式

更新說明：

- **Changed**　鍵盤焦點外框在整個應用程式使用同一個藍色與 2 px 粗細，深色頂列上使用白色。<br>Keyboard focus rings use one blue and a 2 px width across the app, and white on the dark top bar.
- **Changed**　按鈕、連結與分段選項的滑過、按下、選取與停用外觀在各面板與對話框一致。<br>Buttons, links and segmented options have the same hover, pressed, selected and disabled looks across panels and dialogs.
- **Changed**　右鍵選單、圖層選單與下拉選單使用相同的列高、字級與邊距；刪除指令以紅色標示。子選單在選取指令或按 Esc 後會一起關閉。<br>Context menus, the layer menu and dropdown menus share one row height, text size and padding, and delete commands are shown in red. Submenus close together with their parent after choosing a command or pressing Esc.
- **Changed**　輸入欄位、下拉選單與核取方塊使用同一種細邊線；底線式的數值欄在編輯時高度不變。<br>Input fields, dropdowns and checkboxes share one fine border. Underlined number fields keep their height while editing.
- **Changed**　物件的尺寸、位置與角度在未編輯時顯示固定的小數位數（公釐與角度兩位、英吋四位）。<br>Size, position and angle of an object show a fixed number of decimals when not being edited (two for mm and degrees, four for inches).
- **Changed**　提示訊息的錯誤、警告、成功與資訊圖示使用同一組狀態色；工具提示的底色、圓角與箭頭一致。<br>Error, warning, success and info icons in messages use one set of status colours, and tooltips share one background, corner radius and arrow.
- **Changed**　顏色選擇器的色塊加大為 20 px；圖片編輯、印章與裁切視窗的透明底使用同一種棋盤格；畫布上暫時群組的外框與選取色一致。<br>Colour picker swatches are 20 px. Image editing, the stamp maker and cropping use the same transparency checkerboard, and the outline of a temporary group on the canvas matches the selection colour.
- **Changed**　選單項目與次要按鈕滑過時顯示淡藍底色，刪除指令滑過時為淡紅底；選單外框改為柔和的陰影。<br>Menu rows and secondary buttons show a pale blue wash under the pointer, Delete a pale red one; menus have a soft shadow instead of a drawn border.

### [92 設計精修：頂列、標準工具列與主選單](92-design-polish-topbar.md)

共 49 項：實作 49（完成 49、部分 0、未實作 0），提案 0，撤回 0。Commit：989ecb170, 4911ca76f, dd622120a, 9a8c52c03。

更新說明：

- **Changed**　檔名固定在視窗正中，名稱太長時才讓位並以省略號截斷；未儲存的星號緊接在檔名之後。<br>The file name stays centred in the window and is shortened with an ellipsis only when it runs out of room; the unsaved mark follows the name directly.
- **Changed**　頂列「選擇機器」的圖示緊靠機器名稱，按鈕寬度隨名稱長短調整，不再固定留一段空白。<br>The machine icon in the top bar sits right next to the machine name, and the button is as wide as the name instead of a fixed width.
- **Changed**　「開始工作」與旁邊的工作選單合成一顆分段按鈕，按鈕加上光澤與柔和的陰影；不能執行時保留按鈕輪廓。<br>Go and the job menu beside it are now one split button with a soft gloss and shadow, which keeps its outline while it is unavailable.
- **Changed**　頂列圖示對齊到同一條中線，機器與路徑預覽圖示重繪成與其他圖示一致的線條風格。<br>Top-bar icons are aligned on one centre line, and the machine and Path Preview icons are redrawn as line icons like the others.
- **Changed**　頂列按鈕的滑過、按下、停用與鍵盤焦點外觀各自清楚可辨，離線機器的名稱與燈號也更容易看見。<br>Hover, pressed, disabled and keyboard-focus states of the top-bar buttons are now clearly different, and an offline machine's name and status dot are easier to see.
- **Changed**　主選單每一列的高度與字級一致，較長的譯名會換行，選單過長時可以捲動。<br>Main-menu rows share one height and text size, long translated labels wrap, and a menu taller than the window scrolls.
- **Changed**　標準工具列各組按鈕之間的間距加大、組內縮小，視窗變窄時依實際寬度收合。<br>The standard toolbar now has smaller gaps inside a group than between groups, and collapses according to the space actually left.
- **Fixed**　修正網頁版以鍵盤操作時，主選單排在頂列所有按鈕之後才取得焦點的問題。<br>Fixed the web main menu receiving keyboard focus after every other top bar control.

| ID | 問題 | 優先 | 類型 | 決定 | 實作 | 備註 |
| --- | --- | --- | --- | --- | --- | --- |
| 92-1 | 檔名以視窗中心為錨，碰撞才平移 | P1 | 重新設計 | 實作 | 完成 |  |
| 92-2 | 將機器名稱收回圖示旁 | P1 | 間距 | 實作 | 完成 |  |
| 92-3 | 移除檔名額外字距 | P2 | 字級 | 實作 | 完成 |  |
| 92-4 | 縮短省略號與未儲存星號的距離 | P1 | 間距 | 實作 | 完成 |  |
| 92-5 | 統一機器與執行標籤的行盒 | P2 | 字級 | 實作 | 完成 |  |
| 92-6 | 機器名稱按可用寬度讓位 | P1 | 尺寸 | 實作 | 完成 |  |
| 92-7 | 統一深色列的按鈕外框 | P2 | 尺寸 | 實作 | 完成 |  |
| 92-8 | 校正主選單標誌與箭頭的合成中心 | P1 | 圖示 | 實作 | 完成 |  |
| 92-9 | 重繪工作預覽圖並校正圖心 | P1 | 圖示 | 實作 | 完成 |  |
| 92-10 | 補足手機首頁圖示的墨跡尺寸 | P1 | 尺寸 | 實作 | 完成 |  |
| 92-11 | 讓 Go 的圖槽與內距左右對稱 | P2 | 對齊 | 實作 | 完成 |  |
| 92-12 | 讓游標停留的範圍等於按鈕範圍 | P1 | 狀態 | 實作 | 完成 | 91-5：外觀調輕。 |
| 92-13 | 讓按下與滑過有不同回饋 | P1 | 狀態 | 實作 | 完成 | 91-5：外觀調輕。 |
| 92-14 | 讓鍵盤焦點圈維持全亮 | P1 | 狀態 | 實作 | 完成 |  |
| 92-15 | 提高深底停用工具的辨識度 | P1 | 色彩 | 實作 | 完成 | 91-5：外觀調輕。 |
| 92-16 | 停用的開始工作保留按鈕輪廓 | P1 | 層級 | 實作 | 完成 | 91-5：補上細節。 |
| 92-17 | 選單展開後保留觸發鍵的狀態 | P1 | 狀態 | 實作 | 完成 | 91-5：外觀調輕。 |
| 92-18 | 讓停用原因有不透字的底色 | P1 | 色彩 | 實作 | 完成 |  |
| 92-19 | 讓較長的停用說明向內展開 | P1 | 尺寸 | 實作 | 完成 |  |
| 92-20 | 區分提示的動作名稱與原因 | P2 | 字級 | 實作 | 完成 |  |
| 92-21 | 讓畫布上的工具提示共用襯底 | P1 | 一致性 | 實作 | 完成 |  |
| 92-22 | 修正鋼筆提示的孤行與文字起點 | P1 | 字級 | 實作 | 完成 |  |
| 92-23 | 主選單字列固定為同一個節距 | P1 | 尺寸 | 實作 | 完成 |  |
| 92-24 | 主選單面板對齊觸發鍵 | P2 | 間距 | 實作 | 完成 |  |
| 92-25 | 統一同級浮層的邊緣與圓角 | P2 | 一致性 | 實作 | 完成 | 91-5：外觀調輕。 |
| 92-26 | 快捷鍵退一階且保持右端齊線 | P2 | 層級 | 實作 | 完成 |  |
| 92-27 | 將核取符號放進獨立欄位 | P2 | 對齊 | 實作 | 完成 |  |
| 92-28 | 用同一筆畫呈現子選單箭頭 | P2 | 圖示 | 實作 | 完成 |  |
| 92-29 | 鍵盤所在列加內描邊 | P1 | 狀態 | 實作 | 完成 |  |
| 92-30 | 改正主選單按下時的文字對比 | P1 | 色彩 | 實作 | 完成 | 91-5：外觀調輕。 |
| 92-31 | 停用列與快捷鍵使用單一墨色 | P2 | 色彩 | 實作 | 完成 | 91-5：外觀調輕。 |
| 92-32 | Web 工具組內間距比組間小 | P1 | 間距 | 實作 | 完成 |  |
| 92-33 | 桌面工具列使用對稱邊距 | P2 | 間距 | 實作 | 完成 |  |
| 92-34 | 資料夾圖示向左收回圖心 | P2 | 圖示 | 實作 | 完成 |  |
| 92-35 | 排列下拉鍵給箭頭獨立的間距 | P2 | 間距 | 實作 | 完成 |  |
| 92-36 | 對齊選單兩條分隔線共用端點 | P2 | 對齊 | 實作 | 完成 |  |
| 92-37 | 儲存鍵的未儲存點避開焦點線 | P2 | 間距 | 實作 | 完成 |  |
| 92-38 | 抽屜標題與清單對齊左界 | P2 | 對齊 | 實作 | 完成 |  |
| 92-39 | 讓返回與關閉按鈕有相稱的觸控區 | P1 | 尺寸 | 實作 | 完成 |  |
| 92-40 | 抽屜兩層的標題採同一層級 | P2 | 字級 | 實作 | 完成 |  |
| 92-41 | 避免觸控後第一列殘留滑過底色 | P1 | 狀態 | 實作 | 完成 | 91-5：外觀調輕。 |
| 92-42 | 集中深色編輯器外框的底色 | P2 | 一致性 | 實作 | 完成 |  |
| 92-43 | 讓主選單的焦點順序與畫面相符 | P2 | 一致性 | 實作 | 完成 | 2026-12-11 實作（9a8c52c03）：網頁版主選單排在頂列鍵盤順序的第一個，與畫面位置一致。瀏覽器驗證確認一般頂列；緊湊頂列在正常操作中沒有出現，只以強制設定的方式檢查。 |
| 92-R1 | 機器與工作預覽圖示改為線框家族 | P1 | 圖示 | 實作 | 完成 |  |
| 92-R2 | 離線機器名稱與空心燈號對比不足 | P1 | 色彩 | 實作 | 完成 |  |
| 92-R3 | 漢堡線比同組標誌亮一階 | P2 | 色彩 | 實作 | 完成 |  |
| 92-R4 | 跨過 1024 時品牌標誌尺寸改變 | P2 | 一致性 | 實作 | 完成 |  |
| 92-R5 | 焦點藍 token 改為 #0074bf | P1 | 色彩 | 實作 | 完成 |  |
| 92-R6 | 雲端文件圖示過大且色值不在色盤 | P2 | 尺寸 | 實作 | 完成 |  |

### [93 設計精修：左側工具列與畫布](93-design-polish-left-toolbar-and-canvas.md)

共 52 項：實作 50（完成 50、部分 0、未實作 0），提案 0，撤回 2。Commit：2b164d0ac, 4fb2ba0af, 4911ca76f, dd622120a。

更新說明：

- **Changed**　繪圖提示與選取物件的路徑移到畫布上方的獨立一列，不再蓋住工作範圍。<br>Drawing hints and the selected object's path now have their own row above the canvas instead of covering the work area.
- **Changed**　畫布底部的解析度、計算時間與縮放控制有自己的空間，「符合視窗」會避開它們與圖層顏色列。<br>The resolution readout, time estimate and zoom control at the bottom of the canvas have their own space, and Fit to Window keeps clear of them and of the layer colour bar.
- **Changed**　左側工具列的圖示置中，滑過、按下與選取各有不同外觀；觸控裝置上的工具按鈕加大。<br>Icons in the left toolbar are centred, hover, pressed and selected look different from one another, and tool buttons are larger on touch devices.
- **Changed**　選取框、縮放與旋轉控制點、節點編輯使用同一個選取色；控制點不再像圖稿裡的黑色節點。<br>The selection box, resize and rotate handles and node editing use one selection colour, and handles no longer look like black nodes of the artwork.
- **Changed**　尺規的單位不再壓到刻度；縮放的加減按鈕不再看起來像停用。<br>The ruler's unit no longer sits on the tick labels, and the zoom plus and minus buttons no longer look disabled.
- **Fixed**　修正網頁版按 ⌘0／Ctrl+0 沒有「符合視窗」作用的問題。<br>Fixed ⌘0 / Ctrl+0 not fitting the canvas to the window in the web version.

| ID | 問題 | 優先 | 類型 | 決定 | 實作 | 備註 |
| --- | --- | --- | --- | --- | --- | --- |
| 93-1 | 按鈕中心偏離欄軸半格 | P2 | 對齊 | 實作 | 完成 |  |
| 93-2 | 圖示比按鈕高，觸控版反向偏移 | P1 | 對齊 | 實作 | 完成 |  |
| 93-3 | 高視窗的工具節距沒有落在格線 | P2 | 間距 | 實作 | 完成 |  |
| 93-4 | 觸控列首尾三鍵沿用滑鼠框 | P1 | 尺寸 | 實作 | 完成 |  |
| 93-5 | AI 創作圖示在工具列過重 | P1 | 圖示 | 實作 | 完成 |  |
| 93-6 | 產生器四格圖案比幾何工具大一圈 | P2 | 圖示 | 實作 | 完成 |  |
| 93-7 | 筆尖應以實際著墨校正 | P2 | 圖示 | 實作 | 完成 |  |
| 93-8 | 文字工具的三角落在按鈕外 | P1 | 對齊 | 實作 | 完成 |  |
| 93-9 | 課程數字太靠欄邊並遮住書頁 | P1 | 間距 | 實作 | 完成 |  |
| 93-10 | 課程徽章白字對比不足 | P1 | 色彩 | 實作 | 完成 | 91-5：顏色改回精修前。 |
| 93-11 | Beamy 開啟時的圖示低於形狀對比 | P1 | 色彩 | 實作 | 完成 | 91-5：顏色改回精修前。 |
| 93-12 | 滑鼠按下沒有獨立回饋 | P1 | 狀態 | 實作 | 完成 | 91-5：外觀調輕。 |
| 93-13 | 文字選擇器展開後缺少持續底色 | P1 | 狀態 | 實作 | 完成 | 91-5：外觀調輕。 |
| 93-14 | 兩行文字提示沒有主次 | P2 | 層級 | 實作 | 完成 |  |
| 93-15 | 文字浮層留白與反白未對齊 | P2 | 間距 | 實作 | 完成 |  |
| 93-16 | 浮層兩個選項同時出現灰底 | P1 | 狀態 | 實作 | 完成 | 91-5：外觀調輕。 |
| 93-17 | 尺規單位緊貼右欄並截斷刻度 | P1 | 間距 | 實作 | 完成 |  |
| 93-18 | 尺規單位與數字基線不同 | P2 | 字級 | 實作 | 完成 |  |
| 93-19 | 尺規轉角的兩條邊突然變淡 | P2 | 一致性 | 實作 | 完成 | 91-5：外觀調輕。 |
| 93-20 | 主格線的重量接近物件輪廓 | P2 | 層級 | 實作 | 完成 |  |
| 93-21 | 把提示與物件路徑放回文件外 | P1 | 重新設計 | 實作 | 完成 |  |
| 93-22 | 物件路徑的字距與白描邊過重 | P1 | 字級 | 實作 | 完成 |  |
| 93-23 | 鋼筆指引留下兩字尾行 | P1 | 字級 | 實作 | 完成 |  |
| 93-24 | 底部資訊需要自己的版面空間 | P0 | 重新設計 | 實作 | 完成 |  |
| 93-25 | 解析度讀值沉在控制列的底線 | P2 | 對齊 | 實作 | 完成 |  |
| 93-26 | 縮放加減看似停用 | P1 | 色彩 | 實作 | 完成 | 91-5：外觀調輕。 |
| 93-27 | 縮放的有效圖案不到時鐘的一半 | P1 | 圖示 | 實作 | 完成 |  |
| 93-28 | 窄畫布的縮放列比計時鍵薄 | P1 | 尺寸 | 實作 | 完成 |  |
| 93-29 | 負外距讓縮放鍵侵入內距 | P2 | 間距 | 實作 | 完成 |  |
| 93-30 | 計時與倍率按鈕懸停時沒有可見變化 | P1 | 狀態 | 實作 | 完成 | 91-5：外觀調輕。 |
| 93-31 | 計時焦點在白紙上消失 | P1 | 狀態 | 實作 | 完成 |  |
| 93-32 | 倍率選單越過編輯區並遮住加號 | P1 | 對齊 | 實作 | 完成 |  |
| 93-33 | 比例數字與百分號使用兩種排法 | P2 | 一致性 | 實作 | 完成 |  |
| 93-34 | 空白文件的計時鍵仍顯示可用 | P2 | 狀態 | 撤回 | — | 2026-12-11 複查：目前已有提示，空白畫布按計時按鈕會顯示 3 秒的「請先新增物件」，不會送出計算（`helpers/layer/checkContent.ts`，`TimeEstimationButton.spec.tsx` 已涵蓋），瀏覽器驗證也確認，不需修改。 |
| 93-35 | 縮放控制點看似文件的黑色節點 | P1 | 色彩 | 實作 | 完成 |  |
| 93-36 | 旋轉點的綠心帶入另一種狀態語意 | P1 | 色彩 | 實作 | 完成 |  |
| 93-37 | 控制點懸停時缺乏位置回饋 | P2 | 狀態 | 實作 | 完成 |  |
| 93-38 | 框選邊線實際比指定藍色淡 | P1 | 尺寸 | 實作 | 完成 |  |
| 93-39 | 多選物件輪廓仍使用舊藍 | P1 | 一致性 | 實作 | 完成 |  |
| 93-40 | 繪製與節點編輯沒有共用選取色 | P1 | 一致性 | 實作 | 完成 |  |
| 93-41 | 手機旋轉鈕的陰影比物件邊線重 | P2 | 一致性 | 實作 | 完成 |  |
| 93-42 | 尺寸標記的乘法與單位擠成一串 | P2 | 字級 | 實作 | 完成 |  |
| 93-43 | 桌面右鍵選單列高只剩一行字 | P1 | 間距 | 實作 | 完成 | 91-5：外觀調輕。 |
| 93-44 | 停用快捷鍵比停用指令還深 | P1 | 狀態 | 實作 | 完成 | 91-5：外觀調輕。 |
| 93-45 | 關閉母選單後仍殘留圖層子選單 | P0 | 狀態 | 實作 | 完成 |  |
| 93-46 | 手機工具列的漸層蓋過工具名稱 | P1 | 層級 | 撤回 | — | 24px 半遮的下一個項目提示可橫向捲動，採納複審退回。 |
| 93-47 | 手機重做的圖文中心偏左 | P2 | 對齊 | 實作 | 完成 |  |
| 93-R1 | 尺規負數使用連字號 | P2 | 字級 | 實作 | 完成 |  |
| 93-R2 | DPI 讀值在中文用半形冒號 | P2 | 一致性 | 實作 | 完成 |  |
| 93-R3 | 選取虛線在黑色描邊上斷成黑藍相間 | P2 | 色彩 | 實作 | 完成 |  |
| 93-R4 | 文字浮層底色與其他選單不同 | P2 | 一致性 | 實作 | 完成 | 91-5：外觀調輕。 |
| 93-R5 | 相機控制數值使用粗體 | P2 | 字級 | 實作 | 完成 |  |

### [94 設計精修：圖層清單與雷射參數](94-design-polish-layers-and-parameters.md)

共 52 項：實作 51（完成 47、部分 3、未實作 1），提案 0，撤回 1。Commit：c57de0838, 5ea0818f5, 7eee0a11b, d1020f6a0, 2b5a45ade, e7a755496, c64f71afb, ab3013986, 4911ca76f, dd622120a, 82accf096。

更新說明：

- **Changed**　新增圖層的按鈕移到圖層清單上方的固定位置，不再和最後一個圖層的選單擠在同一處。<br>The add-layer button has a fixed place above the layer list instead of sharing a spot with the last layer's menu.
- **Fixed**　修正很長的圖層名稱把一列撐成好幾行的問題：名稱改為單行並以省略號截斷，參數標題最多兩行。<br>Fixed a long layer name stretching its row over several lines: the name stays on one line with an ellipsis, and the parameter heading takes two lines at most.
- **Changed**　功率、速度、執行次數等參數的數值與單位靠右對齊，各欄位底線等長；參數名稱維持單行、不會在字中間斷開，名稱較長的語言改用略小的字級，說明圖示與數值留在同一列。<br>Values and units of Power, Speed, Pass Count and the other parameters end at the right edge on underlines of equal length. Parameter names stay on one line and are never cut inside a word, languages with long names use a slightly smaller label, and the help icon and the value stay on the same row.
- **Changed**　功率與速度滑桿改為帶光澤的軌道與有陰影的圓形握把，握把在滑鼠移入或拖曳時不再變大；輸入欄位的底線為細線，滑鼠移入時加深、編輯時顯示藍色粗線。<br>The Power and Speed sliders have a glossy rail and a round handle with a soft shadow that no longer grows on hover or while dragged. Input fields sit on a fine line that darkens under the pointer and turns into a thicker blue line while editing.
- **Changed**　圖層的選單列高加大；手機上圖層列與參數的觸控範圍加大。<br>Rows of the layer menu are taller, and on a phone layer rows and parameters have larger touch areas.
- **Changed**　加泰隆尼亞文、希臘文、西班牙文、法文、義大利文、葡萄牙文的「執行次數」、荷蘭文的「吹氣」與數種語言的「AM 密度」等參數名稱改用較短的說法，可在面板寬度內完整顯示；並修正捷克文、波蘭文、芬蘭文「背隙」的用詞、挪威文「高速 Z 軸」誤用荷蘭文，以及波蘭文一處錯字。<br>Pass Count in Catalan, Greek, Spanish, French, Italian and Portuguese, Air Assist in Dutch, AM density in several languages and a few other parameter names use shorter wording that fits the panel. Also corrected the word for backlash in Czech, Polish and Finnish, the Norwegian High-Speed Z Axis label that was in Dutch, and a Polish typo.
- **Changed**　圖層清單的顯示與鎖定圖示在未滑過時較淡，色塊有輕微的立體感；手機上圖層指令之間的間距加大。<br>In the layer list the visibility and lock icons are lighter until you point at the row and colour swatches have a slight lift; on phones the layer commands sit further apart.
- **Fixed**　修正按下「浮動面板」按鈕後面板縮成 300 px 高、遮住雷射參數的問題，浮出的面板現在維持停靠時的高度。<br>Fixed the Float panel button opening the panel in a 300 px box that hid the laser parameters; a floated panel now keeps its docked height.

| ID | 問題 | 優先 | 類型 | 決定 | 實作 | 備註 |
| --- | --- | --- | --- | --- | --- | --- |
| 94-1 | 新增鈕與圖層操作共用同一位置 | P0 | 重新設計 | 實作 | 完成 |  |
| 94-2 | 長圖層名稱把一列撐成三列高 | P0 | 尺寸 | 實作 | 完成 |  |
| 94-3 | 清單右端多出一個像素 | P2 | 對齊 | 實作 | 完成 |  |
| 94-4 | 模組圖形偏向名稱 | P1 | 圖示 | 實作 | 完成 | 91-5：補上細節。 |
| 94-5 | 選取列把眼睛焦點框一起反白 | P1 | 狀態 | 實作 | 完成 | 91-5：外觀調輕、補上細節。 |
| 94-6 | 新增圖示沒有穩定的按壓底色 | P2 | 狀態 | 實作 | 完成 |  |
| 94-7 | 分隔把手多算上下邊線 | P2 | 間距 | 實作 | 完成 | 91-5：外觀調輕。 |
| 94-8 | 分頁內距跟著根字級縮成奇數 | P2 | 間距 | 實作 | 完成 |  |
| 94-9 | 浮出與停靠箭頭重心不同 | P2 | 圖示 | 實作 | 完成 |  |
| 94-10 | 浮出群組的初始高度遮住參數 | P0 | 尺寸 | 實作 | 完成 | 2026-12-11 實作（82accf096）：按「浮動面板」後，浮出的面板維持停靠時的高度，瀏覽器驗證確認高度與位置；拖出分頁仍沿用原本的規則（停靠時的高度，最多半個視窗）。待產品負責人決定：浮出再停回後右側面板寬 300 px 而不是原本的 260 px，重新載入後也是如此；這是 2026-03 起可停靠版面的既有行為，不是這次修改造成的。 |
| 94-11 | 同一選單的命令太緊密 | P1 | 尺寸 | 實作 | 完成 |  |
| 94-12 | 刪除命令的紅字對比不足 | P1 | 色彩 | 實作 | 完成 |  |
| 94-13 | 色票浮層的色塊與上下間距失配 | P2 | 間距 | 實作 | 完成 |  |
| 94-14 | 長名稱佔滿黏附標頭 | P1 | 層級 | 實作 | 完成 |  |
| 94-15 | 標頭、預設、滑軌各有一條左線 | P1 | 對齊 | 實作 | 完成 |  |
| 94-16 | 預設工具的按鈕比圖示還侷促 | P1 | 尺寸 | 實作 | 完成 |  |
| 94-17 | 儲存與管理圖示視覺重量不一 | P2 | 圖示 | 實作 | 完成 |  |
| 94-18 | 材質測試按鈕靜止時像註解 | P1 | 層級 | 撤回 | — | 目前已有外框的選擇材質按鈕，工具靜止透明即可區隔兩者。 |
| 94-19 | 基本參數與進階標頭間距由兩處相加 | P2 | 間距 | 實作 | 完成 |  |
| 94-20 | 德文說明鈕落單且數值基線下沉 | P0 | 重新設計 | 實作 | 完成 | 91-5：外觀調輕。 |
| 94-21 | 數字和單位缺少固定欄線 | P1 | 對齊 | 實作 | 完成 |  |
| 94-22 | 數字基線比標籤低半個像素 | P2 | 對齊 | 實作 | 完成 |  |
| 94-23 | 底線太淡，難以辨識可輸入欄位 | P1 | 色彩 | 實作 | 部分完成 | 【2026-12-11 依產品負責人意見重做】底線改為 #cccccc 的細線（對 #f8f8f8 約 1.5:1，未達設計規格的 3:1），滑鼠移入 #8c8c8c，編輯時 2px #0074bf。理由：3:1 的灰線在這個面板顯得過硬。　原紀錄：Applied idle, hover, focus, and forced-color underlines to this area’s numeric fields. Shared callers await the global pass. global pass: packages/core/src/web/app/widgets/UnitInput.module.scss；【2026-12-11 依產品負責人意見重做】底線靜止時 #cccccc、滑鼠移入 #8c8c8c（設計規格為 #8c8c8c／#6b6b6b），編輯時 2px 焦點色不變。　原紀錄：Moved the editable underline to the UnitInput wrapper, spanning the suffix. It switches between 1px and 2px without changing box height; disabled and readonly inputs are excluded. Removed the duplicate layer-input underline. ConfigPanel retains its measured number and suffix slots. |
| 94-24 | 滑桿把手的靜止外緣過淡 | P1 | 色彩 | 實作 | 部分完成 | 【2026-12-11 依產品負責人意見重做】握把改為立體圓鈕：白到淺灰的漸層、0.5px 外緣與柔和陰影，各狀態固定 18px 不放大；鍵盤焦點另畫 2px 外框。不採用 2px 灰環。　原紀錄：Set the gradient handle to a 2px gray ring with a white center, a darker hover/drag state, and a separate keyboard focus ring. |
| 94-25 | 數值氣泡蓋住參數名稱與問號 | P0 | 狀態 | 實作 | 完成 |  |
| 94-26 | 警示與數值修正通知間距不一致 | P1 | 間距 | 實作 | 完成 |  |
| 94-27 | 偏好設定連結的藍字對比不足 | P1 | 色彩 | 實作 | 完成 | 91-5：顏色改回精修前。 |
| 94-28 | 區段標題與標籤混用點數與像素 | P2 | 字級 | 實作 | 完成 |  |
| 94-29 | 進階開關的按鈕溢出所屬列 | P1 | 尺寸 | 實作 | 完成 |  |
| 94-30 | 進階標頭留白落在可點範圍外 | P2 | 狀態 | 實作 | 完成 |  |
| 94-31 | Ador 模組列上下留白比參數列多一倍 | P1 | 間距 | 實作 | 完成 | 91-5：顏色改回精修前。 |
| 94-32 | 列印的色彩調整圖示看似停用 | P1 | 圖示 | 實作 | 完成 | 91-5：外觀調輕。 |
| 94-33 | 列印滑桿的文字值比數字小且靠邊 | P2 | 字級 | 實作 | 完成 |  |
| 94-34 | Promark 進階入口移入後藍字太淡 | P1 | 色彩 | 實作 | 完成 |  |
| 94-35 | Promark 填充標題與適用說明被拉開 | P1 | 層級 | 實作 | 完成 |  |
| 94-36 | 可選的內建預設在反白後更難讀 | P1 | 色彩 | 實作 | 完成 | 91-5：外觀調輕。 |
| 94-37 | 預設來源標籤搶過預設名稱 | P1 | 層級 | 實作 | 完成 | 91-5：外觀調輕。 |
| 94-38 | 管理清單外框和每列底線同時搶眼 | P2 | 層級 | 實作 | 完成 |  |
| 94-39 | 管理視窗工具的點擊範圍大小不一 | P2 | 尺寸 | 實作 | 完成 |  |
| 94-40 | 唯讀說明與數值對比過低 | P1 | 色彩 | 實作 | 完成 | 91-5：外觀調輕。 |
| 94-41 | 一般主要按鈕的小白字未達門檻 | P1 | 色彩 | 實作 | 完成 |  |
| 94-42 | 手機選取色使白字過淡 | P1 | 色彩 | 實作 | 完成 | 91-5：顏色改回精修前、外觀調輕。 |
| 94-43 | 手機圖層列的觸控區小於可見列 | P1 | 尺寸 | 實作 | 完成 |  |
| 94-44 | 手機底部參數名稱過小 | P1 | 字級 | 實作 | 完成 |  |
| 94-45 | 手機預設選單的列距是桌面密度 | P1 | 尺寸 | 實作 | 完成 |  |
| 94-46 | 雙層漸層讓滑軌比數值更醒目 | P2 | 層級 | 實作 | 未實作 | 【2026-12-11 依產品負責人意見重做】恢復原本的光澤覆層（軌道 6px、上亮下暗），這是原設計刻意做的立體感；警示刻線保留，改為 1px。　原紀錄：Removed the vertical overlay, retained the horizontal gradient stops, and drew a 2px marker at the warning percentage. |
| 94-47 | 啟用的下拉箭頭近似停用圖示 | P1 | 色彩 | 實作 | 完成 |  |
| 94-48 | 關閉的開關輪廓融入面板 | P1 | 色彩 | 實作 | 部分完成 | 【2026-12-11 依產品負責人意見重做】關閉的開關改為 #bfbfbf（未達 3:1），滑過 #8c8c8c；開啟維持藍色。　原紀錄：Changed enabled, unchecked switches to gray with separate hover and pressed colors across the panel and parameter dialogs. |
| 94-R1 | 列印滑桿需要清楚的填色段 | P1 | 色彩 | 實作 | 完成 | 91-5：外觀調輕。 |
| 94-R2 | 預設欄名與參數標籤字重一致 | P2 | 一致性 | 實作 | 完成 | 91-5：顏色改回精修前。 |
| 94-R3 | 管理視窗移除欄名後的半形冒號 | P2 | 一致性 | 實作 | 完成 | 91-5：外觀調輕。 |
| 94-R4 | 讓目前預設與材質按鈕依內容換行 | P1 | 尺寸 | 實作 | 完成 |  |

### [95 設計精修：物件面板與影像編輯視窗](95-design-polish-object-panel.md)

共 55 項：實作 54（完成 51、部分 2、未實作 0、91-5 撤回 1），提案 1，撤回 0。Commit：a425edb7b, fec7e0251, 953f5a25b, 4911ca76f, dd622120a, 97f73018a。

更新說明：

- **Changed**　重新設計物件面板的尺寸欄：數值靠左、單位固定在欄位右端，不再互相擠壓；面板太窄時，比例鎖會移到翻轉按鈕旁邊。<br>Redesigned the size fields in the Object panel: numbers stay left-aligned with the unit fixed at the right end of the field, and when the panel is narrow the ratio lock moves beside the flip buttons.
- **Fixed**　修正裁切圖片時，大張圖片的預覽把視窗撐高、底部按鈕整排跑出畫面的問題；調整視窗大小時也會保留已選的裁切範圍。<br>Fixed the crop dialog growing taller than the window with a large picture, which pushed its buttons off screen; a chosen crop area is now kept when the window is resized.
- **Changed**　物件面板的工具、選項與動作按鈕統一間距與高度。德文等較長的按鈕文字不再貼到邊框，半寬放不下時按鈕自成一列，不會從字中間切開。<br>Tools, options and action buttons in the object panel share one spacing and height. Longer button labels such as German ones no longer touch the border; a button whose label does not fit half the panel takes a row of its own instead of being cut inside a word.
- **Changed**　字型選單的樣張不再超出選項高度，展開時第一個字型完整顯示。<br>Font previews fit their rows and the first font is fully visible when the list opens.
- **Changed**　手機上的物件與圖層工具列在還能左右捲動時，邊緣會淡出提示。<br>On phones the object and layer tool strips fade at an edge while more tools can be scrolled into view.
- **Fixed**　修正德文介面的「物件」分頁仍顯示英文。<br>Fixed the Objects tab showing English in the German interface.
- **Fixed**　修正手機版物件面板中「轉換為路徑」與「轉換為圖片」兩個按鈕都顯示為「勾勒輪廓」的問題。<br>Fixed the To Path and To Image buttons both being labeled Outline in the object panel on phones.

| ID | 問題 | 優先 | 類型 | 決定 | 實作 | 備註 |
| --- | --- | --- | --- | --- | --- | --- |
| 95-1 | 空狀態讓「作。」單獨落行 | P2 | 字級 | 實作 | 完成 |  |
| 95-2 | 圖層與下方區段共用左緣 | P2 | 對齊 | 實作 | 完成 |  |
| 95-3 | 左右工具群的中心距不等 | P1 | 對齊 | 實作 | 完成 |  |
| 95-4 | 讓圖示盒中心落在按鈕中心 | P2 | 圖示 | 實作 | 完成 |  |
| 95-5 | 消除兩列之間累加的 1 px | P2 | 間距 | 實作 | 完成 |  |
| 95-6 | 淺藍外框在白底辨識度不足 | P1 | 狀態 | 實作 | 完成 |  |
| 95-7 | 提示氣泡遮住圖層和段標 | P2 | 層級 | 實作 | 完成 |  |
| 95-8 | 德文分頁標題混入英文 | P2 | 一致性 | 實作 | 完成 |  |
| 95-9 | 重排尺寸欄，留出數值和單位的獨立空間 | P1 | 重新設計 | 實作 | 完成 | 91-5：顏色改回精修前、外觀調輕。 |
| 95-10 | 數值與後綴相差一個像素 | P2 | 對齊 | 實作 | 完成 |  |
| 95-11 | 同一欄的尾零隨更新途徑變化 | P1 | 字級 | 實作 | 完成 |  |
| 95-12 | 底線難辨且滑過看不出正在指哪一欄 | P1 | 狀態 | 實作 | 部分完成 | Editable, read-only and disabled underline states are defined by the shared UnitInput stylesheet. global pass: packages/core/src/web/app/widgets/UnitInput.module.scss；【2026-12-11 依產品負責人意見重做】底線靜止時 #cccccc、滑鼠移入 #8c8c8c（設計規格為 #8c8c8c／#6b6b6b），編輯時 2px 焦點色不變。　原紀錄：Moved the editable underline to the UnitInput wrapper, spanning the suffix. It switches between 1px and 2px without changing box height; disabled and readonly inputs are excluded. Removed the duplicate layer-input underline. Forced-colors mode uses CanvasText and Highlight for the underline. 91-5：顏色改回精修前。 |
| 95-13 | 鎖定與解鎖只差鎖環缺口 | P1 | 狀態 | 實作 | 完成 | 91-5：顏色改回精修前。 |
| 95-14 | 統一相鄰小型輸入欄的高度 | P2 | 尺寸 | 實作 | 完成 |  |
| 95-15 | 選項標題與第一個控制項距離過大 | P2 | 間距 | 實作 | 完成 |  |
| 95-16 | 移除圖示盒的負邊距 | P2 | 對齊 | 實作 | 完成 | 91-5：外觀調輕。 |
| 95-17 | 共列的文字控制項中心不齊 | P1 | 對齊 | 實作 | 完成 |  |
| 95-18 | 字型樣張超過選單面高度 | P1 | 字級 | 實作 | 完成 |  |
| 95-19 | 展開時首筆只露出下半部 | P1 | 尺寸 | 實作 | 完成 |  |
| 95-20 | 開啟的圖示只靠顏色表示 | P1 | 狀態 | 實作 | 完成 | 91-5：顏色改回精修前。 |
| 95-21 | 關閉但可操作的軌道太像停用 | P1 | 狀態 | 實作 | 部分完成 | The off and hover colors for switches belong to the app-wide Ant Design theme. global pass: packages/core/src/web/app/router.tsx；【2026-12-11 依產品負責人意見重做】關閉的開關改為 #bfbfbf、滑過 #8c8c8c（設計規格為 #8c8c8c／#6b6b6b）；在 manifest.ts 的 switch-off、switch-off-hover。　原紀錄：Set the off/on switch tracks, handle and hover states at component scope. Replaced the layer panel and advanced modal's local switch colours. Added the stronger inner edge where the off switch sits on exposed gray. The feature controls inherit the shared switch states. |
| 95-22 | 滑塊與尚未填滿的軌道對比過低 | P1 | 色彩 | 實作 | 完成 | 91-5：顏色改回精修前。 |
| 95-23 | 德文動作幾乎貼到按鈕邊框 | P1 | 間距 | 實作 | 完成 |  |
| 95-24 | 密集工具鍵的底邊重影 | P2 | 層級 | 實作 | 完成 | 91-5：外觀調輕。 |
| 95-25 | 取消行內基線造成的光學上浮 | P2 | 圖示 | 實作 | 完成 |  |
| 95-26 | 修正兩枚共用圖示的右上偏心 | P1 | 圖示 | 實作 | 完成 |  |
| 95-27 | 懸停將原本清楚的文字沖淡 | P1 | 色彩 | 實作 | 完成 |  |
| 95-28 | 兩個模式需要更清楚的選取指示 | P1 | 狀態 | 實作 | 完成 |  |
| 95-29 | 相鄰數值欄的單位分隔線不同軸 | P2 | 對齊 | 實作 | 完成 |  |
| 95-30 | 指定中心的文字按鈕太靠近下一組 | P2 | 間距 | 實作 | 完成 |  |
| 95-31 | 正常讀數和越界警示同時整行變紅 | P1 | 層級 | 實作 | 完成 |  |
| 95-32 | 白色小字配預設主藍未達文字對比 | P1 | 色彩 | 實作 | 完成 |  |
| 95-33 | 偏移距離前的分隔造成過大的斷點 | P2 | 間距 | 實作 | 完成 |  |
| 95-34 | 毫米貼住輸入框右邊 | P1 | 對齊 | 實作 | 完成 |  |
| 95-35 | 釐清暫存輸入與預覽所用數值 | P1 | 狀態 | 保留為提案 | — | 草稿即時驗證改變提交行為，須產品負責人決定。 對照 41-array-rect-empty-field-crop-1440-zh.png。 |
| 95-36 | 預覽撐高視窗，底部按鈕整排出界 | P0 | 重新設計 | 實作 | 完成 | 91-5：顏色改回精修前。 |
| 95-37 | 裁剪把手的邊界隨底圖改色 | P2 | 圖示 | 實作 | 完成 |  |
| 95-38 | 曲線下方細字對比不足 | P1 | 色彩 | 實作 | 完成 | 91-5：顏色改回精修前。 |
| 95-39 | 同一暫時檢視使用不同按鈕輪廓 | P2 | 一致性 | 實作 | 完成 | 91-5：外觀調輕。 |
| 95-40 | 淺色端點在亮部消失 | P1 | 圖示 | 實作 | 完成 | 91-5：外觀調輕。 |
| 95-41 | 透明棋盤比原圖更搶眼 | P1 | 層級 | 實作 | 完成 |  |
| 95-42 | 返回文字比小字最低對比更淡 | P1 | 色彩 | 實作 | 完成 |  |
| 95-43 | 細藍字對白底不夠清楚 | P1 | 色彩 | 實作 | 完成 |  |
| 95-44 | 比例鎖縮成 14 px 寬的細縫 | P1 | 尺寸 | 實作 | 完成 | 91-5：顏色改回精修前。 |
| 95-45 | 手機工具標籤在淺底對比不足 | P1 | 色彩 | 實作 | 完成 | 91-5：顏色改回精修前。 |
| 95-46 | 點擊區可放寬，從項目間隙取回空間 | P2 | 間距 | 實作 | 完成 |  |
| 95-47 | 工具帶延伸到螢幕外卻沒有邊緣提示 | P1 | 狀態 | 實作 | 完成 |  |
| 95-48 | 兩項轉換都顯示「勾勒輪廓」 | P1 | 一致性 | 實作 | 完成 | 2026-12-11 實作（97f73018a）：手機版物件面板的兩個按鈕改為「轉換為路徑」與「轉換為圖片」，沿用既有名稱，沒有新增用語；瀏覽器驗證在 375 與 600 px 寬度確認。 |
| 95-R1 | 動作圖示混用實心與線框 | P2 | 圖示 | 實作 | 完成 |  |
| 95-R2 | 手機啟用色用焦點藍且小字對比不足 | P1 | 色彩 | 實作 | 完成 | 91-5：顏色改回精修前。 |
| 95-R3 | 面板常駐捲軸會吃掉 Windows 的內容寬 | P2 | 尺寸 | 實作 | 完成 |  |
| 95-R4 | 選項數值欄寬與圖層參數欄不一致 | P2 | 一致性 | 實作 | 完成 | 91-5：外觀調輕。 |
| 95-R5 | 數字靠左、單位釘右，與圖層參數列相反 | P1 | 一致性 | 實作 | 撤回（91-5） | 91-5：產品負責人決定物件面板的數字維持靠左，這一項的作法已撤回。 |
| 95-R6 | 說明鍵焦點環 1px 且用舊藍 | P2 | 狀態 | 實作 | 完成 |  |
| 95-R7 | 圖片對話框尺寸只在開啟時算一次 | P1 | 尺寸 | 實作 | 完成 |  |

### [96 設計精修：對話框、提示訊息與偏好設定](96-design-polish-dialogs-and-preferences.md)

共 64 項：實作 59（完成 57、部分 2、未實作 0），提案 4，撤回 1。Commit：3806b07fc, 226403675, 4911ca76f, dd622120a。

更新說明：

- **Changed**　對話框的關閉圖示與標題對齊；手機上各對話框的左右邊界一致。<br>The close icon of a dialog lines up with its title, and dialogs on a phone share one side margin.
- **Changed**　提示訊息的圖示、文字、勾選項與連結對齊在同一欄；三個按鈕並排放不下時改為直排，高度足夠點按。<br>In alerts the icon, message, checkbox and links line up in one column; three buttons that do not fit in a row stack, tall enough to tap.
- **Fixed**　修正畫面上方的通知訊息蓋住檔名的問題：通知改從頂列下方出現。<br>Fixed toast messages covering the file name: they now appear below the top bar.
- **Changed**　進度對話框的寬度固定，不再在等待較久時突然變寬；進度條維持由藍到綠的漸層並加上光澤，等待中的轉圈圖示改用同一組顏色。<br>Progress dialogs keep one width instead of widening after a long wait; the progress bar keeps its blue-to-green gradient and gains a soft gloss, and the waiting spinner uses the same colours.
- **Changed**　偏好設定的「一般」頁把相關設定放在同一張卡片，每一列高度一致、控制項靠右對齊；平板寬度下側欄變窄，表單不再被擠壓。<br>The General page of Preferences groups related settings in one card with equal row heights and right-aligned controls; at tablet widths the sidebar narrows so the form is not squeezed.
- **Changed**　「關於 Beam Studio」重新排版：版本資訊與授權說明分開，手機上按鈕改為全寬直排。<br>About Beam Studio is laid out again: version details and the licence text are separate, and on a phone the buttons stack at full width.
- **Changed**　手機上「文件設定」與「鍵盤快捷鍵」的頁尾按鈕加高到 40 px，和其他對話框一致。<br>On a phone the footer buttons of Document Settings and Keyboard Shortcuts are 40 px tall, like other dialogs.

| ID | 問題 | 優先 | 類型 | 決定 | 實作 | 備註 |
| --- | --- | --- | --- | --- | --- | --- |
| 96-1 | 關閉圖示比標題高 4 px | P1 | 對齊 | 實作 | 完成 |  |
| 96-2 | 主按鈕移入後白字對比降至 2.99 | P1 | 色彩 | 實作 | 完成 |  |
| 96-3 | 淺藍焦點框在灰底上消失 | P1 | 狀態 | 實作 | 完成 |  |
| 96-4 | 空白欄位與未勾選框的邊界太淡 | P1 | 色彩 | 實作 | 部分完成 | global pass: packages/core/src/web/app/router.tsx；【2026-12-11 依產品負責人意見重做】欄位、下拉選單與核取方塊的邊線改為 #cccccc（設計規格為 #8c8c8c），下拉箭頭維持 #8c8c8c；滑鼠移入與焦點狀態不變。集中在 designTokens/manifest.ts 的 control-border-raised，可一處改回。　原紀錄：Mapped outlined fields, select arrows and unchecked checkboxes to the raised functional border and the exposed gray surface to control-border. Removed ConfigPanel's arrow colour. Focus uses the visible control and status edges retain the severity colour. Both hosts now leave the border and background of Ant text inputs to their component theme. |
| 96-5 | 關閉的開關看起來像停用 | P1 | 狀態 | 實作 | 部分完成 | global pass: packages/core/src/web/app/router.tsx；【2026-12-11 依產品負責人意見重做】關閉的開關改為 #bfbfbf、滑過 #8c8c8c（設計規格為 #8c8c8c／#6b6b6b）；在 manifest.ts 的 switch-off、switch-off-hover。　原紀錄：Set the off/on switch tracks, handle and hover states at component scope. Replaced the layer panel and advanced modal's local switch colours. Added the stronger inner edge where the off switch sits on exposed gray. Both hosts use the stronger functional border for switches directly on the app gray. |
| 96-6 | 相鄰視窗的手機邊界來回跳動 | P1 | 一致性 | 實作 | 完成 |  |
| 96-7 | 啟動同意圖佔了一整列空間 | P2 | 間距 | 實作 | 完成 |  |
| 96-8 | 單字按鈕比其他確認鍵窄 | P2 | 尺寸 | 實作 | 完成 | 91-5：顏色改回精修前。 |
| 96-9 | 選單左緣隨機型名稱移動 | P1 | 對齊 | 實作 | 完成 |  |
| 96-10 | 欄位與線條落在小數座標 | P2 | 間距 | 實作 | 完成 | 91-5：顏色改回精修前。 |
| 96-11 | 標題與前後群組等距 | P2 | 層級 | 實作 | 完成 |  |
| 96-12 | 更新提示與欄名搶同一層級 | P2 | 字級 | 實作 | 完成 |  |
| 96-13 | 摘要斜體讓中文與數字的軸線分離 | P2 | 字級 | 實作 | 完成 |  |
| 96-14 | 藍色模式名稱對白底不足 | P1 | 色彩 | 實作 | 完成 | 91-5：顏色改回精修前。 |
| 96-15 | 齒輪與相鄰說明鈕點擊面積不一 | P1 | 尺寸 | 實作 | 完成 | 91-5：顏色改回精修前。 |
| 96-16 | 同名開關呈現看似相反的值 | P1 | 一致性 | 保留為提案 | — | 複核同意，採用原規格。 |
| 96-17 | 一般設定四列共用一張卡 | P1 | 重新設計 | 實作 | 完成 | 91-5：外觀調輕。 |
| 96-18 | 導覽藍與選項的選中語意分歧 | P1 | 狀態 | 實作 | 完成 | 91-5：顏色改回精修前。 |
| 96-19 | 側欄的列距逐行偏離 4 px 格線 | P2 | 間距 | 實作 | 完成 |  |
| 96-20 | 分類標題底緣落在 .42 px | P2 | 字級 | 實作 | 完成 |  |
| 96-21 | 內嵌卡片與浮動視窗都帶投影 | P2 | 層級 | 實作 | 完成 | 91-5：外觀調輕。 |
| 96-22 | 同卡的單行列高從 40 到 57 px | P1 | 間距 | 實作 | 完成 | 91-5：外觀調輕。 |
| 96-23 | 說明行把開關推離欄名 | P1 | 對齊 | 實作 | 完成 |  |
| 96-24 | 同級標籤行高與欄值不同 | P2 | 字級 | 實作 | 完成 |  |
| 96-25 | 同窗的 IP 欄比其他輸入欄高 8 px | P2 | 尺寸 | 實作 | 完成 | 91-5：顏色改回精修前。 |
| 96-26 | 平板設定表單被固定側欄吃掉三分之一 | P1 | 尺寸 | 實作 | 完成 |  |
| 96-27 | 偏好設定的按鈕間隔較其他視窗寬 | P2 | 間距 | 實作 | 完成 |  |
| 96-28 | 放棄變更的問題句缺少標題層級 | P2 | 層級 | 實作 | 完成 |  |
| 96-29 | 手機分類標籤比動作鍵更擁擠 | P2 | 尺寸 | 實作 | 完成 | 91-5：顏色改回精修前。 |
| 96-30 | 圖示中心比訊息首行低 3 px | P1 | 對齊 | 實作 | 完成 |  |
| 96-31 | 補充動作落在圖示欄下方 | P1 | 對齊 | 實作 | 完成 |  |
| 96-32 | 外部連結的箭頭距離算了兩次 | P2 | 圖示 | 實作 | 完成 |  |
| 96-33 | 三個決策按鈕高度只剩 24 px | P1 | 尺寸 | 實作 | 完成 | 91-5：顏色改回精修前。 |
| 96-34 | 錯誤代碼的灰字比同欄提示更淡 | P1 | 色彩 | 實作 | 完成 | 91-5：顏色改回精修前。 |
| 96-35 | 路徑在檔名首字母後斷行 | P2 | 字級 | 撤回 | — | 任意 HTML／ReactNode 共用此處，既有斷行已防溢出，插字可能改變複製結果。 |
| 96-36 | 警示與浮動訊息採同一組狀態色 | P1 | 色彩 | 實作 | 完成 |  |
| 96-37 | 進度比例與條尾距離過大 | P2 | 對齊 | 實作 | 完成 | 91-5：補上細節、外觀調輕。 |
| 96-38 | 未完成的進度已漸變成成功綠 | P1 | 色彩 | 實作 | 完成 | 91-5：顏色改回精修前、補上細節。 |
| 96-39 | 單行小技巧下方多留一行空白 | P2 | 間距 | 實作 | 完成 | 91-5：外觀調輕。 |
| 96-40 | 等待變久後卡片才突然變寬 | P1 | 尺寸 | 實作 | 完成 | 91-5：補上細節。 |
| 96-41 | 隱藏的按鈕仍留下操作列邊距 | P2 | 間距 | 實作 | 完成 |  |
| 96-42 | 第一則通知蓋住文件名稱 | P0 | 層級 | 實作 | 完成 |  |
| 96-43 | 每則訊息之間留出過大的空帶 | P2 | 間距 | 實作 | 完成 |  |
| 96-44 | 將版本識別與授權說明分行排版 | P1 | 重新設計 | 實作 | 完成 | 91-5：顏色改回精修前。 |
| 96-45 | 登入供應商按鈕右緣短 1 px | P2 | 對齊 | 實作 | 完成 |  |
| 96-46 | 登入說明及選項字體另成一套 | P2 | 字級 | 實作 | 完成 | 91-5：顏色改回精修前。 |
| 96-47 | 勾選框沒有對齊輸入欄 | P2 | 對齊 | 實作 | 完成 |  |
| 96-48 | 帳號登入沿用了購買按鈕的黃色 | P1 | 一致性 | 保留為提案 | — | 帳號與付費共用品牌殼，黑字對黃底 14.57:1；色彩角色由產品與品牌決定。 |
| 96-49 | 插圖前後留白壓過方案說明 | P1 | 層級 | 實作 | 完成 |  |
| 96-50 | 替代鍵位的小灰字未達文字對比 | P1 | 色彩 | 實作 | 完成 | 91-5：顏色改回精修前。 |
| 96-51 | 編號與多行更新說明節奏不一 | P2 | 字級 | 實作 | 完成 |  |
| 96-52 | 不再顯示與閱讀動作離得太遠 | P2 | 間距 | 實作 | 完成 |  |
| 96-53 | 輸入框到操作列的距離加倍 | P2 | 間距 | 實作 | 完成 |  |
| 96-54 | 零分狀態的星形幾乎融入白底 | P1 | 圖示 | 實作 | 完成 | 91-5：外觀調輕。 |
| 96-55 | 社群說明行距太緊，連結太淡 | P1 | 字級 | 實作 | 完成 | 91-5：顏色改回精修前。 |
| 96-56 | 簡短教學被固定的說明高度撐散 | P2 | 間距 | 實作 | 完成 |  |
| 96-57 | 淺灰步驟字在灰底未達 AA | P1 | 色彩 | 實作 | 完成 | 91-5：顏色改回精修前。 |
| 96-58 | 全頁說明繼承了低對比灰字 | P1 | 色彩 | 實作 | 完成 | Set guide body copy and numbered IP instructions to #333 at 14/22px, and the step counter to tertiary gray. The current guide has no separate image-caption elements to recolour.；Dropped by specification. The troubleshooting page already has the settled body and step-number styles and has no separate caption element.；2026-12-11 複查：說明文字與步驟編號已符合規格，原本列為部分完成只因為頁面沒有獨立的圖說元素可改色，改列為完成。 |
| 96-R1 | 齒輪與問號是兩套圖示語言 | P2 | 圖示 | 實作 | 完成 |  |
| 96-R2 | Alert 訊息另寫了一份缺 Open Sans 的字型堆疊 | P2 | 字級 | 實作 | 完成 |  |
| 96-R3 | 新數字欄與其他數字欄規格不一 | P1 | 一致性 | 實作 | 完成 |  |
| 96-R4 | 手機直排時破壞性動作排在最上方 | P2 | 層級 | 保留為提案 | — | 三鍵重新排序會改變觸及、Tab 與讀屏順序。 |
| 96-R5 | 問句在 375 寬只剩「嗎？」掉到第二行 | P2 | 字級 | 實作 | 完成 |  |
| 96-R6 | 手機標題「設定」與桌面「偏好設定」不同名 | P2 | 一致性 | 保留為提案 | — | 兩個標題引用不同語言鍵，統一名稱需產品核定。 |

### [97 設計精修：功能工具（元素、產生器、AI 創作、工作預覽等）](97-design-polish-feature-tools.md)

共 61 項：實作 61（完成 61、部分 0、未實作 0），提案 0，撤回 0。Commit：117d8a724, fec7e0251, 194940dbe, 4911ca76f, dd622120a。

更新說明：

- **Changed**　盒子、條碼／QR Code、鑰匙圈、拼圖、印章與杯墊名牌六個產生器改用同一個版面：標題列、預覽區、固定寬度的設定欄與頁尾按鈕的位置一致；材質測試與 AI 生成沿用相同的間距與字級。<br>The box, barcode / QR code, key chain, puzzle, stamp and coaster / name-tag generators share one layout: the header, the preview, a settings column of fixed width and the footer buttons are in the same place in each. Material test and AI generation follow the same spacing and type sizes.
- **Fixed**　修正幾個設定被截斷或擠出畫面的問題：平板上盒子產生器的單位與下拉箭頭、條碼表單的「文字」開關、手機拼圖的預覽模式按鈕、圖示選擇器的第三列，以及德文的切割／雕刻分段選項。<br>Fixed settings that were cut off or pushed out of view: units and dropdown arrows in the box generator on tablets, the Text switch in the code form, the preview-mode buttons of the puzzle generator on phones, the third row of the icon picker, and the Cut / Engrave choice in German.
- **Changed**　盒子產生器的寬、高、深排成一組，尺寸與接合設定的間距一致，「蓋子」開關與名稱在同一列；產生器對話框加高到可完整顯示所有設定；800 px 以下的視窗不再把預覽縮成很小一塊。<br>The Box Generator groups width, height and depth, spaces the size and joint settings evenly and keeps the Lid switch on its label's row. Generator dialogs are tall enough to show every setting, and windows under 800 px no longer shrink the preview to a small block.
- **Changed**　「元素」面板的縮圖、段落標題與登入列對齊同一個左緣，分類之間的留白縮小。<br>Thumbnails, section titles and the sign-in row in Elements share one left edge with less space between categories.
- **Changed**　路徑預覽的播放與停止按鈕、時間軸的可拖曳範圍加大；Beamy 對話的傳送與結束按鈕大小一致。<br>Play and stop in Path Preview and the draggable part of its timeline are larger, and Send and End in the Beamy chat are the same size.

| ID | 問題 | 優先 | 類型 | 決定 | 實作 | 備註 |
| --- | --- | --- | --- | --- | --- | --- |
| 97-1 | 工具列圖形比按鈕中心低 1 px | P2 | 圖示 | 實作 | 完成 | Centered the Beamy artwork using viewBox="0 -0.625 32 32". global pass: packages/core/src/web/app/components/beambox/LeftPanel/components/LeftPanelButton.module.scss；2026-12-11 複查：工具鈕已改為垂直置中，Beamy 圖稿已調整，改列為完成；2× 截圖的量測沒有做。 |
| 97-2 | 抽屜把手的箭尖偏向接縫 | P2 | 對齊 | 實作 | 完成 |  |
| 97-3 | 同類抽屜的標題列高差 8 px | P1 | 一致性 | 實作 | 完成 |  |
| 97-4 | 分類選單到搜尋鈕多留了 4 px | P2 | 間距 | 實作 | 完成 |  |
| 97-5 | 搜尋與關閉的墨跡略高且外觀權重不一 | P2 | 圖示 | 實作 | 完成 |  |
| 97-6 | 縮圖、段標與登入列沒有共同左緣 | P1 | 對齊 | 實作 | 完成 |  |
| 97-7 | 段標上下留白吃掉第二個分類的高度 | P1 | 間距 | 實作 | 完成 |  |
| 97-8 | 登入橫幅與開始工作同時以黃色搶焦點 | P1 | 層級 | 實作 | 完成 | 91-5：顏色改回精修前。 |
| 97-9 | 縮圖按下與滑入共用同一個邊框 | P2 | 狀態 | 實作 | 完成 |  |
| 97-10 | 搜尋建議內的小字藍未達文字對比 | P1 | 色彩 | 實作 | 完成 |  |
| 97-11 | 列名與說明在桌面讀成同一層 | P2 | 字級 | 實作 | 完成 | 91-5：外觀調輕。 |
| 97-12 | 列的按下色退回白底 | P1 | 狀態 | 實作 | 完成 | 91-5：外觀調輕。 |
| 97-13 | 統一預覽、設定與頁尾的配置 | P1 | 重新設計 | 實作 | 完成 |  |
| 97-14 | 白字藍底的主要按鈕對比不足 | P1 | 色彩 | 實作 | 完成 |  |
| 97-15 | 平板設定欄的單位及下拉箭頭被切掉 | P0 | 尺寸 | 實作 | 完成 |  |
| 97-16 | 尺寸與接合的間隔忽大忽小 | P1 | 間距 | 實作 | 完成 |  |
| 97-17 | 工作範圍另外縮排且灰字過淡 | P1 | 色彩 | 實作 | 完成 | 91-5：顏色改回精修前。 |
| 97-18 | 3D 工具的說明圖示大小由外距決定 | P2 | 圖示 | 實作 | 完成 |  |
| 97-19 | 條碼表單在「文字」開關中間截斷 | P0 | 尺寸 | 實作 | 完成 |  |
| 97-20 | 縮放工具的按鈕扁且數字太小 | P1 | 尺寸 | 實作 | 完成 |  |
| 97-21 | 手機拼圖的兩枚預覽模式只露頂邊 | P0 | 尺寸 | 實作 | 完成 |  |
| 97-22 | 手機拼圖的造型帶沿用桌面縮圖尺寸 | P1 | 尺寸 | 實作 | 完成 |  |
| 97-23 | 圖示選擇器只露出第三列的細邊 | P0 | 尺寸 | 實作 | 完成 |  |
| 97-24 | 已選圖示的移除叉號只有 6 px 墨跡 | P1 | 圖示 | 實作 | 完成 |  |
| 97-25 | 手機鑰匙圈內容右側多出一條空帶 | P1 | 對齊 | 實作 | 完成 |  |
| 97-26 | 手機鑰匙圈的模式切換比作品還搶眼 | P1 | 層級 | 實作 | 完成 |  |
| 97-27 | 三種預覽尺寸牌像三種不同物件 | P2 | 一致性 | 實作 | 完成 |  |
| 97-28 | 尺寸字串的乘號與單位黏字不一致 | P2 | 字級 | 實作 | 完成 |  |
| 97-29 | 拼圖滑桿列有兩層額外垂直留白 | P2 | 間距 | 實作 | 完成 |  |
| 97-30 | 印章圖例預留固定 100 px 造成圖案下沉 | P1 | 對齊 | 實作 | 完成 |  |
| 97-31 | 圖例的符號與文字縮得太小 | P2 | 字級 | 實作 | 完成 |  |
| 97-32 | 字型設定在灰底內對比不足 | P1 | 色彩 | 實作 | 完成 |  |
| 97-33 | 德文切割與雕刻分段斷成上下兩截 | P0 | 尺寸 | 實作 | 完成 |  |
| 97-34 | 雙軸參數欄寬不足且文字設定未對齊 | P1 | 對齊 | 實作 | 完成 |  |
| 97-35 | 副標與軸標題的灰階低於文字門檻 | P1 | 色彩 | 實作 | 完成 |  |
| 97-36 | 工作範圍的數字與單位拆行 | P2 | 字級 | 實作 | 完成 |  |
| 97-37 | 樣式卡比下方必填表單更醒目 | P1 | 層級 | 實作 | 完成 |  |
| 97-38 | 提示詞範例文字過淡 | P1 | 色彩 | 實作 | 完成 | 91-5：顏色改回精修前。 |
| 97-39 | 尺寸選取的小字跟著圖框染淺藍 | P1 | 色彩 | 實作 | 完成 | 91-5：顏色改回精修前。 |
| 97-40 | 兩排尺寸選擇的欄距忽寬忽窄 | P2 | 間距 | 實作 | 完成 |  |
| 97-41 | 解析度副標小於其他輔助數值 | P2 | 字級 | 實作 | 完成 |  |
| 97-42 | 登入說明與生成按鈕左邊線相差 4 px | P2 | 對齊 | 實作 | 完成 |  |
| 97-43 | 樣式選取卡雙重實線重於鍵盤焦點 | P2 | 狀態 | 實作 | 完成 | 91-5：顏色改回精修前。 |
| 97-44 | 載入中的頂部留下無標籤藍條 | P1 | 狀態 | 實作 | 完成 |  |
| 97-45 | 機型列與免責列像不同來源的框 | P2 | 一致性 | 實作 | 完成 |  |
| 97-46 | 估時鈕在白色工作區看不見白焦點框 | P1 | 狀態 | 實作 | 完成 |  |
| 97-47 | 播放與停止貼邊且沒有底板回饋 | P1 | 狀態 | 實作 | 完成 |  |
| 97-48 | 時間軸可拖曳區與未播放軌過細淡 | P1 | 尺寸 | 實作 | 完成 |  |
| 97-49 | 開關和標籤離得比其他控制組遠 | P1 | 間距 | 實作 | 完成 |  |
| 97-50 | 傳送與結束兩顆按鈕看似不同尺寸系統 | P1 | 尺寸 | 實作 | 完成 |  |
| 97-51 | 登入表單的第三方按鈕右緣短 1 px | P2 | 對齊 | 實作 | 完成 | global pass: packages/core/src/web/app/components/dialogs/FluxIdLogin.module.scss (shared third-party login buttons).；2026-12-11 複查：`FluxIdLogin.module.scss` 已是寬度 100%、最小高度 40px、圓角 6px、圖示位置 12px（4911ca76f），改列為完成；瀏覽器內 1px 的量測沒有做。 |
| 97-52 | 精準對位提示把設定名稱從中間折斷 | P2 | 字級 | 實作 | 完成 |  |
| 97-53 | 旋轉軸設定的標題與首列相隔過遠 | P2 | 間距 | 實作 | 完成 |  |
| 97-R1 | 分頁作用中粗體改變字寬 | P2 | 狀態 | 實作 | 完成 |  |
| 97-R2 | 新元件的輔助小字仍用 #7c7c7c | P1 | 色彩 | 實作 | 完成 |  |
| 97-R3 | 取消獨自在頁尾起始側 | P1 | 一致性 | 實作 | 完成 |  |
| 97-R4 | 可收合群組有三種外觀 | P1 | 一致性 | 實作 | 完成 |  |
| 97-R5 | 選擇最愛與完成是 24px 小按鈕 | P2 | 尺寸 | 實作 | 完成 |  |
| 97-R6 | 800px 以下預覽縮成 160px | P1 | 尺寸 | 實作 | 完成 |  |
| 97-R7 | 3D 預覽框與其他預覽外觀不同 | P2 | 一致性 | 實作 | 完成 |  |
| 97-R8 | 寬高深分三列佔高且不成組 | P1 | 重新設計 | 實作 | 完成 |  |

### [98 設計精修：首頁與首次設定](98-design-polish-welcome-and-first-run.md)

共 57 項：實作 54（完成 54、部分 0、未實作 0），提案 3，撤回 0。Commit：730c6d65e, 4136bc5d2, 4911ca76f, dd622120a。

更新說明：

- **Changed**　首頁的開始卡片在各種視窗寬度下排成整齊的列，同一列的卡片等寬等高；範例輪播的箭頭與頁點移到圖片下方，不再壓住標題。<br>The start cards on Welcome form even rows at every window width, with equal card sizes in a row; the carousel's arrows and page dots sit below the picture instead of over its title.
- **Changed**　首次設定與「新增機器」對話框共用同一個版面：步驟指示、插圖、說明與頁尾按鈕的位置固定，換頁或切換測試狀態時按鈕不再移動。<br>First-run setup and the Add Machine dialog share one layout: the step indicator, illustration, instructions and footer buttons stay in place between pages and while the connection test changes state.
- **Changed**　選擇機型的卡片依視窗寬度排成四欄並置中最後一列；連線方式的四個圖示重繪成相同的線條粗細。<br>Machine model cards are laid out in four columns with the last row centred, and the four connection-type icons are redrawn with one line weight.
- **Changed**　連線教學改為有編號的步驟，換行後編號與文字不再混在一起；IP 輸入欄的範例與輸入文字大小一致。<br>Connection guides are numbered steps whose numbers stay apart from wrapped text, and the IP field uses one text size for its example and for what you type.
- **Fixed**　修正手機與平板上的幾個破版：FLUX 101 課程播放器被目錄擠成縮圖、Promark 光源圖被壓成細條、參數表的欄名逐字直排、四階段進度文字被截斷。<br>Fixed several broken layouts on phones and tablets: the FLUX 101 player squeezed to a thumbnail by its contents list, the Promark laser-source picture squashed into a strip, parameter labels wrapping one character per line, and the four-stage progress labels cut off.
- **Changed**　首頁的開始卡片滑過時變亮並輕輕浮起，「新增專案」卡片加上光澤；「校正相機」不再和「離開」長得一樣。<br>Start cards on Welcome brighten and lift slightly under the pointer and the New Project card has a soft gloss; Calibrate Camera no longer looks the same as the exit button.

| ID | 問題 | 優先 | 類型 | 決定 | 實作 | 備註 |
| --- | --- | --- | --- | --- | --- | --- |
| 98-1 | 手機頁首三個圖示鈕大小不一 | P1 | 尺寸 | 實作 | 完成 |  |
| 98-2 | 深灰頁首的鍵盤外框對比不足 | P1 | 狀態 | 實作 | 完成 |  |
| 98-3 | 導覽選取文字的藍色太淺 | P1 | 色彩 | 實作 | 完成 | 91-5：顏色改回精修前。 |
| 98-4 | 選單與卡片的焦點線分成兩色 | P2 | 一致性 | 實作 | 完成 |  |
| 98-5 | 書本與 Beamy 在圖示欄顯小 | P2 | 圖示 | 實作 | 完成 |  |
| 98-6 | 未登入說明與導覽爭奪注意力 | P1 | 層級 | 實作 | 完成 | 91-5：補上細節。 |
| 98-7 | 五張開始卡在中寬度失去節奏 | P1 | 重新設計 | 實作 | 完成 |  |
| 98-8 | 同級標題的行高與區段距離不同 | P1 | 字級 | 實作 | 完成 |  |
| 98-9 | 開始卡長說明拖低同列基線 | P2 | 間距 | 實作 | 完成 |  |
| 98-10 | 可按的連接機器卡看似尚未開放 | P1 | 狀態 | 實作 | 完成 | 91-5：顏色改回精修前。 |
| 98-11 | 開始卡按下時沿用懸停外觀 | P2 | 狀態 | 實作 | 完成 | 91-5：外觀調輕、補上細節。 |
| 98-12 | 輪播箭頭壓住圖稿標題 | P0 | 重新設計 | 實作 | 完成 | 91-5：顏色改回精修前。 |
| 98-13 | 輪播目前頁只靠近似白色區分 | P1 | 色彩 | 實作 | 完成 | 91-5：顏色改回精修前。 |
| 98-14 | 雲端空卡的可見左緣縮進格內 | P1 | 對齊 | 實作 | 完成 |  |
| 98-15 | 指南縮圖卡的外形偏向表單元件 | P2 | 一致性 | 實作 | 完成 | 91-5：顏色改回精修前。 |
| 98-16 | 指南卡懸停時文字變淡 | P1 | 色彩 | 實作 | 完成 | 91-5：顏色改回精修前。 |
| 98-17 | 社群圖片與同組連結隔得像兩個區段 | P2 | 間距 | 實作 | 完成 |  |
| 98-18 | 平板課程播放器被目錄擠成縮圖 | P0 | 重新設計 | 實作 | 完成 |  |
| 98-19 | 登入入帳連結對比不足 | P1 | 色彩 | 實作 | 完成 | 91-5：顏色改回精修前。 |
| 98-20 | 課程長度的灰字接近背景 | P1 | 字級 | 實作 | 完成 | 91-5：顏色改回精修前。 |
| 98-21 | 首頁主要動作與後續頁尾的尺寸不同 | P2 | 一致性 | 實作 | 完成 |  |
| 98-22 | 語言下拉在手機仍採桌面高度 | P2 | 尺寸 | 實作 | 完成 |  |
| 98-23 | 登入服務鈕右緣比信箱欄少一像素 | P2 | 對齊 | 實作 | 完成 |  |
| 98-24 | 手機四階段進度連中文都被截斷 | P1 | 尺寸 | 實作 | 完成 |  |
| 98-25 | 頁尾返回箭頭低於按鈕中心 | P2 | 對齊 | 實作 | 完成 |  |
| 98-26 | 測試狀態切換會搬動頁尾控制 | P1 | 重新設計 | 實作 | 完成 |  |
| 98-27 | 頁尾長標籤被固定行高綁住 | P2 | 字級 | 實作 | 完成 |  |
| 98-28 | 停用的下一步連文字一起褪色 | P2 | 狀態 | 實作 | 完成 | 91-5：顏色改回精修前。 |
| 98-29 | 機型卡在寬桌面排成五加二 | P2 | 重新設計 | 實作 | 完成 | 91-5：顏色改回精修前。 |
| 98-30 | 手機機型列看不到第七張的捲動提示 | P1 | 狀態 | 實作 | 完成 |  |
| 98-31 | 連線方式四個圖示的視覺重量懸殊 | P1 | 圖示 | 實作 | 完成 |  |
| 98-32 | 連線選項的標籤與說明占用過多手機行寬 | P2 | 尺寸 | 實作 | 完成 |  |
| 98-33 | 機型插圖決定了教學欄的起點 | P1 | 重新設計 | 實作 | 完成 |  |
| 98-34 | 面板 IP 提示線佔掉半個欄高 | P1 | 圖示 | 實作 | 完成 |  |
| 98-35 | 教學換行後的編號與文字混在一起 | P1 | 對齊 | 實作 | 完成 |  |
| 98-36 | 手機教學標題行距太緊 | P2 | 字級 | 實作 | 完成 |  |
| 98-37 | IP 欄位從範例到輸入跳兩級字 | P1 | 字級 | 實作 | 完成 | 91-5：顏色改回精修前。 |
| 98-38 | IP 錯誤說明離底線多出兩像素 | P2 | 間距 | 實作 | 完成 |  |
| 98-39 | 測試旋轉圖示略高於文字中心 | P2 | 對齊 | 實作 | 完成 |  |
| 98-40 | 德文測試結果把失敗原因切到遠端 | P1 | 層級 | 實作 | 完成 |  |
| 98-41 | 光源圖在手機被壓成細長直條 | P0 | 重新設計 | 實作 | 完成 |  |
| 98-42 | 光源與參數標題沿用另一套行盒 | P1 | 字級 | 實作 | 完成 |  |
| 98-43 | 手機參數表的欄名逐字直排 | P0 | 重新設計 | 實作 | 完成 |  |
| 98-44 | QC 參數說明低於一般文字對比 | P1 | 色彩 | 實作 | 完成 |  |
| 98-45 | 桌面參數表在視窗底切到半個欄位 | P1 | 狀態 | 實作 | 完成 |  |
| 98-46 | 相機校正的返回跳到右側 | P1 | 重新設計 | 實作 | 完成 |  |
| 98-47 | 明確失敗時是否提早結束等待 | P1 | 狀態 | 保留為提案 | — | 新版以被測機器的位址測試，舊截圖不作網路失敗的結論。 |
| 98-R1 | 八項桌面導覽超出短視窗高度 | P1 | 尺寸 | 實作 | 完成 |  |
| 98-R2 | 保留副本通知與新增專案爭奪主層級 | P1 | 層級 | 實作 | 完成 | 91-5：顏色改回精修前。 |
| 98-R3 | 範本卡沿用另一套字級與狀態 | P2 | 一致性 | 實作 | 完成 | 91-5：顏色改回精修前。 |
| 98-R4 | 最近檔案的次要字與焦點色未達標 | P1 | 色彩 | 實作 | 完成 | 91-5：顏色改回精修前。 |
| 98-R5 | 「校正相機」與退出鈕同外觀，看起來像略過 | P1 | 層級 | 實作 | 完成 | 91-5：顏色改回精修前。 |
| 98-R6 | 對話框宿主的斷點仍以視窗寬度判斷 | P1 | 重新設計 | 實作 | 完成 |  |
| 98-R7 | 以機器名稱組成的主鈕標籤沒有寬度上限 | P2 | 尺寸 | 實作 | 完成 | 91-5：顏色改回精修前。 |
| 98-R8 | 280px 側欄在 768 寬吃掉 36% 主欄 | P2 | 尺寸 | 實作 | 完成 |  |
| 98-R9 | 「開啟範例」與新的「範本」分頁是兩個起點 | P2 | 層級 | 保留為提案 | — | 兩入口各有現行行為，涉及產品決策。 |
| 98-R10 | 活動橫幅把最近檔案推到首屏以下 | P2 | 層級 | 保留為提案 | — | 截圖顯示標題可能在首屏底部，選項或檔案內容才被推得更遠；不據此改動順序。 |

### [99 設計精修：機器選擇、儀表板與機器相關視窗](99-design-polish-machine-and-dashboard.md)

共 60 項：實作 57（完成 55、部分 2、未實作 0），提案 1，撤回 2。Commit：3403c4bcb, 40f2469ab, 3806b07fc, 4911ca76f, dd622120a, 93ff8c3e3。

更新說明：

- **Changed**　儀表板改為固定大小的視窗（桌面 720×568）：標頭、分頁與操作列固定，只有中間內容捲動。<br>The Dashboard is now a fixed-size window (720 by 568 on desktop): its header, tabs and action row stay put and only the content between them scrolls.
- **Fixed**　修正工作完成後同時出現維護提醒與工作紀錄按鈕時，儀表板高過視窗、標頭與關閉按鈕跑出畫面的問題。<br>Fixed the Dashboard growing taller than the window after a job, with its header and close button off screen, when maintenance reminders and job history buttons appeared together.
- **Changed**　「重送上一個工作」與「工作紀錄」移到儀表板標頭；到期提醒與儲存錯誤顯示在工作內容上方。<br>Resend last job and Job history moved to the Dashboard header; due reminders and save errors show above the job content.
- **Changed**　儀表板的進度、時間與控制按鈕對齊在同一列，翻譯較長時整組換行而不是把百分比擠到按鈕旁；暫停時進度條停止動畫。<br>Progress, time and the control buttons on the Dashboard line up in one row and wrap as a group with long translations; the progress bar stops animating while a job is paused.
- **Changed**　與機器失去連線時，儀表板顯示「重新連線中」並保留最後的進度百分比。<br>When the connection to the machine is lost, the Dashboard shows that it is reconnecting and keeps the last progress percentage.
- **Changed**　儀表板檔案清單的格線對齊、未選取的檔名不再像停用文字；選擇機器清單的狀態欄位置固定，滑過是淡藍底，已選取的機器以藍色標記標示。<br>The Dashboard file list is aligned to its grid and unselected file names no longer look disabled; in the machine list the status column stays in place, hover is a pale blue and the selected machine carries a blue marker.
- **Changed**　機器資訊改為兩欄對齊的清單；維護檢查表中尚未執行的項目不再像停用項目。<br>Machine information is an aligned two-column list, and items not yet done in the maintenance checklist no longer look disabled.
- **Changed**　儀表板的進度條是由藍到綠的漸層並帶有光澤，暫停時為琥珀色、警報時為紅色、重新連線時為灰色；機器狀態以淡色的膠囊標籤顯示，工作預覽圖放在淺色襯底上。<br>The Dashboard progress bar runs from blue to green with a soft gloss, turning amber when paused, red on an alarm and grey while reconnecting; machine status shows as a soft pill, and the job preview sits on a light tray.
- **Fixed**　修正工作完成或停止後，儀表板仍顯示「剩餘」時間的問題，現在顯示工作總時間。<br>Fixed the Dashboard still showing time "left" after a job is completed or stopped; it now shows the job's total time.

| ID | 問題 | 優先 | 類型 | 決定 | 實作 | 備註 |
| --- | --- | --- | --- | --- | --- | --- |
| 99-1 | 離線機名在深底上失去對比 | P1 | 色彩 | 實作 | 完成 |  |
| 99-2 | 狀態點跟著游標一起變亮 | P1 | 色彩 | 實作 | 完成 |  |
| 99-3 | 長機名拿走過多頂列空間 | P1 | 尺寸 | 實作 | 完成 |  |
| 99-4 | 短機名與狀態點之間留白過多 | P2 | 間距 | 實作 | 完成 |  |
| 99-5 | 快顯選單摘要與命令沒有共用左緣 | P2 | 對齊 | 實作 | 完成 |  |
| 99-6 | 機器狀態欄隨名稱長度漂移 | P1 | 對齊 | 實作 | 完成 |  |
| 99-7 | 狀態標籤是清單中最小的資訊 | P1 | 字級 | 實作 | 完成 | 91-5：外觀調輕。 |
| 99-8 | 狀態色同時拿來畫小字與外框 | P1 | 色彩 | 實作 | 完成 | 91-5：外觀調輕。 |
| 99-9 | 長機名把連線圖示推到兩行之間 | P2 | 對齊 | 實作 | 完成 |  |
| 99-10 | 滑過與選定機器使用相同底色 | P1 | 狀態 | 實作 | 完成 | 91-5：外觀調輕。 |
| 99-11 | 機器列獨自覆寫產品字體堆疊 | P2 | 字級 | 實作 | 完成 |  |
| 99-12 | 搜尋中的轉圈像停用圖示 | P2 | 一致性 | 實作 | 完成 |  |
| 99-13 | 連線進度圖示比相機等待圖示大一倍 | P2 | 一致性 | 撤回 | — | 接受退回，阻擋式等待與內容槽內的相機等待各有適當尺寸。 |
| 99-14 | 固定狀態、內容與操作列三個閱讀位置 | P1 | 重新設計 | 實作 | 完成 |  |
| 99-15 | 德文操作列斷行，百分比貼到停止鍵 | P0 | 間距 | 實作 | 完成 |  |
| 99-16 | 進度條高於按鈕中心四像素 | P1 | 對齊 | 實作 | 完成 |  |
| 99-17 | 手機時間浮標遮住預覽圖 | P1 | 層級 | 實作 | 完成 |  |
| 99-18 | 工作名稱在淺色圖稿上對比不足 | P1 | 色彩 | 實作 | 完成 |  |
| 99-19 | 暫停後進度仍使用工作中的動畫 | P1 | 狀態 | 實作 | 完成 | 91-5：顏色改回精修前。 |
| 99-20 | 完成勾與滿格進度太淡 | P2 | 色彩 | 實作 | 完成 | 91-5：顏色改回精修前。 |
| 99-21 | 停止工作使用關閉視窗的叉號 | P2 | 圖示 | 實作 | 完成 |  |
| 99-22 | 主要按鈕白字在滑過時更難讀 | P1 | 色彩 | 實作 | 完成 |  |
| 99-23 | 危險操作紅字在白底不足 4.5 比 1 | P1 | 色彩 | 實作 | 完成 |  |
| 99-24 | 完成與中止後仍顯示完整剩餘時間 | P1 | 層級 | 實作 | 完成 | 2026-12-11 實作（93ff8c3e3）：工作完成或停止後顯示工作總時間，不再寫「剩餘」。Promark 待命時仍處於工作模式，開始前與結束回到待命後仍顯示整段時間「剩餘」。 |
| 99-25 | 德文兩個分頁都叫 Datei | P1 | 一致性 | 實作 | 完成 |  |
| 99-26 | 異常暫停在標頭裡看起來和一般暫停相同 | P1 | 狀態 | 保留為提案 | — | 增加原因和代碼說明涉及回報語意，送產品負責人決定。 |
| 99-27 | 三欄檔案網格右側多出一條空白 | P1 | 對齊 | 實作 | 完成 |  |
| 99-28 | 未選的檔名看起來像停用文字 | P1 | 色彩 | 實作 | 完成 |  |
| 99-29 | 同一個檔案的選取色被拆成兩塊 | P1 | 狀態 | 實作 | 完成 | 91-5：外觀調輕。 |
| 99-30 | 沒有縮圖的檔案只剩白紙邊緣 | P1 | 圖示 | 實作 | 完成 | 91-5：外觀調輕。 |
| 99-31 | 縮圖的白框與陰影比檔案內容醒目 | P2 | 層級 | 實作 | 完成 | 91-5：外觀調輕。 |
| 99-32 | 路徑與內容的間距來自每張縮圖的外距 | P2 | 間距 | 實作 | 完成 |  |
| 99-33 | 路徑祖先文字過淡 | P1 | 色彩 | 實作 | 完成 | 91-5：外觀調輕。 |
| 99-34 | 檔案工具按鈕的高度來自行盒 | P2 | 尺寸 | 實作 | 完成 |  |
| 99-35 | 刪除圖示比傳輸圖示重 | P2 | 圖示 | 實作 | 完成 |  |
| 99-36 | 圖示工具滑過只有筆畫換色 | P2 | 狀態 | 實作 | 完成 | 91-5：外觀調輕。 |
| 99-37 | 手機的重試與工作控制仍只有桌面高度 | P1 | 尺寸 | 實作 | 完成 |  |
| 99-38 | 空資料夾留下整片無標示的白底 | P1 | 狀態 | 實作 | 完成 | 91-5：外觀調輕。 |
| 99-39 | 分頁圖示與文字採用另一套間距 | P2 | 間距 | 實作 | 完成 |  |
| 99-40 | 已選分頁的藍字在白底略淡 | P1 | 色彩 | 實作 | 完成 | 91-5：顏色改回精修前。 |
| 99-41 | 計算百分比比色帶先抵達終點 | P1 | 狀態 | 撤回 | — | 接受退回，單幀落在約 0.3 秒過渡內，未證實進度回報與顯示有誤。 |
| 99-42 | 輪播小提示與計算訊息爭奪視線 | P2 | 層級 | 實作 | 完成 |  |
| 99-43 | 頂列快顯與主選單的同名命令密度不同 | P1 | 一致性 | 實作 | 完成 |  |
| 99-44 | 巢狀選單的粗箭頭搶過命令文字 | P2 | 圖示 | 實作 | 完成 |  |
| 99-45 | 主選單的鍵盤焦點只剩滑過底色 | P2 | 狀態 | 實作 | 完成 |  |
| 99-46 | 機器資訊五筆數值的起點各不相同 | P2 | 對齊 | 實作 | 完成 |  |
| 99-47 | 網路檢測的單一欄位下方保留整列空距 | P2 | 間距 | 實作 | 部分完成 | global pass: packages/core/src/web/app/components/dialogs/NetworkTestingPanel.tsx；2026-12-11 複查：最後一欄的底距已是 0（3806b07fc）；頁尾上方沒有另設 16px，沿用 Ant Design 預設的 12px，因此列為部分完成。 |
| 99-48 | 韌體已是最新仍突出可略過的更新 | P1 | 層級 | 實作 | 完成 |  |
| 99-49 | 維護清單的未執行狀態像停用項目 | P1 | 色彩 | 實作 | 完成 | 91-5：顏色改回精修前。 |
| 99-50 | 維護分區標題的字級與字距過碎 | P2 | 字級 | 實作 | 完成 | 91-5：顏色改回精修前。 |
| 99-51 | 檢查表從表頭到頁尾有四條起始線 | P2 | 對齊 | 實作 | 完成 |  |
| 99-52 | 維護說明圖示對比不足，與標籤距離也不整齊 | P2 | 圖示 | 實作 | 完成 | 91-5：顏色改回精修前。 |
| 99-53 | 找不到機器時，錯誤代碼看起來像停用文字 | P1 | 色彩 | 實作 | 部分完成 | global pass: packages/core/src/web/app/components/dialogs/Alert.module.scss；Dropped by specification. Dialogs already shipped the error-code typography and spacing in the merged Alert.；2026-12-11 複查：`.error-code` 已有等寬數字、14px 且可選取；顏色是 #7c7c7c，比規格的 #6b6b6b 淺一階，與 91-5 保持明亮輕盈的決定一致，因此列為部分完成。 |
| 99-54 | 同一進度在機器列表多出小數零 | P2 | 字級 | 實作 | 完成 |  |
| 99-R1 | 將兩個歷史入口固定在標頭 | P1 | 層級 | 實作 | 完成 | 91-5：顏色改回精修前。 |
| 99-R2 | 將到期提醒與儲存錯誤移至工作內容頂端 | P1 | 層級 | 實作 | 完成 |  |
| 99-R3 | 失聯時標示正在重新連線 | P1 | 狀態 | 實作 | 完成 | 91-5：顏色改回精修前、外觀調輕。 |
| 99-R4 | 統一工作預覽邊線 | P2 | 色彩 | 實作 | 完成 | 91-5：補上細節。 |
| 99-R5 | 補齊工作紀錄入口的語系字典 | P0 | 一致性 | 實作 | 完成 |  |
| 99-R6 | 拉開中止符號與停用停止鍵 | P1 | 對齊 | 實作 | 完成 | 91-5：顏色改回精修前。 |
