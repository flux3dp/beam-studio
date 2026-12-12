# Beam Studio 產生器研究 · Atomm 雷射工具

**先做姓名禮物、相框、直尺、時鐘。** 姓名可同時改善連體字、吊牌和批次名單，相框與時鐘已有可擴充的幾何。直尺是小型新作品，能用數值驗證比例。另開一條圖像分層可行性研究，因為它在篩選後排名第一，但分色成功不代表每層都能拿起來組裝。

[七項優先設計與分層切割的實作、操作與驗收](../prd/generator-expansion.md) · [60 筆導出量快照](atomm-laser-2026-12-13.csv) · [擴充前的 50 款作品](../prd/generator-projects.md)

### 20 款如何排入開發

| 建議 | 數量 | 可以合併的需求 |
|---|---:|---|
| 先做 | 5 | 姓名禮物和連字共用一套文字處理。加上相框、直尺與時鐘，做成四個製作流程。 |
| 接續 | 9 | 花飾、切割與印切吊飾共用外框，兩款盒子共用內徑及接合計算。另擴充代碼、拼圖、紀念章及房牌。 |
| 先驗證 | 4 | 圖片分層先測輪廓連通，深度圖先驗遮罩，地圖先驗資料來源，造型拼圖先驗共邊。 |
| 暫緩 | 2 | 圖生 3D 和星圖分別依賴模型服務或本機推論、可信的天文資料。 |

**最值得先做的技術試驗**是圖片分層。使用三種自有測試圖，包括中心挖空的單色徽記、有細枝的三色圖和互不相連的多個色塊。分別測試色域合併、保留內孔及底板支撐。每層應能指出沒有支撐的部分，切換疊片和嵌片時不得產生重複割線。若無法證明每片可製作，先提供人工調整與問題定位，再開放自動分板。

## 取樣方式

2026-12-13（台北）開啟 [指定網址](https://www.atomm.com/creativetools/laser?sortType=export)，以 Laser、全部來源、無機種與書籤限制讀取首批 60 張卡。英文選單顯示 Exports，繁中稱「導出量」。另切到[繁中「熱門」](https://www.atomm.com/zh-hant/creativetools/laser)，記錄當時前 20 名。兩份都是一次觀察，沒有推估時間窗、活躍使用者、成功切割數或演算法權重。

- **E** 是指定網址的卡片次序。卡片數字經過四捨五入，表列使用同頁資料的 `exportCount`。例如 E13 的 6,260 低於 E14 的 8,271，保留站方次序。官方與社群依 `sourceLabel` 判讀，同一個人名可能出現在兩種來源。
- **產生器序** 保留能產生一項具體成品、結構、代碼、切割圖、深度圖或模型的工具，包括以 AI 輔助者。略過 E1–5 的通用影像前處理與 E7、12、14、20、22、25 的純風格轉換。這是本研究的篩選，Atomm 沒有提供這個榜單。取到 E31 即滿 20 個，其中官方 14 個、社群 6 個。
- **T** 是另外切換「熱門」後的次序，包含 7 個官方、13 個社群工具。此榜可能快速變動。英文工具名連回公開卡片或作者說明。功能依公開介紹與指南核對，未登入逐一匯出。表中「Beam 方案」均為設計建議，未經使用者或實物驗證。

## 指定網址篩出的 20 款產生器

「先做」指第一批可驗收作品。「接續」依賴已驗證的共用能力或組裝測試。「驗證」先做技術試驗。「暫緩」待前置條件明確再立案。

| 產生器序 | 原榜 | 工具與來源 | 匯出數 | Beam 方案與採用條件 |
|---:|---:|---|---:|---|
| 1 | E6 | [Layered Cutting Generator](https://atomm.com/creativetools/generator/layered-cutting/) · 官方 | 56,238 | 驗證 · 從選取影像進入「分層切割」。先讓人合併色域、切換疊片或嵌片，再逐層標出孤島和過窄處。三色圖要能對齊、抽出每層並看見無支撐區。 |
| 2 | E8 | [Flower Generator](https://atomm.com/creativetools/generator/flower/) · 官方 | 29,889 | 接續 · 共用 G01 字形與 G25 放射幾何。自訂花瓣數、葉序、莖寬、姓名沿莖或置於底牌。花心與字點皆須連到主體，原創曲線取代花種圖庫。 |
| 3 | E9 | [Name Gift Generator](https://atomm.com/creativetools/generator/nameplate/) · 官方 | 18,763 | 先做 · G01／02／03／08 按送禮用途導向單名、家庭或名單。選雕刻底牌、雙層吊牌或單片字，逐列顯示缺字與斷點，保留重名。 |
| 4 | E10 | [Cut Ornament Generator](https://atomm.com/creativetools/generator/ornament/) · 官方 | 13,884 | 接續 · 鑰匙圈與 G23 共用吊孔、外框和文字。讓使用者改外形比例、偏心位置與孔壁，檢查吊孔是否切穿輪廓。平面吊飾和插接件分開預覽。 |
| 5 | E11 | [Depth Map & Relief Generator](https://atomm.com/creativetools/generator/ai-emboss-generator/) · 官方 | 11,995 | 驗證 · 影像工具內比較深度、反轉與遮罩。只預覽相對深度，沒有材料條件時不能宣稱特定雕刻深度。 |
| 6 | E13 | [QR code Generator](https://www.atomm.com/creativetools/community/qrcode-generator) · 社群 · Lerry | 6,260 | 接續 · 延伸 QR／條碼。名單轉靜態碼、留白與最小模組提示、依輸出尺寸模擬後逐碼回讀，錯誤定位到列，保留既有變數模式。 |
| 7 | E15 | [3D Model Generator](https://www.atomm.com/creativetools/ai-3d-model-generator) · 官方 | 7,830 | 暫緩 · 圖片生成網格需模型服務或本機推論。先提供已持有模型的切片入口。點雲預覽不能證明可取得封閉實體。 |
| 8 | E16 | [Photo Frame Generator](https://atomm.com/creativetools/generator/frame/) · 官方 | 7,269 | 先做 · G15 增加相紙尺寸驅動、橫直、遮邊、選配題字和背板。顯示被遮區，提示過大零件或第二張板，不縮小相紙。 |
| 9 | E17 | [Puzzle Generator](https://atomm.com/creativetools/generator/puzzle-generator/) · 官方 | 7,173 | 接續 · 拼圖現有外形與圖片流程增加最小片寬、出血疊圖和鬆緊試片。更改行列後指出過窄的拼片。 |
| 10 | E18 | [Commemorative Coin Generator](https://atomm.com/creativetools/generator/commemorative-coin-generator/) · 官方 | 7,056 | 接續 · 圓杯墊、印章弧字和 G19 圓片定位可共用。做原創紀念章，提供上下弧文、序號、正反套準及自有圖。保持文字正向。 |
| 11 | E19 | [Connected Text](https://www.atomm.com/creativetools/community/connected-text) · 社群 · Lerry | 4,579 | 先做 · 與姓名共用 G01。保留詞間空白，可選字間短橋或底線，支援拖動補橋、標示孤立筆畫，無法連通就建議底牌。 |
| 12 | E21 | [Classic Map Generator](https://atomm.com/creativetools/generator/classic-map-generator/) · 官方 | 5,892 | 驗證 · 先以使用者有權使用的向量路網裁切，提供路寬下限、水域與橋接預覽。地理服務、資料署名與離線快取另評估。 |
| 13 | E23 | [Star Map Generator](https://atomm.com/creativetools/generator/star-poster/) · 官方 | 3,658 | 暫緩 · 星圖需日期、地點、時區、星表及投影。先驗證已知時地的星位，裝飾星點另標示，避免誤認成天文星圖。 |
| 14 | E24 | [Room Sign Generator](https://atomm.com/creativetools/generator/room-sign/) · 官方 | 3,108 | 接續 · G11 與名牌共用題字及安裝孔。加入房號、兩行雙語、字級優先順序、左／右指向，長字避開螺絲孔。 |
| 15 | E26 | [Ruler Generator](https://www.atomm.com/creativetools/community/ruler-generator) · 社群 · Creatac | 1,787 | 先做 · 新增 G51 直尺。有效量程、左右起算、中心零、雙制、閱讀窗、校驗線。超出板面時允許旋轉，禁止自動縮尺。 |
| 16 | E27 | [Irregular Shape Puzzle](https://atomm.com/creativetools/generator/irregular-shape-puzzle-generator/) · 官方 | 2,647 | 驗證 · 先支援自有封閉外框配一般拼縫，再研究物件形拼片。每條共邊只走一次，零碎片與穿插要列出位置。 |
| 17 | E28 | [Colorful Ornament Generator](https://atomm.com/creativetools/generator/colorful-ornament-generator/) · 官方 | 2,058 | 接續 · 與 E10 共用輪廓。支援圖層對準與出血、純雕刻／印切切換。按現有機種與流程提供可用輸出，保留向量外框。 |
| 18 | E29 | [ARC Box](https://www.atomm.com/creativetools/community/arc-box) · 社群 · GravCraft | 1,356 | 接續 · 盒子工具增加活鉸轉角與不等寬隔間，先輸入裝載物、帶入試片量測，標出彎曲帶與圖紋衝突。與 E31 共用尺寸模型。 |
| 19 | E30 | [Clock Generator](https://www.atomm.com/creativetools/community/clock-generator) · 社群 · Lerry | 1,335 | 先做 · G21 從機芯與指針反推面板。鎖軸孔、看背盒與掃掠圈、分別選擇刻度和字面工法。輔助輪廓不輸出。 |
| 20 | E31 | [Box Maker: Finger Joint Boxes](https://www.atomm.com/creativetools/community/box-maker) · 社群 · iamdjem | 1,317 | 接續 · 與 E29 整合至盒子及 G10。抽屜、異厚板、分隔清單、每板零件號。變更側板厚度仍須維持指定內徑。 |

若在相同首批樣本內改以匯出數直接降序，前 20 有 17 款重疊。E29、30、31 會被 E32 [彩色字吊飾](https://atomm.com/creativetools/generator/color-font-ornament-generator/)、E33 [蛋糕插牌](https://atomm.com/creativetools/generator/cake-topper/) 和 E34 [字母組合](https://atomm.com/creativetools/generator/monogram/) 取代。三者分別可併入吊飾、G06 與 G01。時鐘仍值得先做，因為已有 G21 且使用者明確點名。

## 指定網址原始前 20

前 20 中有 11 個符合本研究定義的產生器。其餘 9 個可以從影像編輯或 AI 生成進入，避免塞進作品選單。

| 原榜 | 工具 | 來源 | 匯出數 | Beam 入口或決策 |
|---:|---|---|---:|---|
| E1 | [Laser Prep](https://www.atomm.com/creativetools/laser-prep) | 官方 | 115,675 | 影像調整。按實際成品尺寸並排原圖與灰階、曲線和銳化結果。 |
| E2 | [Magic Eraser](https://www.atomm.com/creativetools/magic-eraser) | 官方 | 90,760 | 影像編輯。先沿用橡皮擦與去背，補選區修復前後對照。 |
| E3 | [AI Replace](https://www.atomm.com/creativetools/ai-replace) | 官方 | 88,981 | AI 生成。選區與保留區分開，套用前能退回原圖。 |
| E4 | [Design Extraction](https://www.atomm.com/creativetools/design-extraction) | 官方 | 84,531 | 影像編輯。透視校正、去背、描圖，僅處理有使用權素材。 |
| E5 | [AI Expand](https://www.atomm.com/creativetools/ai-expand) | 官方 | 80,082 | AI 生成。鎖住原圖範圍並標示延伸區。 |
| E6 | [Layered Cutting Generator](https://atomm.com/creativetools/generator/layered-cutting/) | 官方 | 56,238 | 影像分層試驗 |
| E7 | [Fine Line Style Transfer](https://www.atomm.com/creativetools/image-to-fine-line-converter) | 官方 | 42,262 | 影像／AI 細線。檢查最細線寬與斷線。 |
| E8 | [Flower Generator](https://atomm.com/creativetools/generator/flower/) | 官方 | 29,889 | 姓名花飾 |
| E9 | [Name Gift Generator](https://atomm.com/creativetools/generator/nameplate/) | 官方 | 18,763 | 姓名禮物 |
| E10 | [Cut Ornament Generator](https://atomm.com/creativetools/generator/ornament/) | 官方 | 13,884 | 吊飾共用輪廓 |
| E11 | [Depth Map & Relief Generator](https://atomm.com/creativetools/generator/ai-emboss-generator/) | 官方 | 11,995 | 影像深度試驗 |
| E12 | [Silhouette Style Transfer](https://www.atomm.com/creativetools/image-to-silhouette-converter) | 官方 | 10,224 | 影像剪影。先用閾值與描圖，讓人保留負空間。 |
| E13 | [QR code Generator](https://www.atomm.com/creativetools/community/qrcode-generator) | 社群 · Lerry | 6,260 | QR／條碼 |
| E14 | [Ballpoint Pen Style Transfer](https://www.atomm.com/creativetools/image-to-ballpoint-pen-drawing-converter) | 官方 | 8,271 | 影像／AI 筆觸。密度與實際大小並排。 |
| E15 | [3D Model Generator](https://www.atomm.com/creativetools/ai-3d-model-generator) | 官方 | 7,830 | 圖生模型另案 |
| E16 | [Photo Frame Generator](https://atomm.com/creativetools/generator/frame/) | 官方 | 7,269 | G15 相框 |
| E17 | [Puzzle Generator](https://atomm.com/creativetools/generator/puzzle-generator/) | 官方 | 7,173 | 拼圖 |
| E18 | [Commemorative Coin Generator](https://atomm.com/creativetools/generator/commemorative-coin-generator/) | 官方 | 7,056 | 紀念章 |
| E19 | [Connected Text](https://www.atomm.com/creativetools/community/connected-text) | 社群 · Lerry | 4,579 | G01 連體字 |
| E20 | [Abstract Line Art Style Transfer](https://www.atomm.com/creativetools/image-to-abstract-line-converter) | 官方 | 6,361 | 影像／AI 抽象線。簡化節點並預覽細節損失。 |

## 點名的房屋、展示架與模型切片

| 原榜 | 工具 | 來源 | 匯出數 | 採用方向 |
|---:|---|---|---:|---|
| E35 | [Christmas Village House Generator](https://www.atomm.com/creativetools/community/christmas-village-generator-pro) | 社群 · richard.mcquiston01 | 1,067 | G52 小屋的多棟排列與可拆底座 |
| E41 | [House Ornament Generator](https://atomm.com/creativetools/generator/house-ornament-generator/) | 官方 | 1,210 | G52 共用牆面、門窗及屋頂，不另開節慶版 |
| E43 | [Phone Stand Generator](https://www.atomm.com/creativetools/community/phone-stand-generator) | 社群 · mkk | 799 | G17 手機與平板的裝置包絡、走線 |
| E44 | [3D Model Layer Slicer](https://atomm.com/creativetools/generator/layer-slicer/) | 官方 | 1,197 | 獨立 2D 疊層流程，輸入現成模型 |
| E53 | [Super Stand Generator](https://www.atomm.com/creativetools/community/super-stand-generator) | 社群 · Robert.J | 649 | G17 擴成通用展示架，與相框共用尺寸 |
| E54 | [Card Stand Generator](https://www.atomm.com/creativetools/community/card-stand) | 社群 · Alex Rock | 619 | G17 卡片模式共用 G37 題字與批次 |

## 切換到「熱門」的前 20 款

此表的「次數」是卡片上顯示的匯出數原值或縮寫，非熱門分數。例 T9 的卡片數字為 0，仍排進此榜。前 20 裡有 6 款標題含 Ornament 或 Snowflake，另有 2 款倒數日曆。節慶產品集中，優先把姓名排版、鏤空及層板定位做成可跨季使用的功能。

| 熱門 | 名稱／連結 | 來源 | 次數 | Beam 方案與可多給的選項 |
|---:|---|---|---:|---|
| T1 | [3D Model Generator](https://www.atomm.com/creativetools/ai-3d-model-generator) | 官方 | 7.8K | 同 E15。先測試實際模型的孔洞與破面，再評估推論成本。 |
| T2 | [Irregular Shape Puzzle](https://atomm.com/creativetools/generator/irregular-shape-puzzle-generator/) | 官方 | 2.6K | 同 E27。以自有向量測試拼片分割，再做圖像辨識。 |
| T3 | [Color Font Ornament](https://atomm.com/creativetools/generator/color-font-ornament-generator/) | 官方 | 1.9K | G01 與吊飾共用連通檢查，新增字面與底板獨立配色。 |
| T4 | [Room Sign](https://atomm.com/creativetools/generator/room-sign/) | 官方 | 3.1K | 同 E24，從門牌擴成可替換的房名片，保留孔距。 |
| T5 | [House Ornament](https://www.atomm.com/creativetools/house-ornament-generator) | 官方 | 1.2K | 同 E41。支援可換立面、共用街道底座。 |
| T6 | [Christmas Countdown](https://atomm.com/creativetools/generator/advent-calendar-generator/) | 官方 | 741 | G10 隔板和 G13 流水號共用，天數、起日及格序可用於生日或活動。 |
| T7 | [Star Map](https://atomm.com/creativetools/generator/star-poster/) | 官方 | 3.7K | 同 E23。先檢查地點與時區，再顯示星圖。 |
| T8 | [Ruler Maker](https://www.atomm.com/creativetools/community/ruler-maker) | 社群 · xXIlRizzoXx | 19 | 已有角尺、量角器及多單位。G49、G51 共用比例鎖，增設對稱零點、有效長度與試刻校驗。 |
| T9 | [Gridfinity Base Plate](https://www.atomm.com/creativetools/community/gridfinity-base-plate-generator) | 社群 · Steve | 0 | 由 G10 獨立出可調網格底板。加抽屜死角避讓、殘邊置中、拼板與磁孔防碰撞。未驗證前不標相容。 |
| T10 | [Personalized Holiday Name Ornament](https://www.atomm.com/creativetools/community/personalized-holiday-name-ornament) | 社群 · Robert.J | 441 | G08 增加名單排版、換字等寬、雙層定位和重名件數。不採用馴鹿剪影。 |
| T11 | [Layered Ornament Maker](https://www.atomm.com/creativetools/community/layered-ornament-maker) | 社群 · Gajdó Creative | 7 | 疊片工具按層上色並顯示相鄰黏合區，新增單層抽換和缺料時替換層厚。 |
| T12 | [Laser Box Maker](https://www.atomm.com/creativetools/community/laser-box-maker) | 社群 · simone.carnio | 823 | E29／31 共用尺寸和接合。以內容物清單反推隔板與板耗，可鎖單一內徑。 |
| T13 | [Personalized Snowflake](https://www.atomm.com/creativetools/community/personalized-snowflake-generator) | 社群 · Lip | 15 | G25 以可重現種子控制分枝、旋轉及留白，保留姓名區，顯示最細處。 |
| T14 | [Christmas Countdown Chimney](https://www.atomm.com/creativetools/community/christmas-countdown-chimney-generator) | 社群 · Robert.J | 33 | 併 T6，改做可重排的日期抽格。輸入物品尺寸、取物方向、把手間距及換日卡。 |
| T15 | [Table Lamp Studio](https://www.atomm.com/creativetools/community/table-lamp-studio) | 社群 · iqbalexperience | 10 | 先做燈罩幾何。用圓環治具預覽肋片密度、透光分區，留換件空間與線槽避讓。 |
| T16 | [陀螺產生器](https://www.atomm.com/creativetools/community/spinning-top-generator) | 社群 · izxx | 205 | 教具方向，選軸徑、疊片順序和對稱配重，顯示幾何偏心量。旋轉性能須實測。 |
| T17 | [Snowflake Name Ornament](https://www.atomm.com/creativetools/community/snow-flake-generator) | 社群 · THE BUILDER | 420 | 同 T13。在同組外框內批次換姓名、日期與雙語字級，逐件提示重疊。 |
| T18 | [Felt and Wood Inlay](https://www.atomm.com/creativetools/community/inlay-generator) | 社群 · Kreativ Stuberl | 5 | E6 嵌片模式。每材獨立試片、相鄰件標號、孔隙及最小面積預警。 |
| T19 | [Super Stand](https://www.atomm.com/creativetools/community/super-stand-generator) | 社群 · Robert.J | 649 | 同 E53。G17 讓相框尺寸直接帶入，切換橫直向驗算支點、底腳和遮擋。 |
| T20 | [Box Maker](https://www.atomm.com/creativetools/community/box-maker) | 社群 · iamdjem | 1.3K | 同 E31。重新分隔後維持指定抽屜淨寬，板材異厚時列出變動面。 |

## 社群工具值得超越的地方

下列基準依作者公開介紹或指南。右欄列出 Beam 可以驗收的改善，沒有把作者未提及的功能直接認定為缺少。

| 參考工具 | 已有能力 | 更有用的下一步與失敗處理 |
|---|---|---|
| [QR](https://www.atomm.com/creativetools/community/qrcode-generator) | 樣式、標誌、容錯、外框、吊孔、條碼與匯出 | 小量訂單可在一般 2D 文件貼名單。模擬輸出逐列解碼，與原字串比對，失敗列顯示建議放大尺寸。不得把模擬成功稱為實物可掃。 |
| [連字](https://www.atomm.com/creativetools/community/connected-text) | 英文字距、加粗、連接字點、鏡像、件數 | 顯示 CJK 與多詞的孤島和薄頸，點擊斷點選「短橋／底線／底牌」，可手調端點。保留單字之間的負空間。 |
| [直尺](https://www.atomm.com/creativetools/community/ruler-generator) | 標準與閱讀尺、常用長度、圓角、題字及自有圖 | 量程獨立於外長，雙邊公英制、中心零、反向、比例與校驗。輸出前放大首尾刻度，滿版仍鎖 1:1。 |
| [ARC Box](https://www.atomm.com/creativetools/community/arc-box) | 活鉸、指接、不等寬隔板、蓋面、試片、割縫與開闔圖 | 將鉸鏈試片的實測半徑套回設計，標示禁雕帶並可移動圖案。跨彎折區時不能只用警告放行。 |
| [時鐘](https://www.atomm.com/creativetools/community/clock-generator) | 多種面形、時分刻度、數字、貼字、軸孔及 3D 指針 | 輸入實物機芯與五金，驗算露牙量和掃掠高度。平面印字可與指針投影重疊，只有立體干涉才阻擋。 |
| [指接盒](https://www.atomm.com/creativetools/community/box-maker) | 內外尺寸、蓋、抽屜、隔板、間隙與分板 | 各面選板厚，裝載物和抽屜數量反推殼體。改一組板厚時比較原本和剩餘淨空，不能容納就定位到格。 |
| [村屋](https://www.atomm.com/creativetools/community/christmas-village-generator-pro) | 三種屋形、批次姓名、牆面、開窗、燈座與榫接 | 用可換正立面、連棟基座和可拆檢修板構成原創街景。連棟前檢查鄰屋出簷、線槽和燈座開口。 |
| [手機架](https://www.atomm.com/creativetools/community/phone-stand-generator) · [通用架](https://www.atomm.com/creativetools/community/super-stand-generator) · [卡片架](https://www.atomm.com/creativetools/community/card-stand) | 已分別提供傾覆檢查與走線、多款架型與試片、雙片插接與題字 | 以物件而非架型起步，同時比較橫直兩態、含殼厚度、插頭長寬與線材彎折餘量。卡片長字提供縮排或換行，保留手動鎖定的最小字高。 |

## 可重用能力和技術邊界

以下以本機 `simon` 工作樹（基底 `ad5745739`，含未提交的 Projects）為準，並非已發布版本。下列路徑均相對於 [web](../../packages/core/src/web/)。

| 領域 | 可沿用的程式 | 缺口 |
|---|---|---|
| 作品與快捷工具 | [工具設定](../../packages/core/src/web/app/components/Generators/generators.config.tsx)、[作品分類](../../packages/core/src/web/app/components/Generators/Projects/catalog.ts)、[預覽與表單](../../packages/core/src/web/app/components/Generators/Projects/ProjectDialog.tsx) | 桌面 8、手機 7 個快捷工具，另有 10 類 50 款作品。需補條件式選項和選配文字，不把每種樣式都變成新卡。 |
| 修圖與風格 | [影像動作](../../packages/core/src/web/app/components/beambox/RightPanel/ActionsPanel.tsx)、[影像編輯](../../packages/core/src/web/app/components/ImageEditPanel/index.tsx)、[AI 設定](../../packages/core/src/web/helpers/api/ai-image-config.ts) | 可沿用現有影像操作。指定模型、局部修復與授權需個別驗證。 |
| 多層視覺 | [分階描圖](../../packages/core/src/web/helpers/potrace/Posterizer.ts)、[深度來源](../../packages/core/src/web/app/svgedit/stl/photoTo3d/depthSource.ts)、[內雕 STL](../../packages/core/src/web/app/svgedit/operations/import/importStl/index.ts) | E6 做平面分色、E11 產生深度、E15 生成模型、E44 切既有模型。只有零件編號、排版、定位及逐層檢視可共用。 |
| 代碼與標牌 | [代碼](../../packages/core/src/web/app/components/dialogs/CodeGenerator/index.tsx)、[變數](../../packages/core/src/web/helpers/variableText.tsx)、[弧文](../../packages/core/src/web/app/components/dialogs/StampGenerator/builders/buildText.ts)、[杯墊及名牌](../../packages/core/src/web/app/components/dialogs/RecipeGenerator/recipes.ts) | 保留 Promark 變數資料，增加一般文件靜態批次。弧文只共用排版，避免把印章鏡像帶進紀念章。 |
| 拼圖與印切 | [拼圖版型](../../packages/core/src/web/app/components/dialogs/PuzzleGenerator/puzzleTypes.config.ts)、[印切輪廓](../../packages/core/src/web/app/components/dialogs/PrintAndCut/utils/computeContourPathD.ts) | 矩形、圓形、六角形、心形與照片已有。任意外框裁切和每片都是獨立造型是兩種難度。 |
| 組裝 | [盒型](../../packages/core/src/web/app/components/boxgen/boxTypeOptions.ts)、[盒體資料](../../packages/core/src/web/helpers/boxgen/boxKitData.ts)、[工作室作品](../../packages/core/src/web/app/components/Generators/Projects/Workshop/storage.ts) | 盒體目前綁定六種面。相框、斜屋頂與切片需有自己的零件關係。 |

## 原創設計與決策依據

採用使用者任務、尺寸限制和製作問題。所有新輪廓由幾何規則或使用者有權使用的輸入產生。避免沿用競品的角色、剪影、花瓣曲線、立面比例、裝飾組合、選項命名與順序。外部指南只用來確認基準。每款保留草圖來源、參數定義與使用素材的授權記錄。評審時同看預設成品、改參數結果及拆件圖，若和既有款式過度相似就重做輪廓或構造。

排序先看可解決的反覆工作，再看現成程式與實體驗證成本。E6 很熱門，仍需測單層連通性。E30 排名較後，卻可直接沿用 G21。評估指標用首件完成時間、尺寸錯誤、匯入後手動修圖次數與試切一次裝配成功率。它們是待量測指標，沒有假設已改善。
