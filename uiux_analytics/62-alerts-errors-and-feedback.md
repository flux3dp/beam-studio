# 訊息、錯誤提示與等待回饋 — UI/UX 分析

| 項目 | 內容 |
| --- | --- |
| 審查範圍 | Alert／確認對話框、進度（有進度條與無進度條）、toast 的使用模式；錯誤訊息內容品質與錯誤代碼呈現；連線問題引導（ConnectionIssueGuide）；首次啟動的對話框串；輸入驗證回饋 |
| 入口 | 全 App；本次實際觸發：首次啟動對話框串、偏好設定 IP 驗證、空畫布按「開始工作」、圖層功率輸入、以 App 內 `alert-caller`／`progress-caller` 注入的 #805 錯誤、進度對話框與連線問題引導（未連任何機器） |
| 審查方式 | 實測（網頁版 dev build, 1440×900, zh-TW／en）＋程式碼 |
| 主要程式碼 | `packages/core/src/web/app/components/dialogs/{Alert,Progress,NonStopProgress,AlertAndProgress,Prompt}.tsx`、`app/contexts/AlertProgressContext.tsx`、`app/actions/{alert-caller.tsx,progress-caller.ts,message-caller.ts}`、`app/constants/alert-constants.ts`、`helpers/help-center.ts`、`app/components/dialogs/ConnectionIssueGuide/*`、`app/actions/beambox/beambox-init.ts` |
| 審查日期 | 2026-12-09 |

## 一句話結論

回饋系統的底層是統一的（一個堆疊、三種元件），但**阻斷式對話框被過度使用**（約 360 處 Alert 呼叫對 42 處 toast），而且**對話框本身不區分嚴重度**（錯誤、警告、資訊長得一樣）、**多數錯誤訊息只說「失敗」不說下一步**、**120 處無進度等待中只有 3 處可取消**。最該先修的是三件小事：Esc 關閉對話框會讓流程卡死的 bug、#821 這則中英文講不同事又指向不存在選單的訊息、以及把最常見的 20 則錯誤改寫成「發生什麼＋怎麼辦」。

## 現況走查

### 系統構成（程式碼）

| 類型 | 元件／呼叫 | 非測試碼呼叫數 | 特性 |
| --- | --- | --- | --- |
| 阻斷式訊息 | `alertCaller.popUp`／`popUpError` → `Alert.tsx`（antd Modal 520 px） | 220＋141 | `closable={false}`、`maskClosable={false}`；型別只決定標題文字；字串以 `dangerouslySetInnerHTML` 呈現 |
| 按鈕組合 | `AlertProgressContext.tsx` `buttonsGenerator` | YES_NO 29、CONFIRM_CANCEL 30、RETRY_CANCEL 8、CUSTOM_CANCEL 9，其餘只有「確定」 | 第一顆（是／確認／重試）為主按鈕且排在左邊 |
| 有進度條 | `openSteppingProgress` → `Progress.tsx` | 27（17 處有 `onCancel`） | 「取消」鈕永遠顯示 |
| 無進度條 | `openNonstopProgress` → `NonStopProgress.tsx`（150×154 px 轉圈） | 120（3 處有 `onCancel`、14 處有 `timeout`、5 處有 `showTips`） | 沒有 `onCancel` 就沒有任何按鈕 |
| toast | `MessageCaller.openMessage`（antd message） | 42 | 頂端置中，預設數秒消失 |
| 輸入式確認 | `Prompt.tsx`（`confirmValue`） | 少數 | 需輸入指定文字才能繼續 |
| 原生 | `window.confirm` | 1（偏好設定重置，見 `60-preferences.md` 60-1） | — |

### 首次啟動（實測）

清空儲存後進入編輯器，在能碰到畫布之前連續出現 5 個阻斷式對話框（`beambox-init.ts` `showStartUpDialogs()`，約第 94–140 行）：

1. 同意上傳錯誤資訊：「我們一起讓 Beam Studio 變得更好」，按鈕「是」（主、左）／「否」。
2. 「校正相機」詢問（因為區網上偵測到機器而出現）。
3. 「歡迎使用」介面介紹詢問。
4. FLUX 101 推薦（稱謂改成「你」，主按鈕換到右邊）。
5. 更新日誌（zh-TW 介面但內容是英文、沒有標題；見 `63-help-and-support-entry-points.md` 63-5）。

![第 1 個：錯誤資訊上傳同意，主按鈕「是」在左](screenshots/62-sentry-consent-first-run.jpg)
![第 2 個：校正相機](screenshots/62-camera-calibration-prompt-first-run.jpg)
![第 4 個：FLUX 101，主按鈕換到右邊](screenshots/62-flux101-nudge-first-run.jpg)

（第 3 個「介面介紹」截圖存於 `screenshots/62-tutorial-prompt-first-run.jpg`，版面與第 1、2 個相同。）

備註：測試用的初始資料沒有設 `new-user` 旗標，所以走的是「既有使用者升級」路徑；真正的新使用者不會看到更新日誌，但會看到新手教學與公告，數量相近。

### 錯誤對話框（實測）

以 App 自己的 `alertCaller.popUpError` 帶入語言檔的 #805 訊息：標題「錯誤」、內文「#805 連接機器逾時，請確認你的網路狀態和機器的 Wi-Fi 訊號符號。」，下方兩個文字連結「連接斷開？試試這個故障排除方法。」「了解更多」，右下「確 定」。沒有圖示、沒有顏色區別。

![#805 錯誤對話框](screenshots/62-error-alert-805.jpg)
![偏好設定輸入錯誤 IP：同樣外觀，按確定後輸入被清空](screenshots/62-wrong-ip-alert.jpg)

### 等待（實測，以 `progress-caller` 注入）

![無進度條等待：150 px 小方塊、沒有按鈕](screenshots/62-nonstop-progress.jpg)
![有進度條：「取消」永遠存在](screenshots/62-stepping-progress.jpg)

### 做得好的地方（請保留）

- **錯誤代碼對應說明文章**：`Alert.tsx` 以 `^#[0-9]*` 抓代碼，透過 `helpers/help-center.ts` 自動加上「了解更多」；連線類代碼（805、812、821、827、891、892）再加上連線問題引導入口。機制很好，問題只在呈現與涵蓋率。
- **空畫布按「開始工作」用 toast**「請先新增物件」而不是對話框（`helpers/layer/checkContent.ts:11-25`），輕量且不打斷。

  ![空畫布的 toast](screenshots/62-empty-canvas-go-toast.jpg)

- **新寫的硬體錯誤是三段式**（標題／原因／處置，例如 #927、#929–#934、#938、#940，`lang/zh-tw.ts:2398-2423`），可當全體錯誤訊息的範本。
- **連線問題引導**把「是網路問題還是機器問題」拆成可操作的 6 步，並在最後一步實際驗證 IP、機器回應、韌體版本。
- **錯誤回報同意文字**清楚說明傳什麼、不傳什麼（L1448）。
- 進度對話框支援 `showTips` 輪播小技巧（19 處使用），長等待不至於死寂。

## 問題與建議

### 62-1 首次啟動連續 5 個阻斷式對話框

- **嚴重度**：P1 高
- **類型**：可用性／互動回饋
- **現況（證據）**：實測如上，截圖 4 張；程式 `beambox-init.ts:94-140` 以 `await` 逐一串接。每一個都 `closable={false}`、不能點遮罩關閉。「校正相機」不論回答是或否都會寫入 `done-first-cali`（`helpers/initialization/showFirstCalibrationDialog.ts`），拒絕後不再提示，也沒告訴使用者之後去哪裡做。
- **影響**：新手第一次開啟 App 的前 30 秒全在回答問題，而且每題都在還不了解產品時就要決定（要不要校正相機？要不要看介紹？）。最常見的反應是一路按「否」，於是教學、校正、FLUX 101 的觸及率都被拉低。
- **建議修改**：
  1. 只保留一個必須當下回答的（資料同意），並改成非阻斷的底部橫幅或併入語言／機器設定頁。
  2. 其餘三個合併成一張「開始使用」卡片（非阻斷，可停靠在畫布右下或首頁）：三列待辦「看 2 分鐘介面介紹」「校正相機」「FLUX 101 入門影片」，各自可點、可略過，完成打勾；卡片可關閉，之後從「說明」選單重開。
  3. 更新日誌改成版本更新後的 toast「Beam Studio 已更新至 2.7.4 · 查看更新內容」／"Beam Studio was updated to 2.7.4 · See what's new"。
- **Reasoning**：連續的強制決策會訓練使用者不看內容直接關閉；把「可延後的引導」變成持續可見的清單，是 Glowforge App 與 Bambu Studio 首次啟動的做法，也讓拒絕不再等於永遠錯過。
- **改善有感信心**：80/100 — 實測可重現，屬明確違反原則；實際略過率沒有遙測數據。
- **實作成本**：M — `beambox-init.ts`、`helpers/initialization/*`、新增一個 onboarding 清單元件、`lang/*.ts`。

### 62-2 按 Esc 關閉對話框時不會觸發任何按鈕回呼，等待答案的流程會卡住

- **嚴重度**：P1 高
- **類型**：Bug
- **現況（證據）**：
  - 程式：`Alert.tsx` 的 Modal `onCancel` 只做 `popFromStack(); onClose?.()`，不呼叫任何按鈕的 callback。
  - 實測：以 `alertCaller.popUp({ buttonType: YES_NO, onYes, onNo })` 開一個測試對話框，按 Esc → 對話框消失，`onYes` 與 `onNo` 都沒被呼叫（旗標維持 pending）。#805 錯誤對話框同樣可用 Esc 關閉。
  - 推論：全 App 約 50 處把 Alert 包成 `new Promise` 並只在按鈕回呼裡 `resolve`（grep 估計值）。例如 `helpers/initialization/askAndInitSentry.ts`：在第一個同意對話框按 Esc，Promise 永不 resolve，`showStartUpDialogs()` 就此停住——後面的教學、更新日誌、公告都不會出現，且 `enable-sentry` 維持未設定，下次啟動再問一次。**此啟動情境為程式碼推論，未實際重現。**
- **影響**：習慣用 Esc 關視窗的使用者（多為熟手）會遇到「按了沒反應」或「流程默默中斷」；包在 Promise 裡的流程若前面開了進度轉圈，就會變成關不掉的轉圈。
- **建議修改**：`Alert.tsx` 的 `onCancel` 對應到語意上的取消：YES_NO → 觸發 `onNo`；CONFIRM_CANCEL／RETRY_CANCEL／CUSTOM_CANCEL → `onCancel`；只有單一「確定」→ 觸發該按鈕回呼。對於不允許略過的對話框（資料同意），明確設 `keyboard={false}`。
- **Reasoning**：鍵盤關閉必須等同某一個可見按鈕，否則程式狀態與畫面脫鉤。
- **改善有感信心**：85/100 — 機制已實測；卡住的具體情境依呼叫端而異。
- **實作成本**：S — `Alert.tsx`（加測試於 `Alert.spec.tsx`）。

### 62-3 錯誤、警告、資訊長得一模一樣

- **嚴重度**：P2 中
- **類型**：視覺／互動回饋
- **現況（證據）**：實測 #805 與 IP 格式錯誤兩個對話框：白底、黑字標題「錯誤」、沒有圖示。`Alert.tsx` 的 `messageIconMap` 只有呼叫端傳 `messageIcon` 才生效，約 360 處呼叫中只有 25 處有傳。型別只改標題字：zh-TW「錯誤／警告／訊息／提示」，en 是全大寫 "UH-OH／WARNING／INFO" 與 "Instruction"（`lang/en.ts:14-25`）。另外 `SHOW_POPUP_WARNING` 會強制把標題蓋成「警告」，呼叫端自訂的標題被丟掉（`AlertProgressContext.tsx` `popUp`）。
- **影響**：使用者無法一眼分辨「機器不能動了」與「順便告訴你一聲」；所有對話框都被同等對待——通常是直接按確定。
- **建議修改**：依型別自動帶圖示與色彩（錯誤：紅色圓叉；警告：橘色三角；資訊：藍色 i），不需呼叫端指定；標題改成描述事件的短句（見 62-5），en 的 "UH-OH" 改 "Error"、"INFO" 改 "Notice"、"WARNING" 改 "Warning"；WARNING 型別尊重自訂標題。
- **Reasoning**：嚴重度要靠形狀＋顏色＋文字三重編碼，不只靠兩個字的標題。
- **改善有感信心**：75/100 — 實測可見；改動集中在一個元件。
- **實作成本**：S — `Alert.tsx`、`AlertProgressContext.tsx`、`lang/*.ts`（3 個 key）。

### 62-4 主按鈕位置與按鈕文字不一致

- **嚴重度**：P2 中
- **類型**：互動回饋／文案
- **現況（證據）**：內建型別的主按鈕在左（實測「是｜否」，`buttonsGenerator` 以索引 0 為 primary）；自訂對話框（FLUX 101、更新日誌、偏好設定、連線問題引導）主按鈕在右。同一串首次啟動流程裡，第 1–3 個在左、第 4 個在右（見上方截圖）。按鈕文字多為「是／否」「確認／取消」，不描述動作。
- **影響**：連續操作時肌肉記憶會點錯；在破壞性確認（刪除、停止工作）上代價最高。
- **建議修改**：全 App 統一「取消在左、主動作在右」（與 antd 預設及偏好設定一致）；`popUp` 支援並鼓勵傳入動詞按鈕文字。例：`message.device_is_used`「機器正被使用中，是否要終止現在任務？」→ 內文「機器正在執行另一個工作。要停止它並開始新的工作嗎？」按鈕「停止目前工作」／「取消」；en "The machine is running another job. Stop it and start a new one?" — "Stop Current Job" / "Cancel"。
- **Reasoning**：一致的位置降低誤觸；動詞按鈕讓人不必回頭讀問題。
- **改善有感信心**：70/100 — 不一致可實測；順序調整本身會有短期適應成本。
- **實作成本**：M — `AlertProgressContext.tsx`、`Alert.tsx`，以及高風險確認的呼叫端逐一補動詞。

### 62-5 錯誤代碼夾在句首，說明連結像兩行附註

- **嚴重度**：P2 中
- **類型**：視覺／文案
- **現況（證據）**：實測 #805 截圖。代碼直接寫在語言字串開頭（72 則），所以它是句子的第一個詞；「連接斷開？試試這個故障排除方法。」與「了解更多」是兩個相同樣式的文字連結，前者其實是最有用的下一步。代碼無法複製；對話框沒有「聯絡客服」。Promark 機型不顯示引導連結。
- **影響**：使用者第一眼讀到的是「#805」而不是發生什麼事；最有幫助的引導被視覺上降級成附註。
- **建議修改**：對話框版面改為——標題：事件短句（「連線逾時」）；內文：原因與處置；主按鈕：最有用的下一步（「開始排解連線問題」）；次按鈕：「關閉」；左下小字：「錯誤代碼 805 · 了解更多 · 複製診斷資訊」。代碼從字串中拆出成為資料欄位（`{ code: 805, title, body }`），由元件統一排版。
- **Reasoning**：代碼是給客服與搜尋用的，不是給人讀的第一個字；把最可能解決問題的動作做成主按鈕。
- **改善有感信心**：65/100 — 版面判斷；需搭配 62-6 的文案才完整有感。
- **實作成本**：M — `Alert.tsx`、`alert-caller.tsx`、語言檔 72 則拆代碼（可用腳本）。

### 62-6 多數錯誤訊息只說「失敗」，沒有原因與下一步——20 則改寫

- **嚴重度**：P1 高
- **類型**：文案
- **現況（證據）**：72 則帶代碼的訊息中，約三分之一只有一個名詞片語（「#811 認證失敗」「#822 更新失敗」「#910 Z 軸歸零失敗」）。以下兩張表是建議改寫。「最常見」依觸發路徑（連線、送出工作、相機預覽、機器狀態）與程式引用判斷，**不是遙測數據**。

  **最常見 10 則**

  | # | key（行號） | 現況 zh-TW／en | 建議 zh-TW | 建議 en |
  | --- | --- | --- | --- | --- |
  | C1 | `device_selection.no_device`（L1432） | #801 我們在網路上找不到您的機器，此功能需要在與機器連線的狀態下才會運作，請先新增機器設定連線，請參考此指南排除連線問題！／#801 We can't find your machine on the network. Kindly follow the guide to troubleshoot the connection problem. | **找不到機器**　請確認機器已開機，並與這台電腦連到同一個網路。還是找不到的話，可以用 IP 位址手動新增。［新增機器］［排解連線問題］ | **No machines found**　Make sure your machine is on and connected to the same network as this computer. If it still doesn't appear, add it by IP address. [Add Machine] [Troubleshoot] |
  | C2 | `message.connectionTimeout`（L2311） | #805 連接機器逾時，請確認你的網路狀態和機器的 Wi-Fi 訊號符號。／#805 Device Connection Timeout. Please check your network state and your machine's Wi-Fi indicator. | **連線逾時**　機器沒有在時間內回應。請看機器面板上的 Wi-Fi 圖示是否顯示已連線，然後再試一次。 | **Connection timed out**　The machine didn't respond in time. Check that the Wi-Fi icon on the machine's panel shows it's connected, then try again. |
  | C3 | `message.device_not_found.message`（L2325） | #812 請確認預設機器的 Wi-Fi 指示燈，或取消設定預設機器／#812 Please check your machine's Wi-Fi indicator | **找不到預設機器**　請確認它已開機並連上網路，或改選其他機器。 | **Default machine not found**　Make sure it's on and connected, or choose a different machine. |
  | C4 | `select_device.unable_to_connect`（L2789） | #810 無法與機器建立穩定連線／#810 Unable to build a stable connection with machine | **連線不穩定**　訊號可能太弱。請把機器移近路由器，或改用網路線連接後再試一次。 | **Unstable connection**　The signal may be weak. Move the machine closer to your router or use an Ethernet cable, then try again. |
  | C5 | `topbar.alerts.fail_to_connect_with_camera`（L3062） | #803 與機器相機建立連線時失敗，請重新開啟您的機器或是 Beam Studio ，如果此錯誤持續發生，請參考此則引導。／#803 Failed to establish connection with machine camera. Please Restart your machine or Beam Studio… | **無法開啟相機**　請將機器重新開機後再試一次。若問題持續，請查看相機疑難排解。 | **Couldn't start the camera**　Restart the machine and try again. If the problem continues, see camera troubleshooting. |
  | C6 | `message.unavailableWorkarea`（L2373） | #804 目前設定的工作範圍超過目標機器的工作範圍。請確認選擇的機器型號，或從 編輯 > 文件設定 更改工作範圍。／… set workarea from Edit > Document Setting. | **文件比這台機器的工作範圍大**　請改選其他機器，或到「編輯」>「文件設定」把機型改成這台機器。［開啟文件設定］ | **This document is larger than the machine's work area**　Choose a different machine, or change the machine type in Edit > Document Settings. [Open Document Settings] |
  | C7 | `monitor.HARDWARE_ERROR_DOOR_OPENED`（L2404） | #901 門蓋開啟，將門蓋關上以繼續／#901 Close the door to continue. | **門蓋已開啟**　工作已暫停。關上門蓋後即可繼續。 | **The lid is open**　The job is paused. Close the lid to continue. |
  | C8 | `monitor.HARDWARE_ERROR_PUMP_ERROR`（L2422） | #900 水流不足，請檢查水箱。／#900 Low Coolant Flow. Please check with your water tank. | **冷卻水流量不足**　工作已暫停以保護雷射管。請確認水箱水位足夠、水管沒有彎折，再繼續工作。 | **Low coolant flow**　The job is paused to protect the laser tube. Check that the water tank is full and the tubes aren't kinked, then resume. |
  | C9 | `message.device_busy.message`（L2320） | 機器正在進行另外一項工作，請稍候再試。如果機器持續沒有回應，請將機器重新啟動。／The machine is executing another task, try again later. If it stops working, please restart the machine. | **機器忙碌中**　機器正在執行其他工作，請等它完成後再試。如果機器其實沒有在動作，請重新開機。 | **The machine is busy**　It's running another job. Try again when it finishes. If the machine isn't actually doing anything, restart it. |
  | C10 | `monitor.HARDWARE_ERROR_OVER_TEMPERATURE`（L2418） | #902 水溫過高，請稍後再繼續／#902 Overheated. Please wait for a few minutes. | **冷卻水溫度過高**　工作已暫停。請等待幾分鐘讓水溫下降後再繼續；經常發生時請更換冷卻水或改善通風。 | **Coolant is too hot**　The job is paused. Wait a few minutes for it to cool down, then resume. If this happens often, replace the coolant or improve ventilation. |

  **最糟 10 則**

  | # | key（行號） | 現況 zh-TW／en | 為什麼糟 | 建議 zh-TW | 建議 en |
  | --- | --- | --- | --- | --- | --- |
  | W1 | `message.unknown_error`（L2375） | #821 無法與機器建立連線，請使用「功能表 > 說明 > 錯誤回報」／#821 The application has encountered an unknown error, please use Help > Menu > Bug Report. | 中英文不同義；路徑錯；網頁版無此項 | 見 62-7 | 見 62-7 |
  | W2 | `message.unable_to_start`（L2372） | #830 無法開始工作，如果持續發生，請附上錯誤回報，與我們聯絡:<br/>／… please contact us with bug report:\n | 以冒號結尾接原始錯誤字串；沒說怎麼取得錯誤回報 | **無法開始工作**　請再試一次。若持續發生，請按「匯出錯誤回報」並把檔案提供給 FLUX 客服。［重試］［匯出錯誤回報］ | **Couldn't start the job**　Try again. If it keeps happening, select Export Bug Report and send the file to FLUX Support. [Retry] [Export Bug Report] |
  | W3 | `monitor.HARDWARE_ERROR_FIRE_DETECTED`（L2407） | #912 火焰偵測異常／#912 Flame sensor anomalous | 分不清是「偵測到火」還是「感測器壞了」，而這是安全訊息 | **偵測到火焰，工作已停止**　請立即查看機器內部。確認沒有火源、清除殘渣後再重新開始。若沒有起火卻反覆出現，請聯絡 FLUX 客服檢查感測器。（請韌體團隊確認語意） | **Flame detected — job stopped**　Check inside the machine now. Once it's safe, clear any debris and start again. If this appears with no flame, contact FLUX Support to check the sensor. |
  | W4 | `generic_error.*`（L1629–1632） | [OE] 機器發生狀態衝突，請再試一次／[SE] 韌體執行雕刻程序錯誤…／[UE] 發生未知的錯誤… | 內部縮寫當前綴；「狀態衝突」沒有意義 | **機器目前無法執行這個動作**　請再試一次。若仍失敗，請將機器重新開機。（代碼 OE） | **The machine can't do that right now**　Try again. If it still fails, restart the machine. (Code OE) |
  | W5 | `beambox.network_testing_panel.network_unhealthy`（L396） | #841 連線品質 < 70 或平均回覆時間 > 100ms／#841 Connection quality <70 or average response time >100ms | 把判斷條件當訊息；沒結論、沒建議 | **網路連線品質不佳**　機器與電腦之間的訊號偏弱，可能造成傳輸中斷。請把機器移近路由器，或改用網路線。 | **Weak network connection**　The signal between your computer and the machine is weak and may drop. Move the machine closer to the router or use an Ethernet cable. |
  | W6 | `beambox.popup.backend_connect_failed`（L468） | #802 連接後端程式時持續發生錯誤。／#802 Errors keep occurring when trying to connect to the backend. | 使用者不知道「後端程式」是什麼，也沒有處置 | **Beam Studio 的背景服務沒有啟動**　部分功能暫時無法使用。請重新啟動 Beam Studio；若仍發生，請確認防毒或防火牆沒有封鎖它。 | **Beam Studio's background service didn't start**　Some features are unavailable. Restart Beam Studio. If this continues, check that antivirus or firewall software isn't blocking it. |
  | W7 | `select_device.auth_failure`（L2787） | #811 認證失敗／#811 Authentication fail | 兩個字的死路 | **無法驗證這台機器**　密碼可能不正確，或機器韌體太舊。請重新輸入密碼，或更新韌體後再試。 | **Couldn't authenticate with this machine**　The password may be wrong, or the firmware may be out of date. Re-enter the password or update the firmware. |
  | W8 | `update.firmware.update_fail`（L3416） | #822 更新失敗／#822 Update Fail | 韌體更新失敗是最讓人緊張的時刻，卻沒有任何指引 | **韌體更新沒有完成**　機器仍是原本的版本，可以正常使用。請確認連線穩定後再試一次。（請韌體團隊確認「可正常使用」是否成立） | **Firmware update didn't finish**　Your machine is still on the previous version and can be used normally. Check the connection and try again. |
  | W9 | `monitor.HARDWARE_ERROR_PLATFORM_HOMING_FAILED`（L2419）、`…HOMING_PULLOFF_FAILED`（L2411） | #910 Z 軸歸零失敗／#920 歸零 PULL-OFF 失敗；Z-axis reset failed／Homing Pull-Off Error | 工程術語、中英夾雜 | **平台無法回到原點**　請確認平台下方與軌道上沒有異物，然後將機器重新開機。 | **The platform couldn't return to its home position**　Check for obstructions under the platform and on the rails, then restart the machine. |
  | W10 | `beambox.popup.not_support_object_type`（L526）、`more_than_two_object`（L521） | 不支援的物件類型／太多物件，只支援兩物件操作 | 沒說哪種類型才支援 | **這項功能不支援選取的物件**　請改選路徑或形狀。／**一次只能處理兩個物件**　請只選取兩個物件後再試。 | **This feature doesn't work with the selected object**　Select a path or shape instead. / **Select exactly two objects**　This feature works with two objects at a time. |

- **影響**：連線與硬體錯誤是客服量最大的來源；每一則沒有下一步的訊息都等於一張工單或一次放棄。
- **建議修改**：採用上表；並訂定撰寫模板——**標題**（發生什麼，10 字內、不含代碼）＋**內文**（為什麼／現在的狀態＋使用者該做什麼）＋**動作按鈕**（最多兩個）。先改這 20 則，其餘 50 則分批。
- **Reasoning**：錯誤訊息要回答三件事：發生什麼、嚴不嚴重、接下來做什麼。現有的 #927–#940 已證明團隊做得到。
- **改善有感信心**：76/100 — 內容缺口可逐條驗證；實際降低多少工單需上線後量測。
- **實作成本**：M — `lang/zh-tw.ts`、`en.ts`（20 則，另 21 語言跟進）；帶按鈕的幾則需改呼叫端。

### 62-7 #821：中文說連線失敗、英文說未知錯誤，還指向網頁版不存在的選單

- **嚴重度**：P1 高
- **類型**：Bug／文案
- **現況（證據）**：`lang/zh-tw.ts:2375`「#821 無法與機器建立連線，請使用「功能表 > 說明 > 錯誤回報」」；`en.ts:2375` "#821 The application has encountered an unknown error, please use Help > Menu > Bug Report."。網頁版「說明」選單沒有「錯誤回報」（實測，見 `63-help-and-support-entry-points.md` 63-1）；桌面版的「錯誤回報」只是下載一個文字檔，沒告訴使用者要寄去哪。821 同時被列為連線類代碼（`alert-constants.ts`），所以對話框還會出現連線引導連結。
- **影響**：遇到這則訊息的使用者已經卡住，卻被指到一個找不到的選單項目。
- **建議修改**：
  - zh-TW：**無法與機器建立連線**　發生未預期的錯誤。請再試一次；若持續發生，請匯出錯誤回報並提供給 FLUX 客服。［匯出錯誤回報］［聯絡客服］
  - en：**Couldn't connect to the machine**　An unexpected error occurred. Try again. If it keeps happening, export a bug report and send it to FLUX Support. [Export Bug Report] [Contact Support]
  - 按鈕直接呼叫 `OutputError.downloadErrorLog()`，不再要求使用者自己找選單。
- **Reasoning**：訊息裡的每一個指示都必須在當前平台上做得到。
- **改善有感信心**：92/100 — 客觀錯誤。
- **實作成本**：S — `lang/*.ts`、該訊息的呼叫端加按鈕。

### 62-8 無進度等待幾乎都不能取消，也沒有逾時出口

- **嚴重度**：P1 高
- **類型**：互動回饋
- **現況（證據）**：`openNonstopProgress` 120 處中只有 3 處傳 `onCancel`、14 處設 `timeout`；`NonStopProgress.tsx` 在沒有 `onCancel` 時隱藏取消鈕，且 `closable={false}`、`maskClosable={false}`。實測外觀是 150×154 px 的小方塊，只有轉圈與一行字（「連線中...」），沒有 `aria-live`。`handleExportClick.ts` 開的 `preparing-export` 連文字都沒有。
- **影響**：只要後端沒回應（網路斷、機器關機、fluxghost 卡住），使用者面對的是關不掉的轉圈，唯一出路是重新整理或強制結束 App，未儲存的設計有遺失風險。
- **建議修改**：`NonStopProgress` 內建保底機制——顯示超過 10 秒時補一行「比平常久，請稍候…」／"This is taking longer than usual…"；超過 30 秒時顯示「停止等待」／"Stop Waiting" 按鈕（關閉轉圈並回到可操作狀態，背景請求結果丟棄）。能真正取消的作業（連線、匯出計算）補上 `onCancel`。所有呼叫都要有訊息文字。
- **Reasoning**：專案自己的開發守則（AGENTS.md Development Tips 第 9 點）已規定超過幾秒的等待不該靜止不動；元件層保底比逐一修 117 個呼叫端實際。
- **改善有感信心**：72/100 — 結構性風險由程式碼可證；實際卡死頻率未量測。
- **實作成本**：S（元件保底）／M（逐一補 `onCancel`）— `NonStopProgress.tsx`、`lang/*.ts`（2 個 key）。

### 62-9 有進度條的對話框永遠有「取消」，但有 10 處沒有接取消邏輯

- **嚴重度**：P1 高
- **類型**：Bug／互動回饋
- **現況（證據）**：`Progress.tsx:36-45`：取消鈕固定顯示，點擊後 `popById(id); onCancel?.()`。27 處呼叫中 10 處沒傳 `onCancel`，包含韌體更新（`helpers/device/updateFirmware/upload.ts:13`）、相機／二極體校正繪製（`helpers/device-master.ts:935`、`:973`）、`MonitorContext.tsx`、STL 匯入、影像編輯等。**程式碼推論**：在這些情境按「取消」只會讓進度對話框消失，作業本身繼續進行。未實測（不連機器）。
- **影響**：韌體更新途中使用者按了取消，以為已中止而關機或拔線，有刷壞韌體的風險；其他情境則是使用者以為取消了、結果稍後畫面突然變化。
- **建議修改**：沒有 `onCancel` 時不顯示取消鈕（與 `NonStopProgress` 一致）；韌體更新明確顯示「更新中請勿關閉機器電源」／"Don't turn off the machine during the update" 且不提供取消。
- **Reasoning**：按鈕承諾的事必須發生；假的取消比沒有取消更危險。
- **改善有感信心**：80/100 — 程式行為明確；未在真機上重現。
- **實作成本**：S — `Progress.tsx`。

### 62-10 數值輸入超出範圍被靜默修正

- **嚴重度**：P2 中
- **類型**：互動回饋
- **現況（證據）**：實測圖層功率輸入 250 → 離開欄位後變成 100，沒有任何提示（截圖）；偏好設定「封閉路徑補償」999 → 20 同樣情況（`60-preferences.md` 60-4）。
- **影響**：打錯位數（想打 25 打成 250）時，功率被設成 100% 而使用者沒有察覺，直接影響成品甚至安全。
- **建議修改**：超出範圍時欄位短暫標示並顯示行內提示「功率範圍為 1–100%，已調整為 100」／"Power must be 1–100%. Set to 100."，或保留輸入並標紅要求修正（對功率這種高風險欄位建議後者）。
- **Reasoning**：系統替使用者改了數值，就有義務告訴他。
- **改善有感信心**：78/100 — 實測可重現。
- **實作成本**：S–M — 共用的數值輸入元件（`UnitInput` 系列）、`lang/*.ts`。

![功率輸入 250 被改成 100，沒有提示](screenshots/62-power-clamped-silent.jpg)

### 62-11 連線問題引導：內容好，但入口太窄、沒有進度與退出鍵、失敗頁沒有下一步

- **嚴重度**：P2 中
- **類型**：可用性／資訊架構
- **現況（證據）**：實測（以 `showConnectionIssueGuide('fbm2')` 開啟，走到輸入 IP 前一步，未輸入、未驗證）：
  - 全螢幕覆蓋，6 步（開始 → 開熱點 → 機器連熱點 → 電腦連熱點 → 找 IP → 驗證），沒有「第幾步／共幾步」，沒有關閉鈕；第一步的「上一步」其實是關閉（`ConnectionIssueGuide.tsx` `goPrev`）。
  - 唯一入口是特定代碼錯誤對話框裡的文字連結（`Alert.tsx:147`，代碼 805、812、821、827、891、892；Promark 不顯示）。「說明」選單、機器清單、找不到機器的畫面都沒有入口。
  - 失敗頁（`StepFail.tsx`）告訴使用者「聯絡客服時，提供以下資訊」三項，但沒有聯絡按鈕、沒有複製功能。
  - 整個流程假設使用者有手機熱點可用，且機器有觸控面板（面板截圖是英文介面）；無此條件的使用者（教室網路、無面板機型）沒有替代路徑。
  - 文案偏直譯（「讓我們執行快速測試」「我們無法完成測試」「做得好！🎉」）。
- **影響**：最需要這個引導的人是「機器清單一片空白」的人，他們不一定會先遇到帶代碼的錯誤對話框。
- **建議修改**：(1) 入口加到「說明」選單（「排解連線問題」／"Troubleshoot Connection"）、機器選擇清單底部、#801 找不到機器訊息；(2) 加步驟指示「步驟 2／6」與右上關閉鈕，第一步的次按鈕改「關閉」；(3) 失敗頁加「聯絡 FLUX 客服」按鈕與「複製診斷資訊」（機型、IP、測試結果）；(4) 第一步先問「手邊有可以開熱點的手機嗎？」沒有就導向 IP 直連或網路線方案。
- **Reasoning**：診斷工具應該放在使用者卡住的地方，而不是藏在特定錯誤之後；結束頁要把人送到下一站。
- **改善有感信心**：66/100 — 入口不足由程式碼可證；引導本身的完成率未知。
- **實作成本**：M — `ConnectionIssueGuide/*`、`useMenuData.ts`、`menu-manager.ts`、機器清單元件、`lang/*.ts`。

![連線問題引導第一步：沒有步驟數、沒有關閉鈕](screenshots/62-connection-issue-guide-start.jpg)

（找 IP 與驗證兩步的截圖存於 `screenshots/62-connection-issue-guide-ip.jpg`、`screenshots/62-connection-issue-guide-verify.jpg`。）

### 62-12 高功率警告要求使用者輸入「知道了」才能繼續

- **嚴重度**：P3 低
- **類型**：可用性
- **現況（證據）**：程式碼推論：`handleExportAlerts.ts:76-78` 以 `Prompt` 的 `confirmValue` 要求輸入 `topbar.alerts.power_too_high_confirm`（zh-TW「知道了」、en "NOTED"，`Prompt.tsx:48` 不分大小寫比對）。訊息 L3075 另有錯字「雷試管」。未實測（需送出工作）。
- **影響**：中文使用者要切輸入法打三個字；每次高功率工作都要打一次，專業用戶（切割厚料）每天多次。
- **建議修改**：改為一般確認對話框＋「不再提醒」勾選；或只在第一次以輸入確認。文案：「功率超過 70% 會加速雷射管耗損。仍要以目前功率開始工作嗎？」／"Power above 70% wears out the laser tube faster. Start the job at this power anyway?"，按鈕「仍要開始」／「返回調整」。
- **Reasoning**：輸入式確認應保留給不可逆的破壞性動作；用在每天重複的警告只會變成肌肉記憶。
- **改善有感信心**：50/100 — 未實測，且頻率取決於機型與材料。
- **實作成本**：S — `handleExportAlerts.ts`、`lang/*.ts`。

## 缺失的功能／入口

| 缺什麼 | Reasoning | 信心 | 成本 |
| --- | --- | --- | --- |
| 訊息中心／通知紀錄 | toast 3 秒消失、對話框按掉就沒了；使用者事後無法回頭看剛才的錯誤代碼。一個可重看最近 20 則訊息的面板，對客服溝通很有幫助 | 55 | M |
| 錯誤對話框的「複製診斷資訊」與「聯絡客服」 | 目前只有「了解更多」；見 62-5、62-11 | 68 | S–M |
| 行內表單驗證樣式 | 目前驗證失敗多以阻斷式對話框呈現（IP 格式）或靜默修正（數值）；缺一個共用的行內錯誤樣式 | 70 | M |
| 「不再顯示」的集中管理 | 各種提示各自記錄，偏好設定沒有「重新顯示所有提示」；重置是唯一方法（且會清空全部資料） | 45 | S |
| Alert 使用規範 | 何時用 toast／行內／對話框沒有準則，導致 360：42 的比例。建議：可自動恢復或不需決策 → toast；需修正輸入 → 行內；需決策或不可逆 → 對話框 | 65 | S（文件）|

## 優先順序總表

| ID | 問題 | 嚴重度 | 信心 | 成本 | 建議排序 |
| --- | --- | --- | --- | --- | --- |
| 62-7 | #821 中英不同義、指向不存在的選單 | P1 | 92 | S | 1 |
| 62-2 | Esc 關閉不觸發回呼 | P1 | 85 | S | 2 |
| 62-9 | 假的「取消」鈕（含韌體更新） | P1 | 80 | S | 3 |
| 62-6 | 20 則錯誤訊息改寫 | P1 | 76 | M | 4 |
| 62-3 | 錯誤／警告／資訊無視覺區別 | P2 | 75 | S | 5 |
| 62-8 | 無進度等待無出口 | P1 | 72 | S／M | 6 |
| 62-1 | 首次啟動 5 連發對話框 | P1 | 80 | M | 7 |
| 62-10 | 數值靜默修正 | P2 | 78 | S–M | 8 |
| 62-4 | 主按鈕位置與文字 | P2 | 70 | M | 9 |
| 62-11 | 連線問題引導入口與收尾 | P2 | 66 | M | 10 |
| 62-5 | 錯誤代碼呈現 | P2 | 65 | M | 11 |
| 62-12 | 輸入「知道了」才能繼續 | P3 | 50 | S | 12 |

## 成功指標與驗證方式

- **首次啟動**：從進入編輯器到第一次畫布互動的時間（目標縮短 50%）；介面介紹、相機校正、FLUX 101 的 7 日內完成率（改為清單後應上升）。
- **錯誤自助率**：帶代碼錯誤出現後，點擊「了解更多／排解連線問題」的比例，以及之後 10 分鐘內同代碼是否再次出現；各代碼對應的客服工單數（改寫前後各 8 週）。
- **等待**：無進度等待超過 30 秒的次數與「停止等待」點擊率；強制重新整理／當機回報中，前一個畫面是轉圈的比例。
- **可用性測試**：給 5 位使用者看 20 則改寫前後的訊息，問「發生什麼事？你接下來會做什麼？」，答對率目標 ≥ 90%（現況預估低於 60%）。
- **迴歸**：Esc 行為修正後，跑一遍所有 YES_NO／CONFIRM_CANCEL 對話框的鍵盤操作；`Alert.spec.tsx` 補上 Esc 案例。

## 未驗證／待確認

- 沒有連任何機器，所有硬體／連線錯誤皆未在真實情境觸發；#805 對話框、兩種進度對話框與連線問題引導是用 App 內的 caller 以語言檔原文注入，版面與真實情境相同，但觸發條件未驗證。
- 實測過程在自己的 origin 留下的狀態：`enable-sentry=false`、`done-first-cali`、已略過介面介紹與 FLUX 101 提示；另以 `alertCaller`／`progressCaller` 注入過 4 個測試對話框（皆已關閉，未寫入儲存）。
- 62-2 在首次啟動同意對話框按 Esc 會中斷後續流程，是依實測到的機制＋`askAndInitSentry.ts` 推論，未實際重現。
- 62-9 各情境按「取消」後作業是否真的繼續，未在真機驗證；韌體更新尤其需要韌體團隊確認。
- 62-12 未實測。
- 「最常見 10 則」是依路徑判斷，沒有遙測；若有 Sentry 或客服的代碼分佈，應以實際數據重排。
- W3（#912）、W8（#822）改寫中的事實陳述（是否代表真的偵測到火焰、更新失敗後機器是否可用）需韌體團隊確認。
- 連線問題引導只走到驗證頁，未輸入 IP、未執行驗證；成功／失敗頁內容取自語言檔與 `StepSuccess.tsx`／`StepFail.tsx`。
- 同一訊息在 zh-TW 用 `<br/>`、en 用 `\n` 換行的情況不少（例 L2428、L2372、L470）；`Alert.module.scss` 設了 `white-space: break-spaces`，兩者應都能換行，但混用時是否出現雙倍空行未逐一檢查。
- 桌面版的系統通知（偏好設定「通知」開關）與工作完成提示不在本次實測範圍。
