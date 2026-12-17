# 專案校正入口與選取工具列

| 欄位 | 內容 |
| --- | --- |
| Status | 已實作，待整合驗收 |
| Author | Astra |
| Created | 2026-12-14 |
| Target product | Beam Studio 桌面版與網頁版共用編輯器 |
| Owner area | 機器選單、畫布及停駐面板 |
| Related code | `packages/core/src/web/app/actions/beambox/menuDeviceActions.tsx`、`packages/core/src/web/app/components/beambox/SvgEditor/SvgEditor.tsx`、`packages/core/src/web/app/widgets/dockable/utils.ts` |

## 摘要

歡迎頁執行校正時，直接提供新增或開啟專案的選擇。桌面尺寸的畫布上，選取物件後可從頂部浮動膠囊按鈕找回被隱藏的編輯選項。

## 背景與現況

以下程式路徑以 `packages/core/src/web/` 為根目錄。

- `helpers/hashHelper.ts` 的 checkIsAtEditor 只檢查所在頁面。從歡迎頁進入 `app/actions/beambox/menuDeviceActions.tsx` 的校正指令時，原提示無法讓人知道下一步是建立專案。`app/pages/Welcome.tsx` 已有可重用的專案操作。
- `app/components/beambox/RightPanel/RightPanel.tsx` 依偏好呼叫 focusPanel，只能聚焦已存在的分頁。`app/stores/dockableStore.ts` 記錄面板存在與否，無法判斷分頁是否顯示。`app/actions/beambox/svg-editor.ts` 的 O、L 都會呼叫 showPanel。

## 目標與範圍

提供一次點擊即可採取的下一步。保留自訂版面、分頁偏好和選取狀態。校正仍由使用者在編輯器中手動啟動。沿用既有選單，不新增機器或相機操作。

## 情境與驗收條件

1. 在桌面歡迎頁從機器選單選一般、進階相機或列印模組校正。對話框需明示先新增或開啟專案，再從機器選單執行校正。取消或 Esc 留在原頁，新增專案開啟空白專案，開啟按鈕叫出檔案選擇器。兩種操作都不會自動校正。取消選檔留在歡迎頁。達分頁上限沿用既有限制。若對話框出現後已切離歡迎頁，按鈕不能清除或載入目前文件。
2. 在編輯器再次選校正，通過頁面檢查並沿用所選模式。其他頁面及手動設定保留原本的頁面檢查。
3. 關閉自動切換，讓圖層分頁顯示，選文字、圖片、矩形或群組。頂部顯示對應的編輯按鈕及 O。點擊或用鍵盤啟用後，物件面板可見、按鈕消失，選取與偏好不變。手動切回圖層，按鈕再次出現。物件在獨立停駐或浮動群組中已可見時不重複顯示。
4. 開啟缺物件或圖層頁的舊版面，選取物件。物件未顯示提供編輯，圖層缺頁才提供圖層及 L。兩者都缺可逐一找回。取消選取、相機預覽、路徑預覽、路徑編輯、行動版、內雕模式皆不顯示。窄畫布不蓋住上方現有提示。

## 不可改變的行為

- `app/actions/beambox/menuDeviceActions.tsx` → `helpers/menubar/AbstractMenu.ts` — 保留所有指令名稱、編輯器中的版本及裝置檢查、其他頁面的原提示與所有非校正行為。
- `app/pages/Machines/index.tsx` — 維持開啟機器面板。
- `app/components/beambox/TopBar/SelectMachineButton.tsx` — 儀表板與機器資訊照舊。
- `helpers/device/camera/openDashboard.ts` — 照常按需載入儀表板。
- `app/pages/InitializeMachine/ConnectMachineIp/hooks/useConnectionTest.ts` — 韌體更新入口不變。
- `app/actions/beambox/export/GoButton/checkExportBlockers.ts` — 韌體版本阻擋與更新不變。
- `helpers/device/bb2FirmwareWarning.ts` — 韌體警告及更新不變。
- `app/components/beambox/SvgEditor/SvgEditor.tsx` → `app/components/beambox/SvgEditor/index.tsx` → `app/pages/Beambox.tsx` — 保留畫布尺寸、捲動、輔助提示、手機工具列及預覽。
- `app/widgets/dockable/utils.ts` → `app/widgets/dockable/DockViewLayout.tsx` — 只增加讀取函式，原有儲存還原與拖曳不變。
- `app/components/beambox/RightPanel/RightPanel.tsx` — 自動切換及路徑面板照舊。
- `app/actions/beambox/svg-editor.ts` — O 與 L 保留原本操作。
- `app/lang/*.ts`、`interfaces/ILang.ts` → `helpers/i18n.ts`、`helpers/useI18n.ts` — 只增加 support.panels 文案，所有語系鍵值一致，保留已存在的翻譯。

- `helpers/menubar/AbstractMenu.ts` → `apps/app/src/implementations/menu.ts` — 歡迎頁的校正指令先於裝置查找顯示提示，其他機器指令、鍵盤參考與搜尋視窗的攔截維持原狀。
- `apps/web/src/implementations/menu.ts` — 既有網頁選單事件及編輯器機器查找不變。
- `app/components/browserCopies/BrowserCopies.module.scss` → `EditorBrowserCopies.tsx` — 草稿及保留選擇維持上方置中，按鈕可點。
- `app/components/autoSaveRecovery/EditorBackupRecovery.tsx` — 備份還原通知位置及互動不變。
- `app/components/beambox/SvgEditor/SvgEditor.module.scss` → `SvgEditor.tsx` — 原有上方通知保持置中，膠囊排列於其下。
- `app/actions/beambox/menuActions.ts` — 切換面板與還原版面指令不變。
- `app/actions/dialog-caller.tsx` — 教學版面切換與還原不變。
- `app/components/Generators/cutSettingsNotice.tsx` — 仍可開啟原有面板。
- `app/components/ObjectList/ObjectListPanel.tsx` — 取得同一個抽屜容器。
- `app/components/dialogs/ElementPanel/ElementPanel.tsx` — 取得同一個抽屜容器。
- `app/widgets/dockable/ToolBarDrawer.tsx` — 抽屜位置與可調寬度不變。
- `app/widgets/dockable/RightComponent.tsx` — 仍可浮動整組分頁。
- `app/widgets/dockable/Tab.tsx` — 保留浮動、關閉及拖曳行為。
- `app/components/beambox/RightPanel/HintTooltip.tsx` — 提示定位介面不變。

- `app/actions/beambox/svgeditor-function-wrapper.ts` 的 importImage → `app/pages/Welcome.tsx` — 繼續在新分頁開啟所選檔案，取消選檔不存取未初始化的編輯器。
- `app/components/welcome/StartSection.tsx` — 歡迎頁的開啟卡片仍共用同一個選擇器。
- `app/actions/beambox/menuDeviceActions.tsx` — 專案提示的開啟按鈕不更動使用者後來進入的文件。
- `app/actions/beambox/menuActions.ts` — 檔案選單仍可開啟專案與檢視報告。
- `app/stores/canvas/utils/registerCanvasShortcuts.ts` — I 的檔案選擇與選取工具行為不變。
- `app/components/mobile/CanvasTabBar.tsx` — 行動版開啟檔案的種類不變。
- `app/components/beambox/LeftPanel/components/DrawingToolButtonGroup.tsx` — 開啟後仍回到選取工具。
- `app/components/beambox/TopBar/StandardToolbar/commands.ts` — 標準工具列沿用原本編輯器選檔流程。

## 設計與資料

校正入口共用一個歡迎頁檢查，其他頁面交回 checkIsAtEditor。重用 `app/actions/beambox/svgeditor-function-wrapper.ts` 的 clearScene 和 importImage。無待執行的校正、裝置參數或新持久資料。

選取按鈕採用 `app/stores/selectedElementStore.ts` 的 nodeCategory。由 Dockview 的面板可見狀態與分頁是否存在決定按鈕，監聽版面變動。僅在按下後呼叫 showPanel。工具列固定在工作區上方，避開標尺、提示、預覽及抽屜。使用可聚焦的原生按鈕與快捷鍵標示。

## 效能及發佈

沿用共用 UI 與現有事件，不輪詢、不更動檔案格式或後端。兩項變更可隨前端一起發佈。

## 待定事項

1. ~~進入專案後是否接續校正？~~ 2026-12-14 決定由使用者再次發起。

## 風險與後續

浮動面板可能在任意位置。維持其原有層級與位置，不強制移動。檢查快速切換分頁是否留下多餘按鈕。

## 測試計畫

- 情境 1、2 以 menuDeviceActions 單元測試涵蓋每一個校正指令、頁面切換、開檔、建立與取消，模擬裝置方法。
- 情境 3、4 驗證分頁狀態讀取、按鈕可見條件、操作目標、焦點及現有畫布測試。窄幅與主題以瀏覽器檢查。

2026-12-14 驗證：11 組相關 Jest 測試共 108 項通過，兩份快照通過。異動檔案 ESLint 及三份 Sass 編譯通過。全庫色碼與嚴格型別檢查仍有其他檔案的錯誤。
