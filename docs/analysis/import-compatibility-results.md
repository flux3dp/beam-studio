# 匯入相容性實測紀錄

2026-12-12 · Beam Studio `simon` 工作區 · macOS arm64，Chrome 無頭模式、實際網頁編輯器與本機 FLUXGhost 2.5.8、FluxSVG 2.7.9。以畫布圖層、物件、幾何和對話框為準，未連接實體機器。詳見 [Swiftray WebAssembly 評估](swiftray-qt-wasm-feasibility.md)、[SVG 引擎替換評估](fluxsvg-browser-feasibility.md)、[向量匯入規格](../prd/vector-import-compatibility.md)、[PDF 匯入規格](../prd/pdf-import-reliability.md)。

## 2026-12-12 測試環境的匯入路徑

以下保留當時的 FLUXGhost 測試基準。現行 SVG 分流見[前處理引擎規格](../prd/svg-preprocessing-v2.md)及[匯入實作](../../packages/core/src/web/app/svgedit/operations/import/importSvg/utils/uploadAndDivideSvg.ts)。

| 輸入 | 進入編輯器前 |
|---|---|
| PNG、JPEG 等點陣圖 | 前端解碼、旋轉、灰階或全彩。內雕模式建立照片平面。 |
| DXF | 前端解碼、解析、詢問單位，再轉為每層的 SVG。此路徑不送至 FLUXGhost。 |
| SVG | 前端預檢、正規化，FLUXGhost 呼叫 FluxSVG 拆分，再由前端建立圖層。內雕模式先拆解，再擠出。 |
| PDF、含 PDF 相容內容的 AI | 桌面版由本機轉換器處理第一頁，網頁版透過 FLUXGhost 的 utils 服務轉換。之後兩者均進 SVG 拆分。 |
| STL | 內雕模式由前端 Three.js 的 STLLoader 解析。 |

## 公開測例

在空白 2D 文件匯入。SVG 選依顏色，DXF 除註明外接受單位對話框的預設值。表內僅記錄已驗證項目，路徑數不等於原圖圖元數。以原檔標記或來源專案歸類，沒有推定其他 CAD 檔案的作者或產生軟體。點選檔名可取用原始測例，SHA-256 前 16 碼便於識別檔案版本。未將第三方原圖納入版本庫。

| 來源 | 測例 | SHA-256 前綴 | 可觀察結果 |
|---|---|---|---|
| Illustrator 19.2 | [Illustrator.svg](https://gist.githubusercontent.com/dirkschulze/cf6be96f3ef54f3cffbef8efca789f3c/raw/AI-SVG-Save-as.svg) | `f88a2f78cbafdf36` | 含大寫漸層 ID 的三個矩形。修正前只剩三條外框，修正後另有三條填色路徑。雷射圖層會套用圖層色，並非彩色印刷預覽。 |
| Illustrator 15 → Inkscape 0.91 | [Illustrator-Inkscape.svg](https://raw.githubusercontent.com/roman-miniailov/nodemcu-v3-fritzing/master/NodeMCUSchema.svg) | `dfb36592020faf63` | 保留兩個顏色圖層、63 個 path。檔案同時有兩款軟體的標記。 |
| Affinity Designer | [Affinity.svg](https://raw.githubusercontent.com/perpetual-education/affinity-svg-export-notes/d27d5964f24d23c92e95b0099167c7872e874f78/smiley-face-example.svg) | `3734d1e898a87397` | 百分比寬高、Serif 屬性，產生黑、黃兩個圖層。顏色分層可改變原始疊放次序。 |
| CorelDRAW | [CorelDRAW.svg](https://sources.debian.org/data/main/o/openclipart2/2.0%2Bdfsg-1/clipart/felipecaparelli/felipecaparelli_Gears.svg) | `40a449205a72618e` | 齒輪圖的黑、黃、灰三層，8 個 path。 |
| CorelDRAW X8 | [CorelDRAW2.svg](https://gist.githubusercontent.com/gagadagatika/ca8f64c9d2da30c373a36aaf53d17372/raw) | `8354c931e9f3a4d2` | 滿版漸層原本量到 600 × 120 mm，修正後與檔案標示的 500 × 100 mm 一致。 |
| SVG.NET | [svg-net.svg](https://raw.githubusercontent.com/svg-net/SVG/master/Samples/SvgRuntimeUpdates/sample.svg) | `9dd009ec9983f2ae` | 含 BOM、defs 與重複引用，匯入為兩個顏色圖層。 |
| ezdxf | [1_polylines.dxf](https://raw.githubusercontent.com/mozman/ezdxf/0889ff120cc1dabb0a5d9ad2e2eec08d64da8854/examples/edgeminer/1_polylines.dxf) | `37f57491672a9b33` | 手動在單位選單選公釐，40 條路徑，223.970 × 199.984 mm。另提示 TEXT。原檔標示為公尺。 |
| ezdxf | [multi_insert_with_attribs.dxf](https://raw.githubusercontent.com/mozman/ezdxf/0889ff120cc1dabb0a5d9ad2e2eec08d64da8854/examples_dxf/multi_insert_with_attribs.dxf) | `14951dbef1c750fe` | FLAGS 的重複圖塊從 2 條恢復為 50 條路徑。另提示未支援的 ATTDEF、ATTRIB。 |
| BricsCAD 案例／ezdxf | [insert_bricscad_level_1.dxf](https://raw.githubusercontent.com/mozman/ezdxf/0889ff120cc1dabb0a5d9ad2e2eec08d64da8854/examples_dxf/insert_bricscad_level_1.dxf) | `c2597f95c007852d` | 222 條路徑。另提示未支援的 TEXT。 |
| LibreCAD | [dim_sample.dxf](https://raw.githubusercontent.com/LibreCAD/LibreCAD/b338396c27416b4a6a185bf3a53d66630c2f3652/librecad/res/dxf/dim_sample.dxf) | `4d8c69d226939bbe` | 6 條路徑。另提示未支援的 DIMENSION、LEADER。 |
| LibreCAD | [big5_traditional.dxf](https://raw.githubusercontent.com/LibreCAD/LibreCAD/b338396c27416b4a6a185bf3a53d66630c2f3652/librecad/src/lib/filters/tests/testdata/dxf/big5_traditional.dxf) | `d44c3da8a87f100f` | ENTITIES 只有 TEXT。明示未支援 TEXT，不建立空物件。另用自製 Big5 LINE 檔驗證中文名稱和尺寸。 |
| dxf-parser | [ellipse.dxf](https://raw.githubusercontent.com/gdsestimating/dxf-parser/0df7a37a4207a1f925b8d0bfffc270ff121446b4/test/data/ellipse.dxf) | `bc056b36d4c7e26c` | 兩條橢圓路徑，選公釐後外框為 52.238 × 44.476 mm。 |
| dxf-parser | [splines.dxf](https://raw.githubusercontent.com/gdsestimating/dxf-parser/0df7a37a4207a1f925b8d0bfffc270ff121446b4/test/data/splines.dxf) | `9aad052d8bba7443` | PLOTLINES 圖層產生兩條曲線，超出工作區會警告。 |
| dxf-parser | [arc1.dxf](https://raw.githubusercontent.com/gdsestimating/dxf-parser/0df7a37a4207a1f925b8d0bfffc270ff121446b4/test/data/arc1.dxf) | `3f01004fb031538d` | 一段弧線，保留 FG-Dtl-Dim 圖層。 |
| dxf-parser | [blocks2.dxf](https://raw.githubusercontent.com/gdsestimating/dxf-parser/0df7a37a4207a1f925b8d0bfffc270ff121446b4/test/data/blocks2.dxf) | `5a2c6d30d2eb23ab` | 只有 BLOCKS，缺少 ENTITIES。回報無法讀取，沒有圖形或空白圖層被加入。 |

## 手寫案例與既有範例

- 兩個具名群組內使用 CSS class、行內樣式、繼承與同色圖形。依顏色得到三個圖層，依來源得到 Board、Tag，單一圖層保留四條路徑。Cypress 以同一份 XML 檢查兩種分層。
- 滿版大寫漸層矩形在依顏色和依來源模式分別測得 20 × 10 mm。外層群組平移且有另一個圖層作參照時，兩模式聯集皆為 13.405 × 1.764 mm。
- 缺 MIME 的大寫 .SVG 與兩個 href 引用，結果為 45 × 15 mm。逗號 viewBox 省略高度時為 25.4 × 12.7 mm。
- 自製 Big5 DXF 使用中文圖層名「圖層」、微米單位與 LINE，確認名稱正確且尺寸為 10 × 20 mm。
- 安裝版的 FLUXGhost 在這台 Mac 預設環境找不到 pdf2svg。相同執行檔以獨立測試程序指定原生 pdf2svg 0.2.4 後，網頁版匯入 `apps/web/cypress/fixtures/PDF.pdf` 與 `ai.ai` 均得到約 20 × 20 mm 的可編輯圖形。無轉換器時顯示實際出錯原因。
- 透過 Node 載入桌面轉換函式並提供 Electron 的路徑介面。分別測試原生 pdf2svg 0.2.4 與原 Intel 轉換器啟動失敗後的系統 pdftocairo，兩組各 8 份並行結果與單獨轉檔位元組一致，錯誤輸入拒絕且未留下暫存目錄。未測試 Windows 實機、完整簽署封裝或多頁選頁功能。

## 自動化回歸

- Jest 以單程序執行。共用套件 25 套、281 項測試，加上桌面 PDF 轉換 1 套、14 項，全部通過。
- Cypress 的 `canvas/upload.spec.ts` 與 `right-panel/svg-pdf-ai.spec.ts`，各 6 項通過。結果取兩份規格各自的最後一次執行。另以能存取原生 pdf2svg 的獨立本機 FLUXGhost 實測 PDF 和 AI。
- 全專案 lint 仍有 15 個錯誤和 35 個警告，逐筆與此批匯入改動前的紀錄比對相同。開發版 Webpack 編譯成功。以相同 TypeScript 診斷腳本逐筆比對檔名、錯誤代碼與訊息，桌面版現存 887 筆，網頁版現存 1,016 筆，兩者均未發現新增診斷。

## 判讀限制

未以外框或畫布預覽推論完整的印刷色彩、字型、曲線誤差或實際加工結果。部分檔案仍需在來源軟體將文字、標註等轉為輪廓再匯出。二進位 DXF 和沒有 PDF 相容內容的 AI 仍不支援。尚未部署任何 JS 或 WASM 替代引擎。
