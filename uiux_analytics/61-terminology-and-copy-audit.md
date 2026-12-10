# 用詞與文案稽核（zh-TW／en）— UI/UX 分析

| 項目 | 內容 |
| --- | --- |
| 審查範圍 | `packages/core/src/web/app/lang/zh-tw.ts` 與 `en.ts` 全檔（各 3,504 行、約 2,970 個 key、2,909 則非網址字串）：錯字、同概念多種說法、稱謂、標點、中英空格、未翻譯殘留、直譯、按鈕動詞、專有名詞 |
| 入口 | 全 App 所有畫面的文字 |
| 審查方式 | 程式碼（以腳本把兩個語言檔攤平成 key／行號／字串後做詞頻與樣式比對）＋實測（網頁版 dev build, 1440×900, zh-TW／en）確認畫面呈現 |
| 主要程式碼 | `packages/core/src/web/app/lang/zh-tw.ts`、`en.ts`（兩檔行號一一對應，下文「L 數字」同時適用兩檔）、`app/contexts/AlertProgressContext.tsx`（按鈕文字組合） |
| 審查日期 | 2026-12-09 |

## 一句話結論

文案的問題不在個別錯字（客觀錯誤約 25 處，一個下午改得完），而在**沒有用詞表**：同一個東西在 zh-TW 有 3–5 種說法（機器／設備／裝置、工作／任務、工作範圍／工作區域／工作區／畫布、連線／連接／連結），英文也一樣（job／task／work、workarea 七種寫法、Autofocus 五種寫法）。使用者在訊息裡讀到的詞，常常對不上按鈕上的詞。先訂一頁用詞表、把下列約 55 條改掉，再加一支 CI 檢查，就能止血。

## 現況走查

### 整體數字（程式碼統計）

| 指標 | zh-TW | en |
| --- | --- | --- |
| 非網址字串數 | 2,909 | 2,909 |
| 與另一語言完全相同的字串 | 39（多為品牌、格式名；其中約 10 則是漏翻，見 61-7） | — |
| 稱謂 | 「您」148 則、「你」7 則 | "Please" 216 則、"Kindly" 14 則 |
| 刪節號 | `...` 81 則、`…` 5 則 | — |
| 中英／數字之間有空格 | 有 283 則、沒有約 20 則 | — |
| 全形標點前多一個半形空格 | 18 則 | — |
| 以「。」結尾 | 564 則；另有 35 則多句字串沒有句尾標點 | — |
| 帶錯誤代碼 `#NNN` 的訊息 | 72 則 | 72 則 |
| 失敗句型 | 「無法…」「…失敗」「…時發生錯誤」混用 | "Failed to" 37、"Unable to" 15、"cannot" 19、"Fail to" 5、"can't" 4、"can not" 1 |

好的一面：品牌與機型的大小寫整體一致（Beam Studio、FLUX、beamo、Beambox、HEXA、Ador、Promark、macOS、Wi-Fi 絕大多數正確），83% 的中文字串已經採用中英之間加空格、全形標點的寫法，近一年新增的文案（維護檢查表、連線問題引導、FLUX 101、錯誤回報同意）品質明顯比舊文案好。**問題集中在舊字串與沒有統一詞彙。**

### 使用者看得到的落差（實測）

- 選單寫「偏好設定」，開出來的對話框標題是「設定」；英文同樣是 Preferences vs Settings。

  ![檔案選單的「偏好設定」](screenshots/61-file-menu-preferences.jpg)
  ![對話框標題是「設定」](screenshots/60-settings-general.jpg)

- 對話框按鈕出現「確 定」「取 消」「套 用」（兩個字中間有空格）而「之後再說」「是」沒有——這是 antd 對兩個漢字按鈕自動插入空格的預設行為，不是語言檔的問題，但使用者看到的是不一致。

  ![錯誤對話框：「確 定」中間有空格，代碼夾在句首](screenshots/62-error-alert-805.jpg)

- 英文介面的錯誤對話框標題是全大寫的 "UH-OH"，資訊是 "INFO"，警告是 "WARNING"（L14、L15、L25）。
- 英文設定頁同一畫面混用 Title Case 與 sentence case（"Auto Full-Area Preview" 與 "Automatically check for updates"）。

  ![英文偏好設定](screenshots/60-settings-general-en.jpg)

## 問題與建議

### 61-1 客觀錯字、錯用字、漏字（zh-TW）

- **嚴重度**：P2 中
- **類型**：文案／Bug
- **現況（證據）**：

  | # | key（行號） | 現況 | 應改為 |
  | --- | --- | --- | --- |
  | 1 | `topbar.menu.dashboard`（L3119） | 儀表版 | 儀表板 |
  | 2 | `beambox.popup.both_power_and_speed_too_high`（L470）、`topbar.alerts.power_too_high_msg`（L3075） | 延長**雷試管**使用壽命 | 延長雷射管使用壽命 |
  | 3 | `beambox.photo_edit_panel.radius`（L447）、`.sharpness`（L452）、`topbar.menu.image_sharpen`（L3154） | 鋭化（異體字；L1885 用「銳化強度」） | 銳化 |
  | 4 | `settings.groups.ador_modules`（L2845） | Ador 模组（簡體「组」） | Ador 模組（此 key 目前無引用，可刪） |
  | 5 | `topbar.menu.download_log_error`（L3129）、L3305 | 不明錯誤發生，請稍**候**再試一次 | 發生未知的錯誤，請稍後再試。 |
  | 6 | `message.device_busy.message`（L2320） | 請稍**候**再試 | 請稍後再試（「稍候」＝等一下；「稍後」＝晚一點） |
  | 7 | `alert.yes`（L26） | `' 是'`（開頭多一個空格） | `'是'` |
  | 8 | `calibration.failed_to_parse_checkpoint`（L1125） | 無法解析檢查點資料.（半形句點） | 無法解析檢查點資料。 |
  | 9 | `beambox.network_testing_panel.empty_ip`（L381）、`invalid_ip`（L388）、L378、L387、L394 | IP **位置** | IP 位址（L1303 等 10 處已用「位址」；L1761 是「IP 地址」） |
  | 10 | `settings.wrong_ip_format`（L2935） | IP格式錯誤 | IP 位址格式不正確 |
  | 11 | `tutorial.unable_to_find_machine`（L3396） | 是否**進行要進行**連線設定、重試或是跳過教學？ | 找不到可用於教學的機器。要前往連線設定、重試，還是略過教學？ |
  | 12 | `beambox.right_panel.layer_panel.layers.move_selected`（L800） | 移動被點選的物件其他圖層（漏字） | 將選取的物件移到其他圖層 |
  | 13 | `topbar.menu.calibrate_beambox_camera_borderless`（L3103） | 校正相機 (開蓋**模組**）（半形左括號＋全形右括號；應為「模式」） | 校正相機（開蓋模式） |
  | 14 | `message.unsupported_example_file`（L2378） | 選取範例文件不支援的目前工作範圍。 | 目前的工作範圍不支援這個範例檔案。 |
  | 15 | `beambox.popup.more_than_two_object`（L521） | 太多物件，只支援兩物件操作 | 選取的物件太多，這項功能一次只能處理兩個物件。 |
  | 16 | `message.unable_to_find_machine`（L2370） | `'無法連接到機器 '`（結尾空格；英文是 "Unable to find machine "） | 找不到機器（兩語言意思要一致） |
  | 17 | `settings.groups.beamo2_modules`（L2847） | beamo 2 模組 | beamo II 模組（其餘 5 處皆為 beamo II；此 key 無引用，可刪） |

- **影響**：「儀表版」「雷試管」出現在機器選單與送出工作前的警告，是每天都會看到的位置；錯字直接折損品牌的專業感。
- **建議修改**：照上表逐條修正。
- **Reasoning**：客觀錯誤沒有取捨問題。
- **改善有感信心**：95/100 — 都是可直接驗證的錯誤。
- **實作成本**：S — `zh-tw.ts`（約 22 行）。

### 61-2 客觀文法與拼寫錯誤（en）

- **嚴重度**：P2 中
- **類型**：文案／Bug
- **現況（證據）**：

  | # | key（行號） | 現況 | 應改為 |
  | --- | --- | --- | --- |
  | 18 | `settings.wrong_ip_format`（L2935） | Wrong IP Formats | Invalid IP address format |
  | 19 | `update.cannot_reach_internet`（L3400） | Please checking internet connection | Please check your internet connection. |
  | 20 | `update.software.no_response`（L3436） | please check you network setting. | Please check your network connection. |
  | 21 | L470、`topbar.alerts.power_too_high_msg`（L3075） | will extends laser tube's lifetime | extends the laser tube's lifetime |
  | 22 | `update.firmware.update_fail`（L3416） | Update Fail | Update failed |
  | 23 | `select_device.auth_failure`（L2787） | Authentication fail | Authentication failed |
  | 24 | L376、L377、L383、L1063、L3064 | Fail to … | Failed to …／Couldn't … |
  | 25 | `beambox.popup.not_support_object_type`（L526） | Not support object type | This object type isn't supported. |
  | 26 | `beambox.popup.more_than_two_object`（L521） | Only support for 2 objects | This feature works with two objects at a time. |
  | 27 | `beambox.popup.backend_error_hint`（L469） | Features might be not working properly due to backend error. | Some features may not work because a background service couldn't start. |
  | 28 | `settings.diode_two_way_warning`（L2831） | Bidirectional light emitting is faster and probably generate some imprecision… Recommend to test first. | Two-way engraving is faster but may be less precise. Test on scrap material first. |
  | 29 | `monitor.HARDWARE_ERROR_PUMP_ERROR`（L2422） | Please check with your water tank. | Check the water tank. |
  | 30 | `settings.confirm_reset`（L2814） | Confirm reset Beam Studio? | Reset Beam Studio?（完整建議見 `60-preferences.md` 60-1） |
  | 31 | L603 | can not | cannot |
  | 32 | L3062、L3064、L3078 | Please Restart your machine（句中大寫） | Please restart your machine |

- **影響**：英文是另外 21 種語言的翻譯來源，文法錯誤會被原樣複製出去。
- **建議修改**：照上表修正；修完後請以英語為母語者通讀 `message.*`、`monitor.*`、`update.*`、`topbar.alerts.*` 四個命名空間。
- **Reasoning**：來源語言品質決定所有翻譯的上限。
- **改善有感信心**：92/100 — 客觀錯誤。
- **實作成本**：S — `en.ts`（約 20 行）。

### 61-3 同一個 key 的中文與英文說的不是同一件事

- **嚴重度**：P1 高
- **類型**：文案／Bug
- **現況（證據）**：

  | # | key（行號） | zh-TW | en | 問題 |
  | --- | --- | --- | --- | --- |
  | 33 | `message.unknown_error`（L2375） | #821 無法與機器建立連線，請使用「功能表 > 說明 > 錯誤回報」 | #821 The application has encountered an unknown error, please use Help > Menu > Bug Report. | 中文說連線失敗、英文說未知錯誤；英文路徑順序錯（Help > Menu）；網頁版沒有這個選單項目 |
  | 34 | `settings.reset_now`（L2914） | 重置所有設定 | Reset Beam Studio | 範圍不同 |
  | 35 | `message.device_not_found.message`（L2325） | #812 請確認預設機器的 Wi-Fi 指示燈，或取消設定預設機器 | #812 Please check your machine's Wi-Fi indicator | 中文多一個解法 |
  | 36 | `monitor.HARDWARE_ERROR_DOOR_OPENED`（L2404） | #901 門蓋開啟，將門蓋關上以繼續 | #901 Close the door to continue. | 英文沒說發生什麼 |
  | 37 | `settings.low_laser_for_preview`（L2894） | 外框預覽弱出光 | Laser for Running Frame | 英文漏掉「弱」 |
  | 38 | `topbar.menu.clear_scene`（L3113） | 新增檔案 | New | 「新增檔案」像是加檔案進來；慣用說法是「開新檔案」 |
  | 39 | `alert.error`／`alert.info`／`alert.warning`（L14、L15、L25） | 錯誤／訊息／警告 | UH-OH／INFO／WARNING | 語氣與大小寫完全不同 |
  | 40 | `topbar.menu.borderless_mode`（L3100）vs `…camera_borderless`（L3103） | 開蓋模式／開蓋模組 | Borderless Mode／Open Bottom | 同一功能兩種英文名 |
  | 41 | `topbar.menu.show_gesture_tutorial`（L3243） | 觸控手勢說明 | Hand Gesture Introduction | Hand gesture 指手勢辨識；應為 Touch Gestures |

- **影響**：客服用中文文件支援英文使用者（或相反）時，雙方看到的訊息內容不同；#821 把使用者指向不存在的選單。
- **建議修改**：#33 的完整改寫見 `62-alerts-errors-and-feedback.md` 62-7；#39 英文改為 "Error"／"Notice"／"Warning"；#40 統一為 "Open Bottom Mode"（或 "Borderless Mode"，擇一）；#41 改 "Touch Gestures"；#38 改「開新檔案」。
- **Reasoning**：語言檔的 key 是「一個訊息」，各語言只能是同一訊息的翻譯。
- **改善有感信心**：88/100 — 逐條比對可見。
- **實作成本**：S — 兩個語言檔約 12 行；其餘 21 語言需同步檢查 #33、#35。

### 61-4 zh-TW 同概念多種說法 → 建議標準用詞

- **嚴重度**：P1 高
- **類型**：文案／資訊架構
- **現況（證據）**：詞頻為含該詞的字串數；括號內為代表行號。

  | 概念 | 現況（次數） | 建議標準用詞 | 備註／例外 |
  | --- | --- | --- | --- |
  | 雷射機本體 | 機器 147／設備 8（L1220、L2315、L2316、L2360、L2400、L2616、L3096、L3472）／裝置 4（L534、L1268、L1434、L1443） | **機器** | 「裝置」只用於指使用者的電腦、平板、手機 |
  | 送給機器執行的一次作業 | 工作 104／任務 4（L1588、L1596「開始任務」、L1597、L2322） | **工作** | 同一流程中 L3364 已是「開始工作」 |
  | 軟體與機器之間的連通 | 連線 57／連接 46／連結 17（L2306「#827 無法連結機器」） | **連線**（名詞與狀態）；實體接線用「連接」（連接 USB 線）；「連結」只用於超連結與帳號綁定 | L2005 一句話內同時出現「連線」與「連結」，後者指綁定，建議改「綁定至您的帳號」 |
  | 可加工的範圍 | 工作範圍 16／工作區域 15／工作區 25／工作平台 7／畫布 19 | **工作範圍**（機器可加工的尺寸）；**畫布**（螢幕上的編輯區）；「工作平台」只指機器內的實體平台 | 「工作區」「工作區域」併入「工作範圍」 |
  | 存檔 | 儲存 30／保存 9（L115、L1086、L1127、L2479、L2632、L2667、L2671、L2675、L2678） | **儲存** | |
  | 檔案 vs 文件 | 檔案 58／文件 15（L1112「下載棋盤格文件」、L2378「範例文件」） | **檔案**（磁碟上的東西）；「文件設定」是既有功能名，保留 | |
  | 資料夾 | 資料夾 3／檔案夾 2（L1600、L2802） | **資料夾** | |
  | 相機 | 相機 86／攝影機 1（L1734）／鏡頭 1（L1225） | **相機** | 「鏡頭」只指光學鏡片 |
  | 圖 | 圖片 42／影像 20／照片 19／圖檔 13／圖像 4（L480、L739、L1355、L3038）／點陣圖 3 | **圖片**（一般）；「點陣圖」「向量圖」用於技術區分；「照片」限相機拍攝 | 「圖像」「圖檔」併入「圖片」；選單「影像」（L3224）可改「圖片」 |
  | 回到預設 | 重置 12／重設 8／恢復預設 L724／回復預設 L325／重設為預設值 L1610 | **重設**；完整說法「還原為預設值」 | 按鈕 L3232「重設」vs L1640、L1022、L1896「重置」 |
  | 字型 | 字體 16／字型 15；L2823「預設字體」（font family）vs L2824「預設字型」（font style） | **字型**（font family）；**字型樣式**（style） | 台灣慣用「字型」；現況把兩個詞拿來區分兩個欄位，會讓人看不懂 |
  | 點按動作 | 點擊 25／點選 14／按下 10／點按 1 | **點選**（畫面上的東西）；**按下**（實體按鍵） | |
  | 打開功能 | 開啟 27／啟動 26／啟用 18／打開 4（L3220 選單「打開」） | **開啟**（檔案、面板）；**啟用／停用**（開關型設定）；「啟動」限程式或機器開機 | 選單「打開」→「開啟」 |
  | 停下工作 | 暫停 12／停止 12／終止 2（L1380、L2322）／中止 1（L2281）／強制停止 L2395／放棄 L5 | **暫停**（可繼續）；**停止**（不可繼續） | `alert.abort`「放棄」→「停止」 |
  | 再做一次 | 重試 15／再試一次 13／重新嘗試 1 | 按鈕用 **重試**；句子用「再試一次」 | |
  | IP | IP 位址 10／IP 位置 5／IP 地址 1（L1761） | **IP 位址** | 見 #9 |
  | App 起始頁 | 首頁 L2917／歡迎頁 L1524／主頁 L1044 | **首頁** | |
  | 選單 | 選單 10／功能表 1（L2375） | **選單** | |
  | 外框預覽 | 外框預覽 7／外框任務 L1588 | **外框預覽** | 英文見 61-5 |
  | 最佳化 | 優化 4（L864、L2840、L2918、L2924）／最佳化 2（L988、L2933） | **最佳化** | |
  | 客服 | 聯絡 9／聯繫 8；客服／FLUX 客服／support@… 混用 | **聯絡 FLUX 客服** | |

- **影響**：使用者在警告裡讀到「設備」、在選單找「機器」；教學說「開始工作」、按鈕寫「開始任務」。新手會懷疑那是兩個不同的東西；每多一個同義詞，翻譯成本也跟著放大。
- **建議修改**：採用上表為 zh-TW 用詞表，放進 repo（例如 `docs/` 下的一頁 glossary），先把少數派（右欄括號內行號）改成標準詞。少數派合計約 90 則字串。
- **Reasoning**：一個概念一個詞是介面文案最基本的一致性原則；改少數派的成本最低。
- **改善有感信心**：72/100 — 不一致是客觀的；個別使用者是否因此卡關沒有量測。
- **實作成本**：M — `zh-tw.ts` 約 90 行，逐條人工確認語境（不可全域取代）。

### 61-5 en 同概念多種說法 → 建議標準用詞

- **嚴重度**：P2 中
- **類型**：文案
- **現況（證據）**：

  | 概念 | 現況（次數；代表行號） | 建議標準寫法 |
  | --- | --- | --- |
  | 雷射機 | machine 約 140／device 約 35／printer 7 | **machine**；device 只指電腦或手機 |
  | 一次作業 | job 31／task 22／work 21（L3364 "Start Work"、L1596 "Start Task"） | **job**（"Start Job"） |
  | 工作範圍 | workarea 15／work area 12／Workarea 6／Work Area 4／working area 3／Working Area 2（L254、L1974）／Working area（L2053） | **work area** |
  | 自動對焦 | Autofocus 8／auto focus 6（L1076、L1088、L1147、L1181、L1351、L2278）／autofocus 5／Auto Focus 2（L2277、L3098）／auto-focus 1（L2356） | **Autofocus**（名詞、功能名）／autofocus（句中） |
  | 外框預覽 | Framing 3／running frame 3（L3061、L3063、L3068）／Running Frame（L2894）／frame preview 2（L1594、L1597） | **Framing** |
  | 精準對位 | Print and Cut 14／Print & Cut（L2576）／print and cut（L2605） | **Print and Cut** |
  | 登入 | Sign in 4／Log in 3／Login 當動詞 3（L1575、L2477、L2502）／login（L461） | **Sign in**（動詞）；註冊 **Sign up** |
  | Wi-Fi | Wi-Fi 18／WiFi 2（L1745、L1746） | **Wi-Fi** |
  | 機型 | beamo II 5／beamo 2（L2847） | **beamo II** |
  | 失敗句型 | Failed to 37／Unable to 15／cannot 19／Fail to 5／can't 4 | **Couldn't …**（一般失敗）；"can't" 用於能力限制 |
  | 禮貌用語 | Please 216／Kindly 14（L564、L575、L1149、L1150、L2376、L2377 "Please kindly update"） | 刪除 Kindly；Please 只在請使用者多做一步時用 |
  | 數值與單位 | "6mm"（L1015）vs "3 mm"（L2190） | 數值與單位之間空一格 |
  | 大小寫 | LATER（L3423）、NEXT、UPLOAD（L3404、L3446）、POWER TOO HIGH、NOTED（L3073、L3074）、UH-OH／INFO／WARNING | 按鈕與標題一律 Title Case，不用全大寫 |
  | 標籤大小寫 | 設定頁混用 Title Case 與 sentence case | 標籤、按鈕、選單用 Title Case；說明與訊息用 sentence case |
  | 設定入口 | Preferences（選單）／Settings（標題）／"Preferences Settings"（L760–762） | **Preferences** |

- **影響**：英文使用者在同一個流程看到 "Start Work" 與 "Start Task"；搜尋說明文件時不知道該用哪個詞。
- **建議修改**：採用上表為 en 用詞表，改少數派（約 120 則字串）。
- **Reasoning**：同 61-4；且英文是翻譯來源。
- **改善有感信心**：68/100 — 不一致客觀存在；對母語使用者的實際困擾程度未量測。
- **實作成本**：M — `en.ts` 約 120 行。

### 61-6 稱謂：「您」148 則、「你」7 則，還有一句話內混用

- **嚴重度**：P3 低
- **類型**：文案
- **現況（證據）**：「你」出現在 L1524（FLUX 101 提示）、L1787、L2005（「**你**已成功連線至 %(name)s，是否要將此機器連結至**您**的帳號？」）、L2069、L2311（#805）、L3414、L3415。實測首次啟動時，前三個對話框用「您」，第四個 FLUX 101 用「你」。
- **影響**：語氣忽遠忽近，像是不同人寫的。
- **建議修改**：短期統一為「您」（改 7 則即可）。長期建議在用詞表中規定「能省略主詞就省略」——「請問您是否同意…」→「要在發生錯誤時自動傳送診斷資料嗎？」——可同時縮短句子。
- **Reasoning**：多數派是「您」，改動最小；台灣的工具軟體（Microsoft、Google、Adobe 繁中版）也多用「您」或省略。
- **改善有感信心**：55/100 — 一致性改善明確，但單獨有感程度有限。
- **實作成本**：S — `zh-tw.ts` 7 行。

### 61-7 未翻譯與半翻譯殘留（zh-TW）

- **嚴重度**：P2 中
- **類型**：文案
- **現況（證據）**：

  | # | key（行號） | 現況 | 建議 |
  | --- | --- | --- | --- |
  | 42 | `beambox.right_panel.layer_panel.layers.layers`（L794） | Layers | 圖層（此 key 程式中查無引用，可刪） |
  | 43 | `machine_status.2`（L2020）、`.256`（L2034）、`.512`（L2035） | ST_TRANSFORM／Alarm／Fatal | 轉換中／警報／嚴重錯誤（請韌體團隊確認語意） |
  | 44 | `monitor.monitor`（L2430） | MONITOR | 監控 |
  | 45 | `device.reset`（L1412） | 重設(kick) | 重設連線 |
  | 46 | `beambox.popup.should_update_firmware_to_continue`（L559）、`calibration.update_firmware_msg2`（L1222） | (主選單 > 機器 > [ Your Beambox ] > 韌體更新) | （選單 >「機器」>「您的機器名稱」>「韌體更新」） |
  | 47 | `beambox.popup.pdf2svg.error_pdf2svg_not_found`（L534） | 請使用您的套件管理裝置安裝 pdf2svg（e.g., "yum install pdf2svg" or "apt-get install pdf2svg"） | 請用套件管理工具安裝 pdf2svg，例如 `yum install pdf2svg` 或 `apt-get install pdf2svg`。 |
  | 48 | `topbar.menu.log.*`（L3197–3205） | 英文代號 | 屬開發者日誌，可保留；請確認一般使用者看不到 |
  | 49 | Beamy 面板（`app/components/Chat/index.tsx`，硬寫在程式裡） | 「Beamy can make mistakes. Check important info.」等全英文 | 進語言檔並翻譯（見 `63-help-and-support-entry-points.md` 63-4） |
  | 50 | 偏好設定「Experimental」分類（`settings/modal/constants.tsx`，硬寫） | Experimental | 僅開發模式可見，低優先 |

- **影響**：機器狀態列出現 "ST_TRANSFORM"、"Fatal" 時，不懂英文的使用者完全無法判斷嚴重程度。
- **建議修改**：照上表。
- **Reasoning**：狀態與錯誤是最需要被看懂的文字。
- **改善有感信心**：80/100 — 殘留是客觀的；#43 的出現頻率未驗證。
- **實作成本**：S — `zh-tw.ts` 約 8 行；Beamy 需另開 key。

### 61-8 直譯腔與非台灣用語

- **嚴重度**：P2 中
- **類型**：文案
- **現況（證據）**：

  | # | 現況（行號） | 問題 | 建議 |
  | --- | --- | --- | --- |
  | 51 | 獲取（L298、L487、L2939、L3477）「獲取最新靈感、優惠與贈品！」 | 對岸用語 | 取得／掌握：「掌握最新靈感、優惠與贈品！」 |
  | 52 | 當前 12 則（L225、L407、L409、L815、L817、L1648…） | 對岸用語 | 目前 |
  | 53 | 運行 6 則（L58、L430、L463、L2381、L2614、L3043） | 對岸用語 | 執行／運作／運轉 |
  | 54 | 知識產權（L850、L2500）；數據（L1237、L1244）；添加（L1001）；模板（L3004）；聯繫 8 則 | 對岸用語 | 智慧財產權；資料；新增；範本；聯絡 |
  | 55 | 「…以繼續」22 則（L551「請選取兩個物件以繼續」、L2404「將門蓋關上以繼續」） | "to continue" 直譯 | 「請先選取兩個物件。」「請關上門蓋，工作會自動繼續。」 |
  | 56 | `my_cloud.no_file_subtitle`（L2475）「轉到選單 > “檔案” > “儲存到雲端”」 | "Go to" 直譯＋彎引號 | 從選單的「檔案」>「儲存到雲端」開始 |
  | 57 | `connection_issue_guide.alert_link`（L1282）「連接斷開？試試這個故障排除方法。」 | 直譯、過長 | 連不上機器？開始排解步驟 |
  | 58 | `connection_issue_guide.fail.title`（L1316）「我們無法完成測試」；`success.title`（L1346）「做得好！🎉」 | "We couldn't…"、"Great job!" 直譯；emoji 進語言檔 | 「測試未能完成」；「測試完成，機器運作正常」 |
  | 59 | 「請注意，如果您繼續此操作，…」（L815–821） | 冗長 | 「繼續的話，…的設定會被刪除。」 |
  | 60 | `beambox.popup.sentry.message`（L556）「請問您是否同意在遇到錯誤時將相關資訊自動上傳給開發團隊？」 | 官腔、沒說上傳什麼 | 「發生錯誤時，要自動傳送診斷資料給 FLUX 嗎？資料不含您的設計檔案。」 |

- **影響**：台灣使用者一眼看得出「不是在地寫的」；長句在 520 px 寬的對話框裡要讀兩遍。
- **建議修改**：照上表；#55 的 22 則逐句改寫為「先講要做什麼，再講之後會怎樣」。
- **Reasoning**：任務要求的語感：專業、友善、精簡，不是英文語序套中文字。
- **改善有感信心**：66/100 — 語感判斷有主觀成分，但對岸用語的部分台灣使用者普遍敏感。
- **實作成本**：M — `zh-tw.ts` 約 60 行。

### 61-9 標點與空格規則不一致

- **嚴重度**：P3 低
- **類型**：文案／視覺
- **現況（證據）**：
  - 刪節號：`...` 81 則 vs `…` 5 則（L121、L122、L174、L1890、L2010）。
  - 半形標點混入中文：問號與驚嘆號（L407、L824「要搬移所選取的物件到'%s'嗎?」、L1560、L2395、L2814）；冒號（L553、L554、L1063、L2372、L2481、L2487、L2490、L3425）；括號（L2851「雕刻 (掃描)」、L2857、L3103、L3109）；引號混用 `' '`（L824）、`“ ”`（L2475）、『』（L1433）與「」。
  - 全形標點前多空格 18 則（L477、L569、L572、L573、L1134、L1745–1747、L1756、L1981、L1983、L1985、L3062、L3064、L3078、L3441），例：「或是 Beam Studio ，如果…」。
  - 中英之間沒空格約 20 則（L491「匯入的SVG檔案」、L832「AI去背」、L1015「6mm (0.24英吋)」、L1134「A4白紙」、L1278「QR碼」、L1712、L2275「按下AF」、L2699–2701、L3023、L3068）。
  - 選單路徑寫法四種：`A > B`（L2373 無引號）、「A」>「B」（L1983）、「A > B」（L1452）、(主選單 > …)（L559）。
- **影響**：單看每一則都是小事，累積起來就是「不精緻」的整體印象。
- **建議修改**：訂五條規則寫進用詞表：(1) 中文句子一律全形標點，刪節號用「…」；(2) 中文與英數之間一個半形空格，全形標點前後不加空格；(3) 引號只用「」，內層用『』；(4) 選單路徑寫成「說明」>「錯誤回報」；(5) 單句標籤不加句號，完整句子加句號。
- **Reasoning**：規則化之後可以用腳本檢查，不靠人眼。
- **改善有感信心**：45/100 — 屬於質感累積，單獨難以被使用者指認。
- **實作成本**：S–M — `zh-tw.ts` 約 150 行，大多可用腳本輔助。

### 61-10 按鈕文字：同一個動作多種寫法

- **嚴重度**：P2 中
- **類型**：文案／互動回饋
- **現況（證據）**：

  | 動作 | 現況 zh-TW（行號） | 現況 en | 建議 |
  | --- | --- | --- | --- |
  | 關閉單純告知的訊息 | 確定（L19、L1649）／好（L20）／確認（L10、L984、L1698）／知道了（L3074）／完成（L317，key 名 `okay`） | OK ×3／Okay（L317）／NOTED | **確定**／**OK** |
  | 執行某個動作 | 確認（`CONFIRM_CANCEL` 型別固定用「確認／取消」） | Confirm | 改用動詞：「刪除」「更新韌體」「停止工作」 |
  | 回上一頁 | 上一步（L312、L1037、L1075）／返回（L1636、L1696） | Back | 精靈流程 **上一步**；離開頁面 **返回** |
  | 延後 | 稍後（L3423）／稍後再說（L530）／之後再說（L1523） | LATER／Maybe Later／Maybe later | **稍後再說**／**Not Now** |
  | 偏好設定主按鈕 | 套用（key 名 `settings.done`） | Apply | 文字正確；key 名誤導，重構時改名 |
  | 是／否 | `YES_NO` 型別固定「是／否」（L26 有前置空格） | Yes／No | 問句型對話框改用動詞按鈕（見 62-4） |

  另外 antd 對兩個漢字的按鈕自動插入空格（實測「確 定」「取 消」「套 用」「關 閉」），與三字以上按鈕並排時字距不一。
- **影響**：使用者無法靠按鈕文字預測結果；「確認」有時是關閉訊息、有時是執行不可逆動作。
- **建議修改**：照上表收斂；在 `ConfigProvider` 設定 `button={{ autoInsertSpace: false }}` 關閉自動空格（antd 5.17 起支援，專案為 5.23.2）。
- **Reasoning**：按鈕文字應描述結果；同樣的結果用同一個詞。
- **改善有感信心**：70/100 — 不一致可實測；自動空格的修正幾乎零風險。
- **實作成本**：S（自動空格，動 ConfigProvider 一處）／M（按鈕收斂，`lang/*.ts`＋呼叫端）。

## 缺失的功能／入口

| 缺什麼 | Reasoning | 信心 | 成本 |
| --- | --- | --- | --- |
| Repo 內的用詞表與文案規範（zh-TW、en 各一頁） | 23 種語言、近 3,000 個 key，沒有規範就只會繼續發散；本報告 61-4、61-5、61-9 的表可直接當初版 | 80 | S |
| 語言檔 CI 檢查腳本 | 可機械檢查的項目：禁用詞（設備、當前、獲取…）、半形標點、`...`、前後空白、zh／en 佔位符數量不一致、全大寫英文 | 75 | S–M |
| 清除無引用的 key | 抽查即發現 `settings.groups.ador_modules`、`beamo2_modules`、`layers.layers`、`monitor.forceStop`、`message.cant_connect_to_device` 等在程式中查無引用（以 grep 抽查，動態組 key 的情況未排除），錯字藏在裡面沒人發現 | 60 | M |
| 錯誤訊息撰寫模板 | 見 `62-alerts-errors-and-feedback.md` 62-6：「發生什麼＋為什麼＋怎麼辦」三段式 | 75 | S |

## 優先順序總表

| ID | 問題 | 嚴重度 | 信心 | 成本 | 建議排序 |
| --- | --- | --- | --- | --- | --- |
| 61-1 | zh-TW 錯字、錯用字（17 條） | P2 | 95 | S | 1 |
| 61-2 | en 文法與拼寫（15 條） | P2 | 92 | S | 2 |
| 61-3 | 中英文語意不一致（9 條） | P1 | 88 | S | 3 |
| 61-7 | 未翻譯殘留 | P2 | 80 | S | 4 |
| 61-10 | 按鈕文字收斂、關閉自動空格 | P2 | 70 | S／M | 5 |
| 61-4 | zh-TW 用詞表與少數派修正 | P1 | 72 | M | 6 |
| 61-5 | en 用詞表與少數派修正 | P2 | 68 | M | 7 |
| 61-8 | 直譯腔與非台灣用語 | P2 | 66 | M | 8 |
| 61-6 | 稱謂統一 | P3 | 55 | S | 9 |
| 61-9 | 標點與空格 | P3 | 45 | S–M | 10 |

## 成功指標與驗證方式

- **可機械驗證**：CI 腳本的違規數歸零並維持（禁用詞、半形標點、前後空白、全大寫）；用詞表中每個概念的「少數派」出現次數歸零。
- **翻譯品質**：en 修正後，請翻譯供應商回報「來源句不清楚」的提問數（修正前後各一輪）。
- **可用性**：找 5 位台灣使用者朗讀 10 則改寫前後的訊息，問「這是在說什麼、接下來你會做什麼」，答對率目標 ≥ 90%（對照 62 號報告的 20 則改寫）。
- **客服**：含「儀表版」「設備」「任務」等舊詞的客服回覆範本同步更新，避免文件與介面再次脫鉤。

## 未驗證／待確認

- 詞頻統計以「含該詞的字串數」計，未人工逐條確認語境；61-4、61-5 的少數派行號在修改時仍須逐條判斷（例如「連接」用於實體接線時是正確的）。
- 攤平腳本對行尾帶 `//` 註解的 4 行（L593、L2391、L2416、L2425）會誤併下一行，這 4 行未納入統計。
- 只審了 zh-TW 與 en；其餘 21 種語言是否繼承了 en 的問題（#18–#32）未驗證。
- 「無引用 key」為 grep 抽查結果，未排除以字串動態組合 key 的用法（例如 `monitor[errorCode]`）。
- `machine_status.2`、`.256`、`.512` 是否真的會顯示給一般使用者，未實測（不連機器）。
- antd `autoInsertSpace` 的全域關閉是否影響其他語言（日文、簡中）的既有版面，未驗證。
