# 連線與自動送料的操作提示

| 欄位 | 內容 |
| --- | --- |
| Status | 2026-12-14 已實作，33 組 Jest 共 374 項測試及變更檔案 ESLint 通過，未做實機驗證 |
| Author | Astra |
| Created | 2026-12-14 |
| Target product | Beam Studio 桌面版及網頁版。USB 分流只適用於桌面版 |
| Owner area | 新增機器、文件設定、送件 |
| Related code | `packages/core/src/web/app/pages/InitializeMachine/`、`app/components/dialogs/DocumentSettings/PassthroughSettings.tsx`、`app/actions/beambox/export/GoButton/handleExportAlerts.ts`，以下路徑相對於 `packages/core/src/web/` |
| Companion PRD | [編輯器內新增機器](in-editor-machine-setup.md) |
| External repos | `../ador-panel/src/pagesNX/Machine/HardwareSetting.tsx`，只讀以核對選單 |

## 摘要

在使用者可以採取行動的位置說明 USB 直連測試結果、網路線的機器端接頭及自動送料配件模式。所有提示沿用既有畫面。

## 背景與現況

- `app/pages/InitializeMachine/ConnectMachineIp/hooks/useConnectionTest.ts` 先測試 USB 網路位址，再等待探索。網頁版無法確認位址可達，Promark 測的是 Swiftray（`app/components/settings/categories/Connection/TestInfo.tsx`）。`ConnectMachineIp/components/HelpCard.tsx` 兩階段失敗都只提醒開機、接線及換孔。
- `SelectConnectionType.tsx`、`ConnectWired.tsx` 和 `ConnectEthernet.tsx` 只說明連線終點。FLUX 的 [Beambox II](https://support.flux3dp.com/hc/zh-tw/articles/11348885106959)、[beamo II](https://support.flux3dp.com/hc/zh-tw/articles/13258555892751)、[HEXA RF](https://support.flux3dp.com/hc/zh-tw/articles/14811306062351) 和 [Ador](https://support.flux3dp.com/hc/zh-tw/articles/7888706354703) 連線指南在有線網路及網路線直連兩段均要求自備機器端 USB-A 轉 RJ45 網卡。文件沒有保證特定晶片或所有網卡相容。
- `PassthroughSettings.tsx` 讓使用者調整倍率，`handleExportAlerts.ts` 已提醒先描框。客服確認曾有選錯面板配件模式導致 Y 軸拉長的案例。[beamo 自動送料安裝](https://support.flux3dp.com/hc/en-us/articles/12519806811279) 依配件組合分流。[G](https://support.flux3dp.com/hc/en-us/articles/12199396591631)、[H](https://support.flux3dp.com/hc/en-us/articles/12519637913487)、[I](https://support.flux3dp.com/hc/en-us/articles/12519691779599) 三種配置皆在對焦前要求到 Machine → Hardware Settings → Rotary & Feeder Settings 選擇 Auto Feeder。僅憑 `app/constants/addOn.ts` 支援送料，無法推論各機型的面板選項一致。

## 目標與範圍

讓使用者在重試、接線、調整倍率或送件前知道可以檢查什麼。不推斷驅動損壞、不宣稱已讀到面板狀態，也不更動機器或文件設定。

## 情境與驗收條件

| 情境 | 操作 | 可觀察結果 |
| --- | --- | --- |
| U1 | 桌面新增 Beambox II，選 USB 直連。模擬所有位址無回應 | 提醒在電腦網路設定尋找 USB 網路介面，保留線材、電源與連接埠檢查。沒有共用網路或手機熱點建議 |
| U2 | 同上，模擬位址有回應但探索逾時，重試再成功 | 提醒重試探索及重新啟動背景服務的方法，沒有換線建議。測試中和成功後皆不留這張卡片 |
| U3 | 分別測試網頁版、Promark、非 USB 路徑 | 保留原有操作及失敗提示 |
| W1 | 分別新增 Beambox II、beamo II、HEXA RF、Ador，查看有線網路及網路線直連兩項，逐一點入 | 選項與接線前都說明機器端的相容 USB-A 轉 RJ45 網卡。USB 直連與 Wi-Fi 均不要求網卡 |
| W2 | 選擇尚未核實的機型 | 不推測內建插槽或網卡規格 |
| F1 | 在 beamo 的文件設定開啟開底模式並啟用自動送料，按倍率旁齒輪。送件時查看原有描框提示 | 倍率旁及既有送件提示均提醒核對面板模式。不再顯示仍有效 |
| F2 | 切回手動分段、一般作業或未確認選單的機型 | 不應看到面板操作指示 |

## 不得改變

- `app/router.tsx` → `SelectConnectionType`、`ConnectWired`、`ConnectEthernet`、`ConnectMachineIp` 保留選項順序、上下步、續接、測試及完成流程。
- `app/pages/InitializeMachine/EditorSetup/EditorMachineSetup.tsx` → 上述四頁沿用編輯器內部導覽，確認前不切換機器。
- `ConnectMachineIp/index.tsx` → `components/HelpCard.tsx` 保留 macOS 區域網路權限、非 USB 熱點測試及說明連結。
- `app/components/dialogs/DocumentSettings/utils.tsx` → `PassthroughSettings.tsx` 保留草稿機型、尺寸、倍率選項、取消與儲存。專用樣式不變更其他控制項的欄位。
- `app/actions/beambox/export/GoButton/handleExportClick.ts` → `handleExportAlerts.ts` 保留既有警告順序、動畫、核取方塊、關閉及繼續行為。
- `app/lang/*.ts` 與 `interfaces/ILang.ts` → `useI18n` 和 `i18n.lang` 的所有既有呼叫沿用原鍵與格式。

## 設計與資料契約

沿用 USB 測試狀態與機型集合，僅在錯誤卡片決定檢查項目。選擇頁及兩個接線頁共用同一份機型判斷。倍率以文件設定草稿的工作範圍為準，送件則依裝置機型及現有自動送料判定。新增文案集中在 `support.connection`。不新增 API、持久化欄位、計時器或連線請求。

## 效能與發佈

僅增加本地文字和判斷。隨 Beam Studio 的 23 語系共同發布，無需後端更新。

## 決策與後續風險

1. ~~是否將轉接器提示套用至同系列？~~ 2026-12-14 決定只列出有官方資料的機型。新硬體或韌體須重新核實。
2. ~~哪些機型可提示自動送料選單？~~ 2026-12-14 依官方安裝指南只提示第一代 beamo（`fbm1`）。其他面板與韌體的選單名稱和功能可能不同。

## 測試計畫

U1–U3 以 ConnectMachineIp 的模擬測試結果覆蓋。W1–W2 在選擇頁和兩個接線頁驗證。F1–F2 在倍率視窗和送件警告模擬切換機型與模式。所有 Jest 測試使用 `--runInBand`，並對變更檔案執行 ESLint。實機相容性仍須由有對應硬體的人員確認。
