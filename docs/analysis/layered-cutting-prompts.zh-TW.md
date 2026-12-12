# 分層切割底稿實測

2026-12-13 用 Chrome 中的 Beam Studio Web 分層切割產生器，透過「AI 底稿」送出三次單張請求。三次皆為 1K 方形、customize、五片含背板，寬 148 mm、框 8 mm、定位孔 3 mm、板厚 3 mm、均衡輪廓、自動連橋 2 mm。介面標示每次 0.06 點。帳戶影像和下載網址留在原服務中。

## 觀察

| 五片海岸燈塔 | 自動連橋 | 每片內部輪廓，從背板起算 | 疊合觀察 |
| --- | ---: | --- | --- |
| A　原始提示 | 12 | 0、5、5、2、1 | 兩道浪頭與反光碎裂。懸空落日被直條支撐。 |
| B　指定五個色階各自的景物 | 8 | 0、2、3、1、2 | 太陽接到山坡。紙劇場的比喻使模型畫出布幕與左右側柱。 |
| C　平面海報及由遠到近的覆蓋順序 | 1 | 0、3、4、2、1 | 燈室、海岸、落日和單道波峰清楚。塔和波浪被畫成相近黑色，後兩片高度重疊。 |
| C　同一底稿套用新清理及前景判斷 | 0 | 0、3、3、2、1 | 保留原本五片，燈塔與浪頭分開，細小反光減少，燈室開窗仍在。 |

前三列使用同一版轉換程式。最後一列透過「使用最近一次 AI 圖片」重算，未再次付費。輪廓數取自預覽實際 SVG，每片扣除外框與兩個定位孔。內部輪廓包括有意保留的天空和窗孔，不能直接當作瑕疵數。每輪只有一張，包含抽樣變異，不代表整體成功率或其他題材表現。

## 提示詞

- A 可從 `f7dec9d7f` 的 `Generators/LayeredCutting/prompt.ts` 以 `promptFor(0, 5)` 取得。原稿同時要求兩道捲浪、海上亮帶及落日。
- B 的全文如下。

> Square full-bleed lighthouse sunset, a flat grayscale depth map for a cut-paper theatre. Exactly 5 flat fills, from far to near. #ffffff blank sky occupying the upper half. #bfbfbf distant headland coming in from left edge with a broad half sun fused into the hilltop. #808080 a single calm band of sea across the entire width. #404040 one solid tall lighthouse on the right third growing out of a wide cliff that touches the right edge. #000000 a bold S-shaped foreground wave spanning the entire bottom edge. Every silhouette overlaps the next plane generously. Every shape connects to an edge. No floating details, stripes, ripples, rocks, clouds, birds, fine lines, shading, texture, borders, text or shadows. Each color forms a single continuous mass.

- C 採用[新版提示詞](../../packages/core/src/web/app/components/Generators/LayeredCutting/prompt.ts) 的 `promptFor(0, 5)`。每個景深只交代一個主剪影，從天際線一路填至底部。片數減少時保留燈塔，片數增加時才加入中景。自訂主題沿用灰階及連續性指令。手動編輯的完整提示詞直接送出。

## 複驗

沿用相同底稿，分別檢視原圖、疊合、展開和單板刀路。關閉碎片清理可保留原始分色。啟用時會合併差異小於畫面 4% 的相鄰遮罩。若尚有片數且前景含兩個各佔至少 4% 並連到外框的大形狀，可分離位置較低的形狀。清理強度以成品毫米換算，盡可能保留支撐。細長支撐、割縫與材料強度需另外試切。
