import type { MenuItemConstructorOptions } from 'electron';
import { ipcMain, Menu, MenuItem } from 'electron';
import ElectronStore from 'electron-store';

import { MenuEvents, TabEvents } from '@core/app/constants/ipcEvents';
import type { ILang } from '@core/interfaces/ILang';

import i18n from '../helpers/i18n';
import { getFocusedView, getTabManager } from '../helpers/tabHelper';
import type { MenuData } from '../interfaces/Menu';

type FileMenu = {
  id: string;
  label: string;
  submenu: MenuItemConstructorOptions[];
};

export function buildFileMenu(
  fnKey: 'Cmd' | 'Ctrl',
  r: ILang['topbar']['menu'],
  callback: (_data: MenuData) => void,
  _isDevMode: boolean = false,
): FileMenu {
  const menuItems: MenuItemConstructorOptions[] = [
    {
      accelerator: `${fnKey}+N`,
      click: callback,
      enabled: false,
      id: 'CLEAR_SCENE',
      label: r.clear_scene || 'Clear Scene',
    },
    {
      click: callback,
      id: 'PCB_PROTOTYPE',
      label: i18n.lang.pcb_prototype ?? 'New PCB Prototype…',
    },
    {
      accelerator: `${fnKey}+O`,
      click: callback,
      enabled: false,
      id: 'OPEN',
      label: r.open || 'Open',
    },
    {
      accelerator: `${fnKey}+I`,
      click: callback,
      enabled: false,
      id: 'IMPORT',
      label: r.import || 'Import',
    },
    { enabled: false, id: 'RECENT', label: r.recent || 'Open Recent', submenu: [] },
    {
      click: callback,
      enabled: false,
      id: 'SHOW_MY_CLOUD',
      label: i18n.lang.beambox.left_panel.label.my_cloud,
    },
    { type: 'separator' },
    {
      accelerator: `${fnKey}+S`,
      click: callback,
      enabled: false,
      id: 'SAVE_SCENE',
      label: r.save_scene || 'Save Scene',
    },
    {
      accelerator: `Shift+${fnKey}+S`,
      click: callback,
      enabled: false,
      id: 'SAVE_AS',
      label: r.save_as,
    },
    {
      click: callback,
      enabled: false,
      id: 'SAVE_TO_CLOUD',
      label: r.save_to_cloud,
    },
    // hidden items for shortcuts
    {
      accelerator: 'CmdOrCtrl+T',
      click: () => getTabManager()?.addNewTab(),
      id: 'NEW_TAB',
      label: 'New Tab',
      visible: false,
    },
    {
      accelerator: 'CmdOrCtrl+W',
      click: () => getTabManager()?.closeFocusedTab({ allowEmpty: true, shouldCloseWindow: true }),
      id: 'CLOSE_TAB',
      label: 'Close Tab',
      visible: false,
    },
    { type: 'separator' },
    {
      enabled: false,
      id: 'SAMPLES',
      label: r.samples || 'Examples',
      submenu: [
        {
          id: 'EXAMPLE_FILES',
          label: r.example_files || 'Example Files',
          submenu: [
            { click: callback, id: 'IMPORT_EXAMPLE', label: r.import_hello_beamo },
            { click: callback, id: 'IMPORT_HELLO_BEAMBOX', label: r.import_hello_beambox },
            { click: callback, id: 'IMPORT_EXAMPLE_HEXA', label: r.import_hexa_example },
            { click: callback, id: 'IMPORT_EXAMPLE_HEXA_RF', label: r.import_hexa_rf_example },
            {
              id: 'EXAMPLE_FILE_ADOR',
              label: 'Ador',
              submenu: [
                { click: callback, id: 'IMPORT_EXAMPLE_ADOR_LASER', label: r.import_ador_laser_example },
                {
                  click: callback,
                  id: 'IMPORT_EXAMPLE_ADOR_PRINT_SINGLE',
                  label: r.import_ador_printing_example_single,
                },
                { click: callback, id: 'IMPORT_EXAMPLE_ADOR_PRINT_FULL', label: r.import_ador_printing_example_full },
              ],
            },
            {
              id: 'EXAMPLE_FILE_BEAMO_2',
              label: 'beamo II',
              submenu: [
                { click: callback, id: 'IMPORT_EXAMPLE_BEAMO_2_LASER', label: r.import_beamo_2_laser_example },
                { click: callback, id: 'IMPORT_EXAMPLE_BEAMO_2_PRINT', label: r.import_beamo_2_printing_example },
                { click: callback, id: 'IMPORT_EXAMPLE_BEAMO_2_PRINT_TEST', label: r.import_beamo_2_printing_test },
              ],
            },
            { click: callback, id: 'IMPORT_EXAMPLE_BEAMBOX_2', label: r.import_beambox_2_example },
            {
              id: 'EXAMPLE_FILE_PROMARK_DESKTOP',
              label: 'Promark Desktop',
              submenu: [
                { click: callback, id: 'IMPORT_EXAMPLE_PROMARK', label: r.import_promark_example },
                {
                  click: callback,
                  id: 'IMPORT_EXAMPLE_PROMARK_ENGRAVING_1',
                  label: r.import_promark_engraving_example_1,
                },
                {
                  click: callback,
                  id: 'IMPORT_EXAMPLE_PROMARK_ENGRAVING_2',
                  label: r.import_promark_engraving_example_2,
                },
              ],
            },
            {
              id: 'EXAMPLE_FILE_PROMARK_MOPA',
              label: 'Promark MOPA',
              submenu: [
                { click: callback, id: 'IMPORT_EXAMPLE_PROMARK', label: r.import_promark_example },
                {
                  click: callback,
                  id: 'IMPORT_EXAMPLE_PROMARK_ENGRAVING_1',
                  label: r.import_promark_engraving_example_1,
                },
                {
                  click: callback,
                  id: 'IMPORT_EXAMPLE_PROMARK_ENGRAVING_2',
                  label: r.import_promark_engraving_example_2,
                },
                {
                  click: callback,
                  id: 'IMPORT_EXAMPLE_PROMARK_MOPA_20W_COLOR',
                  label: r.import_promark_mopa_20w_color,
                },
                {
                  click: callback,
                  id: 'IMPORT_EXAMPLE_PROMARK_MOPA_60W_COLOR',
                  label: r.import_promark_mopa_60w_color,
                },
                {
                  click: callback,
                  id: 'IMPORT_EXAMPLE_PROMARK_MOPA_60W_COLOR_2',
                  label: `${r.import_promark_mopa_60w_color} - 2`,
                },
                {
                  click: callback,
                  id: 'IMPORT_EXAMPLE_PROMARK_MOPA_100W_COLOR',
                  label: r.import_promark_mopa_100w_color,
                },
                {
                  click: callback,
                  id: 'IMPORT_EXAMPLE_PROMARK_MOPA_100W_COLOR_2',
                  label: `${r.import_promark_mopa_100w_color} - 2`,
                },
              ],
            },
          ],
        },
        {
          id: 'MATERIAL_TEST',
          label: r.material_test || 'Material Test',
          submenu: [
            { click: callback, id: 'IMPORT_MATERIAL_TESTING_ENGRAVE', label: r.import_material_testing_engrave },
            { click: callback, id: 'IMPORT_MATERIAL_TESTING_OLD', label: r.import_material_testing_old },
            { click: callback, id: 'IMPORT_MATERIAL_TESTING_CUT', label: r.import_material_testing_cut },
            { click: callback, id: 'IMPORT_MATERIAL_TESTING_SIMPLECUT', label: r.import_material_testing_simple_cut },
            { click: callback, id: 'IMPORT_MATERIAL_TESTING_LINE', label: r.import_material_testing_line },
            { click: callback, id: 'IMPORT_MATERIAL_TESTING_PRINT', label: r.import_material_printing_test },
          ],
        },
        {
          id: 'ACCESSORIES',
          label: r.accessories || 'Accessories',
          submenu: [
            { click: callback, id: 'IMPORT_ACRYLIC_FOCUS_PROBE', label: r.import_acrylic_focus_probe },
            { click: callback, id: 'IMPORT_BEAMBOX_2_FOCUS_PROBE', label: r.import_beambox_2_focus_probe },
          ],
        },
      ],
    },
    { type: 'separator' },
    {
      enabled: false,
      id: 'EXPORT_TO',
      label: r.export_to || 'Export to',
      submenu: [
        { click: callback, id: 'EXPORT_BVG', label: r.export_BVG },
        { click: callback, id: 'EXPORT_SVG', label: r.export_SVG },
        { click: callback, id: 'EXPORT_PNG', label: 'PNG' },
        { click: callback, id: 'EXPORT_CANVASES', label: r.export_canvases },
        { click: callback, id: 'EXPORT_JPG', label: 'JPG' },
        {
          click: callback,
          id: 'EXPORT_UV_PRINT',
          label: r.export_UV_print,
        },
        {
          accelerator: `${fnKey}+E`,
          click: callback,
          id: 'EXPORT_FLUX_TASK',
          label: r.export_flux_task,
        },
      ].filter(Boolean),
    },
    { type: 'separator' },
    // local job history: enabled from the start, it needs no document, machine or account
    {
      click: callback,
      id: 'WORK_MANAGER',
      label: i18n.lang.job_history.work_manager_menu,
    },
    { type: 'separator' },
    { click: callback, enabled: false, id: 'IMPORT_SYMBOLS', label: i18n.lang.symbol.import_symbols },
    { click: callback, enabled: false, id: 'EXPORT_SYMBOLS', label: i18n.lang.symbol.export_symbols },
  ];

  if (process.platform !== 'darwin') {
    menuItems.push({
      accelerator: `${fnKey}+,`,
      click: callback,
      id: 'PREFERENCE',
      label: r.preferences,
    });
    menuItems.push({
      accelerator: `${fnKey}+R`,
      click: callback,
      id: 'RELOAD_APP',
      label: r.reload_app,
    });
  }

  return { id: '_file', label: r.file, submenu: menuItems };
}

export const updateRecentMenu = (updateWindowMenu = true): void => {
  const recentMenu = Menu.getApplicationMenu()
    ?.items.filter((i) => i.id === '_file')?.[0]
    .submenu?.items.filter((i) => i.id === 'RECENT')?.[0].submenu;

  if (recentMenu) {
    const lang = i18n.lang.topmenu.file;
    const { platform } = process;
    const store = new ElectronStore();
    const recentFiles = (store.get('recent_files') || []) as string[];
    const tabManager = getTabManager();

    if (tabManager) {
      tabManager.sendToView(tabManager.welcomeTabId, TabEvents.UpdateRecentFiles);
    }

    // @ts-expect-error clear is thought to be not existing but actually exist
    recentMenu.clear();
    recentMenu.items = [];
    recentFiles.forEach((filePath) => {
      let label = filePath;

      if (platform !== 'win32') {
        label = filePath.replace(':', '/');
      }

      recentMenu.append(
        new MenuItem({
          click: () => {
            getFocusedView()?.webContents.send(MenuEvents.OpenRecentFiles, filePath);
          },
          id: label,
          label,
        }),
      );
    });
    recentMenu.append(new MenuItem({ type: 'separator' }));
    recentMenu.append(
      new MenuItem({
        click: () => {
          store.set('recent_files', []);
          updateRecentMenu();
        },
        id: 'CLEAR_RECENT',
        label: lang.clear_recent,
      }),
    );
    Menu.setApplicationMenu(Menu.getApplicationMenu());

    if (platform === 'win32' && updateWindowMenu) {
      getFocusedView()?.webContents.send(MenuEvents.UpdateMenu);
    }
  }
};

ipcMain.on(MenuEvents.UpdateRecentFilesMenu, () => {
  updateRecentMenu(true);
});

export default {
  buildFileMenu,
  updateRecentMenu,
};
