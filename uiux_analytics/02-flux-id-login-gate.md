# FLUX ID 登入牆（首次流程第二步）— UI/UX 分析

| 項目 | 內容 |
| --- | --- |
| 審查範圍 | 語言頁按「下一步」後出現的「登入或註冊」對話框：版面、文案、略過方式、鍵盤操作、重新整理／返回的行為。**只看不登入**（未輸入任何帳密、未點社群登入、未開註冊頁） |
| 入口 | `#/` 按「下一步」→ `#/initialize/connect/flux-id-login`。這個路由本身是空白頁，內容是用事件叫出來的對話框 |
| 審查方式 | 實測（網頁版 dev build，`http://127.0.0.1:8082/`，1440×900，zh-TW／en）＋程式碼 |
| 主要程式碼 | `packages/core/src/web/app/pages/FluxIdLogin.tsx`、`app/components/dialogs/FluxIdLogin.tsx`、`app/components/dialogs/FluxIdLogin.module.scss`、`app/components/dialogs/FluxPlusModal.tsx`、`app/actions/dialog-caller.tsx:102-117`、`app/contexts/DialogContext.tsx` |
| 審查日期 | 2026-12-09 |

## 一句話結論

使用者還沒看到自己的機器，就先被一個「登入或註冊」的對話框擋住，而唯一的「之後再說」是左下角一行 12px 的底線字；再加上這一頁**重新整理就變成沒有任何按鈕的空白頁**。把登入移到機器連上之後（或改成歡迎頁上的非阻斷卡片），並把略過做成正式按鈕，是整條首次流程裡 CP 值最高的改動之一。

## 現況走查

![登入牆（zh-TW）](screenshots/02-login-gate-zh-tw.jpg)

1. 背景是空白頁＋深色頂欄，中央 400px 寬的 antd Modal（實測位置 520,209，400×483）。
2. 由上到下：
   - 標題「登入或註冊」（16px 粗體）
   - 藍色「Continue with Facebook」、白底黑框「Continue with Google」（各 351×42）
   - 分隔線「or」
   - 「電子信箱」「密碼」兩個輸入框（只有 placeholder，沒有標籤）
   - 「記住我」核取方塊（左）、「忘記密碼」（右，12px）
   - 黃色主按鈕「登 入」（352×32）
   - 白底次按鈕「註冊 FLUX 帳號」（352×32）
   - 左下角「稍後登入」：12px、`font-weight: 500`、底線、可點範圍 **48×19px**
3. 右上角有 antd 的 X。
4. 略過的三種方式（實測／程式碼）：點「稍後登入」、點 X、按 Esc，都會觸發同一個 `onClose` → `window.location.hash = hashMap.machineSetup`（`pages/FluxIdLogin.tsx:16-18`）。點遮罩（Modal 外面）依 antd 預設也會關閉（`FluxPlusModal.tsx:27-34` 沒有設 `maskClosable={false}`；程式碼推論，未實測）。

做得好的地方（請保留）：

- **登入不是硬性要求**：Esc／X／「稍後登入」都能過，而且三者去向一致。
- 首次流程中登入成功是 `silent` 模式（`pages/FluxIdLogin.tsx:18` 傳入 `!isReady`），不會再疊一個點數對話框（`dialogs/FluxIdLogin.tsx:93-95`），直接進機型選擇。
- 密碼欄 Enter 可送出（`onPressEnter={handleLogin}`）。
- 主按鈕黃底黑字對比 14.6:1（實測），辨識度好。

## 問題與建議

### 02-1 在這一頁重新整理（或直接開這個網址）會變成空白死路

- **嚴重度**：P1 高
- **類型**：Bug
- **現況（證據）**：
  - 實測（重現 2 次）：位於 `#/initialize/connect/flux-id-login` 時重新整理，8–9 秒後畫面仍只有深色頂欄＋空白灰底；`document.querySelector('.ant-modal')` 為 `null`、`document.body.innerText` 為空字串。沒有按鈕、沒有連結、鍵盤也沒有東西可按。

    ![重新整理後的空白頁](screenshots/02-login-gate-blank-after-reload.jpg)
  - 原因（程式碼推論）：這個路由的頁面元件只在 `useEffect` 裡呼叫 `dialog.showLoginDialog(...)`（`pages/FluxIdLogin.tsx:11-19`），而對話框是靠 `eventEmitter.emit('ADD_DIALOG_COMPONENT', …)` 通知 `DialogContextProvider`（`actions/dialog-controller.ts:6-8`）。Provider 的監聽也是在自己的 `useEffect` 裡註冊（`contexts/DialogContext.tsx:49-63`）。React 的 effect 執行順序是子元件先、祖先後，所以冷啟動時頁面的 emit 早於 Provider 的 `on`，事件直接遺失。從語言頁點「下一步」進來時 Provider 早已掛載，所以正常。
  - 入口判斷不會救它：`apps/web/src/index.tsx:47-53` 對 `#/initialize…` 開頭的網址不做任何導向（桌面版 `actions/global.ts:36-42` 相同）。
- **影響**：任何在登入牆按了重新整理的人（網頁版 F5／下拉重新整理；桌面版 Cmd/Ctrl+R、或 App 在這一頁時當掉重開而保留 hash）。畫面沒有任何提示，一般使用者只會覺得「軟體壞了」。網頁版使用者還可以手動改網址，桌面版使用者沒有網址列可改（桌面版未實測，為程式碼推論）。
- **建議修改**（擇一）：
  1. **推薦**：這一頁不要再用事件叫對話框，直接在頁面元件裡 render 登入內容（`<FluxIdLogin onClose=… silent />`），登入就是這個路由的頁面本體。
  2. 或在 `DialogContextProvider` 把監聽改到 render 階段同步註冊／用 `useLayoutEffect` 並在 emit 端加佇列（Provider 尚未就緒時暫存事件）。
  3. 保底：`pages/FluxIdLogin.tsx` 在背景頁面放一顆置中的「繼續設定機器」按鈕，即使對話框沒出現也有出口。
- **Reasoning**：首次流程裡出現「沒有任何控制項的畫面」是最嚴重的一類體驗缺陷（死路），而且修正範圍很小。方案 1 同時消除了「空白頁＋彈窗」這個不必要的結構。
- **改善有感信心**：93/100 — 客觀壞掉、可穩定重現；扣分只因為觸發需要「在這一頁重新整理」這個動作。
- **實作成本**：S。`pages/FluxIdLogin.tsx`（方案 1）或 `contexts/DialogContext.tsx`（方案 2）。

### 02-2 登入牆排在「看到自己的機器」之前，而且略過選項幾乎看不到

- **嚴重度**：P1 高
- **類型**：資訊架構／可用性
- **現況（證據）**：
  - 順序：語言 → **登入牆** → 選機型 → 選連線 → 教學 → 輸入 IP（實測）。使用者此時還不知道軟體長怎樣、也還沒連上機器。
  - 略過選項「稍後登入」：實測 12px、`rgba(0,0,0,0.88)`、底線、48×19px、位於對話框左下角（544,647），和上方兩顆 352×32 的按鈕相比面積約 1/12。它是 `<div onClick>`（`dialogs/FluxIdLogin.tsx:139`），不是按鈕也不是連結。
  - 對話框有四個比它顯眼的行動（Facebook、Google、登入、註冊）。
- **影響**：
  - **新手個人創作者**：很容易解讀成「要有帳號才能用」。沒有帳號的人會被導去外部瀏覽器註冊（`browser.open(lang.signup_url)`，`dialogs/FluxIdLogin.tsx:135`），離開 App、收驗證信、再回來——還沒連上機器就先流失。
  - **教育／Makerspace**：共用電腦上不應該登入個人帳號，但畫面沒有明顯的「不登入」選項。
  - **商業面**：FLUX ID 的價值（雲端、AI 點數、Design Market）在使用者做出第一件作品之後才有說服力；在這裡強推，註冊率的分母是「還沒看到產品的人」。
- **建議修改**：
  1. **移動位置**：首次流程拿掉這一步。機器連線成功後落地的歡迎頁本來就有「註冊 FLUX 帳號即可免費獲得 AI 點數！」＋「登入或註冊」按鈕（實測，見 `screenshots/06-landing-welcome-after-setup.jpg`），登入入口不會消失。
  2. 若商業上堅持留在首次流程：放在**連線成功之後**當成「最後一步（可略過）」，並把版面改成：
     - 標題：zh-TW「登入或註冊」 → 「建立免費的 FLUX 帳號（可略過）」；en `Log in or Sign Up` → `Create a free FLUX account (optional)`
     - 標題下加 2–3 條具體好處（雲端存檔、AI 點數、Design Market 檔案）
     - 「稍後登入」改成和「註冊」同寬的文字按鈕（antd `Button type="text" block`），文案 zh-TW「先不用，繼續設定」／en `Not now`，放在最下方置中。
  3. 無論哪個方案，「稍後登入」都要改成 `<button>`（見 02-5）。
- **Reasoning**：
  - 先給價值再要承諾（progressive commitment）。Glowforge 必須先有帳號是因為它是雲端機；Beam Studio 不登入也能完整切割，強制感只會增加摩擦。LightBurn、xTool Studio 的首次啟動都可以不登入直接進主畫面。
  - 「略過」是這個畫面上對多數新使用者而言的主要路徑，主要路徑不應該是畫面上最小的元素（Fitts's law、視覺層級）。
- **改善有感信心**：78/100 — 違反順序與層級原則、實測的尺寸差距明確；扣分是因為沒有真實漏斗數據，且「移走登入」可能影響帳號註冊量，需要 A/B。
- **實作成本**：S（只改略過按鈕與文案：`dialogs/FluxIdLogin.tsx`、`.module.scss`、語言檔）～ M（調整流程順序：`Home.tsx:44` 的連結、`pages/FluxIdLogin.tsx`、`useConnectionTest.ts` 的 `onFinish`）。

### 02-3 沒有說明「為什麼要登入」

- **嚴重度**：P2 中
- **類型**：文案／資訊架構
- **現況（證據）**：對話框只有標題「登入或註冊」，沒有任何一句好處說明。`FluxPlusModal` 原本有左側的 FLUX+ 功能橫幅（AI 去背、雲端、盒子產生器…），但 `helpers/is-flux-plus-active.ts` 目前是 `const isFluxPlusActive = false`，橫幅整個不顯示（`FluxPlusModal.tsx:24,36`），Modal 寬度也因此是 400 而非 726（實測 400）。語言檔裡有現成但沒被使用的文案：`flux_id_login.new_to_flux`（「還不是會員？免費註冊新帳號」）、`flux_id_login.unlock_shape_library`（「登入使用百萬圖形資源」）——全專案搜尋不到引用。
- **影響**：使用者被要求做一件事卻不知道回報是什麼；會登入的只剩本來就有帳號的人。
- **建議修改**：標題下加一行價值主張。zh-TW：「登入後可使用雲端存檔、AI 點數與 Design Market 設計檔。不登入也能正常切割與雕刻。」en：`Sign in for cloud storage, AI credits and Design Market files. You can cut and engrave without an account.`
- **Reasoning**：明講「不登入也能用」反而提高信任，願意登入的人是因為好處而不是因為被擋住。
- **改善有感信心**：60/100 — 很可能有感，但對註冊率的方向需要實驗。
- **實作成本**：S。`dialogs/FluxIdLogin.tsx` ＋語言檔。

### 02-4 zh-TW 下有三段沒翻譯的英文

- **嚴重度**：P2 中
- **類型**：文案
- **現況（證據）**：實測 zh-TW 畫面出現 `Continue with Facebook`、`Continue with Google`、`or`。程式碼寫死：`dialogs/FluxIdLogin.tsx:52`、`:55`、`:104`（`<Divider>or</Divider>`）。其餘 22 種語言也一樣。
- **影響**：所有非英文使用者。對話框最上面、最顯眼的兩顆按鈕是英文，和下面的中文混在一起，看起來像外掛拼貼。
- **建議修改**：新增 `flux_id_login.continue_with_facebook`／`continue_with_google`／`or` 三個 key。
  - zh-TW：「使用 Facebook 帳號繼續」「使用 Google 帳號繼續」「或」
  - en：維持 `Continue with Facebook`／`Continue with Google`／`or`
- **Reasoning**：Google／Facebook 的品牌規範都允許（並提供）在地化的按鈕文字。
- **改善有感信心**：90/100 — 客觀缺漏，修了一定看得到。
- **實作成本**：S（程式）＋ 23 個語言檔的翻譯。

### 02-5 鍵盤只能碰到一半的控制項；略過只能靠「猜 Esc」

- **嚴重度**：P2 中
- **類型**：無障礙
- **現況（證據）**：實測列出對話框內可聚焦元素：`Close`、電子信箱、密碼、核取方塊、「登 入」、「註冊 FLUX 帳號」。**聚焦不到**的有：Facebook、Google、「忘記密碼」、「稍後登入」（以及「記住我」文字）——它們都是 `<div onClick>`（`dialogs/FluxIdLogin.tsx:51-56, 122-128, 139`）。
  - 鍵盤使用者要略過只能按 Esc 或 Tab 到右上角的 X；畫面上寫著的「稍後登入」反而按不到。
  - 兩個輸入框沒有 `<label>`、沒有 `autocomplete`、Email 欄是 `type="text"`（實測 `autocomplete` 為空字串、`type === 'text'`），密碼管理員與行動鍵盤都得不到提示。
  - 「記住我」的核取方塊是受控但 `onChange={() => {}}`（`:123`），靠外層 div 的 onClick 切換；鍵盤按空白鍵不會改變狀態（程式碼推論）。
- **影響**：鍵盤／讀屏使用者；用密碼管理員的人（小型工作室很常見）。
- **建議修改**：
  - OAuth 兩顆改成 `<button type="button">`；「忘記密碼」改成 `<a>` 或 antd `Button type="link"`；「稍後登入」改成 `<button>`。
  - Email：`type="email" autoComplete="username"`；密碼：`autoComplete="current-password"`；兩者加 `aria-label` 或可見標籤。
  - 「記住我」改用 antd `Checkbox`（`checked`＋`onChange`）。
- **Reasoning**：WCAG 2.1.1（鍵盤可操作）、1.3.5（輸入目的）。這些都是把 div 換成語意元素，沒有設計成本。
- **改善有感信心**：62/100 — 對鍵盤使用者是「能不能用」的差別；密碼管理員自動填入對一般人也有感，但受影響人數有限。
- **實作成本**：S。`dialogs/FluxIdLogin.tsx`、`.module.scss`。

### 02-6 從機型頁按「上一頁」會再跳一次登入牆

- **嚴重度**：P2 中
- **類型**：互動回饋
- **現況（證據）**：實測：略過登入 → 機型選擇 → 點進「Beambox Series」第二層 → 瀏覽器上一頁，結果回到 `#/initialize/connect/flux-id-login`，登入對話框再次出現。原因有二：登入牆佔了一筆瀏覽歷史；機型頁的第一層／第二層是同一個網址內的 state（`SelectMachineModel.tsx:37`），不會產生歷史紀錄。
- **影響**：網頁版使用者想「回上一層選別的系列」時，得到的卻是剛剛才關掉的登入框，強化「它一直叫我登入」的感受。
- **建議修改**：略過或登入成功後用 `history.replaceState`／`navigate(…, { replace: true })` 前往機型頁，讓登入牆不留在歷史裡；機型第二層改成有自己的網址（見 03-3）。
- **Reasoning**：一次性的閘門不該出現在返回堆疊中（和登入後不能按返回回到登入頁同理）。
- **改善有感信心**：66/100 — 實測可重現，但只影響網頁版且需要使用者按上一頁。
- **實作成本**：S。`pages/FluxIdLogin.tsx:17`。

### 02-7 英文用語混用 Log in／Sign in／Sign Up／Create

- **嚴重度**：P3 低
- **類型**：文案
- **現況（證據）**：實測 en 對話框文字：標題 `Log in or Sign Up`、主按鈕 `Log in`、次按鈕 `Create Your FLUX Account`、略過 `Sign in later`。同一個動作有 `Log in`／`Sign in` 兩種說法，註冊有 `Sign Up`／`Create` 兩種，大小寫規則也不一致（`Log in` vs `Sign Up`）。zh-TW 的「登 入」中間被 antd 自動插入空白（兩個中文字的按鈕預設行為），和同畫面其他文字的字距不同。
- **影響**：英文使用者的細節質感；非母語者會懷疑 `Log in` 和 `Sign in` 是不是兩件事。
- **建議修改**：統一為 `Log in`／`Sign up`：標題 `Log in or sign up`、主按鈕 `Log in`、次按鈕 `Create a FLUX account`、略過 `Not now`。antd 以 `ConfigProvider` 的 `button={{ autoInsertSpace: false }}` 關掉中文自動加空白（antd 5.17 起支援，專案目前為 5.23.2；會影響全站兩個中文字的按鈕，需一併看過）。
- **Reasoning**：同一概念只用一個詞（一致性）。
- **改善有感信心**：42/100 — 偏細節。
- **實作成本**：S。`en.ts`、`router.tsx` 的 `ConfigProvider`。

### 02-8 「註冊 FLUX 帳號」把人送到外部瀏覽器後沒有接回來的設計

- **嚴重度**：P3 低
- **類型**：互動回饋
- **現況（證據）**：程式碼 `dialogs/FluxIdLogin.tsx:135`：`browser.open(lang.signup_url)`（`https://id.flux3dp.com/user/login#up`）。對話框本身不變，沒有「註冊完成後回到這裡登入」的提示，也沒有輪詢登入狀態。**未實測**（依規則不開啟註冊頁）。
- **影響**：選擇註冊的新使用者要在瀏覽器完成註冊、收驗證信（`not_verified` 錯誤訊息存在，表示需要驗證），再自己切回 App 輸入帳密。
- **建議修改**：點「註冊」後對話框切換成等待狀態：「已在瀏覽器開啟註冊頁。完成後回到這裡登入。」＋「我已完成註冊」（聚焦到 Email 欄）＋「先不用，繼續設定」。
- **Reasoning**：跨 App 的流程需要在原地留下「接下來做什麼」的提示，否則使用者回來時面對的是和離開前一模一樣的畫面。
- **改善有感信心**：45/100 — 合理但未實測、且依賴註冊頁本身的行為。
- **實作成本**：S–M。`dialogs/FluxIdLogin.tsx`。

## 缺失的功能／入口

- **回上一步（語言）**：對話框沒有「返回」。選錯語言的人只能靠瀏覽器上一頁（桌面版沒有）。若依 02-2 把登入移走，這個問題自然消失。信心 50/100，成本 S。
- **隱私／條款連結**：註冊入口旁沒有隱私權政策或服務條款的連結（實測對話框文字只有前述 9 行）。對歐盟使用者與學校採購是常見的檢核項目。信心 40/100（需法務確認是否在註冊網頁處理即可），成本 S。
- **共用電腦情境**：「記住我」預設值取自上次設定（`storage.get('keep-flux-id-login')`），首次為未勾選，這點是對的；但沒有「這是共用電腦」的提示。教育場域可在機型頁之後再處理，這裡不建議加東西。

## 優先順序總表

| ID | 問題 | 嚴重度 | 信心 | 成本 | 建議排序 |
| --- | --- | --- | --- | --- | --- |
| 02-1 | 重新整理後變成沒有任何控制項的空白頁 | P1 | 93 | S | 1 |
| 02-2 | 登入牆在看到機器之前；「稍後登入」只有 48×19px | P1 | 78 | S～M | 2 |
| 02-4 | Facebook／Google／or 未翻譯 | P2 | 90 | S | 3 |
| 02-6 | 上一頁會再跳一次登入牆 | P2 | 66 | S | 4 |
| 02-5 | 一半控制項鍵盤碰不到；輸入框無標籤、無 autocomplete | P2 | 62 | S | 5 |
| 02-3 | 沒有說明登入的好處 | P2 | 60 | S | 6（與 02-2 一起改） |
| 02-8 | 外部註冊後沒有接回來的提示 | P3 | 45 | S–M | 7 |
| 02-7 | 英文 Log in／Sign in 混用；「登 入」多一個空白 | P3 | 42 | S | 8 |

## 成功指標與驗證方式

- **漏斗**：`登入牆曝光 → 進入機型選擇` 的通過率；其中「登入成功／註冊外連／略過／直接關閉 App」各自的比例。改版後主要看「關閉 App」比例下降。
- **帳號面**：移動登入位置後，7 日內的註冊率與登入率（分母改成「完成機器連線的人」），避免只看到入口曝光下降就誤判。
- **Bug 迴歸**：自動化測試直接載入 `#/initialize/connect/flux-id-login`，斷言畫面上至少有一個可聚焦的控制項。
- **可用性測試**：請沒有 FLUX 帳號的受測者從首次啟動開始操作，觀察在登入牆的停留時間與第一個點擊位置；記錄有多少人說出「一定要註冊嗎？」。

## 未驗證／待確認

- **登入、社群登入、註冊、忘記密碼**全部未操作（依安全規則）。登入錯誤訊息（`incorrect`、`not_verified`）、OAuth 回跳後是否接回首次流程，均未驗證。
- **點擊遮罩是否關閉**為 antd 預設行為的推論，未實測。
- **桌面版**在這一頁重新整理是否同樣空白：推論為是（共用 `packages/core` 的同一段程式），但未實測。
- 行動版寬度（<768px）下 Modal 寬 320 的版面未檢查。
