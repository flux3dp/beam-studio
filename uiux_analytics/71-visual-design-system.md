# 視覺設計系統一致性 — UI/UX 分析

| 項目 | 內容 |
| --- | --- |
| 審查範圍 | 首次流程、登入框、歡迎頁、編輯器（頂列／左工具列／右面板）、一般對話框、偏好設定的視覺語言：字級、字重、主色／強調色／危險色、灰階、圓角、陰影、間距、按鈕層級、圖示風格；並盤點全專案樣式來源 |
| 入口 | 全產品（橫切面） |
| 審查方式 | 實測（網頁版 1440×900、zh-TW，`getComputedStyle` 逐畫面量測）＋程式碼（`packages/core/src/web` 下 321 個樣式檔、17,675 行的靜態統計）。競品比較依公開產品印象，**本次沒有實際操作競品** |
| 主要程式碼 | `packages/core/src/web/styles/_variables.scss`、`app/router.tsx:126-141`（根 `ConfigProvider`）、`app/constants/antd-config.ts`、`app/components/common/ThemedButton.tsx`、`app/components/settings/shared/styles/_variables.scss`、`app/pages/InitializeMachine/**/*.module.scss`、`apps/web/src/assets/scss/`（舊版全域樣式）、`.claude/skills/styling/SKILL.md` |
| 審查日期 | 2026-12-09 |

## 一句話結論

Beam Studio 沒有「一套」視覺語言，而是至少五套疊在一起（舊版全域 SCSS、首次流程自訂大字版、antd 預設藍、歡迎頁黃黑主題、手機版 antd-mobile），光「主要按鈕」就量到 8 種長相、藍色有 14 種色碼；每一塊單看都不醜，但從第一個畫面走到編輯器，使用者會覺得是四個不同產品拼起來的。解法不是重新設計，而是**先定一張 30 行的 token 表，把根 `ConfigProvider` 與 `_variables.scss` 接到同一個來源**，再分批把寫死的色碼換掉。

## 現況走查

### 一、五套並存的視覺語言

| # | 語言 | 出現在哪 | 辨識特徵（實測） | 來源 |
| --- | --- | --- | --- | --- |
| A | 舊版全域樣式 | 語言選擇頁、`.btn` 類按鈕 | 方角（radius 0）、深灰 `#424242` 按鈕 250×36、標題 24px／字重 200／`#808080`、`outline: none` | `apps/web/src/assets/scss/`（48 檔、4,324 行，含 normalize、Font Awesome 4.3、growl；`apps/app/public/sass` 另有一份已分歧的複本） |
| B | 首次流程自訂版 | 選機種、連線方式、各連線教學 | 標題 26–30px／700；導覽鈕 72px 高、27px 粗體；主要鈕 `#333` 圓角 8；卡片圓角 12；手機上改成 `#0091ff` 膠囊 | `pages/InitializeMachine/**/*.module.scss` |
| C | antd 預設 | 所有對話框、文件設定、提示框 | 圓角 8（Modal）／6（控制項）、標題 16/600、內文 14/400、主要鈕 `#1677ff` 32px 高、focus 光暈 3px `#91caff` | `router.tsx:126` 根 `ConfigProvider`，沒有設 `colorPrimary` |
| D | 歡迎頁／登入黃黑主題 | 歡迎頁頂列、登入或註冊、新增專案、登入框的「登入」 | 頂列 `#484848`、黃色 CTA `#f8d464`（歡迎頁）或 `#ffd24b`（登入框）配黑字、選單項圓角 12、作用中 `#1890ff` | `components/common/ThemedButton.tsx:17-23`、`dialogs/FluxPlusModal.module.scss:76` |
| E | 編輯器自訂高密度版 | 頂列、左工具列、右面板、畫布浮動元件 | 頂列 40px `#333`；面板底 `#f8f8f8`；字級 9／10／12／13／14 混用；作用中色 `#0091ff`；縮放膠囊 `rgba(0,0,0,.6)` 圓角 60 | 各元件 `*.module.scss` ＋ `antd-config.ts` 的區域主題 |
| (F) | 手機版 | ≤600px | antd-mobile 的 `#1677ff` 膠囊分頁、iOS 風格設定卡片、作用中 `#007aff` | `antd-mobile`（19 檔引用）、`settings/shared/styles/_variables.scss:5` |

![語言選擇頁：舊版樣式，logo 載入失敗](screenshots/71-lang-select-desktop.jpg)
![登入框：antd 對話框＋黃色主要鈕＋自訂社群鈕](screenshots/71-login-dialog.jpg)
![連線方式：首次流程自訂大字版](screenshots/71-connection-type.jpg)
![歡迎頁：黃黑主題](screenshots/71-welcome-desktop.jpg)
![編輯器：高密度自訂版](screenshots/71-editor-desktop.jpg)

### 二、逐畫面量測（實測，1440×900）

| 畫面 | 標題 | 內文／標籤 | 主要按鈕 | 次要按鈕 | 圓角 |
| --- | --- | --- | --- | --- | --- |
| 語言選擇 | 24px／200／`#808080` | 下拉 13px | `a.btn` 250×36、15px、底 `#424242`、圓角 0 | — | 0 |
| 登入框 | 16px／600 | 輸入 14px；連結 12px／500 | 352×32、底 `#ffd24b`、黑字、圓角 6 | 白底 antd 預設；社群鈕是 `div` 351×42 圓角 5 | 5／6／8 |
| 選擇機種 | 26px／700／`#2d2d2d` | 卡片標籤 18px／700 | —（卡片 152×152，圓角 12） | 「跳過」27px／700（**比標題還大**） | 12 |
| 連線方式 | 30px／700 | 選項標題 30px／700（**與頁標題同級**） | `button.btn` 223×54 | 「返回」27px／700 | 8 |
| 有線網路教學 | 30px／700 | 步驟 12px／`#999999` | 「下一步」121×72、27px／700、底 `#333`、圓角 8 | 「返回」94×72 | 8 |
| 歡迎頁 | 區塊標題 16–18px | 14px | 黃 `#f8d464` 黑字 | 「打開」外框 `#cecece` | 6／12 |
| 編輯器 | 無標題層級 | 14／13.33／13／12／10／9px 混用 | 「進階設定」等 antd 預設 | 圖示鈕 24–30px | 3／4／6／60 |
| 一般對話框（FLUX 101 提示） | 16px／600 | 14px／400 | 126×32、底 `#1677ff`、圓角 6 | 88×32 白底 | 6／8 |
| 偏好設定 | 16px | 14px | 「套用」`#1677ff` | 側欄作用中 `#007aff` | 8 |

同一個「標題」角色出現 16、24、26、30px 四種大小與 200／600／700 三種字重；同一個「主要動作」出現 30、32、36、54、72px 五種高度。

![偏好設定：同一個對話框裡有兩種藍](screenshots/71-settings-two-blues.jpg)

### 三、全專案樣式靜態統計（程式碼，`packages/core/src/web` 321 個樣式檔）

| 項目 | 數量 | 明細 |
| --- | --- | --- |
| 寫死的 hex 色碼 | **135 種**、698 處 | 對照：使用 `variables.$…` 只有 188 處 |
| 純灰階 | **60 種** | `#333`、`#494949`、`#7c7c7c`、`#999`、`#aaa`、`#acacac`、`#bbb`、`#cecece`、`#e0e0e0`、`#f0f0f0`、`#f8f8f8`… |
| 藍色 | **14 種** | `#1890ff`×22、`#0091ff`×12、`#1a73e8`×11、`#007cf8`×4、`#1677ff`×4、`#007aff`×2、`#005bd0`×2、`#1877f2`×2、`#40a9ff`×2、`#4096ff`、`#007bff`、`#0099cc`、`#2b97e8`、`#3f8ff7` |
| 紅色 | 5 種 | `#ff4d4f`×9、`#f5222d`×3、`#ff3300`×2、`#cc0000`、`#fe4348` |
| `rgba()` | 58 種 | |
| font-size | **37 種** | 12px×91、14px×88、16px×43、13px×37、20px×27、24px×24、18px×18、22px×16、10px×15、32px×12、30px×12、11px×11…另有 9px、8px、12.5px、10pt |
| font-weight | 5 種寫法 | 500×49、bold×48、600×37、700×32、400×13（`bold` 與 `700` 是同一件事的兩種寫法） |
| border-radius | **34 種** | 8px×39、4px×35、6px×30、2px×15、12px×10、50%×8、16px×7、5px×6… |
| box-shadow | **33 種** | |
| z-index | 19 種 | 最高 10000；antd Message 另設 100000（`router.tsx:133`） |
| 間距 | 1,326 個 px 值，**156 個不在 4／10 倍數上** | 6px×47、5px×34、15px×21、3px×12、7px×7（規範見 `.claude/skills/styling/SKILL.md`） |
| `!important` | 106 處 | |
| `<ConfigProvider>` | 53 處、47 檔 | 其中改了 `colorPrimary` 的有 `#494949`、`#333333`、`#cecece`、`#f8d464`、`#3875F6`、`#1890ff` 六種 |
| 重複元件 | `components/common/ThemedButton.tsx` 與 `components/welcome/ThemedButton.tsx` | 兩份內容相同，只差色碼大小寫 |
| 圖示 | `app/icons` 630 個 SVG，viewBox 14 種（80×80×360、32×32×79、50×50×67、24×24×63、30×30×23、16×16×8…）；另有 138 個檔引用 `@ant-design/icons` | |

實測執行期（編輯器頁）：459 張樣式表、8,596 條規則；DOM 內同時存在 4 個 antd 主題作用域；`:root` 上只有 39 個 CSS 變數（多為第三方），**專案本身沒有任何 CSS custom property 形式的 token**。

### 四、做得好的地方

- `_variables.scss` 已經有一組合理的基礎（`$primary-blue`、`$primary-gray`、`$secondary-gray`、三個狀態色、面板寬高），`styling` skill 也寫明了間距規則——方向是對的，只是覆蓋率低（188 處使用 vs 698 處寫死）。
- antd 對話框這一塊（C）本身非常一致：圓角、內距 20/24、16/600 標題、32px 按鈕，文件設定、提示框、FLUX 101 都一樣。這是最適合拿來當「標準」的一塊。
- 較新的功能（維護檢查表、FLUX 101、行動版設定）明顯比舊區塊精緻：有狀態色語意、有 reduced-motion 處理、間距規律。說明團隊現在的設計能力沒有問題，問題是舊區塊沒有回頭收斂。
- 編輯器的深色頂列＋淺色面板＋淺灰畫布，層次清楚，畫布是視覺焦點。

## 問題與建議

### 71-1 「主要按鈕」有 8 種長相、藍色有 14 種，使用者無法靠顏色認出「下一步該按哪個」
- **嚴重度**：P1 高
- **類型**：視覺／一致性
- **現況（證據）**：實測主要動作的樣式依序是：語言頁深灰方角 `#424242` → 登入框黃 `#ffd24b` → 首次流程深灰圓角 `#333`（72px 高）→ 歡迎頁黃 `#f8d464` → 對話框藍 `#1677ff` → 偏好設定側欄藍 `#007aff`（旁邊的「套用」是 `#1677ff`）→ 手機首次流程藍 `#0091ff` 膠囊 → SCSS 強調色 `#1890ff`。程式碼：根主題沒設 `colorPrimary`（`router.tsx:126-141`），`_variables.scss:14` 的 `$primary-blue: #1890ff` 是 antd 4 的藍，antd 5 預設是 `#1677ff`，兩者從升版後就分岔；`settings/shared/styles/_variables.scss:5` 自己定了 `#007aff`；`#0091ff` 寫死在 12 個檔（`SetupPageLayout.module.scss:82`、`ObjectPanelItem.module.scss:1`、`LayerList.module.scss:1`、`SegmentedControl.module.scss:62`…）。兩種黃 `#ffd24b`／`#f8d464` 分別在 `FluxPlusModal.module.scss:76` 與 `ThemedButton.tsx:23`。
- **影響**：所有使用者，新手最明顯。顏色失去「這是主要動作」的訊號功能；每個畫面都要重新讀字找按鈕。對品牌的影響是「看起來不像同一家做的」。
- **建議修改**：定案三個角色色並寫進 token（見下方 token 表）：**互動主色＝一種藍**（選取、連結、主要按鈕、focus）、**品牌強調＝一種黃**（只用在登入／購買／FLUX+ 這類品牌 CTA）、**深灰＝外框與頂列**。實作：(1) 根 `ConfigProvider` 設 `token.colorPrimary`；(2) `$primary-blue` 改成同一個值並由同一個 TS 常數產生；(3) 全域取代 `#0091ff`／`#007aff`／`#1890ff`／`#1677ff` 寫死處為變數；(4) 兩個黃合併；(5) 刪掉 `components/welcome/ThemedButton.tsx`，統一用 `common/`。
- **Reasoning**：一致性（Nielsen #4）；主要按鈕的辨識應該零學習成本。互動色單一化也是之後做深色模式的前提。
- **改善有感信心**：72/100 — 不一致的事實明確（實測＋統計），但「有感」程度屬整體觀感，單一使用者不一定說得出來。
- **實作成本**：M（`router.tsx`、`_variables.scss`、`settings/shared/styles/_variables.scss`、約 30 個含寫死藍色的 scss、兩個 `ThemedButton`）。

### 71-2 首次流程的字級層級顛倒：次要按鈕比標題大，說明文字比按鈕小一半以上
- **嚴重度**：P1 高
- **類型**：視覺／資訊架構
- **現況（證據）**：實測：選機種頁標題 26px／700，「跳過」27px／700；連線方式頁標題 30px／700、三個選項標題也是 30px／700、「返回」27px／700；有線網路教學頁「下一步」27px 粗體、72px 高，而真正要讀的步驟說明是 12px `#999999`（`ConnectionPage.module.scss:20-24`）。程式碼：`SetupPageLayout.module.scss` 桌面版 `.btn` `height: 72px; font-size: 27px; font-weight: bold`。
- **影響**：第一次設定機器的新手。視線被巨大的「返回／下一步」吸走，真正要照做的接線步驟反而最不顯眼（對比 2.68:1，見 72-3）。這是整個產品第一印象最粗糙的一段。
- **建議修改**：首次流程改用與對話框相同的層級：頁標題 24px／600、選項標題 16px／600、步驟說明 16px／400／`#1e1e1e`（行高 1.6）、主要鈕 40px 高 16px／500、次要鈕同高外框。導覽鈕固定在右下、主要鈕用互動主色。
- **Reasoning**：字級應該對應「需要讀的程度」，不是「按鈕的重要性」；教學頁的主角是步驟。
- **改善有感信心**：78/100 — 層級顛倒有量測數據，且這段是每個新使用者必經。
- **實作成本**：S～M（`SetupPageLayout.module.scss`、`ConnectionPage.module.scss`、`SelectConnectionType.module.scss`、`SelectMachineModel.module.scss`）。

### 71-3 網頁版第一個畫面的品牌 logo 載入失敗
- **嚴重度**：P1 高
- **類型**：Bug／品牌
- **現況（證據）**：實測：語言選擇頁 `<img class="brand-image" src="img/menu/main_logo.svg">` 請求回 **404**（network log），畫面上只剩破圖區與一行灰字。程式碼：`pages/Home.tsx:37`；檔案只存在於 `apps/app/public/img/menu/main_logo.svg`，`apps/web` 沒有。桌面版（Electron）不受影響。
- **影響**：所有網頁版新使用者的第一個畫面沒有任何品牌識別，像是壞掉的頁面；也驗證了主審的觀察。
- **建議修改**：把 logo 改成從 `@core/app/icons/flux/FluxIcons` 引入的 SVG 元件（歡迎頁頂列已有同一個 logo 元件），不要依賴各 app 的 public 路徑；`<img>`／`<svg>` 補 `alt="FLUX"`／`aria-label`。
- **Reasoning**：共用程式碼引用只存在於單一 app 的靜態資源，必然在另一個 app 壞掉。
- **改善有感信心**：95/100 — 客觀錯誤。
- **實作成本**：S（`pages/Home.tsx`）。

### 71-4 字級 37 種、內文基準有 13 與 14 兩套，最小到 9px
- **嚴重度**：P2 中
- **類型**：視覺／可讀性
- **現況（證據）**：實測 `body` 是 13px `#333`（舊版全域樣式），antd 元件是 14px；編輯器右面板同時出現 14、13.33（原生 `<button>` 預設）、13、12、10、9px。物件面板的區塊標題（OPTIONS／ACTIONS…）9px `#acacac`。程式碼統計 37 種 font-size；字重 `bold`×48 與 `700`×32 並存，另有 200（語言頁標題）。
- **影響**：資訊密度高的右面板最吃虧：使用者分不出哪個是區塊標題、哪個是欄位名、哪個是單位。9–10px 對 40 歲以上使用者已難讀。
- **建議修改**：收斂到 7 級（11／12／14／16／20／24／32），字重只留 400／500／600；`body` 改 14px 與 antd 對齊；禁止 <11px。見 token 表。
- **Reasoning**：字級是層級的主要工具，級數越多層級越模糊；13 與 14 的差別肉眼難辨卻製造對不齊。
- **改善有感信心**：60/100 — 可讀性改善確定，但屬「整體變整齊」的累積效果。
- **實作成本**：M～L（全樣式檔 codemod；需逐面板目視檢查擠壓）。

### 71-5 灰階 60 種，而且最常用的幾個「次要文字灰」都不及格
- **嚴重度**：P2 中
- **類型**：視覺／無障礙
- **現況（證據）**：實測用在文字的灰：`#aaaaaa`（「選擇參數」標題，`ParameterTitle.module.scss:12`，對比 2.19:1）、`#bbbbbb`（單位，`UnitInput.module.scss:30`，1.81:1）、`#acacac`（區塊標題，2.14:1）、`#999999`（教學步驟，2.68:1）、`#838383`（DPI 資訊，`DpiInfo.module.scss:9`，3.57:1）、`#808080`（語言頁標題，3.72:1）。`_variables.scss` 只定義了 `$primary-gray #1e1e1e` 與 `$secondary-gray #7c7c7c` 兩個文字灰。
- **影響**：在工作室、車庫等光線不佳環境看筆電的使用者；單位（mm、%、mm/s）是參數的一部分，看不清楚會設錯。
- **建議修改**：文字灰只留三階：`#1e1e1e`（主）、`#595959`（次）、`#6b6b6b`（輔助／單位／placeholder，在 `#f8f8f8` 上仍有 5.0:1）；`#999` 以下只准用在分隔線與停用態。
- **Reasoning**：WCAG 1.4.3；token 化之後對比只需要在 token 層驗一次。
- **改善有感信心**：75/100 — 對比數字客觀；改完畫面會「變清楚」。
- **實作成本**：S～M（先改上列 6 個來源檔即可涵蓋最顯眼的部分）。

### 71-6 圖示來自多套系統：viewBox 14 種、線條與填色混用、再加 antd 外框圖示
- **嚴重度**：P2 中
- **類型**：視覺
- **現況（證據）**：實測編輯器內的 SVG viewBox 有 `0 0 30 30`（左工具列）、`0 0 32 32`、`0 0 24 24`、`0 0 50 50`、`0 0 20 20`、`0 0 12 12`、`64 64 896 896`（antd）；左工具列多為填色字符，右面板與選單混入 antd 的細線外框圖示，筆畫寬 0.2／1.2／1.5 並存。程式碼：`app/icons` 630 個 SVG；138 個檔引用 `@ant-design/icons`。
- **影響**：頂列與左工具列是使用者盯最久的地方；粗細不一讓介面顯得「拼裝」，也讓作用中／停用狀態的視覺重量不一致。
- **建議修改**：訂一份圖示規格（24×24 畫板、1.5px 線條、圓角端點、`currentColor`），先重畫頂列＋左工具列約 30 個；其餘標記為待換。antd 圖示只留在「antd 元件內建」的位置（關閉鈕、下拉箭頭）。
- **Reasoning**：圖示一致性是「精緻感」最便宜的來源之一；`currentColor` 化也是深色模式的前提。
- **改善有感信心**：50/100 — 屬美感判斷，使用者不會回報但會感覺到。
- **實作成本**：M（設計 30 個圖示＋`app/icons/left-panel`、`top-bar`）。

### 71-7 圓角 34 種、陰影 33 種、間距有 156 處不在規範上
- **嚴重度**：P3 低
- **類型**：視覺／技術債
- **現況（證據）**：程式碼統計如上表。實測同一畫面上的圓角：登入框內就有 5（社群鈕）、6（按鈕）、8（對話框）；編輯器有 3（選單）、4、6、60（縮放膠囊）。間距 6px×47、5px×34、15px×21。
- **影響**：單獨看不出來，累積起來是「沒對齊」的感覺；對開發者是每次都要猜該用哪個值。
- **建議修改**：圓角收斂為 2／4／6／8／12／pill；陰影 3 階；間距只用 token。加一條 stylelint 規則（`declaration-property-value-allowed-list`）對新程式碼先警告。
- **Reasoning**：限制選項數量比事後審查便宜。
- **改善有感信心**：40/100 — 主要是防止惡化與降低開發成本。
- **實作成本**：S（lint 規則）＋L（全面清理，可隨改隨清）。

### 71-8 字型堆疊把中文字型放在 `sans-serif` 之後，等於沒寫
- **嚴重度**：P3 低
- **類型**：視覺／程式碼品質
- **現況（證據）**：`router.tsx:137` 的 `fontFamily` 為 `"Helvetica Neue", …, Arial, "Lucida Grande", sans-serif, "Microsoft JhengHei", "微軟正黑體"`；實測 `body` 的 computed font-family 相同。泛用字族 `sans-serif` 一定匹配，其後項目永遠不會被選到（程式碼推論）。也沒有 `system-ui`／`-apple-system`／`"PingFang TC"`／`"Noto Sans TC"`。
- **影響**：中文字實際由瀏覽器的 `sans-serif` 後備決定——macOS 繁中系統會是 PingFang（沒問題），但非中文語系的 Windows 可能落到不合適的 CJK 字型（未在 Windows 實測）。日文、韓文、簡中也沒有對應字型。
- **建議修改**：`system-ui, -apple-system, "Segoe UI", "Helvetica Neue", Arial, "PingFang TC", "Microsoft JhengHei", "Noto Sans TC", "Noto Sans CJK TC", sans-serif`；依語言切換 CJK 順序（ja／ko／zh-cn）。
- **Reasoning**：CSS font-family 依序匹配，泛用字族必須放最後。
- **改善有感信心**：45/100 — macOS 無感；Windows 非中文系統可能有感，需實測。
- **實作成本**：S（`router.tsx`、`apps/web/src/assets/scss/base/_global.scss`）。

### 71-9 沒有深色模式，也沒有做深色模式的基礎
- **嚴重度**：P2 中
- **類型**：缺功能
- **現況（證據）**：程式碼：`prefers-color-scheme` 只出現在 `components/Chat/index.module.scss:25`；根主題寫死 `algorithm: theme.defaultAlgorithm`；135 種寫死色碼、`:root` 沒有專案自己的 CSS 變數。實測 `color-scheme: normal`、無 `<meta name="color-scheme">`。
- **影響**：長時間排版的小型商家、晚上在工作室作業的使用者；作業系統設深色的人打開 Beam Studio 是一片白。LightBurn、Bambu 系列、xTool 的軟體普遍提供深色外觀（依公開產品印象，未實測），這是「看起來是不是現代軟體」的基本配備之一。
- **建議修改**：**不要直接做深色模式**；先完成 token 化（階段 1–2），屆時深色只是換一組 token 值＋ antd `darkAlgorithm`。畫布工作區維持淺色（材質模擬需要），只把外框（頂列、面板、對話框）變深——頂列現在已經是 `#333`，外框深色化的視覺跳躍不大。
- **Reasoning**：在 698 處寫死色碼上硬做深色會產生大量漏網之魚，品質會比沒有更差。
- **改善有感信心**：55/100 — 有需求但非阻斷；競品印象未實測。
- **實作成本**：L（依賴 71-1、71-5、71-6 先完成）。

### 71-10 舊版全域 SCSS 仍在載入，而且桌面版與網頁版各有一份已分歧的複本
- **嚴重度**：P2 中
- **類型**：技術債／一致性
- **現況（證據）**：`apps/web/src/assets/scss/` 48 檔 4,324 行（normalize、Font Awesome 4.3、growl、`_initialize.scss`、`_flux-monitor.scss`…），`apps/app/public/sass` 有另一份內容不同的複本。全域規則如 `body { font-size: 13px }`、`.btn { outline: none }`（`base/_button.scss:16`）、`a` 樣式會滲進所有新元件；實測語言選擇頁完全靠這套樣式。
- **影響**：使用者端是 71-1、71-4 與 72-2 的根源之一；開發端是「新元件莫名其妙被舊樣式影響」，以及網頁版與桌面版外觀可能不同步（未實測桌面版）。
- **建議修改**：盤點實際仍被引用的 class（預估是少數：`.btn`、`.brand-image`、`#workarea` 相關、`hidden-desktop`…），搬進對應元件的 SCSS module；其餘刪除。兩個 app 改成共用 `packages/core` 內的同一份。
- **Reasoning**：全域樣式是設計系統收斂的最大阻力，因為它讓「改 token」的結果不可預期。
- **改善有感信心**：45/100 — 使用者不直接感受到，但它是其他幾項能否做乾淨的前提。
- **實作成本**：M～L（需逐頁回歸）。

## 建議的精簡 design token 表

原則：**以現有最一致的 antd 對話框（語言 C）為基準**，其他區塊向它靠攏；值盡量取自現有 `_variables.scss` 或 antd 色盤，不發明新顏色。文字色的對比值為本次以 WCAG 公式計算。

### 色彩

| Token | 值 | 用途 | 取代現況 |
| --- | --- | --- | --- |
| `color-primary` | `#0958d9` | 主要按鈕底、連結、選取、作用中、focus 環（白字對比 6.2:1） | `#1677ff`（白字 4.1:1 不及格）、`#1890ff`、`#0091ff`、`#007aff`、`#1a73e8`… 共 14 種 |
| `color-primary-hover` | `#1668dc` | hover（白字 5.2:1） | `#40a9ff`、`#4096ff` |
| `color-primary-bg` | `#e6f4ff` | 選取列底色、提示底 | 各種淺藍 rgba |
| `color-brand` | `#f8d464` | 品牌 CTA（登入、購買、FLUX+），一律配 `#1e1e1e` 字 | `#ffd24b`、`#f6c026` |
| `color-brand-hover` | `#ffc109` | | |
| `color-danger` | `#ff4d4f`（底／圖示）／`#cf1322`（文字，5.6:1） | 刪除、錯誤 | `#f5222d`、`#ff3300`、`#cc0000`、`#fe4348` |
| `color-success` | `#4fbb30`（底／圖示）／`#2f7d1a`（文字，5.2:1） | 完成、正常 | |
| `color-warning` | `#faa22d`（底／圖示）／`#a15c00`（文字，5.2:1） | 警告 | |
| `color-text` | `#1e1e1e` | 主要文字 | `#333`、`#2d2d2d`、`#000`、`rgb(33,37,41)` |
| `color-text-secondary` | `#595959` | 次要文字、欄位名 | `#494949`、`#7c7c7c`、`#666` |
| `color-text-tertiary` | `#6b6b6b` | 單位、輔助說明、placeholder（在 `#f8f8f8` 上 5.0:1） | `#838383`、`#999`、`#aaa`、`#acacac`、`#bbb` |
| `color-text-disabled` | `#a6a6a6` | 只用於停用態 | |
| `color-border` | `#d9d9d9` | 控制項外框 | `#cecece`、`#ccc` |
| `color-divider` | `#e0e0e0` | 分隔線、面板邊 | 現有 `$panelBorderColor` |
| `color-bg-canvas` | `#f0f0f0` | 畫布外底 | 現有 `$backgroundColor` |
| `color-bg-panel` | `#f8f8f8` | 側面板、首次流程底 | |
| `color-bg-surface` | `#ffffff` | 對話框、卡片、輸入框 | |
| `color-bg-chrome` | `#333333` | 頂列（歡迎頁 `#484848` 併入） | `#484848`、`#424242` |

### 字級／字重

| Token | 值 | 用途 |
| --- | --- | --- |
| `font-size-xs` | 11px | 最小值；手機分頁列標籤、徽章 |
| `font-size-sm` | 12px | 高密度面板的欄位名、單位 |
| `font-size-md` | 14px | 內文、按鈕、輸入框（`body` 基準） |
| `font-size-lg` | 16px | 對話框標題、面板區塊標題、首次流程內文 |
| `font-size-xl` | 20px | 頁內大標 |
| `font-size-2xl` | 24px | 頁標題（首次流程、歡迎頁） |
| `font-size-3xl` | 32px | 行銷／慶祝畫面 |
| `font-weight` | 400／500／600 | 內文／強調與按鈕／標題；淘汰 200、`bold`、700 |
| `line-height` | 1.5（內文）／1.3（標題） | |

### 間距／尺寸／圓角／陰影／其他

| Token | 值 |
| --- | --- |
| `space-1…8` | 4／8／12／16／20／24／32／40（與 styling skill 的「4 或 10 的倍數」相容） |
| `control-height` | 24（高密度面板）／32（預設）／40（首次流程、主要 CTA）／44（觸控） |
| `radius` | 2（色票、小標籤）／4（高密度輸入）／6（按鈕、輸入）／8（對話框、卡片）／12（大卡片）／9999（膠囊） |
| `shadow-1／2／3` | `0 1px 2px rgba(0,0,0,.08)`／`0 4px 12px rgba(0,0,0,.12)`／`0 8px 24px rgba(0,0,0,.16)` |
| `focus-ring` | `2px solid color-primary`，`outline-offset: 2px`（深色底用白色） |
| `motion` | 120ms（hover／press）／200ms（面板、對話框），`prefers-reduced-motion` 時為 0 |
| `z-layer` | base 0／sticky 10／floating 100／drawer 500／modal 1000／toast 2000（取代 19 種值與 100000） |

## 分階段收斂策略

| 階段 | 內容 | 產出 | 成本 |
| --- | --- | --- | --- |
| 0. 定案與防惡化 | 一個 TS 來源檔（例：`app/constants/tokens.ts`）同時輸出 antd theme、SCSS 變數與 `:root` CSS 變數；根 `ConfigProvider` 設 `colorPrimary` 等；stylelint 對新程式碼的寫死 hex／非 token 圓角發警告；更新 `styling` skill | 單一來源；新程式碼不再增加變體 | S |
| 1. 最顯眼的三件事 | 主色統一（71-1）、文字灰三階（71-5）、全站 focus 環（72-2）、logo（71-3） | 走完整流程只看到一種藍、一種黃 | M |
| 2. 首次流程併入標準語言 | 首次流程改用 antd `Button`／標準字級（71-2），順便解掉鍵盤不可達（72-1） | 第一印象與編輯器一致 | M |
| 3. 字級／圓角／陰影／間距 codemod | 以 token 表對映表批次取代，逐面板目視回歸（71-4、71-7） | 37→7 字級、34→6 圓角 | L |
| 4. 圖示與舊樣式 | 頂列＋左工具列圖示重畫（71-6）、移除舊版全域 SCSS（71-10） | 外框一致、無全域污染 | L |
| 5. 深色模式 | 第二組 token 值＋ `darkAlgorithm`（71-9） | 外框深色、畫布維持淺色 | M（在 1–4 完成後） |

階段 0–2 合計約一個半 sprint，就能消除八成的「拼裝感」；階段 3 之後可以跟著功能開發逐步清。

## 品牌感與精緻度評估

- **品牌感：弱。** 目前唯一貫穿的品牌元素是頂列的 FLUX logo（而網頁版第一個畫面的 logo 還壞掉）。黃色只出現在歡迎頁與登入，進編輯器後完全消失；編輯器的藍是 antd 預設值，不是 FLUX 的顏色。建議把黃色明確定位為「品牌 CTA」並在編輯器保留一處（例如「開始工作」按鈕，目前顏色未量測——請與編輯器 reviewer 對照）。
- **精緻度：中等，且不平均。** 新功能（維護檢查表、FLUX 101、行動版設定、文件設定）已達現代 SaaS 水準；首次流程與語言頁停在上一代；編輯器右面板資訊密度高但層級靠顏色深淺硬撐。
- **與競品的相對位置（依公開產品印象，本次未實測競品，請以 `80-competitive-benchmark.md` 為準）：**
  - LightBurn：功能導向、傳統桌面工具外觀，精緻度不高但極度一致，且有深色外觀。Beam Studio 在「新手友善的外觀」上領先，在一致性上落後。
  - xTool Studio（原 XCS）：圓角卡片、大圖示、強品牌色，第一印象最「消費級」。Beam Studio 的歡迎頁有類似企圖，但首次流程與編輯器沒有跟上。
  - Glowforge App：極簡、留白多、單一主色，功能少但每個畫面都像同一個產品——這正是 Beam Studio 最缺的。
  - Bambu Suite：深色為主、統一圖示語言、狀態色語意清楚，設計系統成熟度最高。
- **結論**：Beam Studio 不需要重新設計就能追上「一致性」這一項；需要的是 token 與一輪收斂。要追上 xTool／Bambu 的「品牌感」則需要設計師定義圖示與品牌色的使用規則（階段 4）。

## 缺失的功能／入口

| 缺什麼 | Reasoning | 信心 | 成本 |
| --- | --- | --- | --- |
| 單一來源的 design token（TS → antd／SCSS／CSS 變數） | 沒有它，所有一致性修正都會再度漂移 | 85/100 | S |
| 深色外觀（跟隨系統＋手動切換） | 見 71-9 | 55/100 | L |
| 樣式 lint（禁止新增寫死色碼／非 token 字級） | 防惡化比清理便宜 | 80/100 | S |
| 元件展示頁（Storybook 或內部 `/#/dev/ui` 頁） | 目前無法一眼看到「按鈕有哪幾種」；設計審查只能靠逐頁點 | 60/100 | M |
| 介面縮放／大字模式 | 高密度面板最小 9–10px，且全站禁止瀏覽器縮放（見 72-5） | 50/100 | M |

## 優先順序總表

| ID | 問題 | 嚴重度 | 信心 | 成本 | 建議排序 |
| --- | --- | --- | --- | --- | --- |
| 71-3 | 網頁版語言頁 logo 404 | P1 | 95 | S | 1 |
| 71-2 | 首次流程字級層級顛倒 | P1 | 78 | S～M | 2 |
| 71-5 | 次要文字灰全部對比不及格 | P2 | 75 | S～M | 3 |
| 71-1 | 主要按鈕 8 種長相、藍 14 種 | P1 | 72 | M | 4 |
| 71-4 | 字級 37 種、最小 9px | P2 | 60 | M～L | 5 |
| 71-9 | 無深色模式（先做 token） | P2 | 55 | L | 8 |
| 71-6 | 圖示多套混用 | P2 | 50 | M | 7 |
| 71-10 | 舊版全域 SCSS 與分歧複本 | P2 | 45 | M～L | 6 |
| 71-8 | 字型堆疊中文字型無效 | P3 | 45 | S | 9 |
| 71-7 | 圓角 34／陰影 33／間距離群 156 | P3 | 40 | S（lint）＋L | 10 |

## 成功指標與驗證方式

- **可量化的收斂指標**（用本報告同一組 grep 統計，每個 sprint 跑一次）：寫死 hex 色碼 135 → <30；藍色 14 → 3；font-size 37 → 7；border-radius 34 → 6；`variables.$`／token 使用率從 21%（188/886）→ >80%。
- **走查驗收**：從語言頁走到編輯器再開三個對話框，截圖並排，主要按鈕只有一種樣式（品牌 CTA 除外）。
- **對比**：自動化腳本（本次用的 `getComputedStyle` 對比計算）在 5 個主要畫面回報 <4.5:1 的文字數為 0。
- **觀感**：上線前後各做一次 5 人的「5 秒測試」（看截圖 5 秒後描述產品），記錄「專業／一致／現代」等詞出現頻率。

## 未驗證／待確認

- **桌面版（Electron）**外觀未實測；`apps/app/public/sass` 與 `apps/web/src/assets/scss` 的差異只做了檔案層級確認，未逐條比對。
- **競品**（LightBurn、xTool Studio、Glowforge App、Bambu Suite）本次未實際操作，相關描述為公開產品印象，請以競品 reviewer 的實測為準。
- **Windows 上的中文字型落點**（71-8）為程式碼推論，未實測。
- hover、pressed、disabled、loading 等互動狀態的樣式沒有逐一量測；tooltip 樣式未盤點。
- 「開始工作」按鈕與機器監控畫面的配色未量測（未連線機器）。
- `app/icons` 中 360 個 80×80 的 SVG 推測是元素素材庫而非介面圖示，未逐一確認；介面圖示的實際套數以實測到的 7 種 viewBox 為準。
- 建議的 token 色值中，文字色對比為本次手算；定案前請用對比工具再驗一次，並由設計師確認 `color-primary` 的色相是否符合 FLUX 品牌。
