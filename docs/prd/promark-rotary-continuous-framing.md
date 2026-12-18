# PRD：Promark 旋轉軸外框連續預覽

| | |
|---|---|
| **Status** | 已於 Beam Studio #1093、Swiftray #547 實作（兩個 PR 待 review）。分支都是 `feat/promark-rotary-continuous-framing`，Beam Studio 疊在 main 的 BeamGo（#1091）之上，Swiftray 疊在 develop 的 BeamGo（#545）之上。2026-12-17 在實機確認連續預覽（兩輪間隔約 1 秒）與 A-4、A-6、A-7、A-8、A-9；之後兩輪 review 的修正與 rebase 後的版本尚未再上機，其餘驗收項目見 §13。23 種語言的提示文字已補齊（英文、繁中以外未經母語者校對） |
| **Author** | EstherFu（整理：Claude） |
| **Created** | 2026-12-15 |
| **Target product** | Beam Studio 桌面版，Promark（`fpm1`）搭配旋轉軸 |
| **Owner area** | Promark 外框預覽（紅光）、旋轉軸 |
| **Related code** | `helpers/device/framing.ts`（`FramingTaskManager`）、`app/components/dialogs/FramingModal/FramingModal.promark.tsx`、`helpers/device-master.ts`、`helpers/api/swiftray-control.ts`、`helpers/api/swiftray-client.ts`、`interfaces/IControlSocket.d.ts`、`app/lang/*.ts`（`framing.repeat`、`framing.finishing_round`、`framing.rotation_frame_warning`） |
| **External repos** | Swiftray：`src/server/swiftray-server.cpp`、`src/periph/motion_controller/bsl_motion_controller.{h,cpp}`、`src/executor/job_executor.{h,cpp}` |
| **Playground** | `/Users/software/dev/promark-axis-test/`（不在任何 repo）：直接用 liblcs 連 BSL 板的 A 軸測試腳本，用法見該資料夾的 README |

（以下路徑除非以 `packages/`、`Swiftray` 開頭，否則都相對於 `packages/core/src/web/`。）

---

## 1. Summary

Promark 的「旋轉軸外框」預覽目前只跑一輪就停。用戶反饋希望和 B 系列一樣可以連續預覽。本 PRD 做兩件事（原本的第三件已取消）：

| # | 項目 | 涉及 |
|---|---|---|
| R-1 | 旋轉軸外框可以連續預覽，由使用者用「連續預覽」checkbox 決定 | Beam Studio、Swiftray |
| R-2 | 停止時，本輪剩兩秒內就等它跑完（回到起點），否則立即中止 | Beam Studio、Swiftray |
| ~~R-3~~ | ~~立即中止後，Swiftray 依控制卡回報的 A 軸位置把旋轉軸轉回起點，再鬆馬達~~ 2026-12-17 取消：立即中止維持原本行為（立刻切斷、不轉回）。做法與測試結果留在 §9 供日後參考 | — |

## 2. Background & current state

- 外框預覽由 `FramingTaskManager.startPromarkFraming` 送 `startFraming` 給 Swiftray。
- Swiftray 的 `SwiftrayServer::startFraming` 產生外框 gcode 後呼叫 `createFramingJob(code, !rotary_mode)`：非旋轉軸的工作設 `auto_loop`，跑完自動重跑；旋轉軸模式刻意不循環。
- 旋轉軸外框的 gcode 由 `DirtyAreaOutlineGenerator::handleSplitedRotary` 產生：每個 split 一次 `G1A`、三圈外框，最後 `G1A0` 回起點。外框每 10 mm 切一個點，split 很小時一輪可以上萬行。
- `BSLMotionController::stop()` 直接 `lcs_stop_execution`，接著 `M105`（振鏡回 0,0、鬆馬達）。A 軸停在哪裡就留在哪裡，所以之前不敢讓旋轉軸循環。
- 每一輪結束的 `M2` 會在 list 裡鬆馬達，下一輪的 `M101` 再鎖上。

## 3. Goals & non-goals

**Goals**：R-1、R-2。

**Non-goals**
- 丟步與驅動力矩偏小的問題（§10）。本 PRD 只保證「依計數回到起點」，計數本身和實際角度的落差不處理。
- 不改 A 軸的速度、起步速度、加速時間。
- 「旋轉軸」預覽（`RotateAxis`，不轉 A 軸）不變。

## 4. Scenarios

1. 使用者開啟外框預覽，點「旋轉軸外框」，跑一輪後停止。和改動前相同。
2. 使用者勾選「連續預覽」後點「旋轉軸外框」，預覽一輪接一輪，直到按停止。
3. 第一輪進行中才勾選，這一輪結束後接著跑下一輪。
4. 連續預覽中取消勾選，本輪跑完後結束，旋轉軸回到起點。
5. 連續預覽中按停止（再點一次同一個按鈕、F1、切到另一種預覽、按「開始工作」）：
   本輪剩兩秒內就等它跑完；否則立即中止，旋轉軸停在當下的位置（和改動前相同）。

## 5. Acceptance criteria

入口：Promark 連線、文件開啟旋轉軸、上方工具列的外框預覽。視窗開啟時會自動跑「旋轉軸」預覽，以下都從點「旋轉軸外框」開始。先在夾頭上做記號。

| # | 操作 | 預期 |
|---|---|---|
| A-1 | 不勾選，點「旋轉軸外框」 | 跑一輪後自己停，按鈕回到未執行狀態，記號回到起點 |
| A-2 | 開啟視窗（文件有開旋轉軸） | 「連續預覽」checkbox 在「旋轉軸外框」按鈕正下方，一直顯示；沒開旋轉軸時沒有這個 checkbox。勾選不影響「旋轉軸」預覽 |
| A-2b | 勾選後關閉視窗再開 | 回到不勾，不記憶上次的選擇（和 B 系列一致） |
| A-3 | 先勾選，再點「旋轉軸外框」 | 從第一輪就由 Swiftray 循環，連續跑，兩輪之間約 1 秒（A 軸回起點再轉到第一個 split，加上每輪的收尾）；按鈕維持轉圈 |
| A-4 | 第一輪進行中勾選 | 這一輪結束後繼續下一輪 |
| A-5 | 預覽已結束後才勾選 | 不會自己開始，要再點一次「旋轉軸外框」 |
| A-6 | 連續預覽中取消勾選 | 本輪跑完後停止，記號回到起點，沒有多跑一輪 |
| A-7 | 一輪快結束（剩兩秒內）時按停止 | 出現「正在完成本輪預覽...」，本輪跑完後停止，沒有多跑一輪 |
| A-8 | 一輪還剩超過兩秒時按停止（例如剛開始、或起點與結尾的移動很長時） | 立刻停下，不等目前的 A 軸移動走完，也不轉回起點；馬達鬆開 |
| A-9 | A-7 等待中再按一次停止 | 立即中止，行為同 A-8 |
| A-10 | 連續預覽中按「開始工作」 | 先依 A-7 / A-8 停止預覽，再送出工作 |
| A-11 | split 設很小（一輪上萬行） | 兩輪之間的停頓不隨 split 數變長 |
| A-12 | 新版 Beam Studio 配舊版 Swiftray | 勾選後仍可連續（前端每輪重送），停止一律立即中止 |

邊界情況
- 第一輪太長、Swiftray 還沒把整輪排進 list 時按停止：剩餘時間未知，視為立即中止。
- 兩輪之間（上一輪 session 已結束、下一輪還沒開始）按停止：立即中止，此時 A 軸在起點。

## 6. Must not change

| 檔案 / 函式 | 呼叫者 — 必須維持的行為 |
|---|---|
| `FramingTaskManager.startFraming` / `stopFraming` | `FramingModal/index.tsx`（B 系列等）— `loop` 選項與原本相同，不受 Promark 的 `rotaryLoop` 影響 |
| 同上 | `MonitorTask.tsx`、`PromarkSettings.tsx`、`ZAxisAdjustment.tsx`、`ConnectionTest.tsx` — 非旋轉的紅光仍然送一次，由 Swiftray 循環，停止時立即停，不帶 `finishRoundWithinMs` |
| 同上 | `MonitorTask.tsx` 也能啟動旋轉軸外框（不帶 `loop`，跑一輪）— **行為有變**：停止時會帶 `finishRoundWithinMs`，本輪剩兩秒內會等它跑完，期間按鈕維持停用 |
| `FramingTaskManager.startPromarkFraming` / `stopPromarkFraming`、`FramingModal.promark.tsx` | BeamGo（`fbg1`，#1091 起共用同一個視窗與啟動流程）— 不會進入旋轉軸循環：請求不帶 `loop`、停止不帶 `finishRoundWithinMs`、沒有 checkbox；外框功率照舊傳遞；啟動途中被停止的撤回機制（`run`）保留 |
| `FramingModal/index.module.scss` | `FramingModal/index.tsx`（B 系列）— 只新增 `.option`、`.option-checkbox` 兩個 class，B 系列的視窗沒有使用 |
| `deviceMaster.startFraming` | 所有呼叫者 — 不帶 `loop` 時請求內容不變；回傳多一個選填的 `loop` |
| `deviceMaster.stopFraming` | 所有呼叫者 — 不帶參數時仍是立即停止 |
| Swiftray `startFraming` action | 舊版 Beam Studio — 不帶 `loop` 時旋轉軸仍只跑一輪，非旋轉軸仍循環 |
| Swiftray `stopFraming` action | 舊版 Beam Studio — 不帶 `finishRoundWithinMs` 時立即停止；回應多一個 `finishing` 欄位 |
| `BSLMotionController::stop()` | 所有工作 — 沒有改動 |
| `BSLMotionController::markJobStarting()` | `Machine::startJob` — 仍設定 `job_starting_`，另外重設本 PRD 新增的旗標 |
| `BSLMotionController::commandRunnerThread` | 所有工作 — 只有紅光工作被要求「跑完這輪就停」且 session 已結束時才丟棄指令 |
| `JobExecutor::exec()` | 所有工作 — `end()` 且 `auto_loop` 同時成立的情況原本不存在（到尾端時當下就 reload），新增的 reload 只在中途打開循環時生效 |

## 7. Design

### 7.1 Beam Studio

- `FramingModal.promark.tsx`：checkbox（`framing.repeat`）放在「旋轉軸外框」按鈕正下方，用位置表示它只對這個預覽生效；有旋轉軸選項時一直顯示，可以先勾再點。預設不勾，不保存，每次開啟視窗都從不勾開始（和 B 系列的 `FramingModal/index.tsx` 一致）。變更時呼叫 `manager.setLoop()`，不會自己啟動預覽。
- `FramingTaskManager`
  - `startPromarkFraming`：旋轉軸外框的請求帶 `loop`。回應有 `loop: true` 表示 Swiftray 自己循環（`swiftrayLoops`）。
  - `watchRotaryRound`：每 300 ms 讀一次 report，工作結束（完成或中止）就把狀態改回未執行。只有在 Swiftray 沒有自己循環、且勾選連續時，才由前端重送下一輪（舊版 Swiftray 的後備做法）。
  - `setLoop`：執行中變更時送 `setFramingLoop`，依回應更新 `swiftrayLoops`。
  - `stopPromarkFraming`：旋轉軸外框送 `stopFraming({ finishRoundWithinMs: 2000 })`。回應 `finishing: true` 時顯示「正在完成本輪預覽...」並等工作結束；否則視為已停止。等待中再按一次就送不帶參數的 `stopFraming`。
- 前端不再估算一輪的時間。

### 7.2 Swiftray

- `startFraming`：`loop` 為 true 時旋轉軸工作也設 `auto_loop`，外框 gcode 只產生一次。
- `setFramingLoop` action：設定執行中工作的 `auto_loop`，並設定控制器的 `finish_framing_round_`。
  - 關閉：控制器在本輪 session 結束後，把排在後面的指令直接丟棄（仍回報完成），工作因此正常結束。丟棄一旦開始就不能反悔。
  - 中途打開：`JobExecutor::exec()` 在工作已到尾端但 `auto_loop` 為 true 時 reload，只要本輪還沒結束就能接下去。
- `stopFraming` 的 `finishRoundWithinMs`：`BSLMotionController::framingRoundRemainingMs()` 回報本輪剩餘時間。
  - 第二輪起用上一輪實測的長度（`M3` 被處理到 session 結束）。
  - 第一輪用估計值：該輪所有 list 的預估時間，A 軸移動改用含加減速與固定成本的 `PromarkTiming::axisMoveTimeMs`。估計值要等該輪的 `M2` 處理完才有。
  - 剩餘時間在門檻內就走 `setFramingLoop(false)`，否則 `stopJob()`。
- `BSLMotionController::stop()` 不改：立刻 `lcs_stop_execution`，接著 `M105`。
  - 2026-12-17 之前的版本曾在這裡加上「等目前的 A 軸移動結束（最多 5 秒）再切斷，然後依計數轉回起點」。實機上單次移動 4 到 5 秒時，按停止要等整次移動走完，反應太慢，因此整段拿掉。

## 8. Data contracts

Swiftray websocket，`/devices/<port>` 的 action：

| action | params | 回應新增欄位 |
|---|---|---|
| `startFraming` | 新增選填 `loop: boolean`（只對帶 `rotaryInfo` 的請求有意義） | `loop: true`：工作會自己循環 |
| `setFramingLoop`（新） | `{ loop: boolean }` | `loop: boolean`：目前是否由 Swiftray 循環。沒有執行中的紅光工作、或已來不及時為 false |
| `stopFraming` | 新增選填 `finishRoundWithinMs: number` | `finishing: boolean`：true 表示沒有立即停止，工作會在本輪結束後自己完成 |

舊版 Swiftray 會忽略新參數，對未知 action 回 `success: true` 但沒有 `loop`，所以前端一律以欄位是否存在且為 true 來判斷，不看版本號。

## 9. Hardware findings（2026-12-15）

一台 Promark 加夾頭式旋轉軸，USB，記號做在夾頭上。用 Playground 的腳本直接連 BSL 板。計數由腳本讀取，實際角度由人看記號。

**A 軸位置讀回**
- `lcs_get_axis_status` 的第一個位置值是 A 軸累計脈衝，基準 `0x40000000`，移動中約 25 ms 更新一次，`lcs_stop_execution` 後 1 ms 內定住。
- 它是送出的脈衝數，不是編碼器：手轉夾頭讀值不變，重新連線和鬆馬達也不會歸零。只能當馬達鎖住期間的相對值，所以轉回起點一定要在鬆馬達之前。
- 這張板子在 SDK 內走 `Executor7` 路徑。`get_axis_status` 在 x64、x86 的 DLL 和 Intel Mac 的 dylib 都有匯出（只查了符號，沒有在那些平台執行）。

**停止與 list**
- 已排入但還沒執行的 list 在停止後會被丟掉。
- list 的 busy 旗標不可靠，判斷軸是否停下要看 `axis1Stop`。
- 轉到一半停止，再依讀回的差值轉回：5 次都回到計數 0（停在 +1375 到 +1410 脈衝之間）。
- 等 `axis1Stop` 才停止：兩種時機都剛好停在一次移動結束的位置（+1890 脈衝），轉回後計數為 0。
- 板子接受起步速度 0，會從 0 平滑加速。

**丟步（未解決，不在本 PRD 範圍）**

同一個 list 內來回 22 mm 共 10 次，全程馬達鎖住、結束時計數為 0：

| 最高速度 / 起步速度（pulse/s） | 耗時 | 記號 |
|---|---|---|
| 3200 / 1600（現行值） | 16 秒 | 明顯偏移，馬達還鎖著時就已經偏了 |
| 1600 / 200 | 27 秒 | 仍有偏移，較小 |
| 800 / 100 | 44 秒 | 幾乎沒有偏移 |
| 3200 / 100、3200 / 0 | 約 18 秒 | 無法判斷（測試中途手轉過夾頭） |

- 偏移和是否急停無關：不急停的對照組一樣偏。
- 轉動期間用手就能轉動夾頭，驅動力矩看起來偏小。
- 同一顆旋轉軸在 grblHAL 韌體（`Ador_STM32F4_grblHAL`）的設定是 63 steps/mm、最高 100 mm/s、加速度 1000 mm/s²、從 0 加速；Swiftray 是 63 pulse/mm、3200 pulse/s（約 50 mm/s）、起步 1600 pulse/s、加速時間 255 ms。

**前端第一版（每輪重送）在實機上的觀察**
- 兩輪之間的停頓可以接受。
- 「正在完成本輪預覽」在第一輪很難觸發，觸發時常多跑一輪；第二輪起正常。原因是第一輪的時間是前端粗估的。這是改由 Swiftray 判斷的理由。

## 10. Rollout

1. Swiftray #547：`loop`、`setFramingLoop`、`finishRoundWithinMs`。可以先合併，舊版 Beam Studio 不受影響。
2. Beam Studio #1093：checkbox 與對接。配舊版 Swiftray 時走後備做法。23 種語言的 `rotation_frame_warning` 已補齊。

## 11. Open decisions

1. ~~預覽結束後才勾選，是否要立刻開始？~~ 2026-12-17：不開始（A-5）。
2. ~~checkbox 是否要記住上次的選擇、是否預設勾起？~~ 2026-12-17：預設不勾，不記住上次的選擇（一度改成記住，同日因 B 系列不記而改回，兩個系列一致）。預設勾起會改變舊用戶的行為，且丟步會逐輪累積；穩定後再評估。checkbox 改為一直顯示在外框按鈕下方，避免第一輪一定是不循環的工作。
3. 連續預覽時每輪結束的 `M2` 會鬆馬達、下一輪再鎖上。是否改成整個循環期間都鎖住？目前：不改，等上機看是否造成位移再決定。
4. ~~提示文字仍寫「較早停止…打點位置可能偏移」，是否改寫？~~ 2026-12-17：R-3 取消，立即中止確實會讓位置偏移，文字維持。

## 12. Risks & follow-ups

- Swiftray 端沒有自動測試，以下假設來自讀程式加上 2026-12-17 的實機觀察，沒有另外量測：
  - `M2` 的處理會卡到該輪實際跑完才返回（所以「session 結束」等於「這輪跑完」）。實機上「跑完這輪再停」沒有提早結束，和這個假設一致。
  - 第一輪的剩餘時間是估計值。低估時會被判成「快結束」，停止要等整輪跑完。
- 2026-12-17 實機 log：「跑完這輪再停」之後丟棄排隊指令花了 2.1 秒（約 4000 行，一圈丟一行），已改成一次清空。
- 2026-12-17 實機：由 Swiftray 循環的連續預覽可以運作，兩輪之間約 1 秒，可接受。同日確認 A-4（第一輪進行中勾選）、A-6（取消勾選後本輪跑完才停）、A-7（快結束時停止會等本輪完成）、A-8（其他時候停止立刻結束）、A-9（等待中再按一次立即中止）。
- 丟步：連續預覽會讓偏移逐輪累積。在測試用的這顆旋轉軸上，來回 10 次就看得出來。要另外處理（降低起步速度、確認驅動電流、換一組硬體交叉比對）。
- 舊版 Swiftray 的後備做法每輪都重新產生 gcode，split 很小時成本沒有量過。
- 2026-12-17 code review（由沒有背景的 agent 進行）後修正：已停止的旋轉軸預覽殘留狀態會讓之後非旋轉的紅光停止時卡住；等待本輪完成期間切換 checkbox 會讓工作繼續而畫面卡住；啟動請求途中取消勾選沒有送出；啟動途中按停止可能留下沒人管的紅光。Swiftray 端把「丟棄排隊指令」限制在本工作已跑完一輪之後。
- 2026-12-17 第二次 review（Codex）後修正三項，都經對照程式確認：停止請求還沒回覆時切換 checkbox，會把工作重新設成循環而停止一直等待；準備預覽期間取消勾選，會被點按當下的值蓋掉；工作剛被接受、控制器還沒處理到 `M103` 時，Swiftray 以控制器的旗標判斷「不是紅光工作」而拒絕取消循環。Swiftray 改成以工作本身的型別判斷（`JobExecutor::setActiveFramingJobLoop`）。
- 2026-12-17 PR review（#1093、#547）後修正四項，都經對照程式確認：
  - 從一種預覽切到另一種時，視窗先停止再等 500 ms 才啟動；這段時間改動 checkbox，啟動時仍帶著點按當下的值。視窗改成啟動時才讀最新的勾選狀態。
  - 停止請求還沒回覆時這一輪剛好完成，前端（由前端補送下一輪的情況）會再送一輪。改成停止請求在途時不補送，只繼續輪詢。
  - 第一次停止還沒回覆就再按一次，第二次仍帶 `finishRoundWithinMs`。改成第二次直接立刻切斷；第一次晚到的回覆不再改動任何狀態，等立刻切斷確認後才返回。
  - Swiftray：發起預覽的連線斷掉（分頁關閉、重新整理、renderer 異常結束）後，循環的紅光沒有人能停。`SwiftrayServer` 記下發起的 socket 與該次工作（`framing_socket_`、`framing_job_`），斷線時只在「斷的是發起者，且進行中的仍是同一個工作」時停止。非旋轉軸的外框原本就會循環，同樣受這個處理保護。BeamGo 的外框走 `beamgo::Manager`，不在這次範圍。
- review P1-1 處理了這個 PR 拉長的那一段：Monitor 在「停止紅光 → 等 500 ms → 送出工作」之間被關閉時，`MonitorControl` 不再送出工作。只有振鏡機型會從 Monitor 走紅光，它們的工作分頁不會被重新掛載（`Monitor.tsx` 的 `taskMode` 對振鏡機型固定為 WORKING），所以卸載就等於 Monitor 已關閉。Monitor 的分頁切換不會卸載內容（antd Tabs 預設保留非作用中的分頁）；B 系列的工作分頁會在機器離開 IDLE 時因 key 改變而重新掛載，但那發生在 `onPlay` 已經呼叫之後，不受這個檢查影響。
- 另案追蹤（`main` 上既有，所有機型）：`MonitorContext.onPlay` 本身開始之後（設定原點、上傳、`DeviceMaster.go`）才關閉 Monitor，工作仍會送出。要不要在 `go()` 前以 `isClosed` 擋下，等於決定「上傳途中關閉 Monitor 是否取消工作」，影響所有機型，不在這個 PR 處理。
- Review 提出但沒有處理：`setFinishFramingRound` 的檢查與設定之間有極短的競爭窗口（恰好在一輪邊界重新勾選）；`finish_framing_round_` 在工作結束後要到下一個工作開始才重設，期間工作以外送進控制器的指令會被丟棄（目前沒有這樣的流程）。

## 13. Test plan

- 單元測試：`helpers/device/framing.spec.ts` 的「Promark rotary red light keeps going until stopped」（Swiftray 自己循環、每次一輪、出錯與競態三組）、`FramingModal.promark.spec.tsx`（checkbox 與「開始工作」）、`swiftray-control.spec.ts` 與 `device-master.spec.ts`（參數傳遞）。涵蓋 A-1 到 A-7、A-9、A-10、A-12 的前端邏輯。
- 上機：2026-12-17 已確認 A-3、A-4、A-6、A-7、A-8、A-9。尚未逐項記錄的是 A-1、A-2、A-2b、A-5、A-10、A-11（split 很小）、A-12（配舊版 Swiftray）。需要對照時看 Swiftray log 裡的 `Server::startFraming`、`Server::setFramingLoop`、`Server::stopFraming - round remaining`、`dropping N queued commands`。
- Swiftray 沒有對應的自動測試。
