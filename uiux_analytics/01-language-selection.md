# 語言選擇（首次啟動第一頁）— UI/UX 分析

| 項目 | 內容 |
| --- | --- |
| 審查範圍 | 首次啟動時的語言選擇頁（`#/`）：標題、語言下拉、「下一步」 |
| 入口 | 尚未完成設定（`printer-is-ready` 不是 `true`）的使用者開啟 App／網頁版時，只要網址不在 `#/initialize…` 底下就會被導到 `#`（`apps/web/src/index.tsx:44-53`、桌面版 `packages/core/src/web/app/actions/global.ts:35-45`）。Router 的 `path="*"` 也指到這一頁（`app/router.tsx:168`） |
| 審查方式 | 實測（網頁版 dev build，`http://127.0.0.1:8082/`，1440×900，zh-TW／en，另抽查 375×812）＋程式碼 |
| 主要程式碼 | `packages/core/src/web/app/pages/Home.tsx`、`apps/web/src/assets/scss/pages/_initialize.scss`（桌面版對應 `apps/app/public/sass/pages/_initialize.scss`）、`packages/core/src/web/app/lang/index.ts`、`packages/core/src/web/app/lang/createI18n.ts` |
| 審查日期 | 2026-12-09 |

## 一句話結論

這是使用者對 Beam Studio 的第一眼，但畫面上只有一句淺灰細字、一個 250px 的原生下拉和一顆按鈕——沒有 logo、沒有歡迎、沒有「接下來要做什麼」。語言其實已經自動偵測對了，所以這一頁對多數人是「多按一下才能開始」的空白關卡；把它併進一個有品牌、有步驟預告的歡迎頁，成本很低，第一印象差很多。

## 現況走查

![語言選擇頁（zh-TW，1440×900）](screenshots/01-language-select-zh-tw.jpg)

1. 整個視窗是 `#f8f8f8` 的空白，正中央一組 250px 寬的控制項（實測 `getBoundingClientRect`：標題 595,392 250×34；下拉 595,441 250×36；按鈕 595,485 250×36）。1440×900 的畫面只用了約 2.5% 的面積（250×129px）。
2. 標題「請選擇你想使用的語言」：24px、`font-weight: 200`、`#808080`。
3. 原生 `<select id="select-lang">`：23 個選項，13px、`#808080` 字、白底。預設值已經是「繁體中文」。
4. 「下一步」是 `<a class="btn btn-action btn-large" href="#/initialize/connect/flux-id-login">`，深灰底白字。
5. 沒有 logo：`<img class="brand-image" src="img/menu/main_logo.svg">` 在 DOM 裡，但看不到（原因見 01-1）。
6. 沒有其他後續頁面都有的深色頂欄（`TopBarPlaceHolder`），所以按「下一步」後版面會跳一下。

做得好的地方（請保留）：

- **語言自動偵測是對的**。`createI18n` 用 `getStorage('active-lang') || matchSupportedLang(navigator.language)`（`app/lang/createI18n.ts:15`、`helpers/i18n.ts:5-8`），實測瀏覽器語系 zh-TW 時下拉預設就是「繁體中文」。
- **切換語言即時生效**。把下拉改成 English，標題立刻變成 `Select Language`、按鈕變 `Next`，`localStorage['active-lang']` 同步寫入（實測）。不需要重新整理。
- 「下一步」是真正的連結，Tab 走得到、Enter 可以啟動（實測）。這一點比後面所有頁面都好（後面的「返回／下一步／跳過」都是 `<div>`，見 03、04、05）。
- 語言名稱大多用當地語言書寫（Deutsch、日本語、한국어…），使用者不必先看懂英文。

## 問題與建議

### 01-1 第一眼沒有品牌：logo 被 CSS 藏起來，網頁版連檔案都不存在

- **嚴重度**：P2 中
- **類型**：視覺／Bug
- **現況（證據）**：
  - 實測：`document.querySelector('.brand-image')` 的 `naturalWidth` 為 0，`fetch('img/menu/main_logo.svg')` 回 **404**（`Cannot GET /img/menu/main_logo.svg`）。這個檔案只存在於 `apps/app/public/img/menu/main_logo.svg`；網頁版的 logo 放在 `apps/web/public/main_logo.svg`，路徑對不上。
  - 更根本的原因是 CSS：`.initialization .brand-image { … display: none; }`——網頁版 `apps/web/src/assets/scss/pages/_initialize.scss:15-22`、桌面版 `apps/app/public/sass/pages/_initialize.scss:11-18` 都一樣。所以**桌面版雖然載得到檔案，也一樣不顯示**（程式碼推論，桌面版未實測）。
  - 結果：首次啟動畫面完全沒有 FLUX／Beam Studio 的任何識別，瀏覽器分頁標題是唯一線索（`Beam Studio Web`）。
- **影響**：所有新使用者，特別是剛開箱的新手個人創作者。這是下載安裝後的第一個畫面，空白灰底加一個下拉選單看起來像「程式沒載入完」或舊式安裝精靈，和機器本身的質感落差很大。
- **建議修改**：
  1. 把這一頁改成「歡迎」頁：上方置中放 Beam Studio 標誌（高度約 48–64px），其下一行歡迎標題，再下面才是語言。
  2. 移除兩份 `_initialize.scss` 裡 `.brand-image` 的 `display: none` 與絕對定位，改成置中區塊的一部分。
  3. logo 改用兩個平台都有的資源（放到 `packages/core` 的共用圖示，或直接用 React SVG 元件，例如歡迎頁左上角已在用的 FLUX 標誌），不要再依賴 `img/menu/…` 這種只有桌面版有的路徑。
  4. 文案（before → after）：
     - zh-TW：「請選擇你想使用的語言」 → 標題「歡迎使用 Beam Studio」＋副標「先選擇介面語言，接著花 2 分鐘連接您的機器。」
     - en：`Select Language` → 標題 `Welcome to Beam Studio`＋副標 `Choose your language, then connect your machine in about 2 minutes.`
     （`initialize.setting_completed.great` 已經有「歡迎使用 Beam Studio」／`Welcome to Beam Studio` 的翻譯，而且目前沒有任何程式碼在用，可以直接沿用。）
- **Reasoning**：首次啟動畫面的任務不是「選語言」，而是讓使用者確認「我裝對了、這是 FLUX 的軟體、接下來很快」。xTool Studio、Glowforge、Bambu Suite 的首次畫面都以品牌＋一句預告開場。這裡的改動只是把已經寫在 DOM 裡的 logo 顯示出來並補一句話。
- **改善有感信心**：72/100 — logo 缺席與 404 是客觀事實，修了一定看得到；但它對啟用率的實際拉抬需要數據確認。
- **實作成本**：S。`Home.tsx`、兩份 `_initialize.scss`、`en.ts`／`zh-tw.ts`（若沿用既有 key 則不必動其他語言）。

### 01-2 語言已經猜對時，這一頁是多出來的一步

- **嚴重度**：P2 中
- **類型**：資訊架構
- **現況（證據）**：實測預設值已是瀏覽器語系對應的語言；頁面上除了語言沒有任何其他內容。使用者唯一的動作是按「下一步」。首次流程從這裡到畫布至少要經過 8 個畫面（見 `06-first-run-flow-overall.md`）。
- **影響**：所有新使用者多一次點擊；更大的代價是它佔掉了「第一頁」這個最有價值的位置，卻沒有傳達任何價值或進度。
- **建議修改**（二擇一，建議 A）：
  - **A. 併入歡迎頁**：照 01-1 做成歡迎頁，語言縮成右上角的語言切換（地球圖示＋目前語言名稱的下拉），主按鈕改成「開始設定」／`Get started`。同一頁再放一個次要連結「我已經設定過／先逛逛」直接跳到略過設定的路徑（目前要到第三頁才有「跳過」）。
  - **B. 自動略過**：`matchSupportedLang(navigator.language)` 有精確命中時不顯示此頁，直接進下一步，並在之後每一頁的頂欄右側提供語言切換。
- **Reasoning**：預設值正確時不應該要求確認（Hick's law／減少不必要決策）；同時語言切換必須在整個首次流程都拿得到，因為猜錯的人（例如英文系統的中文使用者）目前一旦按了「下一步」就回不來——後面的頁面沒有語言切換，網頁版只能靠瀏覽器的上一頁；桌面版沒有上一頁按鈕，登入框與機型頁也都沒有「回語言頁」的控制項（程式碼推論），得先略過設定再到偏好設定改。
- **改善有感信心**：60/100 — 少一步是確定的，但單獨少這一步的體感有限，要和 01-1、06 的步驟整併一起做才明顯。
- **實作成本**：S（方案 A，只動 `Home.tsx` 與樣式）～ M（方案 B，需要在 `SetupPageLayout` 加語言切換並處理路由）。

### 01-3 設定做到一半離開，下次開啟又從語言頁重來

- **嚴重度**：P2 中
- **類型**：互動回饋／資訊架構
- **現況（證據）**：程式碼 `apps/web/src/index.tsx:49-53`：`isReady === false && !isInitializePage` 時一律 `window.location.hash = hashMap.root`。桌面版 `actions/global.ts:38-42` 相同。流程中沒有任何地方記錄「做到哪一步」「選了哪個機型」（`InitializeMachine/store.ts` 只有 `modelAnnotation`，而且是記憶體內的 zustand，不持久化）。實測：清空設定後直接開 `#/`，不論之前走到哪裡都回到語言頁，之後又會再跳一次登入牆。
- **影響**：新手個人創作者最常見的情境是「走到輸入 IP 那一步，發現機器還沒接網路，先關掉去弄機器」。回來後要重新點語言 → 關登入牆 → 選系列 → 選機型 → 選連線方式 → 看教學，才回到原本那一頁。
- **建議修改**：
  1. 在 storage 記一個 `setup-progress`（例如 `{ step: 'connect-machine-ip', model: 'fbm2', connection: 'wifi' }`），每進一頁更新。
  2. 啟動時若 `printer-is-ready` 不是 `true` 且有 `setup-progress`，歡迎頁主按鈕改成「繼續上次的設定（beamo II・Wi-Fi）」／`Continue setup (beamo II · Wi-Fi)`，次要按鈕「重新開始」／`Start over`。
  3. 已選過語言（`active-lang` 有值）就不要再把語言當成獨立步驟。
- **Reasoning**：連線設定本來就是「軟體一半、硬體一半」的任務，中斷是常態而不是例外。保留進度是多步驟精靈的基本要求（Nielsen：使用者控制與自由、辨識優於回想）。
- **改善有感信心**：65/100 — 中斷後重來的成本是實測到的；有多少比例的人真的中途離開需要數據。
- **實作成本**：S–M。`index.tsx`／`global.ts` 的導向邏輯、`Home.tsx`、各設定頁寫入進度。

### 01-4 「下一步」沒有鍵盤焦點樣式，語言下拉沒有可存取名稱，`<html lang>` 永遠是 `en`

- **嚴重度**：P2 中
- **類型**：無障礙
- **現況（證據）**：
  - 實測：Tab 到下拉時有瀏覽器預設外框（`outline: rgb(229,151,0) auto 1px`）；再 Tab 到「下一步」時 `getComputedStyle` 的 `outline` 為 `none 3px`、`box-shadow: none`、底色不變——**焦點在按鈕上但畫面完全看不出來**。
  - `<select id="select-lang">` 沒有 `<label>`、沒有 `aria-label`（實測 `labels.length === 0`）；標題是 `<h1>`，沒有和下拉關聯。內建瀏覽器的 `find("select")` 找不到任何有名稱的下拉。
  - `document.documentElement.lang` 在 zh-TW 與 en 下都是 `en`（`apps/web/src/index.html:2` 寫死，切換語言時沒有更新）。
  - `<img class="brand-image">` 沒有 `alt`（`Home.tsx:37`）。
- **影響**：鍵盤使用者與螢幕閱讀器使用者；`lang="en"` 會讓讀屏用英文語音念中文，也會影響瀏覽器的自動翻譯提示與中文字型回退（CJK 字形選擇依賴 `lang`）。
- **建議修改**：
  1. `.btn-action:focus-visible { outline: 2px solid #0091ff; outline-offset: 2px; }`（全站 `.btn` 一起補）。
  2. `<label htmlFor="select-lang" className="sr-only">` 或直接把 `<h1>` 改成 `<label>`；下拉加 `aria-label={lang.initialize.select_language}`。
  3. `i18n.setActiveLang` 時同步 `document.documentElement.lang = <BCP47 代碼>`（注意內部代碼 `kr`、`se`、`zh-tw` 要對應成 `ko`、`sv`、`zh-Hant-TW`）。
  4. logo 補 `alt="Beam Studio"`。
- **Reasoning**：WCAG 2.4.7（焦點可見）、1.3.1／4.1.2（名稱、角色、值）、3.1.1（頁面語言）。這一頁是唯一一個本來就能用鍵盤走完的頁面，補上焦點樣式就完整了。
- **改善有感信心**：58/100 — 對鍵盤／讀屏使用者是「從看不到變看得到」，但這群人佔比小；`lang` 修正對中文字形的改善一般使用者不一定察覺。
- **實作成本**：S。`Home.tsx`、`_button.scss`、`helpers/i18n.ts`。

### 01-5 語言清單：「Czech」是唯一的英文名稱，排序依內部代碼

- **嚴重度**：P3 低
- **類型**：文案
- **現況（證據）**：`app/lang/index.ts:85-109` 的 `supportedLangs`：`cs: 'Czech'`，其餘都是當地語名稱（`Dansk`、`Ελληνικά`、`ภาษาไทย`…）。實測下拉順序是 `ca, cs, da, de, el, en, es, fi, fr, id, it, ja, kr, ms, nl, no, pl, pt, se, th, vi, zh-cn, zh-tw`——依物件 key 排，所以「한국어」（`kr`）排在 `ja` 後、`Svenska`（`se`）排在 `pt` 後，對使用者來說沒有規則；兩個中文在最底下。
- **影響**：捷克語使用者要認英文才找得到自己的語言；韓文、瑞典文使用者在清單裡不好找。
- **建議修改**：
  - `cs: 'Czech'` → `cs: 'Čeština'`。
  - 清單排序：把偵測到的語言（或目前語言）固定在第一項並加分隔線，其餘依顯示名稱以 `Intl.Collator` 排序；或至少把 English 與目前語言置頂。
- **Reasoning**：語言選單的通則是「用該語言寫自己的名字」，因為會用到這個選單的人正是看不懂目前介面語言的人。
- **改善有感信心**：88/100（`Czech` 是客觀錯誤，改了對捷克語使用者一定有感）；排序部分 45/100。
- **實作成本**：S。`app/lang/index.ts`、`Home.tsx:10-25`。

### 01-6 稱謂不一致：這一頁用「你」，後面全部用「您」

- **嚴重度**：P3 低
- **類型**：文案
- **現況（證據）**：`zh-tw.ts` `initialize.select_language: '請選擇你想使用的語言'`；同一個 `initialize` 區塊其他字串都是「您」（`請選擇您的機種`、`請輸入您的機器 IP`、`將您的機器與您的電腦…`）。進到編輯器後 FLUX 101 的提示又變回「你」（實測：「帶你從開箱到送出第一個工作」）。
- **影響**：品牌語氣不穩定；對台灣使用者「您」偏客服腔、「你」偏產品腔，混用會顯得是不同人寫的。
- **建議修改**：全產品訂一個稱謂（建議消費性產品用「你」，並大量省略主詞）。這一頁若照 01-1 改寫就不需要稱謂：「選擇介面語言」。en 不受影響。
- **Reasoning**：一致性（Nielsen #4）。屬於全域文案規範，建議由主審彙整成一條跨區議題。
- **改善有感信心**：40/100 — 多數使用者不會明確意識到，但整體質感會提升。
- **實作成本**：S（單頁）；全域統一為 M（`zh-tw.ts` 內「您」出現次數很多，需要逐句看）。

### 01-7 控制項太小、字太淡，像未完成的頁面

- **嚴重度**：P3 低
- **類型**：視覺
- **現況（證據）**：實測：下拉文字 13px `#808080` 於白底，對比 3.95:1（低於 WCAG AA 的 4.5:1）；標題 24px 但 `font-weight: 200`、`#808080` 於 `#f8f8f8`，對比 3.72:1；控制項高度 36px、寬 250px，下拉箭頭是一張外部圖片（`variables.$s3/images/arrow-down.png`，網路不通時箭頭會消失，看起來像純文字框）。同一流程後面的頁面按鈕是 27px 粗體、72px 高（`SetupPageLayout.module.scss:39-47`），兩者風格完全不同。
- **影響**：所有新使用者的第一印象；視力較弱者閱讀困難。
- **建議修改**：改用 antd `Select`（`size="large"`，寬 320px）與 antd `Button type="primary" size="large"`，文字用 `rgba(0,0,0,0.88)`；標題 28–32px、`font-weight: 600`、`#2d2d2d`（和機型選擇頁的 `.title` 一致）。整個首次流程共用同一套按鈕（見 03-2、06）。
- **Reasoning**：首次流程的 6 個畫面目前有 3 套視覺語言（這頁的舊 `.btn`、登入框的 antd、設定頁的 27px 文字按鈕），統一成 antd 可以順便解決焦點樣式與對比。
- **改善有感信心**：50/100 — 偏視覺品質，實際有感程度取決於整體一起翻新。
- **實作成本**：S。`Home.tsx`、可刪掉 `_initialize.scss` 裡對應的舊樣式。

## 缺失的功能／入口

- **步驟預告／進度**：整個首次流程沒有任何「第幾步／共幾步」（見 `06-first-run-flow-overall.md` 06-1）。第一頁至少應該預告「接下來：連接機器（約 2 分鐘）→ 開始創作」。信心 70/100，成本 S。
- **「我沒有機器／先試用」的入口**：目前要到第三頁右下角才有「跳過」。對只是想試用軟體、評估購買、或在另一台電腦上只做設計的人（小型電商／教育場域很常見），第一頁就應該有「先不連接機器」。信心 62/100，成本 S。
- **語言切換在後續頁面消失**：選錯語言後沒有回頭路（登入牆與所有設定頁都沒有語言切換）。建議在 `SetupPageLayout` 頂欄右側常駐。信心 55/100，成本 S。

## 優先順序總表

| ID | 問題 | 嚴重度 | 信心 | 成本 | 建議排序 |
| --- | --- | --- | --- | --- | --- |
| 01-1 | 沒有品牌：logo 被 `display:none`，網頁版 404 | P2 | 72 | S | 1 |
| 01-3 | 設定中途離開後從語言頁重來 | P2 | 65 | S–M | 2 |
| 01-2 | 語言已猜對時是多餘的一步，應併入歡迎頁 | P2 | 60 | S–M | 3（與 01-1 一起做） |
| 01-4 | 無焦點樣式、下拉無名稱、`lang` 寫死 `en` | P2 | 58 | S | 4 |
| 01-5 | 「Czech」未用當地語名稱；清單依內部代碼排序 | P3 | 88／45 | S | 5（順手修） |
| 01-7 | 控制項小、對比不足、風格與後續頁面不一致 | P3 | 50 | S | 6 |
| 01-6 | 「你／您」混用 | P3 | 40 | S | 7（納入全域文案規範） |

## 成功指標與驗證方式

- **漏斗**：`語言頁曝光 → 按下一步` 的通過率與停留時間（目前應該接近 100%／數秒；重點是改版後不能變差），以及 `語言頁 → 完成連線` 的整體完成率（主要指標，見 06）。
- **回訪**：未完成設定的使用者第二次開啟時，「從上次進度繼續」的點擊率；回訪後完成設定的比例。
- **可用性測試**（5 人，沒用過 Beam Studio）：開啟後 5 秒問「這是什麼軟體？接下來要做什麼？」——現況預期答不出第二題。
- **無障礙**：只用鍵盤能否從這一頁走到機型選擇（現況：這一頁可以，下一頁就斷了）。

## 未驗證／待確認

- **桌面版實際畫面**未實測（本次只跑網頁版）。logo 在桌面版同樣被 `display: none` 是從 `apps/app/public/sass/pages/_initialize.scss` 推論；請桌面版 reviewer 或 QA 確認。
- 瀏覽器語系不在 23 種支援語言內時 `matchSupportedLang` 的回退結果（預期為 English）未實測。
- 下拉箭頭圖片（`$s3/images/arrow-down.png`）在離線環境是否消失，未實測。
