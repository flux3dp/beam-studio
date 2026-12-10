# 連接方式選擇與各連線教學頁 — UI/UX 分析

| 項目 | 內容 |
| --- | --- |
| 審查範圍 | `select-connection-type`（選連接方式）與四個教學頁：`connect-wi-fi`、`connect-wired`、`connect-ethernet`（網路線直連）、`connect-usb`。以 `?model=` 抽查 `fbm1`、`fbb1p`、`fhexa1`、`fhx2rf`、`ado1`、`fbb2`、`fbm2`、`fpm1` |
| 入口 | 機型選擇後 → `#/initialize/connect/select-connection-type?model=<model>` → 點選項 → 對應教學頁 → 「下一步」→ `connect-machine-ip`。Promark 從機型頁直接到 `connect-usb?model=fpm1` |
| 審查方式 | 實測（網頁版 dev build，`http://127.0.0.1:8082/`，1440×900 與 1024×640，zh-TW／en）＋程式碼。教學頁只閱讀，未對任何機器操作 |
| 主要程式碼 | `packages/core/src/web/app/pages/InitializeMachine/SelectConnectionType.tsx`、`ConnectWiFi.tsx`、`ConnectWired.tsx`、`ConnectEthernet.tsx`、`ConnectUsb.tsx`、`ConnectionPage.module.scss`、`Components/PanelImage/`、`app/actions/beambox/constant.ts:5-23`、`app/lang/zh-tw.ts`／`en.ts` 的 `initialize.*` |
| 審查日期 | 2026-12-09 |

## 一句話結論

教學頁把「真正要照做的步驟」印成 12px、對比 2.68:1 的淺灰小字，反而把「出問題怎麼辦」的摺疊區做得最顯眼；選連接方式那一頁則只有四個名詞、沒有任何說明，而對新機型最省事的 USB（不必輸入 IP）被排在最後。這一段是整條流程裡最需要使用者離開電腦去操作機器的地方，卻是資訊最難讀的地方。

## 現況走查

### 1. 選擇連接方式

![選擇連接方式（beamo II）](screenshots/04-connection-type-fbm2.jpg)

- 標題「請選擇您的連接方式」（30px 粗體）。
- 一欄文字選項，各 223×54、30px 粗體、無邊框無底色，左側 30px 小圖示：`Wi-Fi`、`有線網路`、`網路線直連`，以及部分機型才有的 `USB 連線`。滑過變黑底白字。
- 右下角「返回」。沒有「跳過」，沒有說明文字。
- 各機型看到的選項（實測）：

| `model` | 機型 | 選項 |
| --- | --- | --- |
| `fbm1` | beamo | Wi-Fi／有線網路／網路線直連 |
| `fbb1p` | Beambox (Pro) | Wi-Fi／有線網路／網路線直連 |
| `fhexa1` | HEXA | 前三項＋USB 連線 |
| `fhx2rf` | HEXA RF | 前三項＋USB 連線 |
| `ado1` | Ador | 前三項＋USB 連線 |
| `fbb2` | Beambox II | 前三項＋USB 連線 |
| `fbm2` | beamo II | 前三項＋USB 連線 |
| `fpm1` | Promark（直接開網址時） | 前三項＋USB 連線（實際只支援 USB，見 03-7） |

  規則來自 `supportUsbModels`（`actions/beambox/constant.ts:5`）。這四個選項是真正的 `<button>`，是首次流程中少數可用鍵盤操作的控制項。

### 2. Wi-Fi 教學

![Wi-Fi 教學（beamo II）](screenshots/04-wifi-guide-fbm2.jpg)

- 左：200px 寬的機器觸控面板示意圖，上面有一個藍色圓框脈動動畫圈出要按的位置。
- 右：標題「連接 Wi-Fi」（30px）＋兩行步驟（12px、`#999`）＋兩個摺疊項目「機器找不到我想使用的 Wi-Fi」「機器找不到任何 Wi-Fi」（14px、近黑色、有邊框）。
- 右下「返回」「下一步」。
- 面板圖分三種：舊機型 `img/init-panel/touch-panel-en.jpg`、NX 系列（Beambox II／beamo II／HEXA RF）`core-img/init-panel/beambox-2-panel.png`、Ador `core-img/init-panel/ador-network.jpg`（`ConnectWiFi.tsx:23-33`）。

### 3. 有線網路教學

版面同 Wi-Fi；步驟改成「1. 請將您的機器以乙太網路線與路由器連接。2. 在觸控面板點擊「網路」以獲得有線網路 IP。」摺疊項目是「機器顯示的有線網路 IP 是空的」「機器顯示的 IP 開頭為 169」。

### 4. 網路線直連教學

![網路線直連](screenshots/04-ethernet-direct-guide.jpg)

左邊是兩個網路線接頭的插圖（一橘一藍圓底，沒有標示哪端接哪裡）；右邊三行 12px 小字，第 2 步是「依照**這篇文章**使您的電腦同時扮演路由器的角色。」，連結依作業系統導向不同的 Help Center 文章（`ConnectEthernet.tsx:23-24`）。

### 5. USB 教學

![USB 教學（beamo II）](screenshots/04-usb-guide-fbm2.jpg)

左邊 USB 線插圖；右邊小標是機型名稱，步驟依機型不同（實測）：

| 機型 | 步驟 |
| --- | --- |
| HEXA | 1. 接 USB 線 2. 點選下一步 |
| Ador／HEXA RF／Beambox II／beamo II | 1. 關機 2. 接 USB 線 3. 開機 4. 進入主畫面後點選下一步 |
| Promark | 1. 接 USB 線 2. 接相機的 USB 線 3. 點選下一步 |

「下一步」後進 `connect-machine-ip?usb=1`，**不需要輸入 IP**，自動測試 `10.55.0.1`／`10.55.0.17`（`ConnectMachineIp/hooks/useConnectionTest.ts:42, 279-281`）。

做得好的地方（請保留）：

- **面板示意圖＋脈動圈**：直接指出「按這裡」，比文字敘述有效；而且有依機型世代換圖。
- **疑難排解就在同一頁**，不必離開流程去查說明中心；內容本身切中常見原因（2.4GHz、WPA2、169.254）。
- **USB 步驟依機型調整**（新機型要先關機再接線），細節是對的。
- 連接方式的選項用真的 `<button>`。
- 1024×640 下展開摺疊區也沒有和右下按鈕重疊（實測：摺疊區底 493px、按鈕頂 513px）。

## 問題與建議

### 04-1 要照做的步驟是 12px 淺灰小字，對比只有 2.68:1

- **嚴重度**：P1 高
- **類型**：視覺／可用性
- **現況（證據）**：實測 `getComputedStyle`：教學步驟 `font-size: 12px`、`color: rgb(153,153,153)`、背景 `#f8f8f8`，對比 **2.68:1**（WCAG AA 要 4.5:1）。樣式來源 `ConnectionPage.module.scss:19-24`（`.contents`）。同一頁的摺疊標題是 14px、`rgba(0,0,0,0.88)`，對比 19.8:1，還有邊框與底色——視覺層級完全顛倒：「出問題怎麼辦」比「現在該做什麼」醒目得多。網路線直連頁唯一的關鍵連結「這篇文章」也是 12px `#999`＋底線。
- **影響**：所有走到這一步的新使用者。這一步的實際情境是：人站在機器旁、要在電腦螢幕與機器面板之間來回看——距離螢幕比平常遠，12px 淺灰字幾乎讀不到。讀不到的結果就是直接按「下一步」，然後在輸入 IP 那一頁卡住。
- **建議修改**：
  - 步驟文字改為 16px、`#333`、行高 1.6，並做成真正的編號清單（`<ol>`），每一步一行，動作用粗體：「在機器面板點 **Network（網路）**」。
  - 摺疊區降級：標題 14px、`#666`，預設收合，上方加一個小標「遇到問題？」。
  - 左側面板圖從 200px 放大到 280–320px（原圖 1440×2560／426×698，解析度足夠）。
- **Reasoning**：主要任務的內容應該是頁面上最容易讀的東西；疑難排解是次要內容。這只是調整字級與顏色，不動結構。
- **改善有感信心**：85/100 — 對比不足是量測到的事實，而且使用情境（離螢幕較遠）會放大問題。
- **實作成本**：S。`ConnectionPage.module.scss`、`PanelImage.module.scss`（提示框位置是以 200px 圖寬寫死的 px 值，`Components/PanelImage/hintConfigs.ts`，放大圖片時要一起換成比例值）。

### 04-2 選連接方式的頁面沒有任何說明，最省事的 USB 排在最後

- **嚴重度**：P1 高
- **類型**：資訊架構／文案
- **現況（證據）**：
  - 實測：頁面只有標題＋四個名詞。沒有說明每一種需要什麼、適合誰。
  - 「有線網路」與「網路線直連」字面幾乎一樣（en：`Wired Network` vs `Direct Connection`）；前者是「機器接路由器」，後者是「機器直接接電腦，還要把電腦設成路由器」——難度天差地別，但畫面上看不出來。
  - 對支援 USB 的機型（Ador、HEXA、HEXA RF、Beambox II、beamo II），USB 是唯一**不需要找 IP、不需要輸入 IP**的路徑（`useConnectionTest.ts:279-281` 進頁面就自動測試），卻排在第四個，也沒有任何標示。
  - Wi-Fi 的硬限制（只支援 2.4GHz、WPA2）要到下一頁展開摺疊才看得到（`zh-tw.ts` `connect_wifi.what_if_1_content`）。
- **影響**：新手個人創作者（不知道哪一種最簡單，多半選第一個 Wi-Fi，然後在 5GHz／IP 上卡關）；教育／Makerspace（校園網路常常隔離裝置，其實該用直連或 USB，但沒有人告訴他）。選錯方式的成本是走完兩頁教學再退回來。
- **建議修改**：改成四張等寬卡片（沿用機型頁的卡片樣式），每張有圖示、名稱、一行說明、需要的東西；可用 USB 的機型把 USB 放第一張並加「最簡單」標籤。文案：

  | 選項 | zh-TW（before → after） | en（before → after） |
  | --- | --- | --- |
  | USB | `USB 連線` → **USB 傳輸線**｜「用 USB 線把機器接到這台電腦。不需要網路設定。」〔最簡單〕 | `USB Connection` → **USB cable**｜`Plug the machine into this computer. No network setup.` [Easiest] |
  | Wi-Fi | `Wi-Fi` → **Wi-Fi**｜「機器和電腦連同一個 Wi-Fi。需要 2.4 GHz 網路。」 | `Wi-Fi` → **Wi-Fi**｜`Machine and computer on the same Wi-Fi. Requires a 2.4 GHz network.` |
  | 有線 | `有線網路` → **網路線接路由器**｜「用網路線把機器接到路由器或牆上的網路孔。最穩定。」 | `Wired Network` → **Ethernet to router**｜`Cable from the machine to your router or wall port. Most stable.` |
  | 直連 | `網路線直連` → **網路線直接接電腦**｜「沒有路由器時使用。需要在電腦上開啟網路共享（進階）。」 | `Direct Connection` → **Ethernet to this computer**｜`For setups without a router. Requires Internet Sharing on your computer (advanced).` |

  頁面下方加一行：「不確定？大多數家庭與工作室選 Wi-Fi 或 USB 就可以。」／`Not sure? Wi-Fi or USB works for most homes and studios.`
- **Reasoning**：選項之間沒有可比較的資訊時，使用者只能猜（資訊氣味不足）。把前置條件提前到選擇點，可以把「走完教學才發現不適用」的失敗提前擋掉。USB 優先是因為它把後面最容易出錯的「輸入 IP」整個省掉。
- **改善有感信心**：80/100 — 四個選項沒有任何說明是客觀事實，且 USB 路徑少一個步驟是程式碼確定的；「USB 最簡單」需要客服／硬體確認各機型的 USB 穩定度。
- **實作成本**：S–M。`SelectConnectionType.tsx`、`.module.scss`、語言檔（新增 8 個左右的 key）。

### 04-3 摺疊區內的編號清單擠成一段

- **嚴重度**：P2 中
- **類型**：Bug／視覺
- **現況（證據）**：實測展開「機器找不到我想使用的 Wi-Fi」，內容顯示為「1. Wi-Fi 加密方式需為 WPA2 或無密碼。 2. 加密方式可由…詢問。 3. Wi-Fi 頻道為 2.4Ghz (不支援 5Ghz)。」連成一段。

  ![摺疊內容三點擠成一段](screenshots/04-wifi-guide-fbm1-accordion-open.jpg)

  原因：字串用 `\n` 分行（`zh-tw.ts` `what_if_1_content`），外層 `.contents` 是 `white-space: pre`，但摺疊區另外套了 `.collapse { white-space: unset; }`（`ConnectionPage.module.scss:46-48`），換行被吃掉。四個摺疊項目（Wi-Fi 兩個、有線兩個）都受影響，en 也一樣（實測見 `screenshots/04-wifi-guide-en-1024-accordion.jpg`）。
- **影響**：正在排除問題的使用者——他們本來就焦躁，卻要從一段 12px 灰字裡自己找出 1、2、3。
- **建議修改**：`.collapse { white-space: pre-line; }`（保留 `\n`、允許自動換行）。更好的做法是把內容拆成陣列用 `<ol>` 呈現。
- **Reasoning**：一行 CSS 的修正；`unset` 當初應該是為了讓長句自動換行，`pre-line` 兩者兼顧。
- **改善有感信心**：88/100 — 客觀的排版錯誤，修了立刻可見。
- **實作成本**：S。`ConnectionPage.module.scss:46-48`。

### 04-4 zh-TW 的 Ador 有線網路教學少了第 2 步

- **嚴重度**：P2 中
- **類型**：Bug／文案
- **現況（證據）**：實測 `connect-wired?model=ado1`（zh-TW）只有「1. 請將您的機器以乙太網路線與路由器連接。」一行，接著就是摺疊區。

  ![Ador 有線網路：只有第 1 步](screenshots/04-wired-guide-ador-missing-step2.jpg)

  原因：`zh-tw.ts:1757` `connect_wired.tutorial2_ador: ''` 是空字串；en 是 `2. Press "MACHINE" > "Network" to get the wired network IP.`。其餘 22 種語言都有內容（其中 `zh-cn.ts:1757` 漏了「2.」編號）。
- **影響**：使用繁體中文的 Ador 使用者（台灣是主要市場）不知道接上網路線後要去哪裡看 IP，下一頁就要他輸入 IP。
- **建議修改**：`zh-tw.ts`：`tutorial2_ador: '2. 在觸控面板點擊「機器」>「網路」以獲得有線網路 IP。'`；`zh-cn.ts` 補上「2. 」。
- **Reasoning**：翻譯缺漏。
- **改善有感信心**：92/100 — 客觀缺漏。
- **實作成本**：S。兩個語言檔各一行。建議加一個 lint／測試：語言檔中不得有空字串值（以 `en.ts` 為基準比對）。

### 04-5 文字說「網路」，圖上是英文「Network」；按鈕名稱也對不起來

- **嚴重度**：P2 中
- **類型**：文案／視覺
- **現況（證據）**：
  - 三張面板圖都是英文介面（實測：舊機型圖上是 `START / MAINTAIN / APP / NETWORK / MACHINE`；NX 圖上是 `Start / Control / App / Network / Machine / Help Center`；檔名 `touch-panel-en.jpg` 也說明只有英文版）。zh-TW 步驟寫「點擊「網路」>「設定 Wi-Fi」」。
  - NX 系列輸入 IP 頁的示意圖上，選單項目是 `Connect to Wi-Fi`、`Connect to Other Wi-Fi`、`Advanced Settings`；en 教學寫 `"Connect to WiFi"`，zh-TW 寫「設定 Wi-Fi」——三者不同。en 同一組字串裡 `Wi-Fi` 與 `WiFi` 混用（`connect_wifi.tutorial1` vs `title`）。
  - Ador 的示意圖是一張實機截圖，畫面上有 `Name: Ador (Corey)` 與打了馬賽克的序號——內部測試機的名字出現在正式素材裡。
- **影響**：非英文使用者要自己把「網路」對應到「Network」。如果機器面板本身只有英文，文字就應該寫面板上真正的字；如果面板有中文，圖就應該換。兩種情況現在都對不上。
- **建議修改**：
  - 步驟文字一律寫「面板上實際顯示的字（翻譯）」：zh-TW「在機器面板點 **Network（網路）** › **Connect to Wi-Fi（連接 Wi-Fi）**」。
  - en 統一 `Wi-Fi`：`1. On the machine's touch panel, tap Network > Connect to Wi-Fi.`
  - Ador 示意圖重新截一張沒有人名的畫面。
  - 長期：若機器面板支援多語，依語言提供對應的面板圖（至少 zh-TW、ja）。
- **Reasoning**：教學的文字與圖必須指向同一個東西，否則圖文互相抵銷。寫出面板上的原文是成本最低的做法。
- **改善有感信心**：68/100 — 不一致是實測事實；機器面板實際支援哪些語言未確認，影響建議的寫法。
- **實作成本**：S（文案，但牽涉 23 個語言檔）；換圖為 M（需要設計／硬體協助）。

### 04-6 「網路線直連」是最難的方式，卻是 App 內說明最少的一頁

- **嚴重度**：P2 中
- **類型**：可用性／缺功能
- **現況（證據）**：實測整頁只有三行小字，關鍵的第 2 步「使您的電腦同時扮演路由器的角色」完全外包給一篇 Help Center 文章（連結是 12px `#999` 的 `<span onClick>`，鍵盤無法聚焦，`ConnectEthernet.tsx:47-49`）。插圖是兩個接頭，沒有標示「接電腦」「接機器」。這一頁沒有其他三頁都有的疑難排解摺疊區。下一頁要輸入 IP，但直連時 IP 從哪裡看、長什麼樣（通常是 `192.168.2.x`／`169.254.x.x`）完全沒提。
- **影響**：沒有路由器可用的人——學校教室、市集攤位、公司防火牆內的工作室。這群人本來就處於較困難的網路環境。
- **建議修改**：
  - 頁內直接列出作業系統對應的步驟（`getOS()` 已經在用）：
    - macOS：「系統設定 › 一般 › 共享 › 開啟『Internet 共享』，共享對象選『乙太網路』」
    - Windows：「設定 › 網路和網際網路 › 進階網路設定 › 在 Wi-Fi 介面卡的內容中勾選『允許其他網路使用者透過這台電腦的網際網路連線來連線』」
    - 保留「看完整圖文說明」連結，改成 14px、品牌藍、真正的 `<a>`。
  - 插圖兩端加標籤「電腦」「機器」。
  - 補一個摺疊項目「機器沒有顯示 IP／IP 以 169.254 開頭」。
  - 在 04-2 的卡片上標示「進階」，讓人先考慮 USB。
- **Reasoning**：把最難的任務交給外部文章，等於讓使用者在流程中途離開（而且回來時沒有進度保留，見 01-3）。
- **改善有感信心**：60/100 — 受影響的人不多，但對他們是決定性的；系統設定路徑需依 OS 版本確認。
- **實作成本**：M。`ConnectEthernet.tsx`、語言檔、插圖。

### 04-7 教學頁與輸入 IP 頁可以合併；目前「下一步」只是翻頁

- **嚴重度**：P2 中
- **類型**：資訊架構
- **現況（證據）**：Wi-Fi／有線教學頁的「下一步」不做任何檢查，只是換到 `connect-machine-ip`（`ConnectWiFi.tsx:43-48`）。下一頁又是一張面板圖＋一個輸入框（見 `05-machine-ip-connection-test.md`）。兩頁的面板圖甚至是同一個畫面的前後兩步（Network → IP Address）。使用者在機器旁完成「連 Wi-Fi」後，回到電腦按下一步，又要回機器旁「看 IP」。
- **影響**：每個走網路路徑的人多一次往返與一次點擊；更重要的是，第一頁沒告訴他「等一下還要抄 IP」，所以多半會走兩趟。
- **建議修改**：把 Wi-Fi（或有線）教學與輸入 IP 合成一頁三步：「① 在面板點 Network › Connect to Wi-Fi，連上和這台電腦相同的 Wi-Fi ② 回到 Network 畫面，記下 IP Address ③ 在下方輸入 IP」，輸入框就在同一頁下方。面板圖用兩張小圖並排或輪播。
- **Reasoning**：把需要在同一個地點（機器旁）完成的事放在同一頁，減少來回（任務分組應跟隨實體情境）。
- **改善有感信心**：66/100 — 邏輯明確，但合併後版面較滿，需要可用性測試確認不會太擠。
- **實作成本**：M。`ConnectWiFi.tsx`、`ConnectWired.tsx`、`ConnectMachineIp/index.tsx`。

### 04-8 文案細節：語氣、標點、用詞

- **嚴重度**：P3 低
- **類型**：文案
- **現況（證據）**（皆為 `zh-tw.ts`／`en.ts` 的 `initialize.*`，並經實測畫面確認）：
  - USB 步驟標點不一：「將您的機器關機」「將您的機器開機」沒有句號，「將您的機器與您的電腦以 USB 線連接。」有；「待開機程序完成進入主畫面後，點選 下一步」中間多一個空格、沒有句號、也沒有引號。
  - 「點選 下一步。」當成獨立的一步（網路線直連頁與 USB 頁）——按鈕就在畫面上，不需要寫成步驟。
  - `2.4Ghz (不支援 5Ghz)` → 正確寫法 `2.4 GHz（不支援 5 GHz）`。
  - 「確認您的 Wi-Fi 接收器是否有**著實**插上」→「確實插好」。
  - 「如果路由器不支援 WPA2，可聯繫客服購買」——語意不清（買什麼？），en 原文是「需要協助挑選路由器請聯繫 FLUX Support」。
  - 「聯繫客服」在摺疊內容裡出現多次（Wi-Fi 兩則、有線一則），都沒有連結或聯絡方式。
  - 一句裡兩個「您的」：「將您的機器與您的電腦…」。
  - en：`Connect the machine with your computer with ethernet cable.`（兩個 with、缺冠詞）、`to make your computer as a router`。
- **影響**：閱讀流暢度與專業感；「聯繫客服」沒有入口會讓真的卡關的人多一次搜尋。
- **建議修改**（節錄）：
  - zh-TW：「1. 將機器關機。 2. 用 USB 線連接機器與電腦。 3. 將機器開機。 4. 等機器進入主畫面。」（刪掉「點選下一步」）
  - 「Wi-Fi 必須是 2.4 GHz（不支援 5 GHz），加密方式為 WPA2 或無密碼。」
  - 「聯繫客服」→ 連到 `https://support.flux3dp.com/hc/zh-tw/requests/new`（請客服確認正確網址）。
  - en：`1. Connect the machine to your computer with an Ethernet cable.`／`2. Follow this guide to share your computer's internet connection.`
- **Reasoning**：步驟句型一致（動詞開頭、句號結尾）可以降低掃讀成本。
- **改善有感信心**：45/100 — 單看每一條都小，合起來影響專業感。
- **實作成本**：S（en、zh-TW）；其餘語言需重新翻譯。

### 04-9 教學頁的「返回／下一步」與連結都不能用鍵盤

- **嚴重度**：P2 中（與 03-2 同一個根因）
- **類型**：無障礙
- **現況（證據）**：四個教學頁的導覽按鈕都來自 `SetupPageLayout`（`<div onClick>`）。實測教學頁唯一可聚焦的是 antd 摺疊標題（`role="tab"`、`tabindex="0"`）。網路線直連頁的「這篇文章」是 `<span onClick>`。
- **建議修改**：見 03-2（改 `SetupPageLayout` 一處即可）；連結改成 `<a href target="_blank" rel="noreferrer">`。
- **改善有感信心**：70/100。
- **實作成本**：S（已含在 03-2）。

## 缺失的功能／入口

- **進度指示與「還要多久」**：這一段是首次流程第 4–5 個畫面，仍沒有步驟指示（見 06-1）。信心 70/100，成本 S–M。
- **跳過**：連接方式頁與四個教學頁都沒有「稍後再設定」。走到這裡才發現機器還沒準備好的人只能一路按「返回」回到機型第一層才有「跳過」（3–4 次點擊）。建議在 `SetupPageLayout` 左下角常駐「稍後再設定」／`Set up later`。信心 68/100，成本 S。
- **App 內的連線疑難排解精靈**：專案裡已經有 `ConnectionIssueGuide`（用手機熱點隔離問題的五步精靈，`app/components/dialogs/ConnectionIssueGuide/`），但只在編輯器內特定連線錯誤碼的警示上出現（`Alert.tsx:135-152`）。Wi-Fi 教學頁的摺疊區應該加一個入口「還是連不上？用手機熱點測試」。信心 65/100，成本 S（事件已存在：`showConnectionIssueGuide(model)`）。
- **教學影片**：FLUX 101 有 23 支短片（編輯器首次啟動的提示文字自述），其中若有「連接 Wi-Fi」的片段，這裡是最該嵌入的地方。信心 40/100（未確認影片內容），成本 S–M。

## 優先順序總表

| ID | 問題 | 嚴重度 | 信心 | 成本 | 建議排序 |
| --- | --- | --- | --- | --- | --- |
| 04-1 | 步驟是 12px 淺灰字（對比 2.68:1），層級低於疑難排解 | P1 | 85 | S | 1 |
| 04-2 | 選連接方式沒有說明；USB 排最後、名稱易混淆 | P1 | 80 | S–M | 2 |
| 04-4 | zh-TW Ador 有線教學缺第 2 步 | P2 | 92 | S | 3（一行修正） |
| 04-3 | 摺疊內容的 1/2/3 擠成一段 | P2 | 88 | S | 4（一行修正） |
| 04-5 | 文字「網路」vs 圖上「Network」；選單名稱三種寫法 | P2 | 68 | S～M | 5 |
| 04-9 | 導覽按鈕與連結鍵盤不可用 | P2 | 70 | S | 6（隨 03-2） |
| 04-7 | 教學頁與 IP 頁可合併，減少來回 | P2 | 66 | M | 7 |
| 04-6 | 網路線直連說明最少、全靠外部文章 | P2 | 60 | M | 8 |
| 04-8 | 標點、用詞、「聯繫客服」無入口 | P3 | 45 | S | 9 |

## 成功指標與驗證方式

- **漏斗**：`連接方式頁 → 各選項` 的分布；每個選項 `教學頁 → IP 頁 → 連線成功` 的轉換率。預期 USB 的成功率最高、直連最低；04-2 上線後 USB 佔比應上升、整體成功率上升。
- **退回率**：在教學頁按「返回」改選其他方式的比例（代表第一次選錯）；04-2 上線後應下降。
- **停留時間**：教學頁停留 <3 秒就按下一步的比例（代表沒讀）；04-1 上線後應下降。
- **客服**：以「Wi-Fi 找不到／5G／IP 是空的／169.254」為關鍵字的工單量。
- **可用性測試**：受測者站在機器旁（距螢幕約 1.5 公尺）能否讀出第 1 步的內容；選連接方式時請他說出四個選項的差別。

## 未驗證／待確認

- **機器面板實際支援的語言**（影響 04-5 的處理方式）未確認；本次未操作任何機器面板。
- **beamo II 的面板是否與 Beambox II 相同**：程式對 `fbm2` 使用 `beambox-2-panel.png`，是否貼近 beamo II 實機畫面未驗證。
- **USB 連線實際行為**（`10.55.0.1` 自動測試、網頁版是否可用）未實測，僅依程式碼描述；「USB 最簡單」的建議需硬體／客服背書。
- **USB 插圖是 Type-A 對 Type-B**，各機型實際的接孔規格未確認。
- **Help Center 文章內容**與客服表單網址未開啟查證（外部連結只記錄）：`https://support.flux3dp.com/hc/zh-tw/articles/360001517076`（Mac 直連）、`…/360001507715`（Windows 直連）。
- 桌面版畫面未實測；這幾頁沒有 `isWeb()` 分支，預期相同。
