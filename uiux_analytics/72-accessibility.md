# 無障礙 — UI/UX 分析

| 項目 | 內容 |
| --- | --- |
| 審查範圍 | 只用鍵盤完成「首次設定 → 進編輯器 → 畫一個矩形 → 改參數 → 打開文件設定並關閉」；focus 可見性與順序；對話框 focus trap 與 Esc；圖示按鈕的可存取名稱；非語意可點元素；文字對比；最小字級；僅以顏色傳達的資訊；`prefers-reduced-motion`；觸控／點擊目標尺寸 |
| 入口 | 全產品（橫切面） |
| 審查方式 | 實測（網頁版 1440×900 為主，另測 375×812 與 768×1024；zh-TW；鍵盤逐鍵操作＋ `javascript_tool` 量測：`getComputedStyle` 對比計算、`getBoundingClientRect`、`document.activeElement` 追蹤、以 React props 偵測 `onClick`）＋程式碼靜態統計。**沒有用螢幕報讀軟體（VoiceOver／NVDA）實測** |
| 主要程式碼 | `pages/InitializeMachine/Components/SetupPageLayout.tsx`、`pages/InitializeMachine/SelectMachineModel.tsx:202-209`、`components/beambox/LeftPanel/components/LeftPanelButton.tsx:34-39`、`components/beambox/TopBar/*.tsx`、`components/dialogs/FluxIdLogin.tsx`、`app/constants/antd-config.ts`、`apps/web/src/assets/scss/base/_button.scss:16`、`apps/web/src/index.html`（路徑皆在 `packages/core/src/web/app/` 下，除非另註） |
| 審查日期 | 2026-12-09 |

## 一句話結論

只用鍵盤的使用者**在首次設定的第二頁就完全卡死**（選機種頁可聚焦元素為 0），進了編輯器也碰不到頂列、左工具列與文件設定——因為全專案有 135 個掛著 `onClick` 的 `div`／`span`／`img`，其中只有 1 個能用鍵盤操作；再加上最常見的幾種次要文字灰對比只有 1.8–2.7:1。好消息是 antd 對話框內部的無障礙是好的，而且 `eslint-plugin-jsx-a11y` 已經裝在 `package.json` 裡，只是沒啟用。

## 現況走查

### 一、鍵盤任務逐步結果（實測，1440×900，全新 origin）

| # | 步驟 | 結果 | 細節 |
| --- | --- | --- | --- |
| 1 | 語言選擇 → 下一步 | 可完成 | 下拉選單可聚焦（瀏覽器預設 1px 環）；「下一步」是 `a.btn`，可 Enter，但 **focus 完全不可見**（`outline: none`） |
| 2 | 登入框 → 略過 | 勉強可完成 | focus trap 正常，順序：關閉 → Email → 密碼 →（核取方塊）→ 登入 → 註冊。「稍後登入」是 `div`（`FluxIdLogin.tsx:139`），Tab 到不了；唯一的鍵盤出路是右上角 ✕ 按 Enter |
| 3 | 選擇機種 | **阻斷** | 頁面可聚焦元素 **0 個**、語意控制項 0 個；5 個可點的都是 `div`（4 張機種卡片 152×152＋「跳過」）。Tab 一直停在 `body` |
| 4 | 選擇連線方式 | 部分 | 4 個 `<button class="btn">` 可聚焦、可 Enter，但 focus 不可見；「返回」是 `div`，到不了 |
| 5 | 有線網路教學／輸入 IP | **阻斷** | 「返回」「下一步」都是 `div`（`SetupPageLayout.tsx`），只有摺疊區標題可聚焦。IP 頁的輸入框按 Enter 可觸發測試（`ConnectMachineIp/index.tsx:64`，程式碼；未連機器故未實測結果） |
| 6 | 進編輯器 | 需滑鼠才能到 | — |
| 7 | 畫一個矩形 | **無法完成** | 按 `M` 可切到矩形工具（快捷鍵有效），但沒有任何鍵盤方式在畫布上建立圖形（Enter／Space 無作用），必須用指標拖曳。既有物件可用方向鍵微移 1mm |
| 8 | 改參數（功率） | 可完成但看不到 | 從頁面開頭按第 12 次 Tab 到「功率」輸入框，輸入 30＋Enter 後圖層 `data-strength=30`（成功）。整段 Tab 過程中 focus 在面板內**完全沒有視覺指示** |
| 9 | 打開文件設定 | **無法完成** | 頂列按鈕是 `div`（`DocumentButton.tsx:13`）；選單項沒有快捷鍵（`useMenuData.ts:507`）；而選單按鈕本身也是不可聚焦的 `div`。網頁版沒有任何鍵盤路徑 |
| 10 | 關閉文件設定 | 可完成 | （以滑鼠開啟後）`role="dialog"`、`aria-modal`、`aria-labelledby` 齊全，5 個 `label[for]`，focus trap 正常，Esc 可關；關閉後 focus 回到 `body` 而不是觸發按鈕 |

**結論：10 步裡 4 步阻斷、3 步可完成但 focus 不可見。**

![選擇機種頁：Tab 無處可去](screenshots/72-select-model-desktop.jpg)
![登入框：「稍後登入」「忘記密碼」「記住我」與社群登入鈕都是 div](screenshots/71-login-dialog.jpg)

### 二、編輯器的 Tab 順序（實測）

復原 → 重做 → 刪除（瀏覽器預設 1px 環）→ `#workarea` → 2 個位於 `left: -9949px` 的隱藏輸入框（**focus 從畫面上消失**）→ dockview 分頁（無環）與其關閉／彈出鈕 → 新增圖層 → 儲存參數 → 管理 → 預設下拉 → 功率 → 滑桿 → 速度 → 滑桿 → 解析度 → 執行次數（以上全部無環）→ 進階設定。

**永遠到不了的**：選單（☰）、首頁、選擇機器、維護檢查表、文件設定、外框預覽、工作預覽、開始工作、左工具列全部 14 個工具、縮放控制、圖層的顯示／顏色。

同一個畫面上共存三種 focus 樣式：瀏覽器預設（頂列三顆原生按鈕）、antd 的 3px `#91caff` 光暈（一般 antd 按鈕）、完全沒有（右面板輸入、舊版 `.btn`、dockview）。

![桌面編輯器：頂列右側與左工具列全部無法用 Tab 到達；右面板的「選擇參數」與單位為低對比灰](screenshots/71-editor-desktop.jpg)

![文件設定對話框：antd 的 focus 環是全產品唯一清楚的](screenshots/72-document-settings-focus-ring.jpg)

### 三、非語意可點元素（程式碼＋實測）

| 範圍 | 數量 | 說明 |
| --- | --- | --- |
| `packages/core/src/web` 全部 JSX | **135 個**、分佈於 94 檔 | `div` 111、`img` 8、`span` 7、無 `href` 的 `a` 5、`li` 3、`i` 1 |
| 其中有 `tabIndex` 或 `onKey*` | **1 個** | |
| 其中有 `role` | **0 個** | |
| 集中區 | `beambox/RightPanel` 17、`beambox/TopBar` 15、`dialogs/camera` 12、`dialogs/FluxIdLogin.tsx` 6、`PathPreview` 5、`DiodeCalibration` 5 | |
| 實測：桌面編輯器首屏 | 61 個可點元素＝15 個語意＋**46 個非語意** | |
| 實測：選擇機種頁 | 5 個可點＝0 語意＋5 非語意 | |

對照：全專案 `<Button`（antd）350 處、原生 `<button` 42 處——也就是說正確的做法是多數，135 個是可以清掉的少數。

可存取名稱：`aria-label` 全專案只出現 **7 次**，`title=` 377 次（`title` 不是可靠的名稱來源，觸控裝置也看不到），`alt=` 33 次，`role=` 8 次。實測無名稱的控制項：手機歡迎頁的「開啟」「新增」圖示鈕、手機抽屜選單開關、選擇機器鈕、縮放 ＋／－、歡迎頁橫幅左右箭頭、元素面板 56 個素材圖塊、首次流程的機種圖片（無 `alt`）。

### 四、對比不足清單（實測，公式為 WCAG 2.x 相對亮度；門檻 4.5:1）

| 位置 | 前景 | 背景 | 字級／字重 | 對比 | 來源 |
| --- | --- | --- | --- | --- | --- |
| 輸入框單位（mm、%、mm/s） | `#bbbbbb` | `#ffffff`／`#f8f8f8` | 10–12px | **1.81:1** | `widgets/UnitInput.module.scss:30` |
| IP 輸入框 placeholder | `#bbbbbb` | `#ffffff` | 30px | 約 1.9:1 | `ConnectMachineIp` |
| 物件面板區塊標題（OPTIONS／ACTIONS…） | `#acacac` | `#f8f8f8` | **9px** | **2.14:1** | `RightPanel` 物件面板 |
| 「選擇參數」標題 | `#aaaaaa` | `#f8f8f8` | 13px／700 | **2.19:1** | `ConfigPanel/ParameterTitle.module.scss:12` |
| 有線／無線／USB 教學步驟 | `#999999` | `#f8f8f8` | 12px | **2.68:1** | `InitializeMachine/ConnectionPage.module.scss:20-24` |
| 手機「下一步」膠囊 | `#f8f8f8` | `#0091ff` | 14px／700 | 3.04:1 | `SetupPageLayout.module.scss:82` |
| 手機動作列作用中標籤 | `#0091ff` | `#ffffff` | 10px | 3.04:1 | `ObjectPanelItem.module.scss:1` |
| 歡迎頁選單作用中項目 | `#1890ff` | `#ffffff` | 14px | 3.24:1 | `pages/Welcome.module.scss:105` |
| 圖層數量徽章 | `#ffffff` | `#1890ff` | 12px | 3.24:1 | |
| 「解析度: 250 DPI」 | `#838383` | 畫布底 | 14px | 3.57:1 | `SvgEditor/DpiInfo.module.scss:9` |
| 語言頁標題 | `#808080` | `#f8f8f8` | 24px／200 | 3.72:1（大字門檻 3:1 勉強過，但字重 200） | 舊版全域樣式 |
| 手機動作列標籤 | `#7c7c7c` | `#ffffff` | **10px** | 3.93:1 | `$secondary-gray` |
| 行動版設定作用中分頁 | `#ffffff` | `#007aff` | 14px | 4.02:1 | `settings/shared/styles/_variables.scss:5` |
| antd 主要按鈕、手機膠囊分頁 | `#ffffff` | `#1677ff` | 14px | 4.1:1 | antd 預設主色 |
| Facebook 登入鈕 | `#ffffff` | `#1877f2` | 14px | 4.23:1 | `FluxIdLogin` |

![有線網路教學：步驟說明 12px #999999，對比 2.68:1](screenshots/72-connect-wired-contrast.jpg)

### 五、字級、目標尺寸、結構（實測）

- **最小字級**：桌面編輯器 9px（區塊標題）、10px（單位）；手機 10px（分頁列與動作列標籤，共 14 處）。SCSS 中另有 `8px`×2、`9px`×4、`10px`×15、`11px`×11。
- **禁止縮放**：`apps/web/src/index.html:6` viewport 為 `maximum-scale=1, user-scalable=no`。
- **目標尺寸 <24×24（桌面 1440）**：縮放 ＋／－ 20×20；滑桿把手 10×10；圖層色票 16×16。**平板 768**：74 個可點元素最短邊 <24px 有 10 個、≥44px 有 0 個。**手機 375**：維護檢查表 20×30、首頁 22×30；登入框「稍後登入／忘記密碼」48×19。
- **頁面結構**：編輯器頁 `main`／`nav`／`header`／`h1`／`h2`／`role="toolbar"`／`aria-live` 數量皆為 **0**；畫布無 `role` 與名稱。`<html lang="en">` 不隨介面語言改變（zh-TW 介面仍是 `en`；程式碼中找不到設定 `documentElement.lang` 的地方）。`<title>` 固定為「Beam Studio Web」，不反映檔名或頁面。
- **表單標籤**：語言下拉無 `label`／`aria-label`；登入框 Email／密碼只有 placeholder；IP 輸入框無標籤、`type="text"` 無 `inputmode`；文件設定的 5 個下拉有 `label[for]`（好），但開關（Switch）沒有名稱。
- **動畫**：SCSS 有 52 處 `transition`、25 處 `animation`／`@keyframes`；處理 `prefers-reduced-motion` 的只有 4 個樣式檔（`Flux101/CelebrationDialog`、`MaintenanceChecklist` 的 `TaskRow`／`Celebration`／`Header`）＋ `helpers/confetti.ts`。歡迎頁橫幅自動輪播（`components/welcome/Banners.tsx:55-57` 以 `setTimeout` 循環），沒有暫停鈕。根 `ConfigProvider` 未設 `motion`。
- **僅以顏色傳達**：左工具列的作用中工具只靠圖示顏色 `#7c7c7c` → `#000000` 區分（無底色、無邊框、無 `aria-pressed`）。

![手機編輯器：頂列目標 20–30px、分頁列標籤 10px](screenshots/70-mobile-editor.jpg)

### 六、做得好的地方

- **antd 對話框**（文件設定、提示框、FLUX 101、偏好設定）：`role="dialog"`、`aria-modal`、標題關聯、focus trap、清楚的 3px focus 環都有。
- **主選單**一旦打開（`@szhsin/react-menu`）：`role="menu"`／`menuitem`、方向鍵導覽、顯示快捷鍵，是標準實作。
- **快捷鍵**覆蓋不錯：工具切換（`M`、`T`、`L`…）、方向鍵微移、⌘S、⌘K 開偏好設定。
- 文件設定用了 `label[for]`；較新的元件（`SettingsSidebar.tsx:34`、`Flux101/LessonList.tsx:47`、`Generators/index.tsx:53`、`PuzzleGenerator/TypeSelector.tsx:39`）已經開始加 `tabIndex={0}`——團隊知道該怎麼做。
- 較新的慶祝動畫都有 reduced-motion 處理。

## 問題與建議

### 72-1 首次設定對鍵盤使用者是死路：選機種頁可聚焦元素為 0，所有「返回／下一步／跳過」都是 `div`
- **嚴重度**：P0 阻斷（對鍵盤與輔具使用者；一般滑鼠使用者不受影響）
- **類型**：無障礙／Bug
- **現況（證據）**：實測：`#/initialize/connect/select-machine-model` 上 `querySelectorAll('a[href],button,input,select,textarea,[tabindex]')` 可見元素 0 個；Tab 30 次 `document.activeElement` 始終是 `body`。這也證實主審「interactive 過濾下為空」的觀察。程式碼：`SelectMachineModel.tsx:202-209` 卡片為 `<div … onClick>`、圖片無 `alt`；`SetupPageLayout.tsx:28-32` 的導覽鈕為 `<div className={styles.btn} onClick={disabled ? undefined : onClick}>`，所有首次流程頁面共用。
- **影響**：無法用滑鼠的使用者（肢體障礙、暫時性受傷）、螢幕報讀使用者、用語音控制的人——**完全無法開始使用產品**。學校與公家單位採購若有無障礙驗收，這是第一關就不過的項目。
- **建議修改**：`SetupPageLayout` 的按鈕改成 `<button type="button" disabled={disabled}>`（或 antd `Button`）；機種卡片改成 `<button>`，圖片加 `alt=""`（裝飾）並由按鈕文字提供名稱；進頁時把 focus 放到頁標題（`tabIndex={-1}` 的 `h1`）。「跳過」保留為次要按鈕。
- **Reasoning**：WCAG 2.1.1（鍵盤）、4.1.2（名稱、角色、值），皆為 A 級。共用元件修一處，所有首次流程頁面一起好。
- **改善有感信心**：95/100 — 客觀阻斷，修完即可通過。
- **實作成本**：S（`SetupPageLayout.tsx`＋`.module.scss` 重設按鈕預設樣式、`SelectMachineModel.tsx`）。

### 72-2 focus 指示多數不可見，且同時存在三套樣式
- **嚴重度**：P1 高
- **類型**：無障礙／視覺
- **現況（證據）**：實測：語言頁「下一步」、連線方式 4 顆按鈕、右面板所有輸入框與滑桿、dockview 分頁在聚焦時 `outline-style: none` 且無 box-shadow 變化。程式碼：`apps/web/src/assets/scss/base/_button.scss:16` `.btn { outline: none }`，同目錄另有 6 處 `outline: none/0`；core 模組 6 處（`ConfigPanel/_mixins.scss:9`、`TopBar/Menu.module.scss:73`、`widgets/ColorPicker.module.scss:228`、`InitializeMachine/ConnectionPage.module.scss:95`…）；`antd-config.ts` 的 `selectTheme` 設 `controlOutline: 'transparent'`、`underlineInputTheme`／`objectPanelInputTheme` 設 `activeShadow: 'none'`。執行期樣式表中 `:focus` 規則 57 條，`:focus-visible` 只有 8 條。
- **影響**：鍵盤使用者在右面板改參數時不知道自己在哪一格——這是雷射參數（功率／速度），填錯格的後果是燒壞材料。也影響習慣用 Tab 快速填值的進階使用者。
- **建議修改**：全域加一條 `:focus-visible { outline: 2px solid <color-primary>; outline-offset: 2px; }`（深色頂列用白色），刪掉上述 `outline: none`；`antd-config.ts` 的三個主題移除 `controlOutline: 'transparent'`／`activeShadow: 'none'`，改成底線加粗＋變色。用 `:focus-visible` 而非 `:focus`，滑鼠點擊不會出現環。
- **Reasoning**：WCAG 2.4.7（AA）。`:focus-visible` 已是所有現代瀏覽器的標準，設計師當年拿掉 outline 的理由（滑鼠點擊後殘留外框）已不成立。
- **改善有感信心**：85/100 — 實測不可見；修正方式成熟。
- **實作成本**：S～M（全域樣式 1 條＋清 13 處 `outline: none`＋`antd-config.ts`；需目視確認高密度面板不被外框擠壓）。

### 72-3 次要文字對比 1.8–2.7:1，包含教學步驟與參數單位
- **嚴重度**：P1 高
- **類型**：無障礙／可讀性
- **現況（證據）**：見上方對比表（實測）。最嚴重四項：單位 `#bbbbbb` 1.81:1、區塊標題 `#acacac` 9px 2.14:1、「選擇參數」`#aaaaaa` 2.19:1、教學步驟 `#999999` 12px 2.68:1（證實主審「極小且淺灰」的觀察）。
- **影響**：所有使用者在強光或低品質螢幕下；低視力與年長使用者平時就看不清。教學步驟是新手接線時要照著做的內容，單位是參數的一部分。
- **建議修改**：`#bbbbbb`／`#aaaaaa`／`#acacac`／`#999999` 用於文字處一律改 `#6b6b6b`（在 `#f8f8f8` 上 5.0:1）；教學步驟改 16px `#1e1e1e`；區塊標題改 11px 以上並本地化（目前 zh-TW 下仍是英文大寫）；白字底色由 `#1677ff`／`#0091ff` 改為 `#0958d9`（6.2:1）。Token 化方案見 `71-visual-design-system.md`。
- **Reasoning**：WCAG 1.4.3（AA）。
- **改善有感信心**：88/100 — 數值客觀，改後肉眼可辨。
- **實作成本**：S（`UnitInput.module.scss:30`、`ParameterTitle.module.scss:12`、`ConnectionPage.module.scss:24,27`、`DpiInfo.module.scss:9`、物件面板標題樣式；主色屬 71-1）。

### 72-4 編輯器頂列、左工具列、縮放控制全是不可聚焦的 `div`；文件設定沒有鍵盤路徑
- **嚴重度**：P1 高
- **類型**：無障礙
- **現況（證據）**：實測：首屏 61 個可點元素中 46 個非語意。程式碼：`LeftPanelButton.tsx:34-39`（`<div … onClick title>`）；`TopBar/` 下的首頁（:22）、選擇機器（:42）、維護檢查表（:43）、外框預覽（:34）、工作預覽（:45）、開始工作（:47）、文件設定（`DocumentButton.tsx:13`）；`common/ZoomBlock.tsx:245,251`。選單觸發鈕亦為 `div`，因此雖然選單內部無障礙良好，鍵盤使用者打不開它。
- **影響**：鍵盤使用者無法送出工作、無法選機器、無法開文件設定（工作範圍、機型）。左工具列有快捷鍵可替代，頂列沒有。
- **建議修改**：(1) 做一個共用的 `IconButton`（原生 `<button>`＋`aria-label`＋tooltip＋`aria-pressed` 選用），頂列與左工具列全部改用；(2) 頂列加 `role="toolbar"` 並支援左右方向鍵在群組內移動（roving tabindex），避免 Tab 鍵要按 20 次；(3) 文件設定加快捷鍵（建議 ⌘⇧D／Ctrl+Shift+D，需與選單 reviewer 確認不衝突）；(4) 啟用已安裝的 `eslint-plugin-jsx-a11y`（`package.json:53` 有、`eslint.config.js` 沒引用），至少開 `click-events-have-key-events`、`no-static-element-interactions`、`alt-text`，對新程式碼設為 error。
- **Reasoning**：WCAG 2.1.1、4.1.2。原生 `<button>` 免費提供聚焦、Enter／Space、停用語意、報讀角色。
- **改善有感信心**：85/100 — 實測阻斷；改法標準。
- **實作成本**：M（`LeftPanelButton.tsx`、`TopBar/*.tsx` 約 8 檔、`ZoomBlock.tsx`、對應 scss 的按鈕重設；全專案 135 處可分批，先做首屏 46 個）。

### 72-5 全站禁止縮放，最小字 9–10px
- **嚴重度**：P2 中
- **類型**：無障礙
- **現況（證據）**：`apps/web/src/index.html:6` `user-scalable=no, maximum-scale=1`；實測最小字級 9px（桌面）、10px（手機 14 處）。
- **影響**：低視力與老花使用者在手機／平板上無法雙指放大介面；桌面瀏覽器的 ⌘＋ 仍可用（未逐一驗證版面是否承受 200%）。
- **建議修改**：移除 `user-scalable=no` 與 `maximum-scale`，畫布的手勢衝突改用 `#workarea { touch-action: none }` 處理；介面最小字級訂為 11px。
- **Reasoning**：WCAG 1.4.4（AA）；iOS Safari 自 10 起預設忽略 `user-scalable=no`，但 Android Chrome 與 PWA standalone 仍會遵守。
- **改善有感信心**：60/100 — 對受影響者很有感；需實機確認畫布手勢。
- **實作成本**：S～M。

### 72-6 圖示按鈕幾乎都沒有可存取名稱（`aria-label` 全專案 7 次）
- **嚴重度**：P2 中
- **類型**：無障礙
- **現況（證據）**：程式碼：`aria-label` 7 次 vs `title=` 377 次。實測無名稱者：手機歡迎頁「開啟」「新增」（`Welcome.tsx:238,241` 在手機把文字拿掉後沒有補名稱）、抽屜選單開關、選擇機器鈕（無 `title`）、縮放 ＋／－、橫幅箭頭、元素面板 56 個素材圖塊、機種圖片。
- **影響**：螢幕報讀使用者聽到的是一連串「按鈕、按鈕、按鈕」；觸控裝置使用者也看不到 `title` 提示，只能猜圖示。
- **建議修改**：共用 `IconButton` 強制要求 `label` 屬性（TypeScript 必填），同時輸出 `aria-label` 與 tooltip；素材圖塊以檔名／分類產生名稱。
- **Reasoning**：WCAG 4.1.2、1.1.1。
- **改善有感信心**：70/100 — 對報讀使用者是決定性的；未用報讀軟體實測，扣分。
- **實作成本**：S～M（與 72-4 同一個元件一起做）。

### 72-7 頁面沒有語意結構：無地標、無標題層級、`lang` 永遠是 `en`、無 live region
- **嚴重度**：P2 中
- **類型**：無障礙
- **現況（證據）**：實測編輯器頁 `main`／`nav`／`header`／`h1`／`h2`／`[role=toolbar]`／`[aria-live]` 皆 0；`document.documentElement.lang === 'en'`（介面為 zh-TW）；程式碼中無設定 `documentElement.lang` 之處；`<title>` 固定。
- **影響**：報讀軟體會用英文語音念中文（聽起來是亂碼或直接跳過）；無法用地標快捷鍵跳到畫布／面板；antd Message 之外的狀態變化（選取了什麼、工作送出與否）沒有語音回饋。瀏覽器的自動翻譯提示也會誤判。
- **建議修改**：語言切換時同步 `document.documentElement.lang`（`helpers/i18n` 設定語言處）；頂列 `<header>`、左工具列 `<nav aria-label="工具">`、畫布 `<main>`、右面板 `<aside>`；首次流程每頁一個 `<h1>`；`<title>` 改為「檔名 — Beam Studio」；新增一個視覺隱藏的 `aria-live="polite"` 區，播報選取與工作狀態。
- **Reasoning**：WCAG 3.1.1（A）、1.3.1、2.4.2、4.1.3。`lang` 是一行程式碼的修正。
- **改善有感信心**：62/100 — `lang` 錯誤客觀；其餘對報讀使用者有感但未以報讀軟體驗證。
- **實作成本**：S（`lang`、`title`）＋M（地標與 live region）。

### 72-8 表單欄位只有 placeholder 或完全沒有標籤
- **嚴重度**：P2 中
- **類型**：無障礙／可用性
- **現況（證據）**：實測：語言下拉無名稱；登入框 Email／密碼只有 placeholder（輸入後提示消失）；IP 輸入框無標籤、placeholder `#bbbbbb`、`type="text"`、未自動聚焦；文件設定內的 Switch 無 `aria-label`。
- **影響**：報讀使用者不知道欄位用途；一般使用者填到一半忘記這格要填什麼；手機上 IP 輸入跳出全鍵盤而不是數字鍵盤。
- **建議修改**：每個欄位加可見的 `<label>`（登入框欄位上方 12px 標籤）；IP 輸入加 `inputMode="decimal"`、`autoFocus`、`aria-describedby` 指向格式說明；Switch 以 `aria-labelledby` 連到左側文字。
- **Reasoning**：WCAG 1.3.1、3.3.2。
- **改善有感信心**：68/100 — 缺標籤是實測事實；`inputMode` 對手機使用者立即有感。
- **實作成本**：S（`pages/Home.tsx`、`FluxIdLogin.tsx`、`ConnectMachineIp/index.tsx`、文件設定的 Switch 列）。

### 72-9 畫布繪圖沒有鍵盤替代方案
- **嚴重度**：P2 中
- **類型**：無障礙／缺功能
- **現況（證據）**：實測：按 `M` 進入矩形工具後，Enter／Space 無任何反應；必須用指標拖曳才能產生圖形。畫布 `#workarea` 可聚焦但沒有 `role`／名稱。
- **影響**：無法使用指標裝置的使用者不能建立任何幾何圖形（可改走匯入檔案或元素庫，但那些入口同樣是 `div`）。
- **建議修改**：選好繪圖工具後按 Enter，在可視畫布中央插入預設尺寸的圖形（矩形 50×50mm、橢圓、多邊形、文字框）並選取，之後用右面板的 X／Y／W／H 輸入框調整——這也順便給滑鼠使用者一個「點一下就有」的捷徑。
- **Reasoning**：WCAG 2.1.1；繪圖類工具的通用解法（Figma、PowerPoint 皆可鍵盤插入預設圖形）。
- **改善有感信心**：50/100 — 受益族群小，但實作便宜且對所有人有附加價值。
- **實作成本**：M（各繪圖工具的 keydown 處理、`svgedit` 建立圖形 API）。

### 72-10 小於 24×24 的操作目標
- **嚴重度**：P2 中
- **類型**：無障礙／可用性
- **現況（證據）**：實測（桌面）：縮放 ＋／－ 20×20、滑桿把手 10×10、圖層色票 16×16；（手機）維護檢查表 20×30、首頁 22×30、「稍後登入」48×19；（平板）10 個 <24px。
- **影響**：手部顫抖、使用觸控板或觸控螢幕的使用者；滑桿把手 10px 幾乎要像素級對準。
- **建議修改**：視覺尺寸可不變，但把點擊區（padding 或 `::before` 擴張）補到至少 24×24，觸控模式 44×44；滑桿把手 16px、hover／focus 時 20px。
- **Reasoning**：WCAG 2.2 的 2.5.8（AA，最小 24×24）。
- **改善有感信心**：65/100 — 尺寸有量測；桌面滑鼠使用者感受較小。
- **實作成本**：S（`ZoomBlock.module.scss`、`antd-config.ts` 的 `sliderTheme`、圖層色票樣式、頂列按鈕 scss）。

### 72-11 動畫幾乎不理會「減少動態效果」，橫幅自動輪播不能暫停
- **嚴重度**：P3 低
- **類型**：無障礙
- **現況（證據）**：程式碼：77 處 transition／animation 宣告，只有 4 個樣式檔＋confetti 處理 `prefers-reduced-motion`；根 `ConfigProvider` 未設 `token.motion`；`welcome/Banners.tsx:55-57` 自動循環、無暫停。**未以系統設定實測**（瀏覽器工具無法模擬該 media feature）。
- **影響**：前庭功能障礙者；自動輪播對專注力與報讀也是干擾。
- **建議修改**：全域加 `@media (prefers-reduced-motion: reduce) { *, *::before, *::after { animation-duration: .01ms !important; transition-duration: .01ms !important; } }`；`ConfigProvider` 依 `matchMedia` 設 `motion: false`；橫幅在 hover／focus 時暫停並加暫停鈕，reduced-motion 時不自動播放。
- **Reasoning**：WCAG 2.2.2（A，自動移動內容超過 5 秒須可暫停）、2.3.3。
- **改善有感信心**：45/100 — 程式碼證據明確但未實測，受影響族群小。
- **實作成本**：S。

### 72-12 作用中工具只靠圖示顏色深淺表示
- **嚴重度**：P3 低
- **類型**：無障礙／互動回饋
- **現況（證據）**：實測：左工具列作用中工具圖示 `#000000`、其他 `#7c7c7c`，無底色、邊框或 `aria-pressed`。另（程式碼推論，未實測）`DeviceSelector.module.scss:83-92` 的機器狀態以綠／橘／紅的文字與邊框色區分，是否同時有文字狀態請與裝置 reviewer 對照。
- **影響**：色弱者影響不大（是明度差），但在低對比螢幕上「現在是哪個工具」很難一眼看出——這是所有人的問題。
- **建議修改**：作用中工具加底色（`color-primary-bg`）＋左側 2px 指示條＋`aria-pressed="true"`。
- **Reasoning**：WCAG 1.4.1；模式狀態應有形狀層級的指示。
- **改善有感信心**：55/100 — 修改便宜、所有人受益，但屬加分項。
- **實作成本**：S（`LeftPanelButton.module.scss`）。

### 72-13 對話框的 Esc 與 focus 歸還不一致
- **嚴重度**：P3 低
- **類型**：無障礙／互動
- **現況（證據）**：實測：文件設定 Esc 可關，但關閉後 `document.activeElement` 是 `body`（觸發元素是不可聚焦的 `div`，無處可還）；提示框在 focus 仍在 `body` 時按 Esc 無反應，Tab 進對話框後才有效；登入框第一次實測按 Esc 未關閉（程式碼上 `FluxPlusModal.tsx:31` 有 `onCancel`，理論上應可關——**重測時狀態受前一步影響，結果不一致，列為待確認**）。
- **影響**：鍵盤使用者關掉對話框後要從頁面最開頭重新 Tab。
- **建議修改**：開啟對話框時把 focus 移到第一個可操作元素或標題；72-4 把觸發元素改成 `<button>` 後，antd 會自動歸還 focus。
- **Reasoning**：WAI-ARIA Dialog 模式。
- **改善有感信心**：50/100 — 部分行為待確認。
- **實作成本**：S（多數隨 72-4 自動解決）。

## 缺失的功能／入口

| 缺什麼 | Reasoning | 信心 | 成本 |
| --- | --- | --- | --- |
| 啟用 `eslint-plugin-jsx-a11y`（已安裝未使用） | 135 個非語意可點元素是沒有 lint 把關累積出來的；開了之後新程式碼不再增加 | 90/100 | S |
| 共用 `IconButton`（原生 button＋必填 label＋tooltip＋focus 環） | 一次解決 72-4、72-6、72-10、72-12 | 85/100 | M |
| 快捷鍵一覽（`?` 或說明選單） | 快捷鍵覆蓋其實不錯，但只能在選單裡逐項看到；鍵盤使用者需要總表 | 60/100 | S～M |
| 「跳到畫布／跳到面板」skip link 與 F6 區域循環 | 目前到右面板要 Tab 十幾次 | 55/100 | S |
| 介面大字／高對比選項 | 高密度面板 9–12px；見 71 的介面縮放建議 | 50/100 | M |
| 無障礙聲明與 VPAT | 教育與公部門採購常要求；目前狀態無法填寫 | 50/100 | S（文件）— 需先完成 72-1～72-4 |
| CI 自動檢查（axe-core 跑 5 個主要畫面） | 防止回歸；Cypress 已存在可掛 `cypress-axe` | 70/100 | S～M |

## 優先順序總表

| ID | 問題 | 嚴重度 | 信心 | 成本 | 建議排序 |
| --- | --- | --- | --- | --- | --- |
| 72-1 | 首次設定鍵盤死路（可聚焦元素 0） | P0 | 95 | S | 1 |
| 72-3 | 次要文字對比 1.8–2.7:1 | P1 | 88 | S | 2 |
| 72-2 | focus 多數不可見、三套樣式 | P1 | 85 | S～M | 3 |
| 72-4 | 頂列／左工具列／文件設定鍵盤不可達 | P1 | 85 | M | 4 |
| 72-6 | 圖示按鈕無可存取名稱 | P2 | 70 | S～M | 5（與 72-4 同做） |
| 72-8 | 表單欄位無標籤 | P2 | 68 | S | 6 |
| 72-10 | 目標 <24×24 | P2 | 65 | S | 7 |
| 72-7 | 無地標、`lang` 錯誤、無 live region | P2 | 62 | S＋M | 8（`lang` 可立刻做） |
| 72-5 | 禁止縮放＋9–10px 字 | P2 | 60 | S～M | 9 |
| 72-12 | 作用中工具只靠顏色 | P3 | 55 | S | 10 |
| 72-9 | 畫布繪圖無鍵盤替代 | P2 | 50 | M | 11 |
| 72-13 | Esc／focus 歸還不一致 | P3 | 50 | S | 12 |
| 72-11 | reduced-motion 與自動輪播 | P3 | 45 | S | 13 |

## 成功指標與驗證方式

- **鍵盤任務通過率**：本報告的 10 步任務，從目前 4 步阻斷（3、5、7、9）、其餘多數 focus 不可見 → 10 步全通過且每一步 focus 可見。可寫成一支只送鍵盤事件的 Cypress 測試，放進 CI。
- **靜態指標**（重跑本次的統計腳本）：非語意可點元素 135 → 0（或全數帶 `role`＋`tabIndex`＋鍵盤處理）；`aria-label`／具名圖示按鈕覆蓋率 100%；`outline: none` 13 處 → 0。
- **對比**：5 個主要畫面自動量測 <4.5:1 的文字節點數為 0。
- **axe-core**：語言頁、選機種、歡迎頁、編輯器、文件設定五個畫面的 critical／serious 違規數為 0。
- **人工**：VoiceOver（macOS／iOS）與 NVDA 各走一次首次流程＋送出工作前的步驟。

## 未驗證／待確認

- **螢幕報讀軟體**：未實測，所有「報讀會聽到什麼」的描述為依 DOM 語意的推論。
- **`prefers-reduced-motion`、`prefers-contrast`、`forced-colors`（Windows 高對比）**：無法在測試環境模擬，僅程式碼檢視。
- **登入框的 Esc 行為**（72-13）：兩次實測結果不一致，需乾淨重測。
- **200% 縮放／文字間距調整**下的版面：未測。
- **桌面版（Electron）**：原生選單列提供了另一條鍵盤路徑（例如文件設定可能可從系統選單到達），未實測；本報告的「不可達」結論僅限網頁版。
- **以 Tab 經過右面板輸入框後，檔名變成「未命名\*」**（文件被標成已修改）：實測觀察到一次，原因未查明，可能是輸入框 blur 時寫回同值。
- **裝置清單的狀態色**是否同時有文字／圖示（72-12）：未連機器，未實測。
- 鍵盤測試只涵蓋 Chrome 系核心；Safari 預設不 Tab 到按鈕的行為差異未測。
- 路徑預覽、相機校正、機器監控等需要機器或特定狀態的畫面，未做無障礙量測。
