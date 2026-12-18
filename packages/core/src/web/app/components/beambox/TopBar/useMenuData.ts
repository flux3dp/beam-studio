import { use, useEffect, useMemo, useState } from 'react';

import { sprintf } from 'sprintf-js';

import { adorModels, fcodeV2Models, modelsWithModules, promarkModels } from '@core/app/actions/beambox/constant';
import { FIND_COMMAND_ID } from '@core/app/components/dialogs/FindInBeamStudio/constants';
import { usePublishFindMenuSnapshot } from '@core/app/components/dialogs/FindInBeamStudio/menuSnapshotStore';
import { getGeneratorMenuId, getGenerators } from '@core/app/components/Generators/generators.config';
import { LayerModule } from '@core/app/constants/layer-module/layer-modules';
import type { MenuItemKey } from '@core/app/constants/menuItems';
import { getWorkarea } from '@core/app/constants/workarea-constants';
import { CanvasContext } from '@core/app/contexts/CanvasContext';
import { getLayerColorBarLabels } from '@core/app/lang/layerColorBarLabels';
import { getToolbarLabels } from '@core/app/lang/toolbarLabels';
import { useIsMultiCanvas } from '@core/app/stores/canvases/canvasesStore';
import { useDockableStore } from '@core/app/stores/dockableStore';
import { useDocumentStore } from '@core/app/stores/documentStore';
import { useGlobalPreferenceStore } from '@core/app/stores/globalPreferenceStore';
import { useMenuItemStatusStore } from '@core/app/stores/menuItemStatusStore';
import { useIsMobile } from '@core/app/stores/screenStore';
import { useDrawingHistory } from '@core/app/svgedit/path/penHistory';
import { useInnerEngravingActive } from '@core/helpers/addOn/innerEngraving';
import { discoverManager } from '@core/helpers/api/discover';
import { checkBM24C } from '@core/helpers/checkFeature';
import { isUvDev } from '@core/helpers/is-dev';
import isWeb from '@core/helpers/is-web';
import { getModulesTranslations } from '@core/helpers/layer-module/layer-module-helper';
import { getExampleLabel } from '@core/helpers/menubar/exampleLabels';
import { getExampleVisibility } from '@core/helpers/menubar/exampleList';
import { compareDeviceNames, orderMenuDevices } from '@core/helpers/menubar/machineMenuOrder';
import { isMac } from '@core/helpers/system-helper';
import useI18n from '@core/helpers/useI18n';
import type { IDeviceInfo } from '@core/interfaces/IDevice';

export type MenuNodeType = 'checkbox' | 'divider' | 'item' | 'submenu';

export interface MenuNode {
  checked?: boolean;
  children?: MenuNode[];
  device?: IDeviceInfo;
  disabled?: boolean;
  /** display-only shortcut text for items whose key is handled elsewhere (no menuItems entry) */
  hint?: string;
  hotkey?: MenuItemKey;
  id?: string;
  label?: string;
  title?: string;
  type: MenuNodeType;
  url?: string;
  visible?: boolean;
}

const divider: MenuNode = { type: 'divider' };

const getDeviceMenuKey = ({ model, name, serial, source, uuid, version }: IDeviceInfo): string =>
  [name, uuid, source, serial, model, version].join('\u0000');

/**
 * Resolve `disabled` from the shared menu item status, an explicit `disabled` on the node wins so
 * that static conditions (mobile only items, ...) can still be expressed in the tree.
 */
const applyDisabledKeys = (nodes: MenuNode[], disabledKeys: Set<string>): MenuNode[] =>
  nodes.map((node) => ({
    ...node,
    children: node.children ? applyDisabledKeys(node.children, disabledKeys) : undefined,
    disabled: node.disabled ?? (node.id !== undefined && disabledKeys.has(node.id)),
  }));

/**
 * Hide the example items another model's work area has no file for (as the desktop menu does in
 * updateMenuByWorkarea), then any submenu left without a visible item.
 */
export const hideExamples = (nodes: MenuNode[], hiddenIds: Set<string>): MenuNode[] =>
  nodes.map((node) => {
    if (node.id !== undefined && hiddenIds.has(node.id)) return { ...node, visible: false };

    if (node.type !== 'submenu' || !node.children) return node;

    const children = hideExamples(node.children, hiddenIds);
    const hasVisibleItem = children.some((child) => child.type !== 'divider' && child.visible !== false);

    return { ...node, children, visible: hasVisibleItem ? node.visible : false };
  });

const useMenuData = (email?: string): MenuNode[] => {
  const [devices, setDevices] = useState<IDeviceInfo[]>([]);
  // same source as SelectMachineButton, so the menu marks the machine the top bar shows
  const { selectedDevice } = use(CanvasContext);
  const disabledKeys = useMenuItemStatusStore((state) => state.disabledKeys);
  const { canRedo, canUndo } = useDrawingHistory();

  const standardToolbar = useGlobalPreferenceStore((state) => state.standard_toolbar);
  const arrangeButtons = useGlobalPreferenceStore((state) => state.arrange_buttons);
  const layerColorBar = useGlobalPreferenceStore((state) => state.layer_color_bar);
  const shouldShowRulers = useGlobalPreferenceStore((state) => state.show_rulers);
  const shouldShowGrids = useGlobalPreferenceStore((state) => state.show_grids);
  const shouldUseLayerColor = useGlobalPreferenceStore((state) => state.use_layer_color);
  const isUsingAntiAliasing = useGlobalPreferenceStore((state) => state['anti-aliasing']);
  const isAutoAlign = useGlobalPreferenceStore((state) => state.auto_align);
  const isSnapToObjectCenter = useGlobalPreferenceStore((state) => state.snap_to_object_center);
  const shouldZoomWithWindow = useGlobalPreferenceStore((state) => state.zoom_with_window);
  const isUvPrintFileEnabled = useGlobalPreferenceStore((state) => state['enable-uv-print-file']);

  const workarea = useDocumentStore((state) => state.workarea);
  const hiddenExampleIds = useMemo(() => {
    const hiddenIds = new Set<string>(getExampleVisibility(workarea).disabledKeys);

    if (workarea === 'fpm1') hiddenIds.add('MATERIAL_TEST');

    return hiddenIds;
  }, [workarea]);

  const isInnerEngraving = useInnerEngravingActive();

  const isPanelCanvasesShown = useDockableStore((state) => state.panelCanvases);
  const isPanelLayerControlsShown = useDockableStore((state) => state.panelLayerControls);
  const isPanelObjectControlsShown = useDockableStore((state) => state.panelObjectProperties);
  const isPanelPathControlsShown = useDockableStore((state) => state.panelPathEdit);

  useEffect(() => {
    const unregister = discoverManager.register('top-bar-menu', (discovered: IDeviceInfo[]) => {
      // discoverManager hands every listener the same array: sort a copy
      const newDevices = [...discovered].sort(compareDeviceNames);

      // the whole identity, not just the names: a same-name replacement or a firmware update changes
      // which machine a row acts on and which commands it offers
      if (newDevices.map(getDeviceMenuKey).join('\n') !== devices.map(getDeviceMenuKey).join('\n')) {
        setDevices(newDevices);
      }
    });

    return unregister;
  }, [devices]);

  const lang = useI18n();
  const {
    beambox: {
      left_panel: {
        label: { curve_engraving: tCurveEngraving, my_cloud: tMyCloud },
      },
    },
    promark_connection_test: tPromarkConnectionTest,
    promark_settings: tPromarkSettings,
    topbar: { menu: menuCms },
  } = lang;

  const toolbar = getToolbarLabels(lang);
  const isMobile = useIsMobile();
  const multiCanvas = useIsMultiCanvas();
  const modulesTranslations = getModulesTranslations();

  const buildDeviceSubmenu = (device: IDeviceInfo, isSelected: boolean): MenuNode => {
    const { model, name, serial } = device;

    if (model === 'fbg1') {
      return {
        children: [
          { device, id: 'DASHBOARD', label: menuCms.dashboard, type: 'item' },
          { device, id: 'BEAMGO_SETTINGS', label: lang.beamgo.settings, type: 'item' },
          { device, id: 'BEAMGO_CALIBRATION', label: lang.beamgo.calibration, type: 'item' },
        ],
        id: serial,
        label: name,
        type: 'submenu',
      };
    }

    const hasModules = modelsWithModules.has(model);
    const supportedModules = hasModules ? getWorkarea(model).supportedModules : undefined;
    const isPromark = promarkModels.has(model);
    const isBeamo = model === 'fbm1';
    const isBb2 = model === 'fbb2';
    const isBeamo2 = model === 'fbm2';
    const isHexa2 = model === 'fhx2rf';
    const isAdor = adorModels.has(model);
    const calibrationChildren: MenuNode[] = [
      {
        device,
        disabled: isMobile,
        id: 'CALIBRATE_BEAMBOX_CAMERA',
        label: isMobile
          ? sprintf(menuCms.computer_only_label, menuCms.calibrate_beambox_camera)
          : menuCms.calibrate_beambox_camera,
        type: 'item',
      },
      ...(isBb2 || isBeamo2 || isHexa2 || isAdor
        ? [
            {
              device,
              disabled: isMobile,
              id: 'CALIBRATE_CAMERA_ADVANCED',
              label: isMobile
                ? sprintf(menuCms.computer_only_label, menuCms.calibrate_camera_advanced)
                : menuCms.calibrate_camera_advanced,
              type: 'item' as const,
            },
          ]
        : []),
      ...(supportedModules?.includes(LayerModule.PRINTER)
        ? [
            {
              device,
              disabled: isMobile,
              id: 'CALIBRATE_PRINTER_MODULE',
              label: menuCms.calibrate_printer_module,
              type: 'item' as const,
            },
          ]
        : []),
      ...(supportedModules?.includes(LayerModule.PRINTER_4C)
        ? [
            {
              device,
              disabled: isMobile,
              id: 'CALIBRATE_PRINTER_4C_MODULE',
              label: menuCms.calibrate_printer_module,
              type: 'item' as const,
            },
          ]
        : []),
      ...(supportedModules?.includes(LayerModule.UV_WHITE_INK)
        ? [
            {
              device,
              disabled: isMobile,
              id: 'CALIBRATE_UV_WHITE_INK_MODULE',
              label: `${menuCms.calibrate_printer_module} (${modulesTranslations[LayerModule.UV_WHITE_INK]})`,
              type: 'item' as const,
            },
          ]
        : []),
      ...(supportedModules?.includes(LayerModule.UV_VARNISH)
        ? [
            {
              device,
              disabled: isMobile,
              id: 'CALIBRATE_UV_VARNISH_MODULE',
              label: `${menuCms.calibrate_printer_module} (${modulesTranslations[LayerModule.UV_VARNISH]})`,
              type: 'item' as const,
            },
          ]
        : []),
      ...(supportedModules?.includes(LayerModule.LASER_1064)
        ? [
            {
              device,
              disabled: isMobile,
              id: 'CALIBRATE_IR_MODULE',
              label: menuCms.calibrate_ir_module,
              type: 'item' as const,
            },
          ]
        : []),
      ...(isBeamo
        ? [
            {
              device,
              disabled: isMobile,
              id: 'CALIBRATE_BEAMBOX_CAMERA_BORDERLESS',
              label: isMobile
                ? sprintf(menuCms.computer_only_label, menuCms.calibrate_beambox_camera_borderless)
                : menuCms.calibrate_beambox_camera_borderless,
              type: 'item' as const,
            },
            {
              device,
              disabled: isMobile,
              id: 'CALIBRATE_DIODE_MODULE',
              label: isMobile
                ? sprintf(menuCms.computer_only_label, menuCms.calibrate_diode_module)
                : menuCms.calibrate_diode_module,
              type: 'item' as const,
            },
          ]
        : []),
      {
        device,
        disabled: isMobile,
        id: 'CALIBRATE_PRINT_AND_CUT',
        label: menuCms.calibrate_print_and_cut,
        type: 'item',
      },
      // no laser or motion involved, so it stays enabled on mobile unlike the calibration flows
      { device, id: 'MANUAL_CONFIGURATION', label: menuCms.manual_configuration, type: 'item' },
    ];

    const logChildren: MenuNode[] = [
      { device, id: 'LOG_NETWORK', label: menuCms.log.network, type: 'item' },
      { device, id: 'LOG_HARDWARE', label: menuCms.log.hardware, type: 'item' },
      { device, id: 'LOG_DISCOVER', label: menuCms.log.discover, type: 'item' },
      { device, id: 'LOG_USB', label: menuCms.log.usb, type: 'item' },
      { device, id: 'LOG_USBLIST', label: menuCms.log.usblist, type: 'item' },
      { device, id: 'LOG_CAMERA', label: menuCms.log.camera, type: 'item' },
      { device, id: 'LOG_PLAYER', label: menuCms.log.player, type: 'item' },
      { device, id: 'LOG_ROBOT', label: menuCms.log.robot, type: 'item' },
      { device, id: 'LOG_LIGHTBURN', label: 'LightBurn', type: 'item' },
    ];
    const advancedChildren: MenuNode[] = [
      { children: logChildren, label: menuCms.download_log, type: 'submenu' },
      ...(fcodeV2Models.has(model)
        ? [
            {
              children: [
                {
                  device,
                  id: 'IMPORT_CALIBRATION_DATA',
                  label: menuCms.import_calibration_data,
                  type: 'item' as const,
                },
                {
                  device,
                  id: 'EXPORT_CALIBRATION_DATA',
                  label: menuCms.export_calibration_data,
                  type: 'item' as const,
                },
              ],
              label: menuCms.camera_calibration_data,
              type: 'submenu' as const,
            },
          ]
        : []),
      divider,
      { device, id: 'UPDATE_MAINBOARD', label: menuCms.update_mainboard, type: 'item' },
      ...(isBeamo2
        ? [{ device, id: 'UPDATE_PRINTER_BOARD', label: menuCms.update_printer_board, type: 'item' as const }]
        : []),
    ];

    const children: MenuNode[] = [
      { device, id: 'DASHBOARD', label: menuCms.dashboard, type: 'item' },
      { device, id: 'MACHINE_INFO', label: menuCms.machine_info, type: 'item' },
      { device, id: 'DEVICE_MAINTENANCE_CHECKLIST', label: menuCms.maintenance_checklist, type: 'item' },
      ...(isPromark
        ? [
            { device, id: 'PROMARK_SETTINGS', label: tPromarkSettings.title, type: 'item' as const },
            { device, id: 'Z_AXIS_ADJUSTMENT', label: tPromarkSettings.z_axis_adjustment.title, type: 'item' as const },
            { device, id: 'CONNECTION_TEST', label: tPromarkConnectionTest.title, type: 'item' as const },
          ]
        : []),
      divider,
      { children: calibrationChildren, id: 'CALIBRATION', label: menuCms.calibration, type: 'submenu' },
      ...(!isPromark
        ? [
            divider,
            { device, id: 'UPDATE_FIRMWARE', label: menuCms.check_firmware_updates, type: 'item' as const },
            {
              children: advancedChildren,
              id: 'DEVICE_ADVANCED',
              label: lang.initialize.connection_tags.advanced,
              type: 'submenu' as const,
            },
          ]
        : []),
    ];

    return {
      children,
      // the drawer menu keys this level by serial, so the row it is browsing cannot change under it
      device,
      id: serial,
      label: isSelected ? sprintf(menuCms.selected_machine_label, name) : name,
      type: 'submenu',
    };
  };

  const fileMenu: MenuNode = {
    children: [
      { hotkey: 'clear_scene', id: 'CLEAR_SCENE', type: 'item' },
      { id: 'PCB_PROTOTYPE', label: lang.pcb_prototype ?? 'New PCB Prototype…', type: 'item' },
      { hotkey: 'open', id: 'OPEN', type: 'item' },
      { hotkey: 'import', id: 'IMPORT', type: 'item' },
      { id: 'SHOW_MY_CLOUD', label: tMyCloud, type: 'item' },
      divider,
      { hotkey: 'save_scene', id: 'SAVE_SCENE', type: 'item' },
      { hotkey: 'save_as', id: 'SAVE_AS', type: 'item' },
      { id: 'SAVE_TO_CLOUD', label: menuCms.save_to_cloud, type: 'item' },
      divider,
      {
        children: [
          {
            children: [
              { id: 'IMPORT_EXAMPLE', label: getExampleLabel('IMPORT_EXAMPLE', menuCms), type: 'item' },
              { id: 'IMPORT_HELLO_BEAMBOX', label: getExampleLabel('IMPORT_HELLO_BEAMBOX', menuCms), type: 'item' },
              {
                id: 'IMPORT_EXAMPLE_HEXA',
                label: getExampleLabel('IMPORT_EXAMPLE_HEXA', menuCms),
                type: 'item' as const,
              },
              {
                id: 'IMPORT_EXAMPLE_HEXA_RF',
                label: getExampleLabel('IMPORT_EXAMPLE_HEXA_RF', menuCms),
                type: 'item' as const,
              },
              {
                children: [
                  {
                    id: 'IMPORT_EXAMPLE_ADOR_LASER',
                    label: getExampleLabel('IMPORT_EXAMPLE_ADOR_LASER', menuCms),
                    type: 'item',
                  },
                  {
                    id: 'IMPORT_EXAMPLE_ADOR_PRINT_SINGLE',
                    label: getExampleLabel('IMPORT_EXAMPLE_ADOR_PRINT_SINGLE', menuCms),
                    type: 'item',
                  },
                  {
                    id: 'IMPORT_EXAMPLE_ADOR_PRINT_FULL',
                    label: getExampleLabel('IMPORT_EXAMPLE_ADOR_PRINT_FULL', menuCms),
                    type: 'item',
                  },
                ],
                label: 'Ador',
                type: 'submenu',
              },
              {
                children: [
                  {
                    id: 'IMPORT_EXAMPLE_BEAMO_2_LASER',
                    label: getExampleLabel('IMPORT_EXAMPLE_BEAMO_2_LASER', menuCms),
                    type: 'item' as const,
                  },
                  ...(checkBM24C()
                    ? [
                        {
                          id: 'IMPORT_EXAMPLE_BEAMO_2_PRINT',
                          label: getExampleLabel('IMPORT_EXAMPLE_BEAMO_2_PRINT', menuCms),
                          type: 'item' as const,
                        },
                        {
                          id: 'IMPORT_EXAMPLE_BEAMO_2_PRINT_TEST',
                          label: getExampleLabel('IMPORT_EXAMPLE_BEAMO_2_PRINT_TEST', menuCms),
                          type: 'item' as const,
                        },
                      ]
                    : []),
                ],
                label: 'beamo II',
                type: 'submenu' as const,
              },
              {
                id: 'IMPORT_EXAMPLE_BEAMBOX_2',
                label: getExampleLabel('IMPORT_EXAMPLE_BEAMBOX_2', menuCms),
                type: 'item',
              },
              ...(!isWeb()
                ? [
                    {
                      children: [
                        {
                          id: 'IMPORT_EXAMPLE_PROMARK',
                          label: getExampleLabel('IMPORT_EXAMPLE_PROMARK', menuCms),
                          type: 'item' as const,
                        },
                        {
                          id: 'IMPORT_EXAMPLE_PROMARK_ENGRAVING_1',
                          label: getExampleLabel('IMPORT_EXAMPLE_PROMARK_ENGRAVING_1', menuCms),
                          type: 'item' as const,
                        },
                        {
                          id: 'IMPORT_EXAMPLE_PROMARK_ENGRAVING_2',
                          label: getExampleLabel('IMPORT_EXAMPLE_PROMARK_ENGRAVING_2', menuCms),
                          type: 'item' as const,
                        },
                      ],
                      label: 'Promark Desktop',
                      type: 'submenu' as const,
                    },
                    {
                      children: [
                        {
                          id: 'IMPORT_EXAMPLE_PROMARK',
                          label: getExampleLabel('IMPORT_EXAMPLE_PROMARK', menuCms),
                          type: 'item' as const,
                        },
                        {
                          id: 'IMPORT_EXAMPLE_PROMARK_ENGRAVING_1',
                          label: getExampleLabel('IMPORT_EXAMPLE_PROMARK_ENGRAVING_1', menuCms),
                          type: 'item' as const,
                        },
                        {
                          id: 'IMPORT_EXAMPLE_PROMARK_ENGRAVING_2',
                          label: getExampleLabel('IMPORT_EXAMPLE_PROMARK_ENGRAVING_2', menuCms),
                          type: 'item' as const,
                        },
                        {
                          id: 'IMPORT_EXAMPLE_PROMARK_MOPA_20W_COLOR',
                          label: getExampleLabel('IMPORT_EXAMPLE_PROMARK_MOPA_20W_COLOR', menuCms),
                          type: 'item' as const,
                        },
                        {
                          id: 'IMPORT_EXAMPLE_PROMARK_MOPA_60W_COLOR',
                          label: getExampleLabel('IMPORT_EXAMPLE_PROMARK_MOPA_60W_COLOR', menuCms),
                          type: 'item' as const,
                        },
                        {
                          id: 'IMPORT_EXAMPLE_PROMARK_MOPA_60W_COLOR_2',
                          label: getExampleLabel('IMPORT_EXAMPLE_PROMARK_MOPA_60W_COLOR_2', menuCms),
                          type: 'item' as const,
                        },
                        {
                          id: 'IMPORT_EXAMPLE_PROMARK_MOPA_100W_COLOR',
                          label: getExampleLabel('IMPORT_EXAMPLE_PROMARK_MOPA_100W_COLOR', menuCms),
                          type: 'item' as const,
                        },
                        {
                          id: 'IMPORT_EXAMPLE_PROMARK_MOPA_100W_COLOR_2',
                          label: getExampleLabel('IMPORT_EXAMPLE_PROMARK_MOPA_100W_COLOR_2', menuCms),
                          type: 'item' as const,
                        },
                      ],
                      label: 'Promark MOPA',
                      type: 'submenu' as const,
                    },
                  ]
                : []),
            ],
            label: menuCms.example_files,
            type: 'submenu',
          },
          {
            children: [
              {
                id: 'IMPORT_MATERIAL_TESTING_ENGRAVE',
                label: getExampleLabel('IMPORT_MATERIAL_TESTING_ENGRAVE', menuCms),
                type: 'item',
              },
              {
                id: 'IMPORT_MATERIAL_TESTING_OLD',
                label: getExampleLabel('IMPORT_MATERIAL_TESTING_OLD', menuCms),
                type: 'item',
              },
              {
                id: 'IMPORT_MATERIAL_TESTING_CUT',
                label: getExampleLabel('IMPORT_MATERIAL_TESTING_CUT', menuCms),
                type: 'item',
              },
              {
                id: 'IMPORT_MATERIAL_TESTING_SIMPLECUT',
                label: getExampleLabel('IMPORT_MATERIAL_TESTING_SIMPLECUT', menuCms),
                type: 'item',
              },
              {
                id: 'IMPORT_MATERIAL_TESTING_LINE',
                label: getExampleLabel('IMPORT_MATERIAL_TESTING_LINE', menuCms),
                type: 'item',
              },
              {
                id: 'IMPORT_MATERIAL_TESTING_PRINT',
                label: getExampleLabel('IMPORT_MATERIAL_TESTING_PRINT', menuCms),
                type: 'item',
              },
            ],
            id: 'MATERIAL_TEST',
            label: menuCms.material_test,
            type: 'submenu',
          },
          {
            children: [
              {
                id: 'IMPORT_ACRYLIC_FOCUS_PROBE',
                label: getExampleLabel('IMPORT_ACRYLIC_FOCUS_PROBE', menuCms),
                type: 'item',
              },
              {
                id: 'IMPORT_BEAMBOX_2_FOCUS_PROBE',
                label: getExampleLabel('IMPORT_BEAMBOX_2_FOCUS_PROBE', menuCms),
                type: 'item',
              },
            ],
            label: menuCms.accessories,
            type: 'submenu',
          },
        ],
        id: 'SAMPLES',
        label: menuCms.samples,
        type: 'submenu',
      },
      divider,
      {
        children: [
          { id: 'EXPORT_BVG', label: menuCms.export_BVG, type: 'item' },
          { id: 'EXPORT_SVG', label: menuCms.export_SVG, type: 'item' },
          { id: 'EXPORT_PNG', label: menuCms.export_PNG, type: 'item' },
          ...(multiCanvas && !isMobile
            ? [{ id: 'EXPORT_CANVASES', label: menuCms.export_canvases, type: 'item' as const }]
            : []),
          { id: 'EXPORT_JPG', label: menuCms.export_JPG, type: 'item' },
          { hotkey: 'export_flux_task', id: 'EXPORT_FLUX_TASK', type: 'item' },
          ...(isUvPrintFileEnabled
            ? [{ id: 'EXPORT_UV_PRINT', label: menuCms.export_UV_print, type: 'item' as const }]
            : []),
        ],
        id: 'EXPORT_TO',
        label: menuCms.export_to,
        type: 'submenu',
      },
      divider,
      // local job history: reachable without a machine or an account
      { id: 'WORK_MANAGER', label: lang.job_history.work_manager_menu, type: 'item' },
      divider,
      { id: 'IMPORT_SYMBOLS', label: lang.symbol.import_symbols, type: 'item' },
      { id: 'EXPORT_SYMBOLS', label: lang.symbol.export_symbols, type: 'item' },
      divider,
      { hotkey: 'preferences', id: 'PREFERENCE', type: 'item' },
    ],
    label: menuCms.file,
    type: 'submenu',
  };

  const editMenu: MenuNode = {
    children: [
      // explicit `disabled` wins in applyDisabledKeys, so the status store rules are folded in here
      { disabled: disabledKeys.has('UNDO') || !canUndo, hotkey: 'undo', id: 'UNDO', type: 'item' },
      { disabled: disabledKeys.has('REDO') || !canRedo, hotkey: 'redo', id: 'REDO', type: 'item' },
      divider,
      { hotkey: 'cut', id: 'CUT', type: 'item' },
      { hotkey: 'copy', id: 'COPY', type: 'item' },
      { hotkey: 'paste', id: 'PASTE', type: 'item' },
      { hotkey: 'paste_in_place', id: 'PASTE_IN_PLACE', type: 'item' },
      {
        id: 'PASTE_WITH_LAYERS',
        label: lang.paste_layers.menu,
        title: disabledKeys.has('PASTE_WITH_LAYERS') ? lang.paste_layers.hint : undefined,
        type: 'item',
        visible: !isMobile,
      },
      { hotkey: 'duplicate', id: 'DUPLICATE', type: 'item' },
      // no hotkey: a menuItems entry would register a second Delete shortcut next to the editor's own
      { hint: isMac() ? '⌫' : 'Delete', id: 'DELETE', label: menuCms.delete, type: 'item' },
      { hint: isMac() ? '⌘A' : 'Ctrl+A', id: 'SELECT_ALL', label: menuCms.select_all, type: 'item' },
      divider,
      { hotkey: 'group', id: 'GROUP', type: 'item' },
      { hotkey: 'ungroup', id: 'UNGROUP', type: 'item' },
      // the object panel's Array and Smart Nest, enabled when it offers them (arrayNestAvailability.ts)
      { id: 'ARRAY', label: lang.beambox.right_panel.object_panel.actions_panel.array, type: 'item' },
      { id: 'SMART_NEST', label: lang.beambox.right_panel.object_panel.actions_panel.smart_nest, type: 'item' },
      { id: 'SAME_WIDTH', label: toolbar.same_width, type: 'item' },
      { id: 'SAME_HEIGHT', label: toolbar.same_height, type: 'item' },
      divider,
      {
        children: [
          { id: 'OFFSET', label: menuCms.offset, type: 'item' },
          { id: 'DECOMPOSE_PATH', label: menuCms.decompose_path, type: 'item' },
        ],
        id: 'PATH',
        label: menuCms.path,
        type: 'submenu',
      },
      {
        children: [
          { id: 'IMAGE_SHARPEN', label: menuCms.image_sharpen, type: 'item' },
          { id: 'IMAGE_CROP', label: menuCms.image_crop, type: 'item' },
          { id: 'IMAGE_INVERT', label: menuCms.image_invert, type: 'item' },
          { id: 'IMAGE_STAMP', label: lang.stamp_maker_panel.title, type: 'item' },
          { id: 'IMAGE_VECTORIZE', label: menuCms.image_vectorize, type: 'item' },
          { id: 'IMAGE_CURVE', label: menuCms.image_curve, type: 'item' },
        ],
        id: 'PHOTO_EDIT',
        label: menuCms.photo_edit,
        type: 'submenu',
      },
      {
        children: [{ id: 'DISASSEMBLE_USE', label: menuCms.disassemble_use, type: 'item' }],
        id: 'SVG_EDIT',
        label: menuCms.svg_edit,
        type: 'submenu',
      },
      { id: 'SYMBOLS_IN_FILE', label: lang.symbol.file_symbols, type: 'item' },
      {
        children: [{ id: 'LAYER_COLOR_CONFIG', label: menuCms.layer_color_config, type: 'item' }],
        id: 'LAYER',
        label: menuCms.layer_setting,
        type: 'submenu',
      },
      divider,
      { id: 'DOCUMENT_SETTING', label: menuCms.document_setting, type: 'item' },
      { id: 'ROTARY_SETUP', label: menuCms.rotary_setup, type: 'item' },
    ],
    label: menuCms.edit,
    type: 'submenu',
  };

  const viewMenu: MenuNode = {
    children: [
      {
        children: [
          { checked: standardToolbar, id: 'STANDARD_TOOLBAR', label: toolbar.standard, type: 'checkbox' },
          {
            checked: arrangeButtons,
            disabled: !standardToolbar,
            id: 'ARRANGE_BUTTONS',
            label: toolbar.arrange_buttons,
            type: 'checkbox',
          },
          divider,
          {
            checked: layerColorBar !== false,
            id: 'LAYER_COLOR_BAR',
            label: getLayerColorBarLabels(lang).title,
            type: 'checkbox',
          },
        ],
        id: 'TOOLBARS',
        label: toolbar.toolbars,
        type: 'submenu',
        visible: !isMobile,
      },
      { hotkey: 'zoom_in', id: 'ZOOM_IN', type: 'item' },
      { hotkey: 'zoom_out', id: 'ZOOM_OUT', type: 'item' },
      { hint: isMac() ? '⌘0' : 'Ctrl+0', id: 'FITS_TO_WINDOW', label: menuCms.fit_to_window, type: 'item' },
      { id: 'ZOOM_TO_SELECTION', label: menuCms.zoom_to_selection, type: 'item' },
      divider,
      { checked: shouldZoomWithWindow, id: 'ZOOM_WITH_WINDOW', label: menuCms.zoom_with_window, type: 'checkbox' },
      divider,
      { checked: shouldShowGrids, id: 'SHOW_GRIDS', label: menuCms.show_grids, type: 'checkbox' },
      { checked: shouldShowRulers, id: 'SHOW_RULERS', label: menuCms.show_rulers, type: 'checkbox' },
      { id: 'MEASURE_POINTS', label: lang.measure_points.menu, type: 'item', visible: !isMobile },
      { checked: shouldUseLayerColor, id: 'SHOW_LAYER_COLOR', label: menuCms.show_layer_color, type: 'checkbox' },
      { checked: isAutoAlign, id: 'AUTO_ALIGN', label: menuCms.auto_align, type: 'checkbox' },
      // ONNX runs in Swiftray, which the web app never has
      ...(!isWeb()
        ? [
            {
              checked: isSnapToObjectCenter,
              id: 'SNAP_TO_OBJECT_CENTER' as const,
              label: menuCms.snap_to_object_center,
              type: 'checkbox' as const,
            },
          ]
        : []),
      { checked: isUsingAntiAliasing, id: 'ANTI_ALIASING', label: menuCms.anti_aliasing, type: 'checkbox' },
    ],
    label: menuCms.view,
    type: 'submenu',
  };

  const { ordered: orderedDevices, selectedDevice: selectedMenuDevice } = orderMenuDevices(devices, selectedDevice);
  const machinesMenu: MenuNode = {
    children: [
      { hotkey: 'add_new_machine', id: 'ADD_NEW_MACHINE', type: 'item' },
      { id: 'NETWORK_TESTING', label: lang.beambox.network_testing_panel.network_testing, type: 'item' },
      ...(orderedDevices.length > 0 ? [divider] : []),
      ...orderedDevices.map((device) => buildDeviceSubmenu(device, device === selectedMenuDevice)),
    ],
    label: menuCms.machines,
    type: 'submenu',
  };

  // the 3D material test is still in development, the toolbar only offers it with uvDev
  const generators =
    isInnerEngraving && !isUvDev() ? [] : getGenerators({ isInnerEngraving, isMobile: false, workarea });

  const toolsMenu: MenuNode = {
    children: [
      { id: 'START_CURVE_ENGRAVING_MODE', label: tCurveEngraving.title, type: 'item' },
      { id: 'PRINT_AND_CUT', label: lang.print_and_cut.title, type: 'item' },
      ...(generators.length > 0
        ? [
            {
              children: generators.map(({ id, titleKey }) => ({
                id: getGeneratorMenuId(id),
                label: lang.generators[titleKey],
                type: 'item' as const,
              })),
              id: 'GENERATORS',
              label: lang.generators.title,
              type: 'submenu' as const,
              // the phone layout keeps its own Generators sheet
              visible: !isMobile,
            },
          ]
        : []),
    ],
    label: menuCms.tools.title,
    type: 'submenu',
  };

  const accountMenu: MenuNode = {
    children: [
      ...(email
        ? [{ id: 'SIGN_OUT', label: `${menuCms.logout} (${email})`, type: 'item' as const }]
        : [{ id: 'SIGN_IN', label: menuCms.login_or_register, type: 'item' as const }]),
      { id: 'DESIGN_MARKET', label: menuCms.design_market, type: 'item', url: menuCms.link.design_market },
      { disabled: email === null, id: 'MANAGE_ACCOUNT', label: menuCms.manage_account, type: 'item' },
    ],
    label: menuCms.account,
    type: 'submenu',
  };

  const windowMenu: MenuNode = {
    children: [
      { id: 'RESET_LAYOUT', label: menuCms.reset_layout, type: 'item' },
      divider,
      {
        checked: isPanelLayerControlsShown,
        id: 'SHOW_LAYER_CONTROLS_PANEL',
        label: menuCms.tab_layers,
        type: 'checkbox',
      },
      {
        checked: isPanelObjectControlsShown,
        id: 'SHOW_OBJECT_CONTROLS_PANEL',
        label: menuCms.tab_objects,
        type: 'checkbox',
      },
      {
        checked: isPanelPathControlsShown,
        id: 'SHOW_PATH_CONTROLS_PANEL',
        label: menuCms.tab_path_edit,
        type: 'checkbox',
      },
      {
        checked: isPanelCanvasesShown,
        id: 'SHOW_CANVASES_PANEL',
        label: menuCms.tab_canvases,
        type: 'checkbox',
      },
    ],
    label: menuCms.window,
    type: 'submenu',
    visible: !isMobile,
  };

  // the gesture intro is only of use where there is a touch screen to make gestures on
  const hasTouchScreen = isWeb() && typeof navigator !== 'undefined' && navigator.maxTouchPoints > 0;

  const helpMenu: MenuNode = {
    children: [
      // About
      { id: 'ABOUT_BEAM_STUDIO', label: menuCms.about_beam_studio, type: 'item' },
      divider,
      // Learning
      ...(!isMobile
        ? [
            { id: 'START_TUTORIAL', label: menuCms.show_start_tutorial, type: 'item' as const },
            { id: 'START_UI_INTRO', label: menuCms.show_ui_intro, type: 'item' as const },
          ]
        : []),
      { id: 'MACHINE_CHECKLIST', label: lang.machine_checklist.title, type: 'item' },
      { id: 'START_101_COURSE', label: menuCms.flux_101, type: 'item' },
      // phones keep the online article; elsewhere the in-app reference opens
      {
        id: 'KEYBOARD_SHORTCUTS',
        label: menuCms.keyboard_shortcuts,
        type: 'item',
        url: isMobile ? menuCms.link.shortcuts : undefined,
      },
      ...(hasTouchScreen
        ? [{ id: 'START_GESTURE_INTRO', label: menuCms.show_gesture_tutorial, type: 'item' as const }]
        : []),
      divider,
      // Getting help
      { id: 'ASK_BEAMY', label: lang.beamy.ask_assistant, type: 'item' },
      { id: 'HELP_CENTER', label: menuCms.help_center, type: 'item', url: menuCms.link.help_center },
      { id: 'CONNECTION_ISSUE_GUIDE', label: lang.connection_issue_guide.alert_link, type: 'item' },
      { id: 'MAINTENANCE_CHECKLIST', label: menuCms.maintenance_checklist, type: 'item' },
      { id: 'RECENT_ERRORS', label: lang.recent_errors.title, type: 'item' },
      divider,
      // Contact and community
      { id: 'BUG_REPORT', label: menuCms.bug_report, type: 'item' },
      { id: 'CONTACT_US', label: menuCms.contact, type: 'item', url: menuCms.link.contact_us },
      { id: 'FORUM', label: menuCms.forum, type: 'item', url: menuCms.link.forum },
      { id: 'FOLLOW_US', label: menuCms.follow_us, type: 'item' },
      divider,
      // Software
      { id: 'CHANGE_LOGS', label: menuCms.change_logs, type: 'item' },
      {
        children: [{ id: 'PLUGIN_AUTOCAD', label: 'AutoCAD', type: 'item', url: menuCms.link.autocad }],
        label: menuCms.plugin,
        type: 'submenu',
      },
    ],
    label: menuCms.help,
    type: 'submenu',
  };

  const fileMenuForWorkarea: MenuNode = { ...fileMenu, children: hideExamples(fileMenu.children!, hiddenExampleIds) };

  // first at the root, above File; no chord is advertised at phone width, where the entry is the way in
  const findItem: MenuNode = {
    hint: isMobile ? undefined : isMac() ? '⌘/' : 'Ctrl+/',
    id: FIND_COMMAND_ID,
    label: lang.find_in_beam_studio.menu_item,
    type: 'item',
  };

  const menuData = applyDisabledKeys(
    [
      findItem,
      divider,
      fileMenuForWorkarea,
      editMenu,
      viewMenu,
      machinesMenu,
      toolsMenu,
      accountMenu,
      windowMenu,
      helpMenu,
    ],
    disabledKeys,
  );

  // Find in Beam Studio reads this very tree
  usePublishFindMenuSnapshot(menuData);

  return menuData;
};

export default useMenuData;
