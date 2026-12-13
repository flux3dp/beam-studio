# PRD：跨圖層群組

> 本文為 `cross-layer-group.md` 的繁體中文翻譯；英文版為正本，有出入時以英文版為準。

| | |
|---|---|
| **狀態** | 已於 PR #1085 實作（2026-12）。與多畫布合併時限定在單一畫布內（2026-12-12，§7.9）。已修正 Auto Fit 整批套用（2026-12-13，§7.6）。跨圖層群組的傾斜選取外框未做（§10.1）；後續事項見 §11。 |
| **作者** | 產品與軟體團隊 |
| **建立日期** | 2026-12-03 |
| **目標產品** | Beam Studio 桌面版（Electron）與網頁版。所有機型。僅限 2D 畫布。 |
| **負責領域** | 畫布選取與群組 |
| **相關程式碼** | 群組／解散：`packages/core/src/web/app/svgedit/group/group.ts`（`groupSelectedElements`、`ungroupSelectedElement`，由本功能從 `svgcanvas.ts` 搬出）、`app/svgedit/group/ungroup.ts`、`app/svgedit/group/crossLayerGroup.ts`；選取：`app/svgedit/selection/SelectionManager.ts`、`app/svgedit/interaction/mouse/index.ts`；面板狀態：`app/stores/selectedElementStore.ts`；剪貼簿：`app/svgedit/operations/clipboard/actions/paste.ts`；圖層查詢：`helpers/layer/layer-helper.ts`；畫布範圍：`app/svgedit/canvases/scope.ts`、`app/svgedit/canvases/canvasManager.ts`；載入白名單：`packages/core/public/js/lib/svgeditor/sanitize.js` |

---

## 1. 摘要

目前把不同圖層的物件群組起來，會讓所有物件搬進同一個圖層，切割外框和雕刻填充因此用到同一組雷射參數。這個功能讓群組不必搬動任何物件：每個成員留在自己的圖層，只在 attribute 上帶一個共用的群組 id。選到任一成員時，透過既有的多選（暫時群組）流程選起全部成員，所以移動、縮放、旋轉、對齊、Array、Offset、To Image、Smart Nest、Auto Fit 都不需要新的幾何程式。

這是小補丁。場景模型、圖層與群組的完整解耦仍是之後的專案，這裡不開始做。

## 2. 背景與現況

- **圖層就是 DOM parent。** 物件的圖層是它的 `g.layer` 祖先（`helpers/layer/layer-helper.ts:35`，`getObjectLayer`）。一個 `<g>` 群組只能活在一個圖層裡。
- **群組會合併圖層。** `groupSelectedElements`（本功能之前在 `app/svgedit/svgcanvas.ts`，現在在 `app/svgedit/group/group.ts`）在最上層的選取圖層建立 `<g>`，把所有選取物件搬進去。它在每個子物件記下 `data-original-layer`，`ungroupElement`（`app/svgedit/group/ungroup.ts:53`）解散時會搬回原圖層，但群組存在期間成員共用同一層的參數。
- **多選本來就是跨圖層群組。** `tempGroupSelectedElements`（`app/svgedit/selection/SelectionManager.ts:161`）把選取物件搬進 `svgcontent` 底下的暫時 `<g data-tempgroup>`，並在每個物件記下 `data-original-layer` 與 `data-next-sibling`。`ungroupTempGroup`（`SelectionManager.ts:349`）把群組的 transform 推給子物件，再把每個物件放回原圖層原位置。`getObjectLayer` 會退回讀 `data-original-layer`，所以顏色、鎖定判斷、圖層面板對暫時群組的成員都已經能運作。
- **需求列的五個動作在多選下都已經有。** `app/components/beambox/RightPanel/ActionsPanel.tsx` 的 `renderMultiSelectActions` 提供 Offset、Array、Convert to Image、Smart Nest、Auto Fit。
- **沒有「進入群組編輯」。** `dblClick`（`app/svgedit/interaction/mouse/index.ts:1464`）只處理文字與 text-on-path。對使用者來說，巢狀只有一個意義：解散一次剝一層。
- **貼上本來就會還原圖層。** `Clipboard.ts:57` 複製時記下 `data-origin-layer`，貼上超過一個元素時 `paste.ts:136` 會把每個複本放回該圖層。

2026-12-03 於 web 編輯器（Chrome 158）量測原生 `getBBox()`：

| 情境 | 成員 bbox | 父層 `<g>` bbox |
|---|---|---|
| 成員在 `display="none"` 的圖層裡 | 真實幾何 | 不適用 |
| 成員在可見的 `<g>` 裡，成員自己 `display="none"` | 全為零 | 不含該成員 |
| 成員在可見的 `<g>` 裡，成員自己 `visibility="hidden"` | 真實幾何 | 包含該成員 |

## 3. 目標與非目標

### 目標

- 群組不同圖層的物件時，不改變任何物件的圖層。
- 跨圖層群組在選取、transform 與上述五個動作上表現得像一個物件。
- 群組可以巢狀；解散只移除一層。
- 檔案仍可被舊版開啟，舊版看到的是位於正確圖層、未群組的物件。

### 非目標

- 不改同圖層的 `<g>` 群組。
- 不改工作輸出、`svg-laser-parser.ts` 或任何後端。
- 不做傾斜的選取外框。跨圖層群組的角度會以數字記住（§7.8），但取消選取再選回來，外框是水平的，和任何多選一樣，寬高也是水平外框的寬高。
- 不改堆疊順序規則。成員在選取期間浮到最上層，和多選一樣。
- 不做跨畫布的群組（[multi-canvas.md](multi-canvas.md)）。群組屬於正在編輯的畫布（§7.9）。
- 內雕（3D 畫布）不在範圍內；它不使用暫時群組。
- 場景模型重寫。

## 4. 情境

- **S1 跨圖層群組。** 選取兩個以上圖層的物件後群組。每個物件留在原圖層。
- **S2 選取群組。** 點選或框選任一成員，全部成員被選取。
- **S3 解散。** 剛好選到一整個跨圖層群組時，解散移除最外層。
- **S4 巢狀群組。** 把跨圖層群組和其他物件再群組；解散後內層群組保持完整。
- **S5 鎖定與隱藏圖層。** 鎖定或隱藏圖層的成員會跟著群組一起動；這兩種圖層只是讓裡面的物件無法被直接點選。
- **S6 複本。** 貼上、再製、Array 產生各自獨立的群組。
- **S7 群組動作。** Offset、Array、Convert to Image、Smart Nest、Auto Fit。
- **S8 存檔再開啟**，包含用舊版開啟。
- **S9 多張畫布。** 把群組的其中一個圖層移到另一張畫布，或複製整張畫布。

## 5. 驗收條件

共同前置：圖層 A（切割參數）有一個矩形，圖層 B（雕刻參數）有一個橢圓和一段文字。

**S1.** 選取矩形與橢圓，按群組（物件面板、右鍵選單，或 Cmd/Ctrl+G）。
- 圖層面板仍顯示矩形在 A、橢圓在 B，各自為圖層顏色。
- 輸出的工作中，矩形使用 A 的參數，橢圓使用 B 的參數。
- 復原後是兩個無關的物件；重做後再次成群。
- 邊界：選取物件全在同一圖層，且沒有任何一個已屬於跨圖層群組：照舊建立 `<g>`。
- 邊界：選取全在同一圖層，但其中有跨圖層群組的成員：走 attribute 群組，不建 `<g>`。

**S2.** 取消選取後點矩形。
- 兩個物件一起被選取，只有一個外框；物件面板顯示合併後的 x/y/w/h。
- 只框到橢圓也會選到兩個。
- 對圖層 A 執行「選取圖層內全部」會選到矩形與橢圓。
- 對已選取群組的成員 Shift+點擊，整個群組移出選取。
- 對未選取的群組成員 Shift+點擊，整個群組加入選取。
- 邊界：圖層 A 由下到上是 a1、a2、a3；a1、a2 與圖層 B 的 b1 成群。選取該群組再加選另一個物件，然後 Shift+點擊 b1：群組移出選取，圖層 A 仍是 a1、a2、a3。改變選取不會改變堆疊順序。

**S3.** 選取群組時，物件面板與右鍵選單提供「解散群組」。
- 解散後兩個物件仍以一般多選的狀態被選取；之後點其中一個只選到那一個。
- 選取內容是「一整個群組加上其他東西」時，提供的是群組而不是解散。

**S4.** 群組 {矩形, 橢圓}，再把它和文字群組。
- 點三者任一個都會選到三個。
- 解散一次：點文字只選到文字；點矩形選到矩形與橢圓。
- 作為跨圖層群組成員的 `<g>` 群組維持是 `<g>`。

**S5.** 群組矩形與橢圓後鎖定圖層 B。
- 點橢圓仍然選不到東西：鎖定圖層不能被點選。
- 點矩形會選到兩個；外框與 x/y/w/h 涵蓋兩者，橢圓跟著矩形移動、縮放、旋轉。
- B 鎖定期間執行群組或解散，橢圓的群組關係也會更新。
- 改成隱藏圖層 B：點矩形會選到兩個。橢圓保持不可見，外框與 x/y/w/h 包含它，並隨矩形移動、縮放、旋轉。顯示 B 後，橢圓出現在變換後的位置。

**S6.** 複製貼上群組、再製（Alt+拖曳、Cmd/Ctrl+D），以及執行 2×2 的 Array。
- 每個複本自成一個群組：點複本只選到該複本的成員，不會選到原本的。
- 每個複製出來的成員和來源在同一個圖層。
- 每個複本保留巢狀結構。
- 從圖層面板複製群組所在的圖層（全部選取）：複本自成一個群組、巢狀結構相同，選取複本不會選到原件。
- 邊界：只複製群組的部分圖層：只有複本彼此成群。單一圖層的複本不屬於任何群組。原件在各種情況下都仍是一個群組。

**S7.** 選取群組時，Offset、Array、Convert to Image、Smart Nest、Auto Fit 都可用且能完成。會取代或複製成員的結果，成員留在來源圖層，每個結果複本仍然成群。
- 選取含點陣圖和向量的群組，用 Auto Fit 對齊三個輪廓。調整尺寸與角度後快速按兩次套用，只應產生一批結果。重新選取每個群組檢查角度，包括從 170° 轉到 −170° 的情況。復原一次應還原原件，重做一次應還原所有位置、角度和共用影像。剪貼簿和下一次貼上位移維持原狀。套用失敗不得留下部分複本或歷史紀錄。變更選取、畫布或文件後，舊預覽失效。
- 均分：三個物件排成一列，中間是含有旋轉 90° 成員的群組。群組以畫布上看到的外框中心來均分，水平與垂直皆然。
- 全畫布的 Smart Nest（開啟後取消選取，按開始），群組有成員在隱藏或鎖定圖層：群組當成一個物件擺放，該成員一起移動、維持隱藏並留在原圖層，一次復原即可把所有成員放回。

**S8.** 存成 `.beam` 再開啟：群組行為和存檔前相同。用上一個釋出版本開啟：所有物件都在正確的圖層，未群組。

**S9.** 文件有 Front 與 Back 兩張畫布。在 Front 上，把圖層 A 的 a1、a2 和圖層 B 的 b1、b2 組成一個群組，再把圖層 B 移到 Back（圖層面板的「移至畫布」）。
- 在 Front 點 a1 只選到 a1、a2；在 Back 點 b1 只選到 b1、b2。外框、x/y/w/h 與所有群組動作都只涵蓋目前畫布上的成員。
- 取消選取後，每個物件都回到自己的圖層，不會換到別張畫布。
- 復原這次移動，或把圖層 B 移回 Front：點四個物件中的任何一個，都會再次選到全部四個。
- 邊界：某張畫布上只剩一個成員時，它在那裡就像未群組的物件。
- 複製含有群組的畫布：複本自成一個群組、巢狀結構相同；即使之後把複製出來的圖層移到來源畫布，也不會和原件併成一組。

## 6. 不得改變

| 共用檔案／函式 | 呼叫者與必須維持的行為 |
|---|---|
| `group/group.ts` `groupSelectedElements`（原為 `svgCanvas` 的方法；已從 `svgcanvas.ts` 與 `ISVGCanvas` 移除） | `ObjectPanel.tsx`、`Workarea.tsx` 右鍵選單、`menuActions.ts` GROUP、`StandardToolbar/commands.ts`：同圖層選取仍產生 `<g>` 並選取它。`postImportElement.ts:38`：匯入的元素仍包成 `<g>`。`convertGroupToImage.ts:71`（`isSubCmd = true`）：圖片在同一圖層時仍回傳 `{ command, group }`。跨圖層群組時 `group` 是暫時群組，所以回傳的形狀不變。 |
| `group/group.ts` `ungroupSelectedElement`（同樣搬出） | `ObjectPanel.tsx`、`Workarea.tsx`、`menuActions.ts` UNGROUP、`StandardToolbar/commands.ts`：選到 `<g>` 或 `<use>` 時照舊解散或拆解。 |
| `SelectionManager.multiSelect` | 36 個檔案約 80 個呼叫點。對沒有群組 id 的元素，選取結果就是傳入的清單。`autoFit/apply.ts:120` 與 `SvgNestButtons.tsx:209` 會重新選取它們的結果。 |
| `SelectionManager.addToSelection`、`selectOnly` | 不改。程式內單選群組成員仍是單選。 |
| `SelectionManager.tempGroupSelectedElements`、`ungroupTempGroup`、`removeFromTempGroup` | 沒有群組 id 且在可見圖層的成員，行為不變。內雕仍跳過暫時群組。對未群組物件 Shift+點擊只移出該物件，各圖層的堆疊順序不變；移出群組時也一樣。 |
| `mouse/index.ts` mouseDown 選取、框選 | 點選或框選未群組的物件，選到的就是那些物件。鎖定與隱藏圖層仍不可點。Alt+拖曳複製與觸控多選路徑不變。 |
| `selectedElementStore.ts` `getDerivedData` | 所有暫時群組的 `nodeType` 仍是 `multi_select`，所以 `ActionsPanel`、`DimensionPanel`、`SelLayerBlock` 的顯示不變。`<g>` 的 `canUngroup` 仍為 true。 |
| `paste.ts` `pasteElements` | 沒有群組 id 的元素貼上行為不變。保留 `data-origin-layer` 的放置方式與 3D 貼上行為。每次建立陣列只讀取一次剪貼簿，各副本都有獨立的群組 ID。 |
| `sanitize.js` | 只在 attribute 白名單新增項目。 |
| `svgcanvas.ts` `pushGroupProperties` | `ungroup.ts`、`textPathEdit.ts`、`image-edit.ts`、`rotation.ts`、`SelectionManager`（暫時群組拆除與 `pushTempGroupProperties`）：子物件得到的 transform 不變。新增：被旋轉的暫時群組裡每個完整的跨圖層群組（單獨或和其他物件一起），會在同一個指令內把角度記到成員上。沒有跨圖層群組的多選不會多出任何紀錄。 |
| `transform/recalculate.ts` `recalculateDimensions` 的群組縮放路徑 | 所有縮放 `<g>` 或暫時群組的呼叫者（`setSvgElemSize`、滑鼠縮放）：幾何結果不變。新增：子物件的 transform 變了卻沒有回傳指令時（已旋轉的矩形、橢圓、圖片、文字受到單軸縮放），現在會補記 transform 的變更，這一步才能復原。是在旋轉過的跨圖層群組上發現的；一般多選原本也有同樣的缺口。 |
| `DimensionPanel.tsx` `handleRotationChange`、`svg-editor.ts` `updateContextPanel`、`mouse/index.ts` 旋轉拖曳 | 單一物件、`<g>`、一般多選的角度欄位顯示與套用的值不變（多選仍回到 0）。只有選到跨圖層群組時顯示記住的角度。 |
| `distHori`／`distVert`（原為 `svgCanvas` 的方法；現為 `app/svgedit/operations/distribute.ts` 的 `distributeSelectedElements`）與 `svgcanvas.ts` `alignSelectedElements` | `ObjectPanel.tsx`、`StandardToolbar/commands.ts`、`svgeditor-function-wrapper.ts`、`readBitmapFile.ts`：沒有群組 id 的元素各自是一個物件，均分與對齊結果不變。均分現在和對齊一樣把旋轉算進外框：單一元素的中心兩種算法相同，所以只影響群組。 |
| `SvgNestButtons.tsx` | 沒有群組 id 的元素照舊逐一排版；一次復原即可還原。沒有選取時，隱藏或鎖定圖層中未群組的物件仍然不參與。 |
| `helpers/layer/layer-helper.ts` `cloneLayers` | `LayerContextMenu.tsx`（複製圖層）：沒有群組成員的圖層照舊複製，一次復原。`cloneLayer` 本身沒有改，所以 `splitFullColorLayer.ts` 拿到的複本仍帶著被取代圖層的 id。 |
| `canvases/canvasManager.ts` `duplicateCanvas` | 複製畫布：圖層、名稱、參數與單次復原都和以前一樣。新增：複本會拿到新的群組 id。 |
| `clipboard/class/Clipboard.ts` | 複製、剪下、再製與 Array 維持既有的剪貼簿寫入及參照處理。Auto Fit 只建立一次內部快照，不寫入剪貼簿。 |
| `clipboard/actions/paste.ts` | 貼上、再製和 Array 仍各自管理歷史紀錄。Auto Fit 的整批復原必須包含中斷的貼上。 |
| `autoFit/apply.ts` | 單一元素、或同一圖層內的選取，複本仍放在目前圖層，位置與角度不變。改變：跨圖層的多選，複本現在留在各自的來源圖層（原本全部進目前圖層）。 |
| `helpers/layer/setLayerVisibility.ts` | 切換目前圖層仍會清除選取。新增：只要是多選，不論切換哪個圖層都會清除。 |
| `svgcanvas.ts` `convertToPath`、`helpers/path/convertToPath.ts` `convertTextToPath`、`disassembleUse.ts` | 新元素只多了一份 `data-group-ids`；其他不變。 |
| `SelectionManager.ts` 進出暫時群組 | 程式搬到 `selection/originalLayer.ts`（`rememberLayerPosition`、`returnToLayer`），可見圖層的行為不變。 |

不會動到：`ungroup.ts`、`layerManager.ts`、`moveToLayer.ts`、輸出與工作相關程式、`svg-laser-parser.ts`。

## 7. 設計

### 7.1 資料

每個成員上一個 attribute：`data-group-ids`，以空白分隔的群組 id 清單，由最外層到最內層，例如 `data-group-ids="xg_7 xg_3"`。id 在文件內唯一。沒有其他儲存；DOM 是唯一來源，所以存檔、復原、複製都自然帶著這份關係。

維持資料一致的規則：

1. 這個 attribute 只出現在圖層的直接子物件上（或選取期間暫時群組的直接子物件上）。選取內容只要有任何元素帶這個 attribute，群組就一律走 attribute 路徑，即使全部在同一圖層，所以成員永遠不會被包進 `<g>`。
2. 寫入群組關係時不看鎖定與可見性。群組與解散會寫到所有相關群組的每個成員。
3. 持有者少於兩個的群組 id 視為不存在。刪除圖層或成員後不需要清理。
4. 只計算目前畫布上的持有者，規則 3 也是如此（§7.9）。

### 7.2 Helper

一個小模組 `app/svgedit/group/crossLayerGroup.ts`：

- `getGroupIds(elem)`：id 清單。
- `getGroupMembers(id)`：符合 `[data-group-ids~="id"]`，且是目前畫布的圖層或暫時群組直接子物件的元素。因為 id 唯一，`~=` 的 token 比對一次查詢就能找到外層群組的所有成員。
- `expandToGroups(elems)`：加入每個元素最外層群組的全部成員，包含鎖定或隱藏圖層裡的成員。
- `remapGroupIds(elems)`：把傳入元素上的每個 id 換成新的，同一次呼叫內同一個舊 id 對應同一個新 id。

### 7.3 群組與解散

`groupSelectedElements`：如果選取元素跨超過一個圖層，或任一元素帶 `data-group-ids`，先展開成完整成員（規則 2），在每個成員的清單最前面加上新 id（同一個 batch 內的 `ChangeElementCommand`），再透過 `multiSelect` 重新選取。否則走既有的 `<g>` 路徑。

`ungroupSelectedElement`：如果選取剛好是一個最外層的跨圖層群組，在同一個 batch 內移除每個成員的第一個 id，並把成員以一般多選重新選取。否則走既有路徑。

`selectedElementStore.getDerivedData`：暫時群組的子物件剛好是一個最外層群組時，`canUngroup` 為 true、`canGroup` 為 false。`nodeType` 仍是 `multi_select`。

### 7.4 選取

展開只做在使用者操作的入口，不放進 `addToSelection`：

- 在元素上 mouseDown（`mouse/index.ts:248`），
- 框選結果（`mouse/index.ts:1107`），
- `SelectionManager.multiSelect`（涵蓋全選、選取圖層內全部、各種操作的結果）。

展開之後由既有程式建立暫時群組。對已選取暫時群組的成員 Shift+點擊時，透過 `removeFromTempGroup` 移除它最外層群組的全部成員。成員從暫時群組的最後一個子元素往前放回，和 `ungroupTempGroup` 的順序相同：`returnToLayer` 把成員插到它記住的下一個 sibling 前面，而那個 sibling 若也是成員，必須已經先回到圖層。

鎖定圖層的成員和其他成員一樣會加入。鎖定圖層只代表裡面的物件不能被直接點選（`mouse/index.ts` 在點選與框選時略過它們，全選略過該圖層）；成員一旦透過群組被選取，就和其他成員一起變形。

隱藏圖層的成員會加入。進入暫時群組時它們離開了隱藏圖層的 `<g>`，本來會變成可見，所以成員在暫時群組內會帶 `visibility="hidden"`，放回圖層時移除。不使用 `display="none"`：它會讓成員自己的 bbox 歸零（§2 的表），而 `pushGroupProperties` 套用旋轉時用的是子物件 bbox 的中心（`svgcanvas.ts:2772`）。

### 7.5 複本

`pasteElements` 對每次貼上的元素呼叫 `remapGroupIds`。Array 每一格貼上一次，所以每一格各自成為一個群組。

`cloneLayers`（複製圖層）用 `drawing.copyElem` 複製，不經過貼上，所以它自己呼叫 `remapGroupIds`，一次涵蓋該次呼叫所有圖層的複本。若群組的其他圖層沒有被複製，id 只剩一個複本持有，依「少於兩個」規則視為不存在（§7.1）。

`duplicateCanvas` 用 `cloneLayer` 逐層複製，所以它也自己呼叫 `remapGroupIds`，一次涵蓋所有圖層的複本。

### 7.6 群組作為一個物件

逐一走訪選取內容的操作使用 `splitIntoUnits`（同一個最外層群組的成員在一起，其餘各自一個）：

- 對齊（`svgcanvas.ts`）與均分（`operations/distribute.ts`）取一個單位的聯集 bbox（含旋轉，`ignoreRotation: false`），成員移動相同的量。
- Smart Nest 的排版函式庫是依 id 移動與旋轉元素，所以 `wrapGroupsAsUnits`（`app/svgedit/group/groupUnits.ts`）在排版期間把每個群組放進暫時的 `<g>`，排版停止時、建立復原指令之前再拆開。它會先把輸入展開成完整的群組：全畫布排版只收集可見且未鎖定圖層的物件，而群組必須帶著全部成員一起移動（§7.4）。
- Auto Fit 把整個選取依輪廓做剛性擺放。它改成每個輪廓一次複製整個選取（原本是逐個元素複製），所以貼上時每個複本留在來源圖層，同一輪廓的複本成為一個新群組（§7.5）。所有成員繞同一個中心旋轉，每個最外層群組只記錄一次轉角。原件移動、點陣圖替換、貼上與旋轉共用一筆復原紀錄。
- Convert to Image 把選取合併成最上層圖層的一張圖，和任何多選一樣（`groupSelectedElements(true, { intoOneLayer: true })`）。

會取代元素的操作（形狀或文字轉路徑、拆解）用 `copyGroupIds` 把 `data-group-ids` 複製到新元素。

### 7.7 儲存

`sanitize.js` 中，所有可以是圖層直接子物件的 tag 的白名單都加入 `data-group-ids`（也就是目前列有 `data-original-layer` 的那些 tag）。沒有這個白名單項目的版本在載入時會濾掉 attribute，顯示為位於正確圖層的未群組物件。

### 7.8 記住旋轉角度

跨圖層群組是以暫時群組的身分被旋轉的，旋轉會立刻推給成員，暫時群組自己回到 0（`app/svgedit/transform/rotation.ts:78`、旋轉拖曳的 mouse-up）。沒有紀錄的話，轉了任意角度後除非解散群組，否則無法輸入 0 轉回來。

每個成員帶 `data-group-angles`，和 `data-group-ids` 一一對應：該群組自建立以來累計轉了多少。它只是給角度欄位用的數字。幾何照舊立刻套用到成員上，選取外框維持水平。

- 寫入都經由 `rotateWholeGroups`／`rotateGroup`（`crossLayerGroup.ts`），共兩處。`pushGroupProperties`（`svgcanvas.ts`）推送旋轉過的暫時群組時：選取中每個完整的跨圖層群組都記下角度，不論是單獨選取或和其他物件一起。attribute 的變更併入旋轉的指令，所以復原會一起還原。另一處是 `wrapGroupsAsUnits` 的 unwrap，記下 Smart Nest 讓群組轉的角度；Smart Nest 的復原紀錄把這個 attribute 和 transform 一起保存（`SvgNestButtons.tsx`）。
- `updateContextPanel` 與旋轉拖曳過程顯示「記住的角度加上暫時群組自己的角度」。
- 輸入角度 X 時，群組實際轉「X 減掉記住的角度」（`handleRotationChange`）。
- 群組再群組時，新的外層從 0 開始。解散時外層的角度交給內一層的群組，和 `<g>` 裡的 `<g>` 在外層解散時接手旋轉一樣。
- 複本會帶著這個 attribute，所以記得相同的角度。
- 驗收：跨圖層群組兩個物件，再加選一個未群組物件，輸入 30° 後取消選取。單獨選取該群組顯示 30°，輸入 0 會轉回水平。Smart Nest 轉動群組後也一樣。一次復原同時還原幾何與角度。

### 7.9 多張畫布

文件的所有畫布共用一個 `#svgcontent`，圖層以 `data-canvas-id` 標示自己屬於哪張畫布，沒有標示的屬於第一張（[multi-canvas.md](multi-canvas.md)）。如果查詢整份文件，就會碰到使用者看不見的物件：點選群組會把另一張畫布的成員拉進來；取消選取時，因為 `returnToLayer` 只找得到目前畫布的圖層，這些成員會掉進目前圖層。

`getGroupMembers` 在圖層選擇器加上 `getCanvasLayerSelector()`（`canvases/scope.ts`）。所有群組操作都透過它找成員，所以只要在這一處限定範圍。單一畫布的文件，這個選擇器是空的，行為和以前相同。

把圖層移到另一張畫布時不改寫 id。每張畫布把自己的那一部分當成一個群組；圖層回到同一張畫布後（復原或移回），各部分又是同一個群組。另一個做法是給移走的部分新的 id，但那需要自己的復原紀錄，而且把圖層移回來也不會恢復群組。

## 8. 資料契約

| Attribute | 位置 | 值 | 是否儲存 |
|---|---|---|---|
| `data-group-ids` | `g.layer` 的直接子物件 | 空白分隔的 id，最外層在前 | 是，`.beam` 與 SVG block |
| `data-group-angles` | 同上 | 空白分隔的角度，範圍 (-180, 180]，順序與 id 相同；全為 0 時不寫，缺少的項目視為 0 | 是，`.beam` 與 SVG block |
| `visibility="hidden"` | 隱藏圖層的成員在暫時群組內時 | 固定值 | 否，取消選取時移除 |

不會送任何東西到 fluxghost、Swiftray 或 fluxclient。

## 9. 上線計畫（PR 規劃）

整個功能一個 PR，依下列順序分成數個 commit：

1. PRD、`sanitize.js` 白名單、`crossLayerGroup.ts` helper 與 spec。
2. 把 `groupSelectedElements`／`ungroupSelectedElement` 從 `svgcanvas.ts` 搬到 `app/svgedit/group/group.ts`（行為不變），再加上跨圖層分支與 `selectedElementStore`。
3. 選取展開、Shift+點擊、鎖定與隱藏成員。
4. 貼上的 id 重新對應；驗證並修正 Array、Offset、Convert to Image、Smart Nest、Auto Fit。
5. 讓 Smart Nest、Auto Fit、對齊與均分把群組當成一個單位（§11）。

6. 記住旋轉角度（§7.8）。

## 10. 待決事項

1. ~~跨圖層群組的旋轉。~~ 2026-12-07 決定：角度以數字記在每個成員上（§7.8），巢狀每層各一個，讓角度欄位可以輸入 0 轉回來。選取時不重建傾斜的外框：那需要暫時群組持有旋轉，而拆除流程會在每次取消選取時留下一筆復原紀錄。曾考慮用群組登記表，留到群組有更多自己的資料（名稱、物件清單）時再做。
2. **外框包含隱藏成員。** 2026-12-03 同意先這樣試；使用後再檢討。要排除它們，外框與物件面板都需要另外的 bbox 程式。
3. ~~巢狀。~~ 2026-12-03 決定：支援，以單一 attribute 內的 id 清單表示。
4. ~~鎖定成員。~~ 2026-12-03 決定：不納入選取與 transform。2026-12-04 經團隊討論後改回：鎖定圖層只擋直接點選，所以鎖定的成員會隨群組被選取與變形，和隱藏的成員一樣。
5. ~~對成員 Shift+點擊。~~ 2026-12-03 決定：整個群組移出選取。
6. ~~同圖層群組也改用 attribute 群組。~~ 2026-12-03 決定：不改，同圖層群組維持 `<g>`。全面改用 attribute 需要消化匯入與拆解產生的每個 `<g>`、開檔時轉換舊檔、把群組的填色與線條推給成員（`pushGroupProperties` 裡的 TODO）、盤點 23 個檔案約 38 處對 `<g>` 的判斷，並且每次點選大群組都要付暫時群組的成本。這個功能兩條路都要先做，所以之後可以帶著實際的效能數字重新評估。
7. ~~跨畫布的群組。~~ 2026-12-12 決定：不支援，群組限定在正在編輯的畫布內。把成員的圖層移到另一張畫布，效果上就是拆開群組；id 保留不動，所以復原或把圖層移回來就會重新合成一組（§7.9）。

## 11. 風險與後續

- **會取代元素的操作。** 形狀轉路徑、文字轉路徑、拆解會把群組 id 帶過去。布林運算、描圖、圖片編輯產生的是不屬於群組的新物件。
- **Firefox 與 Safari** 對 `display="none"` 祖先底下的元素，`getBBox()` 的回答可能不同。目前只在 Chromium 量過。
- **選取群組時存檔或輸出**，依賴既有的暫時群組拆除流程來移除 `visibility="hidden"`。要確認每條序列化路徑都會先解散。
- 上述若不夠嚴密，**當機後的自動儲存資料可能殘留 `visibility`**。
- **翻轉後記住的角度。** 翻轉群組不會把記住的角度變號，之後輸入 0 不會回到翻轉前的方向。
- **群組的各部分在不同畫布上分別被改動。** 每個部分都可以各自解散或旋轉。圖層回到同一張畫布後，已解散的部分不會回到群組；角度欄顯示第一個成員記住的角度，可能和另一部分不同。
- 不用 `display="none"` 的旋轉中心論點來自讀程式，不是在 app 內實跑的結果。

## 12. 測試計畫

- S7 在 `autoFit/apply.spec.ts` 以實際選取、貼上及歷史紀錄驗證套用失敗、再次套用、跨越正負 180°、復原與重做。

- 單元：`crossLayerGroup.ts`（id 清單解析、`~=` 成員查詢、展開進鎖定與隱藏圖層、重新對應的一致性、少於兩個的規則）。
- 單元：`getDerivedData` 對「剛好一個群組」、「一個群組加其他」、「一般多選」三種暫時群組。
- 單元：`sanitize.js` 保留 `data-group-ids`。
- 單元：群組角度（累加與正規化、新外層從 0 開始、解散時角度交給內層、只有整群才讀得到）。
- 單元，來自 PR #1085 的 review：`cloneLayers`（複製群組的全部、部分、單一圖層）、含旋轉成員的均分（使用真實的 bbox 程式，兩個方向）、`removeFromTempGroup` 後的堆疊順序、只給部分成員的 `wrapGroupsAsUnits`。
- 單元，多張畫布：`crossLayerGroup.spec.ts`（各畫布各自的成員、只剩一個成員、各部分重新合成一組）與 `canvasManager.spec.ts`（複製的畫布自成一個群組）。
- §7.8 的手動測試：拖曳旋轉後重選再輸入 0；連續輸入兩個角度；復原與重做；巢狀與解散；複製；存檔重開；一般多選仍回到 0。
- 手動，對應 §5 的 S1–S9，桌面版與網頁版。S8 的舊版檢查使用最近一個釋出版本。
- §6 的回歸：同圖層群組與解散、SVG 匯入的群組、一般多選、對未群組物件 Shift+點擊、未群組物件的複製貼上、單一物件的 Array。
