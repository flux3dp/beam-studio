# Beam Studio 產生器開發建議

建議先做 **G01 連字切割與交界刻線**，再用同一套文字處理支援 **G02 多人姓名吊飾與掛牌** 和 **G03 批次席卡與姓名吊牌**。三者分別解決單一字組切完會散、多人名字難以排成一件作品，以及整批訂單逐件調整外框的問題。

## 熱門度怎麼看

2026 年 12 月 12 日於 [Cuttle 精選範本](https://cuttle.xyz/templates) 選取 **Cut** 與 **Popular**，依當下顯示次序計算名次，包含官方和創作者作品。切換篩選不會改變網址，重查時需重新選取。抽樣前 50 筆，另查盒類與加工治具。公開頁未揭露計分方式、統計期間或各款下載數，名次只能反映這次觀察。

- 前五名有四款家庭姓名吊飾，分別是[第 1 名 姓名填字吊飾](https://cuttle.xyz/@cuttle/Family-Names-Crossword-Ornament-fNtqgpy5ir5X)、[第 2 名 全家姓名聖誕樹](https://cuttle.xyz/@cuttle/Family-Names-Christmas-Tree-Ornament-3TGvZj8E49p7)、[第 3 名 連字刻線姓名樹](https://cuttle.xyz/@cuttle/Weld-Score-Family-Names-Christmas-Tree-Ornament-daSRvZqV5HP1)和[第 5 名 家庭姓名雪花](https://cuttle.xyz/@cuttle/Family-Names-Snowflake-Ornament-oSYuMBPM1WPk)。另外一款是[第 4 名 寵物肉球吊飾](https://cuttle.xyz/@cuttle/Paw-Ornament-irWGANS1uLkF)。
- 前 50 款中有 **29 款**標題含獨立英文單字 Ornament，**15 款**含 Name 或 Names。兩組會重疊。十二月樣本偏向節慶商品，因此第一批要同時驗證非節慶的席卡與掛牌。
- [第 9 名 連成一體的文字](https://cuttle.xyz/@cuttle/Connected-Text-29M9IXUSr5yr)和[第 10 名 焊接文字並保留刻線](https://cuttle.xyz/@cuttle/Weld-And-Score-Text-0mo43Tqt06xc)顯示，顧客可以在合併字形時保留字母交界的刻線。這項能力能直接支援吊飾、鑰匙圈與插牌。
- [玩具與拼圖](https://cuttle.xyz/templates/toys-and-puzzles)中，姓名嵌字拼圖列第一。[盒類](https://cuttle.xyz/templates/laser-cut-boxes)與[工具及測試](https://cuttle.xyz/templates/tools-and-testers)的首款分別是活動上蓋盒和鉛筆雕刻治具。後兩者可另找工作室驗證。

## Beam Studio 現況

以 `simon` 分支工作區的[產生器清單](../packages/core/src/web/app/components/Generators/generators.config.tsx)為準。一般桌面版有八款，手機版有七款。內雕模式僅在既有開發條件下提供材料測試。

| 現有產生器 | 已提供的功能 | 建議方向 |
| --- | --- | --- |
| 盒子 | 內外尺寸、板厚、榫接、切縫補償、上蓋 | G09、G10 延伸既有盒體 |
| QR Code 與條碼 | 文字或網址轉為 QR Code，另有多種條碼 | 保留目前工具，未列入第一批 |
| 拼圖 | 矩形、圓形、六角形與心形拼圖，可放入照片 | G05 改由字形決定拼圖片 |
| 鑰匙圈 | 多種外形、文字、圖案與吊孔 | G04 做鏤空結構，G08 做雙層定位 |
| 印章 | 圓形、橢圓、方形、矩形版型與文字邊框 | 這次樣本不足以優先增加印章工具 |
| 杯墊 | 圓形或圓角方形，葉片圖案與單行文字 | 沿用既有圖案與文字，不另做同類工具 |
| 名牌 | 單行文字自動配合尺寸，可加兩個安裝孔 | G02、G03 處理多個名字的不同需求 |
| 材料測試 | 以格狀試片比較加工設定，支援的項目依機種而異 | G07 另做工件定位，避免和參數測試混淆 |

[文字焊接](../packages/core/src/web/helpers/path/weldPath.ts)會做布林聯集。[變動文字](../packages/core/src/web/app/components/dialogs/VariableTextSettings.tsx)可替換 CSV 欄位。這兩個功能可以沿用。[精選專案](../packages/core/src/web/helpers/projectTemplates/fluxPicks.ts)則是可編輯的既有設計。單純更換插圖或節慶圖案可直接提供範本，需要依輸入重算幾何、定位或分件時才適合做產生器。

## 十項開發建議

G01 至 G07 是新產生器，G08 至 G10 是現有工具的新模式。編號供團隊追蹤，優先次序兼顧 Cuttle 的熱門程度、Beam Studio 的缺口與可共用的開發成果。

### G01 連字切割與交界刻線

新產生器，參考 [第 9 名 連成一體的文字](https://cuttle.xyz/@cuttle/Connected-Text-29M9IXUSr5yr)、[第 10 名 焊接文字並保留刻線](https://cuttle.xyz/@cuttle/Weld-And-Score-Text-0mo43Tqt06xc)、[第 17 名 連字姓名牌](https://cuttle.xyz/@cuttle/Connected-Text-Name-Tag-SsrNd9MQW7TI)。

- **目前缺口**　已有 Weld Text，可合併輪廓。字母之間留有空隙時，仍要手動移動，點和重音也可能脫落。
- **第一版**　調整字距、細橋寬度和最小筆畫，輸出連成一片的外框及可選的交界刻線。
- **驗收案例**　測試 Lily、Zoë、陳小安。外框必須連通，保留字孔。無法接合時標示斷點並建議改用底板。

### G02 多人姓名吊飾與掛牌

新產生器，參考 [第 1 名 姓名填字吊飾](https://cuttle.xyz/@cuttle/Family-Names-Crossword-Ornament-fNtqgpy5ir5X)、[第 2 名 全家姓名聖誕樹](https://cuttle.xyz/@cuttle/Family-Names-Christmas-Tree-Ornament-3TGvZj8E49p7)、[第 3 名 連字刻線姓名樹](https://cuttle.xyz/@cuttle/Weld-Score-Family-Names-Christmas-Tree-Ornament-daSRvZqV5HP1)、[第 5 名 家庭姓名雪花](https://cuttle.xyz/@cuttle/Family-Names-Snowflake-Ornament-oSYuMBPM1WPk)、[第 8 名 姓名填字禮物盒](https://cuttle.xyz/@cuttle/Family-Names-Crossword-Present-mYozbZwmhq63)、[第 15 名 姓名填字掛牌](https://cuttle.xyz/@cuttle/Family-Names-Crossword-Sign-kpSUsC1fI6XZ)。

- **目前缺口**　名牌與鑰匙圈處理個別名字，難以把整份名單編成一件作品。
- **第一版**　輸入姓名、年份、總寬與吊孔。先做按字寬排列的樹形或分行掛牌，再加入填字交叉版。
- **驗收案例**　無共用字、重名或中英混排時仍須容納全部姓名。只在共用字吻合時交叉，避免任一名稱被捨棄。

### G03 批次席卡與姓名吊牌

新產生器，參考 [第 6 名 聖誕襪名牌](https://cuttle.xyz/@cuttle/Stocking-Tags-7pAoHPuvL0YT)、[第 17 名 連字姓名牌](https://cuttle.xyz/@cuttle/Connected-Text-Name-Tag-SsrNd9MQW7TI)、[第 21 名 婚禮姓名席卡](https://cuttle.xyz/@cuttle/Wedding-Name-Place-Cards-qdh5887afHEo)、[第 29 名 姓名杯緣識別夾](https://cuttle.xyz/@cuttle/Name-Drink-Marker-Clips-pPQGoIITLdeW)。

- **目前缺口**　變動文字可替換 CSV 內容，但每一筆都需要不同外框、尺寸和擺放位置。
- **第一版**　貼上清單或匯入 CSV，指定字高、最大寬度及板材大小。依各列重算外框，依序排到不同畫布。
- **驗收案例**　輸入 30 筆，包含重名、空列和超長姓名。保留重名，列出略過的空列，成品互不重疊且不超出板材。

### G04 寵物鏤空吊飾

新產生器，參考 [第 4 名 寵物肉球吊飾](https://cuttle.xyz/@cuttle/Paw-Ornament-irWGANS1uLkF)、[第 14 名 狗骨頭吊飾](https://cuttle.xyz/@cuttle/Dog-Bone-Ornament-cXwOVGL9s9IY)、[第 24 名 貓臉吊飾](https://cuttle.xyz/@cuttle/Cat-Face-Ornament-BzJstQ9pgrny)。

- **目前缺口**　鑰匙圈已有寵物外形。缺口是姓名能成為外框的一部分，且內部留白仍可辨識。
- **第一版**　提供肉球、骨頭、貓臉三個輪廓。設定吊孔、名字和外框寬度，讓姓名兩側接到框上。
- **驗收案例**　短名與長名都要避開吊孔。分離筆畫無法接合時，提供改用雕刻字的預覽。

### G05 姓名嵌字拼圖

新產生器，參考 [第 19 名 姓名嵌字拼圖](https://cuttle.xyz/@cuttle/Name-Puzzle-cuhgyU5lJ7Mo)。

- **目前缺口**　現有拼圖將圖片切成互扣小片。姓名拼圖需要獨立字塊與相配的凹槽。
- **第一版**　設定姓名、字體、字高、間隙和板厚，分別輸出字塊、鏤空面板及背板。
- **驗收案例**　以 ANNA 和 BOB 測重複字、字孔和配對數量。第一版限支援的字形，無法成塊的字要明確提示。

### G06 蛋糕插牌

新產生器，參考 [第 31 名 蛋糕插牌](https://cuttle.xyz/@cuttle/Cake-Topper-Generator-Lq1sMetUmSul)、[第 46 名 愛心與尾飾文字](https://cuttle.xyz/@cuttle/Text-with-Tails-and-Hearts-X1Q5z2WokOyO)。

- **目前缺口**　現有文字工具能畫出字樣，仍需自行補插腳、檢查支撐位置和連接處。
- **第一版**　套用 G01，設定上、下行文字、總寬和一支或兩支插腳。讓預覽顯示整件輪廓。
- **驗收案例**　改變字寬後，插腳必須跟著移動、與字相連。偏離輪廓時禁止直接產生。

### G07 批次雕刻定位治具

新產生器，參考 [第 44 名 鉛筆雕刻治具](https://cuttle.xyz/@cuttle/Pencil-Engraving-Jig-EtKjBxWolxdS)。

- **目前缺口**　材料測試比較加工參數，變動文字替換內容。兩者都不會依工件形狀建立定位板。
- **第一版**　先支援鉛筆與矩形吊牌。設定工件尺寸、行列和偏移，同時產生定位板及對應圖文位置。
- **驗收案例**　每個槽位需有相同序號的圖文位置，兩張畫布使用同一原點。實測對位前先以廢料校樣。

### G08 雙層姓名鑰匙圈

擴充鑰匙圈，參考 [第 12 名 分層鑰匙圈](https://cuttle.xyz/@cuttle/Layered-Keychain-raPMzJ6Otltm)、[第 22 名 鑰匙圈](https://cuttle.xyz/@cuttle/Keychain-Generator-j0lMJaBnDHn0)。

- **目前缺口**　已有文字輪廓、裝飾與吊孔。可補上分層切割後的組裝定位。
- **第一版**　依姓名建立面層與外擴背板。自動避開吊孔，另提供對位刻線及每筆名單的配對標記。
- **驗收案例**　改動字距後，面層不得穿出底板，孔位保持淨空。兩層輸出數量一致。

### G09 活動上蓋盒

擴充盒子，參考 [第 39 名 活動上蓋盒](https://cuttle.xyz/@cuttle/Hinged-Lid-Box-rTDUUz652dVO)。

- **目前缺口**　盒子產生器已有板厚、接合、切縫補償與上蓋選項。缺口是可以開合的轉軸。
- **第一版**　沿用盒體尺寸，加入轉軸位置、轉動間隙和上蓋缺口，顯示開蓋方向與裝配預覽。
- **驗收案例**　在不同板厚下檢查蓋板與側板干涉。完成兩種厚度的組裝、開合實測後再開放預設值。

### G10 可調式分格收納盒

擴充盒子，參考 [第 59 名 分格收納盒](https://cuttle.xyz/@cuttle/Box-With-Dividers-LFERvnBMrvVE)。

- **目前缺口**　基礎盒體沒有依各格尺寸自動分配的交叉隔板。
- **第一版**　指定內徑、行列、板厚與各格寬度，產生縱橫隔板、嵌槽及編號。先支援等分，再支援自訂。
- **驗收案例**　以二乘三及不等寬分格驗證可用內徑。扣掉隔板後空間不足時，說明最小尺寸。

## 開發順序與驗證

1. **先做 G01、G02、G03。** 先測一個名字能否切成一片，再測多人共用一件作品，以及每個名字各出一件。先用非節慶版型驗證，季節外框可以替換。
2. **再做 G04、G05、G06。** G04 和 G06 沿用連字與外框檢查。G05 需另做字塊、背板和間隙測試，可獨立試作。
3. **找接單工作室驗證 G07，讓 G08 至 G10 留在原產生器。** 先量測治具重複對位與組裝時間。分格和轉軸須通過實際組裝，避免僅看預覽就放行。

建議邀請個人創作者、活動接單者與小型工作室，分別試做一件中英混合掛牌、30 張婚禮席卡和一批同尺寸工件。與現行手動做法比較首次完成時間、需要手動修補的比例、遺漏或重複件數、板材使用率及試做成功率。節慶過後再依相同條件重查排序，決定吊飾和全年需求的投入比例。
