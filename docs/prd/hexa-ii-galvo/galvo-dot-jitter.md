# PRD: HEXA G 振鏡點陣「全幅抖動」（bsl 端計算的點位偏移）

| | |
|---|---|
| **Status** | 2026-12-01 已實作、已部署到 192.168.1.187（bsl＋player）、未上機：BeamOS_NX_backend `29ff730`（bsl＋player，交叉編譯通過）、swiftray `3512813`（語法檢查、writer_check 對照）、Beam Studio 開發設定欄位（spec、型別檢查通過） |
| **Author** | EstherFu |
| **Created** | 2026-12-01 |
| **Target product** | HEXA G（`fhx2galvo`），開發設定；swiftray fcode 匯出；HEXA G 韌體（bsl、player） |
| **Owner area** | 開發設定面板（`constants/galvo-dev-settings.ts`）；swiftray 振鏡 list 前置；bsl 的 packed 點展開 |
| **Related code** | `packages/core/src/web/app/constants/galvo-dev-settings.ts`（欄位 `galvo_dot_jitter`）、`packages/core/src/web/interfaces/ITaskConfig.ts` |
| **External repos** | `swiftray`（`dev/hx2-galvo-blend`）：`src/toolpath_exporter/generators/galvo-list.{h,cpp}`（`GalvoOp::SET_DOT_JITTER`、`GalvoParams::dot_jitter_mm`、`openList()` 前置）、`src/toolpath_exporter/toolpath-exporter-fcode.cpp`（讀 `galvo_dot_jitter`）、`docs/galvo-packed-dots.md`。`BeamOS_NX_backend`（`promark-updates`）：`src/bsl/galvo_packed_dots.h`（`jitterOffset`）、`src/bsl/bsl_controller.{h,cpp}`（opcode 0x23、`handlePackedDots`）、`src/player_v4/src/task_loader_v2.cpp`（arity 表）、`docs/agents/HX2_GALVO_PROTOCOL.md` §4.4 |
| **Companion PRD** | `docs/prd/hexa-ii-galvo/galvo-seam-kpass-walk.md`（接縫策略、隨機混合帶 §7.4.3） |
| **Playground** | `~/dev/hx2-galvo-tests/jitter/jitter_fc.py`（test135：直接把點逐點寫出並偏移，用來驗證效果）；測試紀錄 `~/Downloads/galvo-seam-tests/galvo-seam-tests.md` test135 |

---

## 1. Summary

開發選項 `galvo_dot_jitter`（mm）。大於 0 時，swiftray 在每個振鏡 list 的前置送出新的 opcode 0x23 `SET_DOT_JITTER`（開關、幅度）；bsl 展開 packed 點（0x20）時，把每顆點在 x、y 各自偏移 ±幅度內的固定亂數。檔案仍以格點存點，壓縮照舊，大小不變。

## 2. Background & current state

- MOPA 光斑細，tile 之間 0.1～0.2 mm 的錯位在黑紙上會變成看得見的縫或重疊線。xTool X1 的 Feather Dither（逐點隨機偏移）是同類做法。
- 若在 swiftray 端偏移，每顆點座標都不同，就不能用 packed 記錄（`docs/galvo-packed-dots.md`：100 × 100 mm 全密度從 7.9 MB 變回 GB 等級）。所以偏移放在 bsl 展開時做（使用者 2026-11-30 指定）。
- test135（`jitter_fc.py`，接縫帶逐點寫出）：±0.0375 mm 蓋不住；±0.2 mm 接縫帶明顯變淡（細光斑下隨機位置讓點疊在一起或空出來）。全幅抖動讓整張圖一起變，不會只有接縫帶不同。

## 3. Goals & non-goals

- 目標：可開關、可調幅度的全幅點位抖動；同一檔案每次結果相同；不增加檔案大小；關閉時輸出與現在逐位元相同。
- 不做：只在接縫帶抖動（接縫的隨機分配歸屬見 KW PRD §7.4.3）；抖動逐點寫出的點（JUMP_ABS＋LASER_ON，起點／結尾處理產生的）；路徑預覽顯示偏移；依圖層設定不同幅度（目前是整份工作一個值）。

## 4. Scenarios

1. 開發者在 HEXA II 開發設定的「漸層點陣圖」區填「全幅抖動幅度」0.02，匯出全家福，上機看接縫與整體顆粒。
2. 同一檔案打兩次，兩張的點位一致。
3. 舊韌體收到含 0x23 的檔案：player 拒絕整份工作（`Unknown opcode`），不會打出未抖動的結果冒充。

## 5. Acceptance criteria

入口：dev 模式 → 頂部選單 → HEXA II 開發設定 →「漸層點陣圖」區。

| # | 操作 | 預期結果 | 邊界情況 |
|---|---|---|---|
| J1 | 幅度留空或 0，匯出 | fcode 與改動前逐位元相同（沒有 0x23） | — |
| J2 | 幅度 0.05，匯出 | 每個 list 的前置在 SET_LASER_PULSES（與 SET_WOBBLE）之後多一筆 `0x23 (1, 0.05)`；點的記錄不變 | 幅度 > 1 被 swiftray 夾到 1 |
| J7 | 幅度 0.05、同時開「標記接縫處」，匯出多區塊 | 每個區塊第一個 list 的前置沒有 0x23；刻線的點之後才出現 `0x23 (1, 0.05)`；刻線之後的 list 前置照常有 | 刻線把 list 撐滿而切開時，新 list 的前置也不帶 0x23，直到刻線打完 |
| J3 | J2 的檔案在新韌體上執行 | bsl log 每個 list 有 `SET_DOT_JITTER 1 0.05`；寫進卡的每個點位置＝名義位置＋固定偏移（各軸 ≤ 0.05） | bsl 收到 amplitude 非數或 ≤ 0＝關閉；> 1 夾到 1；下一個 list 開始時自動關閉 |
| J4 | 同一檔案打兩次 | 點位逐點相同 | 偏移只依點的名義位置（0.1 µm 量化），與 list 切法無關 |
| J5 | J2 的檔案在舊韌體上執行 | player 以 `Unknown opcode for galvo list cmd (23): 35` 拒絕 | — |
| J6 | 路徑預覽開 J2 的檔案 | 正常顯示（未偏移的點），時間不變 | parseFcode 依參數個數跳過不認得的 opcode |

## 6. Must not change

| 共用檔案／函式 | 呼叫者 — 必須維持的行為 |
|---|---|
| swiftray `GalvoListWriter::openList()` | 所有振鏡工作：`dot_jitter_mm` 為 0 時前置與改動前相同（writer_check `pack` 對照逐行相同） |
| bsl `handlePackedDots` | 沒有收到 0x23 的 list：展開結果不變；`galvo_packed_dots::expand` 本身沒改，向量測試照舊 |
| bsl `startGalvoList` | 多重置兩個狀態（抖動關閉），其餘不變 |
| player `handleGalvoListCmd` arity 表 | 既有 opcode 的檢查不變，只多認得 0x23（2 個參數） |
| Beam Studio `galvo-dev-settings.ts` | 其他欄位的顯示、預設與送出不變；新欄位未填不送 |

## 7. Design

- **opcode 0x23 `SET_DOT_JITTER`**（FLUX 擴充區，0x21／0x22 已用）：參數 (on, amplitude mm)。不呼叫卡的 SDK，只改 bsl 的狀態：之後到 list 結束為止的 0x20 展開時套用。list 開始時（`startGalvoList`，和 packed 點的位置記憶同一處）歸零，所以 swiftray 每個 list 都送。
- **偏移計算**（`jitterOffset`）：名義座標以 0.1 µm 量化後做 64-bit 雜湊（splitmix 類），取兩個 24-bit 均勻亂數，各軸 (2u − 1) × amplitude。本機測試：16 萬點平均 ≈ 0、最大 = amplitude、兩軸相關 −0.004、10 格直方圖均勻、座標加 1e-11 的浮點誤差得到同一偏移。
- **只動 packed 點**：逐點寫的 JUMP_ABS 不動。MOPA 圖層沒有起點／結尾處理，點陣全部是 packed；CO2 開起點處理時，暖機點與只走不打的點是逐點寫的，會維持在格點上。
- **zero-length jump 規則**以名義位置判斷（`expand` 不變），偏移只加在送給卡的座標上。超出場鏡的點計數仍以名義位置。
- **swiftray**：`GalvoParams::dot_jitter_mm`（每個圖層從 `config_.galvo_params` 複製，整份工作一個值），`openList()` 在 wobble 之後送出。設定鍵 `galvo_dot_jitter`，夾在 0～1。
- **刻線不抖動**（2026-12-01，使用者指定）：`GalvoListWriter::setDotJitterActive(bool)`。關閉期間開啟的 list 前置不送 0x23（bsl 在 list 開始時已關閉）；list 中途切換時立刻送 `0x23 (0|1, amplitude)`。「標記接縫處」的刻線前關閉、打完開啟，所以刻線落在原位，只有點陣圖抖動。writer_check `jit`：第一個 list 刻線後才出現 `35 1 0.05`，切開後的 list 前置都有。

## 8. Data contracts

```text
Beam Studio → swiftray   galvo_dot_jitter   number  mm, 0..1（0 或未送＝關閉）
swiftray → fcode         byte 23, opcode 0x23, param_count 2: f64 on (0/1), f64 amplitude mm
```

`HX2_GALVO_PROTOCOL.md` §4.4 表格加 0x23（該檔目前未納入版控，修改只在本機）。

## 9. Rollout

1. 韌體：bsl＋player（同一次部署；只更新其中一個會讓含 0x23 的工作被拒或停在 bsl）。
2. swiftray。
3. Beam Studio 開發設定。

2026-12-01 已部署到 192.168.1.187（bsl 已重啟），同時帶上 `promark-updates` 的 `0d9cf44`、`535eb8a`、`9c44856`。其他機器的韌體未更新前不要開這個選項。

## 10. Open decisions

1. 種子：目前固定（只由位置決定）。是否要能換種子（例如每份工作不同）。
2. 是否改成圓盤內均勻（目前是方形，對角最遠 √2 × amplitude）。
3. 是否要逐圖層設定，或只對漸層圖層生效（目前同一份工作的所有 packed 點都會抖動）。~~包括「標記接縫處」的刻線~~ 2026-12-01（使用者）：刻線先打、不抖動，打完才開啟抖動，只影響點陣圖（swiftray `41e42ce`）。

## 11. Risks & follow-ups

- 細光斑時抖動會讓整體變淡、變粗糙（test135f 的現象），幅度要從小值試起（例如 0.01～0.03 mm）。
- 路徑預覽與「從這裡開始」看不到偏移；切片仍以 list 為單位，偏移由位置決定，切片後結果相同。
- 舊韌體拒收整份工作；這是刻意的，避免默默打出未抖動的結果。

## 12. Test plan

| 對應 | 測試 |
|---|---|
| J1、J2 | swiftray writer_check：`pack` 與 `JITTER=0.05 pack` 只差一行 `35 1 0.05`（已跑） |
| J3、J4 | `jitterOffset` 主機測試（已跑：範圍、均勻、獨立、浮點穩定）；部署後上機：同檔打兩次比對、bsl log |
| J5 | 舊 player 上執行含 0x23 的檔案，確認拒絕訊息 |
| J6 | 路徑預覽開檔 |
| 上機 | 全家福 MOPA：幅度 0、0.01、0.02、0.04 各一張，看接縫與整體深淺 |
