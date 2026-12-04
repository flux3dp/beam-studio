# HEXA G 畸變校正離線測試

用同一次 Capture 比較現行 `stitched.png` 解算與逐張照片量測。輸入是 fluxghost 留底的 `capture.json`、`NN-remap-<解析度>ppm.jpg` 與 `stitched.png`。腳本在本機讀圖和輸出 JSON，可用已安裝 NumPy、OpenCV 的 fluxghost Python 環境執行。fluxghost 若不在 Beam Studio 旁邊，加 `--fluxghost <checkout>`。

從 Beam Studio 根目錄執行：

```sh
../fluxghost/.venv/bin/python -B tools/galvo_calibration/replay.py /path/to/capture-dir
../fluxghost/.venv/bin/python -B tools/galvo_calibration/replay.py --layout-only --field 110
../fluxghost/.venv/bin/python -B -m unittest discover -s tools/galvo_calibration -v
```

重播歷史試片時預設標準 CO₂ 軸向與 110 mm 場鏡。新的實機資料建議加 `--galvo-config /path/to/galvo_co2.json`，並保留同次讀回的雷射頭相機參數與 `toolhead_shift`。`--field` 選 70、90 或 110 mm。若 coupon 場心偏離預定位置超出尋找範圍，用 `--coupon-offset X Y` 提供床座標的粗估值。已知是同一張完整八 L 試片的平板掃描，可用 `--scan /path/to/scan.jpg` 比對，掃描解析度預設 600 dpi。

- `stitched` 是現行解算。`candidates` 列出全八點的結果、五個木板位置擬合後的結果，以及三個紙上位置的診斷擬合。以同紙舊照片重播時，木板與紙的分組只代表位置。
- `ruler_fits.board_five.held_out_mm` 是右中、右下、下中三個 L 的盲測偏差。`features` 裡的 `stations` 與 `accepted` 分別是偵測到的不同拍攝站位，以及合併時保留的站位。`p90_spread_mm` 是保留站位的分散度，`p90_all_stations_mm` 包含被排除的觀測。
- `passes_replay_checks` 只代表通過這個候選方法的初篩。它檢查尺規與身份環，五點擬合時也檢查獨立的紙上三點。三點本身能解出仿射，但只能作診斷。即使有回傳係數，失敗的初篩也應視為量測尚不可靠。
- `--layout-only` 計算半張 A4 的名義間隙，`--paper-top-left X Y` 可試不同擺位，負間隙表示包絡超出紙張。所有座標都以預定場心為原點，+X 向右、+Y 向下。

這個版本直接量測各張完整 remap，適合先比較像素拼接帶來的誤差。原始 JPEG 的個別投影與相機殘差修正需帶同次實機的相機參數另做驗證。

黑紙的反光與噴嘴殘影可加 `--l-detector joint`。它先消除各方向的緩慢亮度變化，同時搜尋兩條 L 臂，再分別擬合直線交點。單張未通過時會使用原有 guided 方法，仍要求不同站位提供一致量測。此模式也檢查單一 L 的最大擬合偏差，超過 0.5 mm 會保留失敗結果。

`--galvo-config` 也接受含 `head`、`optics` 的實際送出 payload。非預設軸向需要用身份環確認影像中的指令方向，再傳入 `--image-axis-signs X Y`，各值只能是 `1` 或 `-1`。本次 MOPA 黑紙的身份環位於左上節點上方，使用 `1 1`。例如重跑 90 mm、7×7 的留底照片：

```sh
../fluxghost/.venv/bin/python -B tools/galvo_calibration/replay.py /path/to/capture-dir \
  --galvo-config /path/to/mark-payload.json --image-axis-signs 1 1 --l-detector joint
```

`20261127-184743` 的既有 remap 在實驗中可恢復八個 L 的跨站位觀測，右下角仍有較大的幾何不一致。辨識數量增加後仍需查看 `ruler_fits` 和 `warnings`，避免將殘影選擇造成的偏差寫入光學參數。
