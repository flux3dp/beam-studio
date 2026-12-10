# 機型選擇（兩層卡片）— UI/UX 分析

| 項目 | 內容 |
| --- | --- |
| 審查範圍 | `#/initialize/connect/select-machine-model`：第一層「系列」卡片、第二層「機型」卡片、右下角「跳過／返回」 |
| 入口 | 首次流程：登入牆略過或登入成功後（`pages/FluxIdLogin.tsx:17`）。日後：編輯器左上選單 >「機器」>「新增或設定機器」（⌥M）、找不到機器的警示上的「新增或設定機器」按鈕、新手教學找不到機器時的「連線設定」（全部導向 `hashMap.machineSetup`） |
| 審查方式 | 實測（網頁版 dev build，`http://127.0.0.1:8082/`，1440×900，zh-TW／en，另抽查 375×812）＋程式碼 |
| 主要程式碼 | `packages/core/src/web/app/pages/InitializeMachine/SelectMachineModel.tsx`、`SelectMachineModel.module.scss`、`Components/SetupPageLayout.tsx`、`Components/SetupPageLayout.module.scss`、`helpers/checkFeature.ts`、`ConnectMachineIp/utils/finishWithDevice.ts` |
| 審查日期 | 2026-12-09 |

## 一句話結論

卡片本身乾淨好認，但這一頁有三個會讓人卡住的地方：第二層右下角寫著「跳過」實際上是「返回」；所有卡片與按鈕都是 `<div>`，鍵盤完全進不來；以及「跳過」之後沒有任何一句話告訴使用者日後去哪裡補設定。更根本的是——使用者在這裡選的機型，最後並不會被採用（以實際連上的機器為準），所以這兩層點擊有機會整個省掉。

## 現況走查

### 第一層：選系列

![第一層：系列卡片（zh-TW）](screenshots/03-model-level1-zh-tw.jpg)

- 標題「請選擇您的機種」（`<h1>`，26px 粗體，`#2d2d2d`）。
- 網頁版 4 張 152×152 的白色卡片：`Ador`、`beamo Series`、`Beambox Series`、`HEXA Series`，線稿圖示 108×80。桌面版多一張 `Promark Series`（`SelectMachineModel.tsx:96`：`!isMobile() && checkFpm1()`，而 `checkFpm1 = () => !isWeb()`，`helpers/checkFeature.ts:7`）。
- 滑鼠移上去邊框變藍（`SelectMachineModel.module.scss:47-49`）。
- 右下角「跳過」（27px 粗體文字，94×72，位置 1286,773）。
- 頂端一條 40px 的深色空白列（`TopBarPlaceHolder`）。桌面版用來拖曳視窗；網頁版沒有功能。

### 第二層：選機型

![第二層：beamo／beamo II，右下角仍顯示「跳過」](screenshots/03-model-level2-beamo-skip-label.jpg)

- 點 `beamo Series` → 標題變「請選擇您的 beamo」，兩張 320×200 的實機照片卡：`beamo`、`beamo II`。Beambox 系列是 `Beambox (Pro)`／`Beambox II`；HEXA 是 `HEXA`／`HEXA RF`；Promark（桌面版）是 `Promark`／`Promark (Safe+)`。
- `Ador` 沒有第二層，直接進連線方式。
- 網址不變（第一、二層是同一頁的 React state，`SelectMachineModel.tsx:37`）。
- 右下角仍然是「跳過」。

### 去向

- 選到機型 → `#/initialize/connect/select-connection-type?model=<model>`；Promark → 直接到 `connect-usb?model=fpm1`（`SelectMachineModel.tsx:67-73`）。
- 第一層按「跳過」→ 寫入 `new-user=true`、`printer-is-ready=true`，顯示載入畫面後到首頁並重新載入（`:46-53`）。

做得好的地方（請保留）：

- **第二層用實機照片**，新舊機型的外觀差異（beamo vs beamo II 的面板位置、Beambox II 的機身）一眼可辨，比純文字清單好很多。
- 「Beambox (Pro)」把 Beambox 與 Beambox Pro 併成一張卡，避免使用者為了一個不影響連線教學的差異猶豫。
- 手機寬度下卡片改成直向列表（實測 375×812），版面沒有破。
- 回訪使用者從選單進來時右下角是「返回」，按下會回到原本所在的頁面（實測：從編輯器進來 → 返回 → 回到 `#/studio/beambox`）。

## 問題與建議

### 03-1 第二層的「跳過」其實是「返回」

- **嚴重度**：P1 高
- **類型**：Bug／文案
- **現況（證據）**：
  - 實測：首次流程中點 `beamo Series` 進第二層，按右下角「跳過」→ **回到第一層**（標題變回「請選擇您的機種」，`printer-is-ready` 仍為空）。要真的略過得再按一次。
  - 程式碼：`handleBtnClick`（`SelectMachineModel.tsx:39-44`）在 `selectedModelType !== ''` 時只做 `setSelectedModelType('')`；但按鈕文字固定是 `isNewUser ? t.skip : t.back`（`:197`），不看目前在哪一層。
  - 同時第二層**沒有任何寫著「返回」的控制項**，選錯系列的人找不到回去的路（除非誤打誤撞按「跳過」）。
- **影響**：所有首次使用者中選錯系列、或想確認另一個系列有哪些機型的人。想返回的人不敢按「跳過」（怕整個設定被略過）；想略過的人按了卻沒略過。兩種人都得到和預期相反的結果。
- **建議修改**：
  - 第二層左下角（或標題左側）放明確的「‹ 返回」／`‹ Back`，行為是回第一層。
  - 右下角的「跳過」在兩層都維持「略過設定」的語意。
  - 程式上把兩個行為拆開：`buttons={[ selectedModelType && { label: t.back, onClick: backToSeries }, isNewUser && { label: t.skip, onClick: skipSetup } ]}`。回訪使用者第一層的「返回」建議改名「取消」／`Cancel`（它的行為是離開設定回到編輯器，不是回上一步）。
- **Reasoning**：按鈕的標籤必須描述它會做的事；同一個位置的按鈕在兩層有不同行為卻用同一個標籤，違反一致性與可預測性。
- **改善有感信心**：90/100 — 標籤與行為不符是客觀錯誤，實測可重現。
- **實作成本**：S。`SelectMachineModel.tsx`。

### 03-2 卡片與「跳過／返回」都是 `<div>`，鍵盤與讀屏完全無法操作

- **嚴重度**：P1 高
- **類型**：無障礙
- **現況（證據）**：
  - 實測：`read_page(filter: interactive)` 回傳空；按 Tab 後 `document.activeElement` 仍是 `BODY`。這一頁**沒有任何可聚焦元素**。
  - 程式碼：卡片是 `<div className={styles.btn} onClick=…>`（`SelectMachineModel.tsx:202-210`），沒有 `role`、`tabIndex`、鍵盤事件；右下角按鈕是 `SetupPageLayout` 的 `<div className={styles.btn} onClick=…>`（`Components/SetupPageLayout.tsx:29-35`）——這個元件被首次流程的**每一頁**共用，所以「返回／下一步／跳過／開始創作」全部都是 div。
  - 圖示 SVG 與實機照片沒有替代文字（`<img … draggable="false" src=…>` 無 `alt`，`:208`）。
  - 對照：語言頁可以用鍵盤（`<a>`），連線方式頁的四個選項是真的 `<button>`，但到了這一頁與所有教學頁就斷了——**只用鍵盤無法完成首次設定**。
- **影響**：鍵盤使用者、讀屏使用者、使用語音控制或切換控制的人；也包含習慣按 Enter 前進的一般使用者。教育場域的採購常有無障礙要求。
- **建議修改**：
  1. `SetupPageLayout` 的按鈕改成 `<button type="button" disabled={disabled}>`（或 antd `Button`），主要按鈕在頁面載入後可用 Enter 觸發。這一個改動修好整條流程的所有導覽按鈕。
  2. 機型卡片改成 `<button type="button">`（或 `role="radio"` 的群組＋方向鍵），加 `:focus-visible` 外框（沿用 hover 的 2px 藍框即可）。
  3. 照片加 `alt={label}`；線稿 SVG 加 `aria-hidden`（文字標籤已足夠）。
- **Reasoning**：WCAG 2.1.1、4.1.2。修正集中在一個共用元件，投資報酬率很高；同時讓 05 的「成功後按 Enter 無法完成」一併有解。
- **改善有感信心**：70/100 — 對受影響的人是「能不能用」；一般滑鼠使用者不會察覺。
- **實作成本**：S–M。`Components/SetupPageLayout.tsx`、`SetupPageLayout.module.scss`、`SelectMachineModel.tsx`、`.module.scss`（共用元件要回歸測試所有設定頁與 Promark 設定頁、`showSetupPageLayoutDialog`）。

### 03-3 「跳過」之後沒有任何說明；現成的文案沒被用到

- **嚴重度**：P2 中
- **類型**：互動回饋／文案
- **現況（證據）**：
  - 實測／程式碼：按「跳過」→ 直接載入首頁。沒有確認、沒有提示。
  - 語言檔裡有為此寫好的句子：`initialize.setting_completed.setup_later`＝「您可以隨時從選單 >「機器」>「新增或設定機器」來設定連線。」（en：`You can always set up your machine from Titlebar > "Machines" > "Machine Setup"`），以及 `initialize.no_machine`＝「目前沒有機器或已設定過連線，跳過此步驟」。全專案搜尋 `setup_later` 引用數為 0。
  - 略過後的連鎖效應（程式碼）：進編輯器時 `showStartUpDialogs` 只有在 `hasMachineConnection` 為真時才詢問新手教學（`actions/beambox/beambox-init.ts:117-119`），所以略過的人**不會被問要不要看教學**，而 `new-user` 旗標在同一次啟動就被清掉（`:139`）——等他日後連上機器，系統已不把他當新使用者。
- **影響**：還沒把機器接好就先開軟體的新手（很常見：先裝軟體、機器還在開箱）。他們略過後看到的是行銷橫幅的歡迎頁與空白畫布，不知道機器要從哪裡連；新手教學也從此不會主動出現。
- **建議修改**：
  1. 「跳過」改成更誠實的文案，並放在卡片下方置中而不是角落：zh-TW「跳過」→「我還沒有機器／稍後再連接」；en `Skip` → `I'll connect a machine later`。
  2. 按下後在落地頁用一則非阻斷訊息（antd `message` 或歡迎頁上的卡片）顯示：「尚未連接機器。之後可以從選單 › 機器 › 新增或設定機器 連接。」＋按鈕「現在連接」。直接沿用 `setup_later`。
  3. 新手教學的觸發條件與 `new-user` 的清除時機分開：略過的人第一次成功連上機器時，再問一次要不要看教學。
- **Reasoning**：略過是合理需求，但系統要負責告訴使用者「之後怎麼回來」（Nielsen：系統狀態可見、說明與文件）。現在的設計讓「略過」變成一條沒有路標的支線。
- **改善有感信心**：72/100 — 缺少提示與未使用的文案是事實；有多少人略過需要數據。
- **實作成本**：S（提示）～ M（教學觸發條件：`beambox-init.ts`、`SelectMachineModel.tsx:46-53`）。

### 03-4 在這裡選的機型其實不會被採用，兩層選擇可以縮成一層甚至省掉

- **嚴重度**：P2 中
- **類型**：資訊架構
- **現況（證據）**（程式碼）：
  - 所選 `model` 只透過網址參數往後傳，用途只有三個：決定要不要顯示「USB 連線」（`SelectConnectionType.tsx:64`）、決定教學頁用哪張面板圖與提示框位置（`ConnectWiFi.tsx:23-41`、`ConnectMachineIp/index.tsx:47-61`）、以及 Promark 走另一條路。
  - 連線成功後寫入偏好的是**機器回報的型號**：`const deviceModel = workAreaSet.has(device.model) ? device.model : 'fbb1b'`（`ConnectMachineIp/utils/finishWithDevice.ts:15-18`）。選 beamo 卻連到 Beambox II，不會有任何警告，工作範圍直接用 Beambox II。
  - 面板圖只分三種：Ador、NX 系列（Beambox II／HEXA RF／beamo II／Miro UV 共用 `beambox-2-panel.png`）、其餘舊機型（`touch-panel-en.jpg`）。也就是說「beamo vs Beambox (Pro) vs HEXA」的選擇對教學內容沒有差別（除了 HEXA 多一個 USB 選項）。
- **影響**：每個新使用者多 1–2 次點擊與一次判斷（「我的是 Beambox 還是 Beambox Pro？」「HEXA RF 是什麼？」）。不確定型號的人（二手機、學校的機器）會在這裡停下來。
- **建議修改**（由小到大）：
  - **A（S）**：把兩層攤平成一頁 9–10 張實機照片卡（Ador、beamo、beamo II、Beambox (Pro)、Beambox II、HEXA、HEXA RF、Promark、Promark (Safe+)），依世代分兩排。少一次點擊，也順便消除 03-1 的層級問題。
  - **B（M）**：桌面版先顯示「區網內找到的機器」清單（後端本來就持續在做探索，`discoverManager`），有找到就直接點選連線、完全跳過機型／連線方式／輸入 IP；找不到才進現在的手動流程。詳見 `06-first-run-flow-overall.md` 的重新設計。
  - 無論哪個方案，加一行輔助說明：zh-TW「不確定型號？請看機器背面或側面的銘牌。」／en `Not sure? Check the nameplate on the back or side of your machine.`
- **Reasoning**：要求使用者提供系統稍後會自己知道的資訊，是典型的多餘步驟。xTool Studio 與 Bambu Suite 的新增裝置都是「先掃描、掃不到才手動」。
- **改善有感信心**：62/100（方案 A）；方案 B 對桌面版使用者 80/100，但網頁版無法做區網探索，需保留手動流程。
- **實作成本**：A 為 S（`SelectMachineModel.tsx`）；B 為 M–L（新頁面＋探索狀態處理，見 06）。

### 03-5 卡片文字是寫死的英文「Series」

- **嚴重度**：P3 低
- **類型**：文案
- **現況（證據）**：`SelectMachineModel.tsx:78-96`：`label: 'beamo Series'`、`'Beambox Series'`、`'HEXA Series'`、`'Promark Series'` 直接寫在程式裡，zh-TW 畫面顯示英文（實測）。`beamo Series`、`Beambox Series` 在 152px 寬的卡片上折成兩行，CSS 用 `.bb { margin-top: -10px }` 硬調位置（`SelectMachineModel.module.scss:64-66`）。
- **影響**：非英文使用者；視覺上四張卡的文字高度不一致（一行／兩行）。
- **建議修改**：新增 i18n key `initialize.series`（zh-TW「%s 系列」、en `%s Series`、ja「%s シリーズ」…），以 `sprintf` 組字。若採 03-4 方案 A 攤平，這個問題直接消失（卡片只剩產品名）。
- **Reasoning**：產品名不翻譯是對的，但「Series」是一般名詞。
- **改善有感信心**：55/100 — 看得到，但多數使用者看得懂 Series。
- **實作成本**：S。

### 03-6 從連線方式頁按「返回」會掉回第一層

- **嚴重度**：P3 低
- **類型**：互動回饋
- **現況（證據）**：程式碼 `SelectConnectionType.tsx:26-28` 的 `handleBack` 固定前往 `hashMap.machineSetup`；機型頁的層級是元件內 state，重新掛載後一定是第一層。所以「beamo 系列 → beamo II → 連線方式 → 返回」會回到四張系列卡，而不是 beamo／beamo II 那一層（程式碼推論，未逐步實測）。
- **影響**：選錯機型想換成同系列另一台的人要多點一次。
- **建議修改**：第二層給自己的網址（`…/select-machine-model?series=beamo`），`handleBack` 用 `history.back()` 或帶回 `series`。攤平成一層（03-4 A）也能解決。
- **Reasoning**：返回應該回到「上一個看到的畫面」。
- **改善有感信心**：50/100。
- **實作成本**：S。

### 03-7 網頁版看不到 Promark，也沒有說明

- **嚴重度**：P3 低
- **類型**：缺功能／文案
- **現況（證據）**：網頁版第一層只有 4 張卡（實測），Promark 被 `checkFpm1()` 隱藏。若 Promark 使用者誤用網頁版，找不到自己的機器，也沒有「Promark 請使用桌面版」的指引。直接開 `…/select-connection-type?model=fpm1` 會顯示 Wi-Fi／有線／直連／USB 四個選項（實測），但 Promark 只支援 USB——這頁完全不驗證 `model` 參數（`?model=xyz` 也照常顯示）。
- **影響**：專業／工業使用者中誤入網頁版的少數人。
- **建議修改**：網頁版第一層最下方加一行小字：「找不到您的機型？Promark 系列請下載桌面版 Beam Studio。」＋下載連結。`SelectConnectionType` 對不支援的 `model` 導回機型頁。
- **Reasoning**：找不到選項時給出路，比讓使用者自己猜「是不是不支援」好。
- **改善有感信心**：45/100 — 受影響人數少。
- **實作成本**：S。

## 缺失的功能／入口

- **進度指示**：這是首次流程的第 3 個畫面，但沒有「步驟 1／3：選擇機型」之類的指示（全流程都沒有，見 06-1）。信心 70/100，成本 S–M（做在 `SetupPageLayout`）。
- **「不確定型號」的輔助**：見 03-4 的說明文字。信心 55/100，成本 S。
- **已設定過的機器清單**：回訪使用者從「新增或設定機器」進來時，看到的和新使用者完全一樣，沒有顯示目前已連過哪些機器、也不能在這裡移除或重新測試。這個入口的名稱是「新增**或設定**機器」，但實際只能新增。信心 50/100，成本 M。
- **語言切換**：選錯語言的人到這一頁已經沒有地方改（見 01）。

## 優先順序總表

| ID | 問題 | 嚴重度 | 信心 | 成本 | 建議排序 |
| --- | --- | --- | --- | --- | --- |
| 03-1 | 第二層的「跳過」實際是「返回」，且沒有真正的返回 | P1 | 90 | S | 1 |
| 03-2 | 卡片與導覽按鈕都是 div，鍵盤無法操作（影響整條流程） | P1 | 70 | S–M | 2 |
| 03-3 | 跳過後沒有說明；`setup_later` 文案未使用；略過者不會被問教學 | P2 | 72 | S～M | 3 |
| 03-4 | 所選機型最後不被採用；兩層可攤平或以自動探索取代 | P2 | 62 | S～L | 4 |
| 03-5 | 「Series」寫死英文 | P3 | 55 | S | 5 |
| 03-6 | 連線方式頁返回會掉回第一層 | P3 | 50 | S | 6 |
| 03-7 | 網頁版沒有 Promark 也沒有指引；`model` 參數不驗證 | P3 | 45 | S | 7 |

## 成功指標與驗證方式

- **漏斗**：`機型頁曝光 → 選到機型`、`→ 跳過`、`→ 離開` 三者比例；第二層「跳過」的點擊數（修正 03-1 前後對照，修正後第二層不應再有「按了跳過又立刻再按一次」的雙擊模式）。
- **誤選率**：使用者所選 `model` 與最後實際連上的 `device.model` 不一致的比例——如果很高，代表這一步的資訊價值低，支持 03-4。
- **略過者追蹤**：略過的使用者在 7 日內有沒有成功連上機器；補上提示（03-3）後這個比例是否上升。
- **可用性測試**：給受測者一台 Beambox Pro（不告知型號），觀察他在第一層與第二層各花多久、是否去找機器銘牌。
- **無障礙**：只用鍵盤從語言頁走到輸入 IP 並完成（現況：在這一頁中斷）。

## 未驗證／待確認

- **桌面版的第五張卡（Promark Series）與 Promark 第二層**未實測，依程式碼描述。
- **03-6 的返回行為**為程式碼推論，沒有逐步點擊驗證。
- 區網自動探索（03-4 方案 B）在桌面版首次啟動時 `discoverManager` 是否已經能拿到裝置清單，需要工程確認（編輯器內的裝置清單可以，推測首次流程亦可）。
- 各機型實際銘牌位置（03-4 的輔助說明文案）請硬體／客服確認。
