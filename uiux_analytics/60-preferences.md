# 偏好設定（Preferences / Settings）— UI/UX 分析

| 項目 | 內容 |
| --- | --- |
| 審查範圍 | 偏好設定對話框全部分類：分類方式、項目數、命名與說明、預設值、套用／取消／重設模型、語言切換、哪些其實是文件設定或機器設定 |
| 入口 | 網頁版：左上選單 >「檔案」>「偏好設定」（⌘K）；桌面版 macOS：App 選單 >「偏好設定」（`apps/app/src/node/menu-manager.ts:27-32`）；深連結：Print and Cut「開啟偏好設定」、自動儲存路徑錯誤提示 |
| 審查方式 | 實測（網頁版 dev build, 1440×900, zh-TW／en）＋程式碼。桌面版獨有項目（自動儲存、更新、通知、AI 輪廓、Swiftray 效能）為程式碼推論 |
| 主要程式碼 | `packages/core/src/web/app/components/settings/modal/{SettingsModal,SettingsContent,constants}.tsx`、`categories/*.tsx`、`shared/hooks/useSettingStore.ts`、`shared/components/SettingFormItem.tsx`、`app/actions/beambox/beambox-preference.ts` |
| 審查日期 | 2026-12-09 |

## 一句話結論

偏好設定的骨架（左側分類＋右側表單＋「套用／取消」）是健康的，但內容層有三個結構性問題：**設定名稱是工程術語、畫面上完全沒有說明文字**（只能點灰色小圖示跳去外部網頁）；**「重置」是一顆沒說清楚後果的清空全部資料按鈕**（原生 `window.confirm`，中英文標籤講的還不是同一件事）；以及**數值超出範圍被靜默改掉、沒有搜尋、編輯器一頁塞 16 項**。前兩項都是 S 成本，修完後新手敢進來調、專業用戶找得到。

## 現況走查

### 結構與項目數（實測，網頁版）

對話框 860×642 px、可拖曳、`maskClosable={false}`，標題「設定」。左側 8 個分類（桌面版 9 個），沒有搜尋框。

![一般分類](screenshots/60-settings-general.jpg)

| 分類（zh-TW / en） | 網頁版項目數 | 桌面版額外 | 內容 |
| --- | --- | --- | --- |
| 一般 / General | 2 | +3（關於資訊、自動檢查更新、通知） | 語言、顯示首頁橫幅 |
| 連線 / Connection | 3 | — | 自動搜尋機器 IP、自動選擇唯一機器、機器 IP 清單 |
| 自動儲存 / Auto Save | —（`visible: !isWeb()`） | 4 | 啟用、檔案夾、間隔（1–60 分）、保留數（1–10） |
| 相機 / Camera | 4 | +1（AI 輪廓偵測，需 Swiftray） | 預覽移動速度、自訂預覽高度、保留預覽結果、自動全區預覽 |
| 編輯器 / Editor | 16（工作區域 9、文字 4、效能 3） | +2（路徑計算加速、路徑順序最佳化） | 單位、預設機型、參考線、自動切換分頁、連續繪製、UV 印刷檔案、字型、反鋸齒… |
| 雕刻 (掃描) / Rastering (Scanning) | 4 | — | 解析度、速度優化、反向雕刻、分段雕刻 |
| 路徑 (線段) / Vector (Outlines) | 2 | — | 限制上限速度、封閉路徑補償 |
| 擴充模組 / Add-on | 機型選擇器＋beamo 6／Ador 6／beamo II 1 | — | 開蓋、自動對焦、二極體雷射偏移、Ador 各模組偏移… |
| 隱私權 / Privacy | 2 | — | 分享 Beam Studio 分析、錯誤報告上傳 |

合計網頁版約 39 個可調項目、桌面版約 49 個。編輯器一頁佔了四成，內容高 1070 px、可視區只有 520 px（實測 `scrollHeight`），要捲兩屏。

![編輯器分類，第一屏](screenshots/60-settings-editor.jpg)
![編輯器分類，文字與效能區](screenshots/60-settings-editor-text-performance.jpg)

### 套用模型（實測＋`SettingsModal.tsx`）

- 所有變更先進暫存（`useSettingStore` 的 `configChanges`／`beamboxPreferenceChanges`），按右下主按鈕「套用」才寫入並關閉。
- 「取消」、右上 X、Esc 都直接丟棄暫存，**沒有「尚有未套用的變更」確認**。實測：把「封閉路徑補償」改成 20 後按取消，重開仍是 0。
- **語言是唯一例外**：選了立刻全 App 重新渲染，並且在按「套用」之前就已寫進 storage（實測 `active-lang="en"`）；按取消會還原。
- 套用成功沒有任何回饋；`updateToStorage` 失敗只 `console.error`（`useSettingStore.ts`），使用者不會知道。

### 做得好的地方（請保留）

- 左分類右表單、切分類自動捲回頂端、主按鈕在右下且有警告時停用（`hasWarnings`），是使用者熟悉的桌面設定模型。
- 語言放在「一般」第一項，切換即時預覽、取消可還原，選項用各語言母語書寫，不懂目前語言的人也找得到。
- 可以從其他功能深連結到特定項目並捲動定位（`showSettingsModal(category, scrollToId)`，Print and Cut 已使用）。
- 「擴充模組」把偏移量這類進階數值收在機型底下，沒有污染主要分類。
- 「錯誤報告上傳」預設是「每次詢問」、Sentry 預設關閉（`DEFAULT_CONFIG['enable-sentry']: false`），隱私預設保守。

## 問題與建議

### 60-1 「重置所有設定」其實會清空整個 App 的本機資料，卻只用一句原生 confirm 帶過

- **嚴重度**：P1 高
- **類型**：文案／互動回饋／Bug（中英文不一致）
- **現況（證據）**：
  - 實測：左下角一顆預設樣式按鈕，zh-TW 寫「重置所有設定」、en 寫 "Reset Beam Studio"（`lang/*.ts:2914`），兩個語言承諾的範圍不同。
  - 點下去是瀏覽器原生 `window.confirm`（`SettingsModal.tsx:67`，全 App 唯一一處），訊息只有「確認要重置 Beam Studio?」／"Confirm reset Beam Studio?"（L2814，半形問號）。實測時我攔截了 confirm 並回傳 false，沒有真的重置。
  - 確認後執行 `storage.clearAllExceptIP()`＋`localStorage.clear()`＋還原自動儲存設定，然後 `window.location.hash = '#'` 並 reload —— 也就是回到語言選擇與機器設定流程。被清掉的不只是偏好設定，還包括：已完成教學／校正的紀錄、自訂參數預設組、最近使用、登入狀態（存在 storage 的部分）、各種「不再顯示」。只有機器 IP 清單會留下（`apps/web/src/implementations/storage.ts:53`）。
  - Tab 鍵從最後一個欄位出來，第一個落點就是這顆按鈕（實測，見下圖焦點框）。
- **影響**：教育／Makerspace 的共用電腦最常有人想「恢復預設」；小型工作室自訂了十幾組材質參數的人，一次誤觸就全部消失且無法復原。原生對話框的樣式與 App 其他對話框完全不同，也容易被當成瀏覽器訊息直接按 Enter。
- **建議修改**：
  1. 改用 App 內 Alert（`CONFIRM_CANCEL`、警告圖示、危險色主按鈕），焦點預設在「取消」。
  2. 文案把後果講完：
     - 按鈕 before →「重置所有設定」／"Reset Beam Studio"；after →「還原為原廠狀態…」／"Reset Beam Studio…"
     - 確認訊息 after（zh-TW）：標題「要將 Beam Studio 還原為原廠狀態嗎？」內文「這會清除此電腦上的所有偏好設定、自訂參數、教學與校正紀錄，並重新啟動 Beam Studio。已儲存的檔案與機器 IP 清單不受影響。此動作無法復原。」按鈕「還原並重新啟動」／「取消」
     - after（en）：title "Reset Beam Studio to its original state?" body "This clears all preferences, custom presets, and tutorial and calibration records on this computer, then restarts Beam Studio. Your saved files and machine IP list are kept. This can't be undone." buttons "Reset and Restart" / "Cancel"
  3. 另外提供真正的「還原此頁預設值」（只動目前分類的偏好設定，仍需按套用），滿足大多數人實際想做的事。
- **Reasoning**：破壞性且不可逆的動作，確認訊息必須說清楚「會失去什麼」；標籤要與實際範圍一致。LightBurn 的 "Reset to Defaults" 與 Bambu Studio 的設定重置都只動設定本身，Beam Studio 目前的行為比使用者預期大很多。
- **改善有感信心**：85/100 — 標籤不一致與原生 confirm 是客觀事實；多少人真的誤觸過沒有數據。
- **實作成本**：S — `SettingsModal.tsx`、`lang/*.ts`（2 個 key，23 語言）；「還原此頁預設值」為 M（`useSettingStore.ts`、各 category）。

![路徑分類：999 被改成 20，焦點落在重置按鈕](screenshots/60-settings-path-clamped.jpg)

### 60-2 設定名稱是內部術語，畫面上沒有任何一句說明

- **嚴重度**：P1 高
- **類型**：文案／可用性
- **現況（證據）**：實測各分類，所有項目都只有「標籤＋控制項」，沒有副說明。部分標籤光看字面無法判斷開或關會怎樣：

  | key（`settings.*`，行號） | 現況 zh-TW / en | 問題 |
  | --- | --- | --- |
  | `fast_gradient` L2840 | 速度優化 / Speed Optimization | 優化什麼的速度？其實是漸層雕刻的加速模式 |
  | `vector_speed_constraint` L2934 | 限制上限速度 / Speed Limit | 限制誰、上限多少都沒說 |
  | `loop_compensation` L2892 | 封閉路徑補償 / Loop Compensation | 沒有單位說明、沒有範圍（實際 0–20） |
  | `simplify_clipper_path` L2918 | 曲線錨點優化 / Anchor Point Optimization | 「優化」是減少還是增加 |
  | `image_downsampling` L2888 | 點陣圖預覽品質：低／正常 | 預設是「低」，使用者會以為雕刻品質被降低 |
  | `font_convert` L2841 | 文字轉路徑：1.0／2.0 | 版本號當選項，沒有說差在哪 |
  | `use_real_boundary` L2929 | 使用最大範圍 / Use Maximum Range | 有 tooltip，但標籤本身無法理解 |
  | `crop_task_thumbnail` L2816 | 內容裁切縮圖 / Content Crop Thumbnail | 詞序像機器翻譯 |
  | `low_laser_for_preview` L2894 | 外框預覽弱出光 / Laser for Running Frame | 中英文講的不是同一件事 |
  | `auto_connect` L2795 | 自動選擇唯一機器 / Automatically select the only machine | 直譯，語意要想一下 |
  | `default_beambox_model` L2819 | 預設文件設定 / Default Document Setting | 其實是「預設機型」下拉選單 |
  | `groups.module_type` L2855 | 機器模組 / Machine Module | 其實是機型選擇器（Ador／beamo／beamo II） |

- **影響**：新手不敢動，動了也不知道後果；專業用戶要逐一點進說明中心才知道對不對。客服會收到「速度優化要不要開」這類本可在畫面上回答的問題。
- **建議修改**：`SettingFormItem` 增加 `description` 屬性，在標籤下方顯示一行 12px 次要色說明；先補上表 12 項。範例：

  | 項目 | after 標籤（zh-TW / en） | after 說明（zh-TW / en） |
  | --- | --- | --- |
  | `fast_gradient` | 漸層雕刻加速 / Faster Gradient Engraving | 以較快的方式雕刻漸層圖片。若出現橫紋請關閉。／ Engraves gradient images faster. Turn off if you see banding. |
  | `vector_speed_constraint` | 限制切割速度上限 / Limit Cutting Speed | 向量路徑最高 20 mm/s，以維持切割精度。／ Caps vector paths at 20 mm/s to keep cuts accurate.（數值以實際機型為準） |
  | `loop_compensation` | 封閉路徑收尾補償 / Closed-Path Overcut | 讓封閉形狀多切一小段，避免起點沒切斷。範圍 0–20 mm。／ Cuts slightly past the start point so closed shapes separate cleanly. 0–20 mm. |
  | `image_downsampling` | 畫布上的圖片顯示品質：省資源／原始 / Image Display Quality on Canvas: Performance / Original | 只影響畫面顯示，不影響雕刻結果。／ Affects on-screen display only, not the engraving. |
  | `font_convert` | 文字轉路徑引擎：新版（建議）／舊版 / Text-to-Path Engine: New (Recommended) / Legacy | 舊版僅供相容既有檔案使用。／ Legacy is for compatibility with older files. |
  | `default_beambox_model` | 新文件的預設機型 / Default Machine for New Documents | 開新檔時使用的工作範圍。／ Sets the work area for new documents. |
  | `auto_connect` | 只有一台機器時自動選取 / Auto-select when only one machine is found | — |
  | `groups.module_type` | 機型 / Machine | — |

- **Reasoning**：設定頁的每個項目都在回答「這是什麼、我該不該開」。行內說明比 tooltip 與外部連結的發現成本低得多；xTool Studio 與 Bambu Studio 的設定頁都採「標籤＋一行說明」。
- **改善有感信心**：74/100 — 標籤難懂是實測可見的事實，但會進偏好設定的人比例本來就不高。
- **實作成本**：M — `SettingFormItem.tsx`、`SettingSelect`／`SettingSwitch`、`lang/*.ts`（約 12–20 個新 key）、各 category 檔。

### 60-3 兩種「說明」圖示外觀幾乎一樣、行為完全不同，而且太小、鍵盤碰不到

- **嚴重度**：P2 中
- **類型**：互動回饋／無障礙
- **現況（證據）**：`SettingFormItem.tsx`：有 `url` 的項目顯示 ⓘ（`InfoCircleOutlined`），點擊直接 `browser.open(url)` 開外部說明中心；有 `tooltip` 的項目顯示 ?（`QuestionCircleOutlined`），滑過出現氣泡。實測兩者都是 14×14 px、顏色 `rgb(153,153,153)`；ⓘ 沒有 tooltip、沒有外連圖示，`role="img" tabindex="-1"`，鍵盤無法聚焦。編輯器一頁就有 9 個。
- **影響**：使用者滑過 ⓘ 等不到說明，點下去卻被帶離 App；點擊目標小於 24 px（WCAG 2.2 最低點擊目標）。
- **建議修改**：統一為一顆 ?：滑過／聚焦顯示 tooltip（即 60-2 的說明文字），tooltip 內有「了解更多 ↗」連結才開外部網頁；圖示改為 `button`，命中區至少 24×24，加 `aria-label="說明：<項目名稱>"`／"Help: <label>"。
- **Reasoning**：同樣外觀的控制項應有同樣行為；離開 App 的動作要可預期。
- **改善有感信心**：70/100 — 實測可重現；影響面限於會去點圖示的人。
- **實作成本**：S — `SettingFormItem.tsx`、其 scss。

![? 圖示的 tooltip；旁邊的 ⓘ 點了會直接開外部網頁](screenshots/60-settings-editor-tooltip.jpg)

### 60-4 數值超出範圍被靜默改掉，範圍也沒寫出來

- **嚴重度**：P2 中
- **類型**：互動回饋
- **現況（證據）**：實測「封閉路徑補償」輸入 999，離開欄位後直接變成 20，沒有訊息、欄位旁也沒寫 0–20（見 60-1 截圖）。`Path.tsx` 設了 `max 20, min 0`；模組偏移（±10）、Ador 弱出光（0–20%）、自動儲存間隔（1–60）同樣作法（程式碼推論）。
- **影響**：使用者以為自己設了 999（或 99、25），實際上是 20；打錯位數時完全沒有察覺的機會。
- **建議修改**：欄位後綴或說明行顯示範圍（「0–20 mm」）；超出時保留輸入、欄位轉為錯誤狀態並顯示「請輸入 0 到 20 之間的數值」／"Enter a value between 0 and 20"，「套用」沿用既有的 `hasWarnings` 停用機制。
- **Reasoning**：錯誤預防優於靜默修正；靜默修正等於替使用者決定了他沒看到的數值。
- **改善有感信心**：78/100 — 實測可重現，屬明確的回饋缺口。
- **實作成本**：S–M — 共用的數值輸入元件、`lang/*.ts`（1–2 個 key）。

### 60-5 機器 IP 清單：自動累積、沒有標示是哪台機器，輸入錯誤會被清空

- **嚴重度**：P2 中
- **類型**：可用性／互動回饋
- **現況（證據）**：
  - 實測「連線」分類的 IP 清單已有 9 筆，全部是區網探索自動寫入的（`helpers/api/discover.ts:151-166` 會把每台發現的機器 IP 附加進 `poke-ip-addr`），每列只有 IP，沒有機器名稱、型號或上線狀態。
  - 輸入 `abc.1.2` 後離開欄位，跳出阻斷式對話框：標題「錯誤」、內文「IP格式錯誤」＋輸入值，按「確定」後**欄位被清空**（`Connection/index.tsx`；見 `62-alerts-errors-and-feedback.md` 的 62-3 截圖）。
  - +／− 是純圖示按鈕，沒有 `aria-label`。
- **影響**：Makerspace 管理員想移除一台退役機器的 IP，面對 9 列數字無從判斷；打錯一碼要整串重打。
- **建議修改**：每列顯示「IP · 機器名稱（型號）· 上次連線時間」，自動加入的標「自動偵測」；格式錯誤改為欄位內紅框＋行內訊息，保留輸入。文案 before「IP格式錯誤」／"Wrong IP Formats" → after「IP 位址格式不正確，例如 192.168.1.10」／"That doesn't look like an IP address. Example: 192.168.1.10"。
- **Reasoning**：清單要能辨識每一列是什麼；表單驗證不應銷毀使用者的輸入。
- **改善有感信心**：72/100 — 實測可重現；會手動管理 IP 的多是進階與機構使用者。
- **實作成本**：M — `categories/Connection/index.tsx`、`discover.ts`（需保存名稱對應）、`lang/*.ts`。

![連線分類：IP 清單](screenshots/60-settings-connection.jpg)

### 60-6 分類名稱與歸屬：「雕刻 (掃描)」「路徑 (線段)」「擴充模組」

- **嚴重度**：P2 中
- **類型**：資訊架構／文案
- **現況（證據）**：實測側欄。「雕刻 (掃描)」／"Rastering (Scanning)"、「路徑 (線段)」／"Vector (Outlines)" 用括號補一個同樣難懂的詞，且用半形括號；App 其他地方把這兩個概念叫「雕刻／切割」「漸層」「向量路徑」。「擴充模組」／"Add-on" 進去第一個欄位叫「機器模組」，選項卻是機型；beamo 頁的「開蓋模式預設」「自動對焦預設」是新文件預設，不是模組設定。選單叫「偏好設定」，對話框標題卻是「設定」（L3226 vs L2810）。
- **影響**：使用者想改「切割速度上限」時，要猜它在「路徑 (線段)」；想找 beamo II 的設定，要先理解「擴充模組 > 機器模組」。
- **建議修改**：

  | before（zh-TW / en） | after（zh-TW / en） |
  | --- | --- |
  | 雕刻 (掃描) / Rastering (Scanning) | 雕刻 / Engraving |
  | 路徑 (線段) / Vector (Outlines) | 切割與路徑 / Cutting & Paths |
  | 擴充模組 / Add-on | 機型與模組 / Machines & Modules |
  | 對話框標題：設定 / Settings | 偏好設定 / Preferences（與選單一致） |

  「機型與模組」頁的機型選擇器預設帶入目前文件的機型（現況固定預設 `fbm1`，程式碼推論）。
- **Reasoning**：分類名稱要用使用者在主畫面已經學會的詞；入口與標題同名是最基本的方位感。
- **改善有感信心**：62/100 — 名稱不直覺是判斷，未做卡片分類測試。
- **實作成本**：S — `lang/*.ts`（`settings.groups.*`、`settings.caption`）、`Module/index.tsx`。

![擴充模組：第一個欄位「機器模組」其實是機型](screenshots/60-settings-module-beamo.jpg)

### 60-7 編輯器分類過長，沒有搜尋、沒有頁內導覽

- **嚴重度**：P2 中
- **類型**：資訊架構／缺功能
- **現況（證據）**：實測編輯器 16 項（桌面版 18），內容高 1070 px 對可視 520 px；三個小節「工作區域／文字／效能」只有 16px 標題區隔。全對話框沒有搜尋（`constants.tsx` 與 `SettingsSidebar.tsx` 無相關實作）。App 內有 15 處以上文案叫使用者「到偏好設定中…」卻沒說在哪個分類（例：`lang/zh-tw.ts:570`「您可以在偏好設定解除此限制」、L3050）。
- **影響**：被訊息指到偏好設定的人，要在 8–9 個分類中逐一尋找；「限制上限速度」這個被訊息提到最多次的設定藏在「路徑 (線段)」。
- **建議修改**：(1) 側欄上方加搜尋框，即時過濾並高亮符合的項目（比對標籤＋說明＋英文原名）；(2) 所有「到偏好設定」的訊息改成可點連結，直接用既有的 `showSettingsModal(category, scrollToId)` 定位；(3) 編輯器拆成側欄子項或把「效能」獨立成一個分類。
- **Reasoning**：設定數量超過 30 之後，搜尋是標準配備（VS Code、Bambu Studio、macOS 系統設定）；既然已有深連結機制，訊息就不該只給文字指路。
- **改善有感信心**：66/100 — 深連結部分很有把握；搜尋的使用率取決於族群。
- **實作成本**：M — `SettingsSidebar.tsx`、`SettingsContent.tsx`、約 15 處呼叫端改用連結。

### 60-8 偏好設定裡混著「新文件預設」與「這台機器的校正值」，但沒有標示作用範圍

- **嚴重度**：P2 中
- **類型**：資訊架構
- **現況（證據）**：依程式碼與實測歸類：

  | 性質 | 目前放在偏好設定的項目 | 問題 |
  | --- | --- | --- |
  | 新文件預設（進文件後可再改） | 預設機型（`model`，預設 `fbb1b`）、解析度（`engrave_dpi`）、beamo 開蓋／自動對焦／二極體預設、Ador 預設雷射模組 | 標籤沒說「只影響新文件」，改了之後目前文件不變，使用者以為沒生效 |
  | 屬於某一台機器的實體校正值 | 二極體雷射偏移 X/Y、自動對焦偏移、Ador 10W／20W／列印／紅外線模組偏移 | 存在這台電腦的 App 內，不跟著機器走；兩台同型機器共用一組值，換電腦就不見 |
  | 輸出／工作行為 | 速度優化、反向雕刻、分段雕刻、限制上限速度、封閉路徑補償、外框預覽弱出光 | 會直接改變成品，卻不存在檔案裡；同一個檔案在另一台電腦切出來可能不同 |
  | 真正的 App 偏好 | 語言、單位、參考線、字型預設、效能、隱私、連線、自動儲存 | — |

- **影響**：工作室把檔案交給同事或教室多台電腦共用時，輸出結果取決於各電腦的偏好設定而非檔案；有兩台同型機器的用戶無法各存一組偏移。
- **建議修改**：短期（S）：在相關小節標題下加一行範圍說明——「以下設定只套用於新建立的文件」／"These apply to new documents only"、「以下數值依機器而異，儲存在這台電腦上」／"These values are specific to each machine and are stored on this computer"。中期（L）：偏移值改為依機器序號儲存；輸出行為類設定進文件或在送出工作前的摘要顯示。
- **Reasoning**：使用者需要知道一個設定「管到哪裡」；LightBurn 明確區分 Settings（App）與 Device Settings（每台機器）。
- **改善有感信心**：58/100 — 架構判斷，對多機、多電腦族群才明顯有感。
- **實作成本**：S（加說明行）／L（依機器儲存，動 `beambox-preference.ts`、`Module/*`、匯出流程）。

### 60-9 未套用變更可被 X／Esc 靜默丟棄；套用後沒有回饋

- **嚴重度**：P3 低
- **類型**：互動回饋
- **現況（證據）**：`SettingsModal.tsx` `onCancel={handleCancel}` 直接 `resetChanges()`；實測改值後按取消，無任何確認。套用成功直接關窗；失敗只寫 console。
- **影響**：改了六、七個項目後手滑按到 Esc 就要重來。
- **建議修改**：有暫存變更時，取消／X／Esc 先問「要放棄尚未套用的變更嗎？」（「放棄變更」／「繼續編輯」；"Discard changes?" — "Discard" / "Keep Editing"）；套用成功顯示 toast「已套用偏好設定」／"Preferences applied"；寫入失敗要顯示錯誤。
- **Reasoning**：已採「套用才生效」模型，就要保護暫存中的工作。
- **改善有感信心**：55/100 — 頻率不高，但發生時損失明確。
- **實作成本**：S — `SettingsModal.tsx`、`useSettingStore.ts`、`lang/*.ts`。

### 60-10 隱私權：兩個相近設定差異不清，也沒有隱私權政策連結

- **嚴重度**：P2 中
- **類型**：文案／信任
- **現況（證據）**：實測隱私權頁只有「分享 Beam Studio 分析」開關（L2916）與「錯誤報告上傳」下拉（L1455，每次詢問／一律傳送／不傳送）。沒有說明各自會傳什麼、傳給誰，也沒有隱私權政策連結。相對地，錯誤發生當下的同意文字寫得很清楚（L1448「傳送診斷資料給 FLUX 協助修復此錯誤（不含設計檔案或個人資料）」）。
- **影響**：教育機構與企業 IT 需要能指出「關掉這個就不外傳」的依據；目前看不出兩個設定哪個管當機回報、哪個管使用統計。
- **建議修改**：
  - 「分享 Beam Studio 分析」→「自動傳送當機與效能資料」／"Send crash and performance data automatically"，說明「協助我們找出問題。不包含您的設計檔案。」／"Helps us find problems. Never includes your design files."
  - 「錯誤報告上傳」→「發生錯誤時傳送診斷資料」／"Send diagnostic data when an error occurs"，沿用 L1448 的括號說明。
  - 頁尾加「隱私權政策 ↗」連結。
- **Reasoning**：同意必須是知情的；把已經寫好的清楚說法搬到設定頁即可。
- **改善有感信心**：60/100 — 對機構採購有實質意義，一般個人用戶感受較低。
- **實作成本**：S — `Privacy.tsx`、`lang/*.ts`。

![隱私權分類](screenshots/60-settings-privacy.jpg)

### 60-11 無障礙：開關沒有名稱、側欄沒有選取狀態

- **嚴重度**：P3 低
- **類型**：無障礙
- **現況（證據）**：實測 DOM：所有 antd Switch（44×22）沒有 `aria-label`／`aria-labelledby`，螢幕報讀只會念「開關，關閉」；側欄項目是 `div role="button" tabIndex=0`（`SettingsSidebar.tsx`），沒有 `aria-current`，選取只靠底色；IP 清單的 +／− 沒有可及名稱；自動儲存路徑警告只用 `<img title>` 表達（`AutoSave.tsx`，程式碼推論）。
- **影響**：使用螢幕報讀或純鍵盤的使用者無法分辨每個開關是什麼。
- **建議修改**：`SettingSwitch` 以 `aria-labelledby` 指向標籤；側欄改 `role="tablist"`／`tab` 並加 `aria-selected`；圖示按鈕補 `aria-label`（「新增 IP」「移除此 IP」／"Add IP" "Remove this IP"）。
- **Reasoning**：表單控制項必須有可程式判讀的名稱（WCAG 4.1.2）；教育採購常要求基本無障礙。
- **改善有感信心**：45/100 — 客觀缺失，但受影響族群小，多數使用者無感。
- **實作成本**：S — `shared/components/*`、`SettingsSidebar.tsx`、`Connection/index.tsx`。

### 60-12 語言選單依語系代碼排序，少數名稱不是母語寫法

- **嚴重度**：P3 低
- **類型**：文案
- **現況（證據）**：實測 23 種語言，順序為 Català、Czech、Dansk、Deutsch、Ελληνικά、English、Español、Suomi、Français…（依代碼 ca、cs、da、de、el、en、es、fi、fr 排，所以 Suomi 排在 Español 後面）；"Czech" 是唯一用英文寫的（應為 "Čeština"）。
- **影響**：使用者用母語名稱的字母順序找不到（芬蘭人會往 S 找卻在 F 的位置）。
- **建議修改**：依顯示名稱排序，拉丁字母在前、其他文字在後；"Czech" → "Čeština"。
- **Reasoning**：清單要按使用者看得到的字排序。
- **改善有感信心**：50/100 — 只有換語言時才遇到。
- **實作成本**：S — `categories/General.tsx` 的語言選項。

![語言清單](screenshots/60-settings-language-list.jpg)

## 缺失的功能／入口

| 缺什麼 | Reasoning | 信心 | 成本 |
| --- | --- | --- | --- |
| 設定搜尋（見 60-7） | 39–49 項已超過瀏覽可負荷的量 | 66 | M |
| 單項「已修改」標記與「還原此項預設值」 | 讓人敢試；排查「為什麼我的結果跟別人不同」時可一眼看出改過什麼 | 60 | M |
| 匯出／匯入偏好設定與自訂參數 | Makerspace／教室多台電腦要一致；換電腦不必重設。目前只能逐台手動 | 62 | M |
| 快捷鍵檢視（目前只有外部文章，見 `63-help-and-support-entry-points.md` 63-8） | 專業用戶的效率入口；LightBurn、Bambu Studio 都在設定內 | 55 | M |
| 每台機器一組設定（偏移、弱出光） | 見 60-8 | 55 | L |
| 桌面版「自動儲存」在網頁版的對應說明 | 網頁版整個分類消失，使用者不知道網頁版有沒有自動備份（未驗證網頁版實際行為） | 40 | S |

## 優先順序總表

| ID | 問題 | 嚴重度 | 信心 | 成本 | 建議排序 |
| --- | --- | --- | --- | --- | --- |
| 60-1 | 重置按鈕後果不明、原生 confirm、中英不一致 | P1 | 85 | S | 1 |
| 60-2 | 設定名稱是術語、沒有說明 | P1 | 74 | M | 2 |
| 60-4 | 數值靜默夾限 | P2 | 78 | S–M | 3 |
| 60-3 | 兩種說明圖示行為不一 | P2 | 70 | S | 4 |
| 60-6 | 分類名稱與標題不一致 | P2 | 62 | S | 5 |
| 60-5 | IP 清單無標示、錯誤清空輸入 | P2 | 72 | M | 6 |
| 60-7 | 無搜尋、訊息不帶深連結 | P2 | 66 | M | 7 |
| 60-10 | 隱私設定說明不足 | P2 | 60 | S | 8 |
| 60-8 | 作用範圍未標示 | P2 | 58 | S／L | 9 |
| 60-9 | 未套用變更靜默丟棄 | P3 | 55 | S | 10 |
| 60-12 | 語言排序與名稱 | P3 | 50 | S | 11 |
| 60-11 | 無障礙名稱 | P3 | 45 | S | 12 |

## 成功指標與驗證方式

- **可用性測試（5–8 人，新手與工作室各半）**：任務「把切割速度上限關掉」「把 beamo 預設改成開蓋模式」「說明『速度優化』開啟後會怎樣」。指標：首次點對分類的比例、完成時間、能否不離開 App 說出設定作用。目標：改版後三題首次點對率 ≥ 80%。
- **事件追蹤**：偏好設定開啟率、各分類停留、ⓘ 外連點擊率（補上行內說明後應下降）、重置按鈕點擊與確認比例（文案改版後「點擊但取消」應上升，代表使用者讀懂了後果）。
- **客服標籤**：「設定不見了／被重置」「某某設定是什麼意思」類工單數，改版前後各看 8 週。
- **迴歸檢查**：語言切換即時預覽與取消還原、深連結定位、`hasWarnings` 停用套用，這三個現有行為不可被改壞。

## 未驗證／待確認

- 桌面版獨有項目（自動儲存、自動檢查更新、通知、AI 輪廓偵測、Swiftray 效能兩項）未實測，僅依 `isWeb()` 分支與元件程式碼描述。
- 沒有真的執行重置；清除範圍依 `clearAllExceptIP()` 與 `localStorage.clear()` 推論，登入狀態是否一併清除未驗證。
- 用瀏覽器工具送出的 ⌘K 沒有開啟偏好設定，推測是合成按鍵的焦點問題，**不列為問題**；請人工確認快捷鍵正常。
- 「限制切割速度上限」範例說明中的 20 mm/s 需依各機型實際限制填入。
- 行動版（`visible: isMobile` 的「重置」分類、`mobile/CanvasTabBar.tsx` 入口）不在本次實測範圍。
- 「預設機型」`model` 預設為 `fbb1b`：新使用者完成機器設定後是否會被自動改成自己的機型，未驗證。
