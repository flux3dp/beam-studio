import { EventEmitter } from 'events';

import type { MenuItemConstructorOptions } from 'electron';
import { app, ipcMain, Menu, MenuItem, shell } from 'electron';
import { funnel } from 'remeda';
import { sprintf } from 'sprintf-js';

import { adorModels, fcodeV2Models, modelsWithModules, promarkModels } from '@core/app/actions/beambox/constant';
import {
  DESKTOP_FIND_ACCELERATOR,
  FIND_COMMAND_ID,
  FIND_SHORTCUT_ACTION_ID,
} from '@core/app/components/dialogs/FindInBeamStudio/constants';
import { AuthEvents, MenuEvents, MiscEvents } from '@core/app/constants/ipcEvents';
import { getLayerColorBarLabels } from '@core/app/lang/layerColorBarLabels';
import { getToolbarLabels } from '@core/app/lang/toolbarLabels';
import type { SelectedDeviceRef } from '@core/helpers/menubar/machineMenuOrder';
import { isSelectedDevice, orderMenuDevices } from '@core/helpers/menubar/machineMenuOrder';
import versionChecker from '@core/helpers/version-checker';
import type { IDeviceInfo } from '@core/interfaces/IDevice';

import i18n from './helpers/i18n';
import { getFocusedView, getTabManager } from './helpers/tabHelper';
import type { MenuData } from './interfaces/Menu';
import { buildFileMenu, updateRecentMenu } from './menu/fileMenu';
import type { NativeFindEntry, NativeFindRef, NativeMenuLike } from './menu/findMenuSnapshot';
import { projectNativeMenu, resolveNativeChain } from './menu/findMenuSnapshot';

let r = i18n.lang.topbar.menu;
let accountInfo: null | { email: string } = null;

function buildOSXAppMenu(callback: (data: MenuData) => void) {
  const currentChannel = app.getVersion().split('-')[1] || 'latest';
  const switchChannelLabel = currentChannel === 'latest' ? r.switch_to_beta : r.switch_to_latest;

  return {
    label: 'Beam Studio',
    submenu: [
      { click: callback, id: 'ABOUT_BEAM_STUDIO', label: r.about },
      { click: callback, id: 'SWITCH_VERSION', label: switchChannelLabel },
      {
        accelerator: 'Cmd+,',
        click: callback,
        id: 'PREFERENCE',
        label: r.preferences,
      },
      { type: 'separator' },
      { label: r.service, role: 'services', submenu: [] },
      { type: 'separator' },
      { label: r.hide, role: 'hide' },
      { label: r.hideothers, role: 'hideothers' },
      { type: 'separator' },
      {
        accelerator: 'Cmd+R',
        click: () => {
          getFocusedView()?.webContents.reload();
          Menu.setApplicationMenu(Menu.getApplicationMenu());
        },
        id: 'RELOAD_APP',
        label: r.reload_app,
      },
      { label: r.quit, role: 'quit' },
    ],
  };
}

function buildAccountMenuItems(callback: (data: MenuData) => void, accInfo: null | { email: string }) {
  const signoutLabel = accInfo ? `${r.logout} (${accInfo.email})` : r.logout;

  return [
    {
      click: callback,
      id: 'SIGN_IN',
      label: r.login_or_register,
      visible: !accInfo,
    },
    {
      click: callback,
      id: 'SIGN_OUT',
      label: signoutLabel,
      visible: !!accInfo,
    },
    {
      click: callback,
      enabled: !!accInfo,
      id: 'MANAGE_ACCOUNT',
      label: r.manage_account,
    },
    {
      click() {
        shell.openExternal(r.link.design_market);
      },
      id: 'DESIGN_MARKET',
      label: r.design_market,
    },
  ];
}

const DEVICE_MENU_ID_PREFIX = 'device:';

function getDeviceMenuId(uuid: string, data: { source: string }): string {
  return `${DEVICE_MENU_ID_PREFIX}${data.source}:${uuid}`;
}

function buildDeviceMenu(
  callback: (data: MenuData) => void,
  uuid: string,
  data: IDeviceInfo,
  isDevMode = false,
  isSelected = false,
) {
  const isAtWelcomePage = getTabManager()?.isAtWelcomeTab;
  const { model, name, serial, source, version } = data;

  const machineName = name;
  const hasModules = modelsWithModules.has(model);
  const isAdor = adorModels.has(model);
  const isPromark = promarkModels.has(model);
  const isBeamo = model === 'fbm1';
  const isBeamo2 = model === 'fbm2';
  const isBb2 = model === 'fbb2';
  const isHexa2 = model === 'fhx2rf';
  const vc = versionChecker(version);
  const handleClick = (item: MenuItem) => callback({ ...item, machineName, serial, source, uuid });

  if (model === 'fbg1') {
    return new MenuItem({
      id: getDeviceMenuId(uuid, data),
      label: machineName,
      submenu: [
        { click: handleClick, id: 'DASHBOARD', label: r.dashboard },
        { click: handleClick, id: 'BEAMGO_SETTINGS', label: i18n.lang.beamgo.settings },
        { click: handleClick, id: 'BEAMGO_CALIBRATION', label: i18n.lang.beamgo.calibration },
      ],
      visible: true,
    });
  }

  const submenu = [
    { click: handleClick, id: 'DASHBOARD', label: r.dashboard },
    { click: handleClick, id: 'MACHINE_INFO', label: r.machine_info },
    { click: handleClick, id: 'DEVICE_MAINTENANCE_CHECKLIST', label: r.maintenance_checklist },
    isPromark && {
      click: handleClick,
      id: 'PROMARK_SETTINGS',
      label: i18n.lang.promark_settings?.title,
    },
    isPromark && {
      click: handleClick,
      id: 'Z_AXIS_ADJUSTMENT',
      label: i18n.lang.promark_settings?.z_axis_adjustment.title,
    },
    isPromark && {
      click: handleClick,
      id: 'CONNECTION_TEST',
      label: i18n.lang.promark_connection_test.title,
    },
    { type: 'separator' },
    {
      enabled: !isAtWelcomePage,
      id: 'CALIBRATION',
      label: r.calibration,
      submenu: [
        { click: handleClick, id: 'CALIBRATE_BEAMBOX_CAMERA', label: r.calibrate_beambox_camera },
        (isBb2 || isBeamo2 || isHexa2 || isAdor) && {
          click: handleClick,
          id: 'CALIBRATE_CAMERA_ADVANCED',
          label: r.calibrate_camera_advanced,
        },
        ((isBb2 && (vc.meetRequirement('BB2_WIDE_ANGLE_CAMERA') || isDevMode)) || isHexa2) && {
          click: handleClick,
          id: 'CALIBRATE_CAMERA_WIDE_ANGLE',
          label: r.calibrate_wide_angle_camera,
        },
        isBeamo && {
          click: handleClick,
          id: 'CALIBRATE_BEAMBOX_CAMERA_BORDERLESS',
          label: r.calibrate_beambox_camera_borderless,
        },
        isBeamo && {
          click: handleClick,
          id: 'CALIBRATE_DIODE_MODULE',
          label: r.calibrate_diode_module,
        },
        isAdor &&
          isDevMode && {
            click: handleClick,
            id: 'CALIBRATE_CAMERA_V2_FACTORY',
            label: `${r.calibrate_beambox_camera} (Factory)`,
          },
        isAdor && {
          click: handleClick,
          id: 'CALIBRATE_PRINTER_MODULE',
          label: r.calibrate_printer_module,
        },
        isBeamo2 && {
          click: handleClick,
          id: 'CALIBRATE_PRINTER_4C_MODULE',
          label: r.calibrate_printer_module,
        },
        isBeamo2 &&
          isDevMode && {
            click: handleClick,
            id: 'CALIBRATE_UV_WHITE_INK_MODULE',
            label: `${r.calibrate_printer_module} (${i18n.lang.layer_module.uv_white_ink})`,
          },
        isBeamo2 &&
          isDevMode && {
            click: handleClick,
            id: 'CALIBRATE_UV_VARNISH_MODULE',
            label: `${r.calibrate_printer_module} (${i18n.lang.layer_module.uv_varnish})`,
          },
        (isAdor || isBeamo2) && {
          click: handleClick,
          id: 'CALIBRATE_IR_MODULE',
          label: r.calibrate_ir_module,
        },
        hasModules &&
          isDevMode && {
            click: handleClick,
            id: 'CARTRIDGE_CHIP_SETTING',
            label: 'Cartridge Chip Setting',
          },
        { click: handleClick, id: 'CALIBRATE_PRINT_AND_CUT', label: r.calibrate_print_and_cut },
        { click: handleClick, id: 'MANUAL_CONFIGURATION', label: r.manual_configuration },
      ].filter(Boolean),
    },
    !isPromark && { type: 'separator' },
    !isPromark && { click: handleClick, id: 'UPDATE_FIRMWARE', label: r.check_firmware_updates },
    !isPromark && {
      id: 'DEVICE_ADVANCED',
      label: i18n.lang.initialize.connection_tags.advanced,
      submenu: [
        {
          id: 'DOWNLOAD_LOG',
          label: r.download_log,
          submenu: [
            { click: handleClick, id: 'LOG_NETWORK', label: r.log.network },
            { click: handleClick, id: 'LOG_HARDWARE', label: r.log.hardware },
            { click: handleClick, id: 'LOG_DISCOVER', label: r.log.discover },
            { click: handleClick, id: 'LOG_USB', label: r.log.usb },
            { click: handleClick, id: 'LOG_USBLIST', label: r.log.usblist },
            { click: handleClick, id: 'LOG_CAMERA', label: r.log.camera },
            { click: handleClick, id: 'LOG_PLAYER', label: r.log.player },
            { click: handleClick, id: 'LOG_ROBOT', label: r.log.robot },
            { click: handleClick, id: 'LOG_LIGHTBURN', label: 'LightBurn' },
          ],
        },
        fcodeV2Models.has(model) && {
          id: 'CAMERA_CALIBRATION_DATA',
          label: r.camera_calibration_data,
          submenu: [
            { click: handleClick, id: 'IMPORT_CALIBRATION_DATA', label: r.import_calibration_data },
            { click: handleClick, id: 'EXPORT_CALIBRATION_DATA', label: r.export_calibration_data },
          ],
        },
        isHexa2 &&
          isDevMode && {
            click: handleClick,
            id: 'LASER_DELAY_SETTING',
            label: 'Laser Delay Setting',
          },
        { type: 'separator' },
        { click: handleClick, id: 'UPDATE_MAINBOARD', label: r.update_mainboard },
        isBeamo2 && { click: handleClick, id: 'UPDATE_PRINTER_BOARD', label: r.update_printer_board },
      ].filter(Boolean),
    },
  ].filter(Boolean) as MenuItemConstructorOptions[];

  return new MenuItem({
    id: getDeviceMenuId(uuid, data),
    // plain text marker, the menu item stays a submenu (no checkbox role)
    label: isSelected ? sprintf(r.selected_machine_label, name) : name,
    submenu,
    visible: true,
  });
}

class MenuManager extends EventEmitter {
  public appmenu: Menu | null = null;
  private deviceMenu?: MenuItem;
  private deviceList: { [uuid: string]: IDeviceInfo };
  private isDevMode: boolean;
  private reconstructMenu: () => void;
  // machine selected in the focused tab, reported by tabManager
  private selectedDevice: SelectedDeviceRef = null;
  // Find in Beam Studio: the tokens of the last snapshot, for the tab that asked for it only
  private findRevision = 0;
  private findTokens = new Map<string, NativeFindRef & { ownerId: number }>();

  constructor() {
    super();
    this.deviceList = {};
    this.constructMenu();
    this.isDevMode = false;

    const reconstructMenuHandler = funnel(() => this.constructMenu(), {
      minQuietPeriodMs: 300,
      triggerAt: 'end',
    });

    this.reconstructMenu = () => reconstructMenuHandler.call();

    ipcMain.on(MiscEvents.NotifyLanguage, () => {
      i18n.reloadActiveLang();
      r = i18n.lang.topbar.menu;
      this.constructMenu();
    });

    ipcMain.on(MiscEvents.SetDevMode, (_, isDevMode) => {
      const hasChanged = this.isDevMode !== isDevMode;

      this.isDevMode = isDevMode;

      if (hasChanged && this.deviceMenu?.submenu) {
        this.reconstructMenu();
      }
    });

    ipcMain.on(AuthEvents.UpdateAccount, (e, info) => {
      accountInfo = info;
      this.reconstructMenu();
    });
  }

  constructMenu(): void {
    this.appmenu = Menu.buildFromTemplate(this.buildMenuItems(this.onMenuClick));

    for (const i in this.appmenu.items) {
      if (this.appmenu.items[i].id === '_machines') {
        this.deviceMenu = this.appmenu.items[i];
      }
    }
    this.rebuildDeviceMenu({ shouldApply: false });
    Menu.setApplicationMenu(this.appmenu);
    updateRecentMenu(false);
    this.emit(MenuEvents.NewAppMenu);
  }

  onMenuClick = (data: MenuData): void => {
    if (data.id) {
      const eventData: MenuData = { ...data };

      if (data.uuid && data.source) {
        const menuId = getDeviceMenuId(data.uuid, { source: data.source });

        if (this.deviceList[menuId]) {
          eventData.serial = this.deviceList[menuId].serial;
          eventData.machineName = this.deviceList[menuId].name;
        }
      }

      this.emit(MenuEvents.MenuClick, eventData, this.appmenu);
    }

    if (process.platform === 'win32') {
      this.reset_custom_electron_titlebar();
    }
  };

  reset_custom_electron_titlebar(): void {
    const view = getFocusedView();

    if (view) {
      view.webContents.send(MenuEvents.UpdateCustomTitlebar);
    }
  }

  /**
   * Rebuild the machine rows of the Machines menu: every machine sorted by name after a separator,
   * with the machine selected in the focused tab marked in place. Add or Set Up a Machine and Network Test
   * keep their instances, so their enabled state is kept.
   */
  private rebuildDeviceMenu({ shouldApply = true }: { shouldApply?: boolean } = {}): void {
    if (!this.deviceMenu?.submenu) return;

    const { ordered, selectedDevice } = orderMenuDevices(Object.values(this.deviceList), this.selectedDevice);
    const newMenu = Menu.buildFromTemplate([]);

    this.deviceMenu.submenu.items.forEach((item) => {
      if (item.type !== 'separator' && !item.id?.startsWith(DEVICE_MENU_ID_PREFIX)) newMenu.append(item);
    });

    if (ordered.length > 0) newMenu.append(new MenuItem({ type: 'separator' }));

    ordered.forEach((data) => {
      newMenu.append(buildDeviceMenu(this.onMenuClick, data.uuid, data, this.isDevMode, data === selectedDevice));
    });

    delete this.deviceMenu.submenu;
    this.deviceMenu.submenu = newMenu;

    if (this.appmenu) {
      this.appmenu = Menu.buildFromTemplate(this.appmenu.items);
    }

    if (shouldApply) Menu.setApplicationMenu(this.appmenu);
  }

  private getCurrentMenu(): NativeMenuLike | null {
    return (Menu.getApplicationMenu?.() ?? this.appmenu) as NativeMenuLike | null;
  }

  /**
   * Find in Beam Studio: what the native menu offers right now, as plain data for the tab `ownerId`.
   * Each call replaces the tokens of the previous one.
   */
  getFindSnapshot(ownerId: number): NativeFindEntry[] {
    const menu = this.getCurrentMenu();

    this.findRevision += 1;
    this.findTokens.clear();

    if (!menu) return [];

    const { entries, refs } = projectNativeMenu(menu, {
      getDevice: (deviceMenuId) => this.deviceList[deviceMenuId],
      isMac: process.platform === 'darwin',
      isSelected: (device) => isSelectedDevice(device, this.selectedDevice),
      logoutLabel: r.logout,
      revision: this.findRevision,
    });

    refs.forEach((ref, token) => this.findTokens.set(token, { ...ref, ownerId }));

    return entries;
  }

  /**
   * Runs an entry of the last snapshot, once, for the tab that asked for it: the token is resolved
   * against the current menu and refused when the item, or one of its parents, is gone, hidden or
   * disabled, or when its machine left or changed. Otherwise the item is clicked, so the command
   * takes its ordinary route to the focused tab.
   */
  activateFindEntry(ownerId: number, token: string): boolean {
    const ref = this.findTokens.get(token);

    this.findTokens.delete(token);

    if (!ref || ref.ownerId !== ownerId) return false;

    const menu = this.getCurrentMenu();
    const item = menu ? resolveNativeChain(menu, ref.chain) : undefined;

    if (!item?.click) return false;

    if (ref.deviceMenuId) {
      const device = this.deviceList[ref.deviceMenuId];

      if (!device || (ref.serial && device.serial !== ref.serial)) return false;
    }

    item.click();

    return true;
  }

  setSelectedDevice(device: SelectedDeviceRef): void {
    const next = device ? { source: device.source, uuid: device.uuid } : null;

    if (next?.uuid === this.selectedDevice?.uuid && next?.source === this.selectedDevice?.source) return;

    this.selectedDevice = next;
    this.rebuildDeviceMenu();
  }

  appendDevice(uuid: string, data: IDeviceInfo): void {
    const menuId = getDeviceMenuId(uuid, data);

    this.deviceList[menuId] = data;
    this.rebuildDeviceMenu();
  }

  updateDevice(uuid: string, data: IDeviceInfo): boolean {
    const menuId = getDeviceMenuId(uuid, data);
    const prevData = this.deviceList[menuId];

    if (prevData) {
      this.deviceList[menuId] = data;

      // the name decides the row's label and its place in the list
      if (prevData.name === data.name) return false;

      this.rebuildDeviceMenu();

      return true;
    }

    this.appendDevice(uuid, data);

    return true;
  }

  removeDevice(uuid: string, data: IDeviceInfo): void {
    const menuId = getDeviceMenuId(uuid, data);

    delete this.deviceList[menuId];
    this.rebuildDeviceMenu();
  }

  private buildMenuItems(callback: (data: MenuData) => void): MenuItemConstructorOptions[] {
    const menuItems = [];
    const fnKey = process.platform === 'darwin' ? 'Cmd' : 'Ctrl';
    const deleteKey = 'Delete';

    if (process.platform === 'darwin') {
      menuItems.push(buildOSXAppMenu(callback));
    }

    const toolbar = getToolbarLabels(i18n.lang);

    menuItems.push(buildFileMenu(fnKey, r, callback, this.isDevMode));
    menuItems.push({
      id: '_edit',
      label: r.edit,
      submenu: [
        {
          accelerator: `${fnKey}+Z`,
          click: callback,
          enabled: false,
          id: 'UNDO',
          label: r.undo || 'Undo',
        },
        {
          accelerator: `${fnKey}+Shift+Z`,
          click: callback,
          enabled: false,
          id: 'REDO',
          label: r.redo || 'Redo',
        },
        // hidden item for the Windows/Linux Ctrl+Y redo convention, enabled together with REDO by id
        process.platform !== 'darwin' && {
          accelerator: 'Ctrl+Y',
          click: callback,
          enabled: false,
          id: 'REDO',
          label: r.redo || 'Redo',
          visible: false,
        },
        { type: 'separator' },
        { id: 'CUT', label: r.cut, role: 'cut' },
        { id: 'COPY', label: r.copy, role: 'copy' },
        { id: 'PASTE', label: r.paste, role: 'paste' },
        {
          accelerator: `${fnKey}+Shift+V`,
          click: callback,
          enabled: false,
          id: 'PASTE_IN_PLACE',
          label: r.paste_in_place,
        },
        {
          click: callback,
          enabled: false,
          id: 'PASTE_WITH_LAYERS',
          label: i18n.lang.paste_layers.menu,
          toolTip: i18n.lang.paste_layers.hint,
        },
        {
          accelerator: `${fnKey}+D`,
          click: callback,
          enabled: false,
          id: 'DUPLICATE',
          label: r.duplicate || 'Duplicate',
        },
        {
          accelerator: deleteKey,
          click: callback,
          enabled: false,
          id: 'DELETE',
          label: r.delete || 'Delete',
        },
        {
          // Windows/Linux: shown only, the keypress keeps its renderer path. macOS ignores
          // registerAccelerator, so Cmd+A runs SELECT_ALL, which covers canvas, canvas text and fields alike
          accelerator: `${fnKey}+A`,
          click: callback,
          enabled: false,
          id: 'SELECT_ALL',
          label: r.select_all || 'Select All',
          registerAccelerator: false,
        },
        { type: 'separator' },
        {
          accelerator: `${fnKey}+G`,
          click: callback,
          enabled: false,
          id: 'GROUP',
          label: r.group || 'Group',
        },
        {
          accelerator: `${fnKey}+Shift+G`,
          click: callback,
          enabled: false,
          id: 'UNGROUP',
          label: r.ungroup || 'Ungroup',
        },
        // the object panel's Array and Smart Nest, enabled when it offers them
        {
          click: callback,
          enabled: false,
          id: 'ARRAY',
          label: i18n.lang.beambox.right_panel.object_panel.actions_panel.array,
        },
        {
          click: callback,
          enabled: false,
          id: 'SMART_NEST',
          label: i18n.lang.beambox.right_panel.object_panel.actions_panel.smart_nest,
        },
        { click: callback, enabled: false, id: 'SAME_WIDTH', label: toolbar.same_width },
        { click: callback, enabled: false, id: 'SAME_HEIGHT', label: toolbar.same_height },
        { type: 'separator' },
        {
          enabled: false,
          id: 'PATH',
          label: r.path,
          submenu: [
            { click: callback, id: 'OFFSET', label: r.offset || 'Offset' },
            {
              click: callback,
              enabled: false,
              id: 'DECOMPOSE_PATH',
              label: r.decompose_path,
            },
          ],
        },
        {
          enabled: false,
          id: 'PHOTO_EDIT',
          label: r.photo_edit || 'Edit Photo',
          submenu: [
            { click: callback, id: 'IMAGE_SHARPEN', label: r.image_sharpen },
            { click: callback, id: 'IMAGE_CROP', label: r.image_crop },
            { click: callback, id: 'IMAGE_INVERT', label: r.image_invert },
            { click: callback, id: 'IMAGE_STAMP', label: i18n.lang.stamp_maker_panel.title },
            { click: callback, id: 'IMAGE_VECTORIZE', label: r.image_vectorize },
            { click: callback, id: 'IMAGE_CURVE', label: r.image_curve },
          ],
        },
        {
          enabled: false,
          id: 'SVG_EDIT',
          label: r.svg_edit || 'Edit Photo',
          submenu: [
            {
              click: callback,
              id: 'DISASSEMBLE_USE',
              label: r.disassemble_use || 'Disassemble SVG',
            },
          ],
        },
        {
          click: callback,
          enabled: false,
          id: 'SYMBOLS_IN_FILE',
          label: i18n.lang.symbol.file_symbols,
        },
        {
          enabled: false,
          id: 'LAYER',
          label: r.layer_setting,
          submenu: [
            {
              click: callback,
              id: 'LAYER_COLOR_CONFIG',
              label: r.layer_color_config || 'Color Configuration',
            },
          ],
        },
        { type: 'separator' },
        {
          click: callback,
          enabled: false,
          id: 'DOCUMENT_SETTING',
          label: r.document_setting || 'Document Setting',
        },
        { click: callback, enabled: false, id: 'ROTARY_SETUP', label: r.rotary_setup || 'Rotary Setup' },
      ].filter((item) => !!item),
    });

    menuItems.push({
      id: '_view',
      label: r.view,
      submenu: [
        {
          id: 'TOOLBARS',
          label: toolbar.toolbars,
          submenu: [
            { click: callback, id: 'STANDARD_TOOLBAR', label: toolbar.standard, type: 'checkbox' },
            {
              checked: true,
              click: callback,
              enabled: false,
              id: 'ARRANGE_BUTTONS',
              label: toolbar.arrange_buttons,
              type: 'checkbox',
            },
            { type: 'separator' },
            // on unless turned off; the renderer sets the real state (implementations/menu.ts)
            {
              checked: true,
              click: callback,
              id: 'LAYER_COLOR_BAR',
              label: getLayerColorBarLabels(i18n.lang).title,
              type: 'checkbox',
            },
          ],
        },
        {
          accelerator: process.platform === 'win32' ? 'CmdOrCtrl++' : 'CmdOrCtrl+Plus',
          click: callback,
          enabled: false,
          id: 'ZOOM_IN',
          label: r.zoom_in || 'Zoom In',
        },
        {
          accelerator: `${fnKey}+-`,
          click: callback,
          enabled: false,
          id: 'ZOOM_OUT',
          label: r.zoom_out || 'Zoom Out',
        },
        {
          // shown only on Windows/Linux; on macOS Cmd+0 runs the same resetView through the menu
          accelerator: `${fnKey}+0`,
          click: callback,
          enabled: false,
          id: 'FITS_TO_WINDOW',
          label: r.fit_to_window || 'Fit to Window',
          registerAccelerator: false,
        },
        {
          click: callback,
          enabled: false,
          id: 'ZOOM_TO_SELECTION',
          label: r.zoom_to_selection || 'Zoom to Selection',
        },
        { type: 'separator' },
        {
          click: callback,
          enabled: false,
          id: 'ZOOM_WITH_WINDOW',
          label: r.zoom_with_window || 'Auto-fit on Resize',
          type: 'checkbox',
        },
        { type: 'separator' },
        {
          checked: true,
          click: callback,
          enabled: false,
          id: 'SHOW_GRIDS',
          label: r.show_grids || 'Show Grids',
          type: 'checkbox',
        },
        {
          click: callback,
          enabled: false,
          id: 'SHOW_RULERS',
          label: r.show_rulers,
          type: 'checkbox',
        },
        {
          click: callback,
          enabled: false,
          id: 'MEASURE_POINTS',
          label: i18n.lang.measure_points.menu,
        },
        {
          click: callback,
          enabled: false,
          id: 'SHOW_LAYER_COLOR',
          label: r.show_layer_color || 'Show Layer Color',
          type: 'checkbox',
        },
        {
          click: callback,
          enabled: false,
          id: 'AUTO_ALIGN',
          label: r.auto_align || 'Auto Align',
          type: 'checkbox',
        },
        {
          click: callback,
          enabled: false,
          id: 'SNAP_TO_OBJECT_CENTER',
          label: r.snap_to_object_center,
          type: 'checkbox',
        },
        {
          click: callback,
          enabled: false,
          id: 'ANTI_ALIASING',
          label: r.anti_aliasing,
          type: 'checkbox',
        },
      ],
    });

    menuItems.push({
      id: '_machines',
      label: r.machines || 'Machines',
      submenu: [
        {
          accelerator: `${fnKey}+M`,
          click: callback,
          id: 'ADD_NEW_MACHINE',
          label: r.add_new_machine || 'Add Machine…',
        },
        {
          click: callback,
          enabled: false,
          id: 'NETWORK_TESTING',
          label: i18n.lang.beambox.network_testing_panel.network_testing,
        },
        { type: 'separator' },
      ],
    });

    menuItems.push({
      id: '_tools',
      label: r.tools.title,
      submenu: [
        {
          click: callback,
          enabled: false,
          id: 'START_CURVE_ENGRAVING_MODE',
          label: i18n.lang.beambox.left_panel.label.curve_engraving.title,
        },
        {
          click: callback,
          enabled: false,
          id: 'PRINT_AND_CUT',
          label: i18n.lang.print_and_cut.title,
        },
        {
          // the leaves follow the active tab: enabled by menu.attach() in the editor; in inner engraving
          // only the (3D) material test stays, see INNER_ENGRAVING_DISABLED_MENU_ITEMS
          id: 'GENERATORS',
          label: i18n.lang.generators.title,
          submenu: [
            { click: callback, enabled: false, id: 'GENERATOR_BOX', label: i18n.lang.generators.box_generator },
            { click: callback, enabled: false, id: 'GENERATOR_CODE', label: i18n.lang.generators.code_generator },
            { click: callback, enabled: false, id: 'GENERATOR_PUZZLE', label: i18n.lang.generators.puzzle_generator },
            {
              click: callback,
              enabled: false,
              id: 'GENERATOR_KEYCHAIN',
              label: i18n.lang.generators.keychain_generator,
            },
            { click: callback, enabled: false, id: 'GENERATOR_STAMP', label: i18n.lang.generators.stamp_generator },
            {
              click: callback,
              enabled: false,
              id: 'GENERATOR_COASTER',
              label: i18n.lang.generators.coaster_generator,
            },
            {
              click: callback,
              enabled: false,
              id: 'GENERATOR_NAMEPLATE',
              label: i18n.lang.generators.nameplate_generator,
            },
            {
              click: callback,
              enabled: false,
              id: 'GENERATOR_MATERIAL_TEST',
              label: i18n.lang.generators.material_test_generator,
            },
            {
              click: callback,
              enabled: false,
              id: 'GENERATOR_GRADIENT_CALIBRATION',
              label: i18n.lang.generators.gradient_calibration_generator,
            },
          ],
        },
      ],
    });

    const accountSubmenu = buildAccountMenuItems(callback, accountInfo);

    menuItems.push({
      id: '_account',
      label: r.account,
      submenu: accountSubmenu,
    });

    const windowSubmenu: MenuItemConstructorOptions['submenu'] = [];

    if (process.platform === 'darwin') {
      windowSubmenu.push(
        { label: r.minimize, role: 'minimize' },
        { label: r.close, role: 'close' },
        { type: 'separator' },
      );
    }

    windowSubmenu.push(
      {
        click: callback,
        enabled: false,
        id: 'RESET_LAYOUT',
        label: r.reset_layout,
      },
      { type: 'separator' },
      {
        click: callback,
        enabled: false,
        id: 'SHOW_LAYER_CONTROLS_PANEL',
        label: r.tab_layers,
        type: 'checkbox',
      },
      {
        click: callback,
        enabled: false,
        id: 'SHOW_OBJECT_CONTROLS_PANEL',
        label: r.tab_objects,
        type: 'checkbox',
      },
      {
        click: callback,
        enabled: false,
        id: 'SHOW_PATH_CONTROLS_PANEL',
        label: r.tab_path_edit,
        type: 'checkbox',
      },
      {
        click: callback,
        enabled: false,
        id: 'SHOW_CANVASES_PANEL',
        label: r.tab_canvases,
        type: 'checkbox',
      },
    );

    menuItems.push({
      label: r.window,
      role: 'window',
      submenu: windowSubmenu,
    });

    const helpSubmenu = this.buildHelpMenu(callback);

    menuItems.push({
      id: '_help',
      label: r.help || 'Help',
      role: 'help',
      submenu: helpSubmenu,
    });

    return menuItems as MenuItemConstructorOptions[];
  }

  /**
   * Help, in groups split by separators: About (not on macOS, where it is in the app menu) ·
   * Learning · Getting help · Contact and community · Software.
   */
  private buildHelpMenu = (callback: (data: MenuData) => void) => {
    const isMac = process.platform === 'darwin';
    const openExternal = (url: string) => () => shell.openExternal(url);
    const separator = { type: 'separator' as const };
    const helpSubmenu: MenuItemConstructorOptions[] = [
      {
        accelerator: isMac ? DESKTOP_FIND_ACCELERATOR.mac : DESKTOP_FIND_ACCELERATOR.other,
        // the key goes through the renderer's focus checks; a click in the menu opens it as asked
        click: (item, _window, event) =>
          callback({
            ...item,
            id: event?.triggeredByAccelerator ? FIND_SHORTCUT_ACTION_ID : FIND_COMMAND_ID,
          } as MenuData),
        // editor only: enabled by menu.attach() in the editor
        enabled: false,
        id: FIND_COMMAND_ID,
        label: i18n.lang.find_in_beam_studio.menu_item,
      },
      separator,
    ];

    if (!isMac) {
      helpSubmenu.push({ click: callback, id: 'ABOUT_BEAM_STUDIO', label: r.about_beam_studio }, separator);
    }

    helpSubmenu.push(
      // Learning
      { click: callback, enabled: false, id: 'START_TUTORIAL', label: r.show_start_tutorial },
      { click: callback, enabled: false, id: 'START_UI_INTRO', label: r.show_ui_intro },
      // editor only, like the tutorials: enabled by menu.attach() in the editor
      { click: callback, enabled: false, id: 'MACHINE_CHECKLIST', label: i18n.lang.machine_checklist.title },
      { click: callback, id: 'START_101_COURSE', label: r.flux_101 },
      { click: callback, id: 'KEYBOARD_SHORTCUTS', label: r.keyboard_shortcuts },
      separator,
      // Getting help
      { click: callback, id: 'ASK_BEAMY', label: i18n.lang.beamy.ask_assistant },
      { click: openExternal(r.link.help_center), id: 'HELP_CENTER', label: r.help_center },
      { click: callback, id: 'CONNECTION_ISSUE_GUIDE', label: i18n.lang.connection_issue_guide.alert_link },
      { click: callback, id: 'MAINTENANCE_CHECKLIST', label: r.maintenance_checklist },
      { click: callback, id: 'RECENT_ERRORS', label: i18n.lang.recent_errors.title },
      separator,
      // Contact and community
      { click: callback, id: 'BUG_REPORT', label: r.bug_report || 'Bug Report' },
      { click: openExternal(r.link.contact_us), id: 'CONTACT_US', label: r.contact },
      { click: openExternal(r.link.forum), id: 'FORUM', label: r.forum },
      { click: callback, id: 'FOLLOW_US', label: r.follow_us },
      separator,
      // Software
      { click: callback, id: 'CHANGE_LOGS', label: r.change_logs },
      { click: callback, id: 'UPDATE_BS', label: r.update },
    );

    if (!isMac) {
      const currentChannel = app.getVersion().split('-')[1] || 'latest';
      const switchChannelLabel = currentChannel === 'latest' ? r.switch_to_beta : r.switch_to_latest;

      helpSubmenu.push({ click: callback, id: 'SWITCH_VERSION', label: switchChannelLabel });
    }

    helpSubmenu.push(
      {
        id: 'PLUGIN',
        label: r.plugin,
        submenu: [{ click: openExternal(r.link.autocad), id: 'PLUGIN_AUTOCAD', label: 'AutoCAD' }],
      },
      {
        accelerator: isMac ? 'Cmd+Option+J' : 'Ctrl+Shift+J',
        click: () => {
          const view = getFocusedView();

          if (view) {
            view.webContents.toggleDevTools();
          }
        },
        id: 'DEV_TOOL',
        label: r.dev_tool || 'Debug Tool',
      },
      {
        click: openExternal(r.link.beam_studio_api),
        id: 'BEAM_STUDIO_API',
        label: r.using_beam_studio_api || 'Using Beam Studio API',
      },
    );

    return helpSubmenu;
  };
}

export default MenuManager;
