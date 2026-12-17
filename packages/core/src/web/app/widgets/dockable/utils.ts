import type { DockviewGroupPanel, DockviewGroupPanelApi, DockviewPanelApi, Position } from 'dockview';
import {
  type DockviewApi,
  type DockviewReadyEvent,
  type FloatingGroupOptions,
  type SerializedDockview,
} from 'dockview';

import beamboxGlobalInteraction from '@core/app/actions/beambox/beambox-global-interaction';
import tabController from '@core/app/actions/tabController';
import { CanvasMode } from '@core/app/constants/canvasMode';
import { TabEvents } from '@core/app/constants/ipcEvents';
import layoutConstants from '@core/app/constants/layout-constants';
import { useCanvasStore } from '@core/app/stores/canvas/canvasStore';
import type { TDynamicPanelKey } from '@core/app/stores/dockableStore';
import { defaultDockableState, useDockableStore } from '@core/app/stores/dockableStore';
import { useGlobalPreferenceStore } from '@core/app/stores/globalPreferenceStore';
import workareaManager from '@core/app/svgedit/workarea';
import viewMenu from '@core/helpers/menubar/view';
import communicator from '@core/implementations/communicator';
import storage from '@core/implementations/storage';

import {
  borderSize,
  defaultLayout,
  drawerContainerId,
  fixedGroupIds,
  fixedPanelIds,
  maximumWidth,
  minFloatingHeight,
  panelConfigs,
  rightPanelWidth,
} from './constants';
import styles from './DockViewLayout.module.scss';

let api: DockviewApi | null = null;
let cachedLayout: SerializedDockview | string = '';
let disableSaveLayout: boolean | null = null;
let disableNewFloatingPanel = false;
let keepSizeInfo:
  | null
  | (Record<string, FloatingGroupOptions> & {
      movedPanel: DockviewPanelApi;
      position?: Position;
      targetGroup?: DockviewGroupPanel;
    }) = null;
const restoreInfo: Partial<Record<TDynamicPanelKey, FloatingGroupOptions & { parentGroup: string }>> = {};
let floatingInsetInfo: Array<{ element: HTMLElement; inset: string }> = [];

// ===== Drawer =====
export const getDrawerContainer = () => document.getElementById(drawerContainerId)!;

const updateDrawerPosition = () => {
  const refPosition = useDockableStore.getState().drawerRef?.style.left;

  getDrawerContainer().style.left = `calc(${refPosition ?? 0} + 51px)`;
};

const observer = new MutationObserver(() => updateDrawerPosition());

useDockableStore.subscribe(
  (state) => state.drawerRef,
  (drawerRef) => {
    observer.disconnect();

    if (drawerRef) {
      updateDrawerPosition();
      observer.observe(drawerRef, { attributeFilter: ['style'] });
    }
  },
);

// ===== common =====
const getGroupPosition = (group: DockviewGroupPanel, isFloating: boolean): FloatingGroupOptions => {
  let option: FloatingGroupOptions | undefined = undefined;

  if (isFloating) {
    const floatingInfo = api!.toJSON().floatingGroups?.find((fg) => fg.data.id === group.id);

    if (floatingInfo) {
      option = {
        height: floatingInfo.position.height,
        position: floatingInfo.position,
        width: floatingInfo.position.width,
      };
    }
  }

  if (!option) {
    const bbox = group.element.getBoundingClientRect();

    option = { height: bbox.height, width: bbox.width, x: bbox.left, y: bbox.top };
  }

  return option;
};

const getPanelPosition = (panel: DockviewPanelApi): FloatingGroupOptions => {
  return getGroupPosition(panel.group, panel.location.type === 'floating');
};

export const getPanelHintGeometry = (id: TDynamicPanelKey) => {
  const group = api?.getPanel(id)?.group;

  if (!group) return undefined;

  const bounds = group.element.getBoundingClientRect();
  const canvas = api?.getPanel('panelCanvas')?.group.element.getBoundingClientRect();
  const canvasCenter = canvas ? (canvas.left + canvas.right) / 2 : window.innerWidth / 2;

  return {
    bounds,
    canvas,
    location: group.api.location.type,
    toLeft: (bounds.left + bounds.right) / 2 >= canvasCenter,
  };
};

export const onDockLayoutChange = (measure: () => void) => api?.onDidLayoutChange(measure);

// A panel can be visible in a separate group even when another group has focus.
export const getPanelVisibility = (id: TDynamicPanelKey): 'hidden' | 'missing' | 'visible' | undefined => {
  if (!api) return undefined;

  const panel = api.getPanel(id);

  if (!panel) return 'missing';

  return panel.api.isVisible ? 'visible' : 'hidden';
};

// ===== show & hide =====
/**
 * If panel already exists, focus it.
 * Otherwise, do nothing.
 */
export const focusPanel = (panelId: TDynamicPanelKey): void => {
  if (!api) return;

  api.getPanel(panelId)?.focus();
};

/**
 * If panel already exists, focus it.
 * If panel was previously added and its old group exists, add panel to that group.
 * Otherwise, add floating panel to the layout.
 */
export const showPanel = (panelId: TDynamicPanelKey): void => {
  if (!api) return;

  const panel = api.getPanel(panelId);

  if (panel) {
    panel.focus();
    useDockableStore.setState({ [panelId]: true });

    return;
  }

  let newGroup = true;
  const config = structuredClone(panelConfigs[panelId]);

  if (restoreInfo[panelId] && api.getGroup(restoreInfo[panelId].parentGroup)) {
    newGroup = false;
    config.position = { referenceGroup: restoreInfo[panelId].parentGroup };
  } else if (panelId === 'panelCanvases' && !restoreInfo[panelId]) {
    // opened from Window › Canvases for the first time: a tab beside Layers rather than a floating box
    const layersGroup = api.getPanel('panelLayerControls')?.group;

    if (layersGroup) {
      newGroup = false;
      config.position = { referenceGroup: layersGroup.id };
    }
  }

  if (newGroup) {
    config.inactive = true;
    config.position = { referenceGroup: 'groupCanvas' }; // Temporary reference to main group
  }

  api.addPanel(config);
  useDockableStore.setState({ [panelId]: true });

  if (newGroup) {
    addFloatingPanel(panelId, restoreInfo[panelId] ?? config.defaultFloatingOption);

    // first time out the floating panel gets dockview's default 300 x 300 box; grow it to its content.
    // A panel shown again keeps the size it had (restoreInfo), which the user may have chosen
    if (!restoreInfo[panelId]?.height) requestAnimationFrame(() => fitFloatingPanelToContent(panelId));
  }
};

// Space kept between the bottom of the dock area and a floating panel whose height is chosen for it
const floatingFitMargin = 8;

/** Tallest a floating box can be when its top edge is `top` px below the top of the dock area */
const getMaxFloatingHeight = (dockAreaHeight: number, top: number): number => dockAreaHeight - top - floatingFitMargin;

/**
 * Make a floating panel tall enough to show its content without scrolling, within the dock area.
 * The content is the panel component's root, which scrolls inside the panel (overflow-y).
 */
export const fitFloatingPanelToContent = (panelId: TDynamicPanelKey): void => {
  const panel = api?.getPanel(panelId);

  if (!api || !panel || panel.api.location.type !== 'floating') return;

  const groupElement = panel.group.element;
  const container = groupElement.querySelector<HTMLElement>('.dv-content-container');
  const content = container?.querySelector<HTMLElement>('.dv-react-part > *');
  const floatingBox = groupElement.parentElement;
  const dockArea = floatingBox?.parentElement;

  if (!container || !content || !floatingBox || !dockArea) return;

  const missing = content.scrollHeight - container.clientHeight;

  if (missing <= 0) return;

  const top = floatingBox.getBoundingClientRect().top - dockArea.getBoundingClientRect().top;
  const maxHeight = getMaxFloatingHeight(dockArea.clientHeight, top);
  const height = Math.min(floatingBox.offsetHeight + missing, maxHeight);

  if (height > floatingBox.offsetHeight) panel.group.api.setSize({ height });
};

/**
 * Remove panel from layout, and save its group and position info for restore when showing again.
 */
export const removePanel = (panelId: TDynamicPanelKey): void => {
  if (!api) return;

  const panel = api.getPanel(panelId);

  if (!panel) {
    useDockableStore.setState({ [panelId]: false });

    return;
  }

  restoreInfo[panelId] = { parentGroup: panel.group.id, ...getPanelPosition(panel.api) };
  api.removePanel(panel);
  useDockableStore.setState({ [panelId]: false });
};

export const togglePanel = (panelId: TDynamicPanelKey): void => {
  if (useDockableStore.getState()[panelId]) {
    removePanel(panelId);
  } else {
    showPanel(panelId);
  }
};

/**
 * Set visibility temporarily
 */
export const setGroupVisible = (isVisible: boolean, ignoredGroups: string[]): void => {
  if (!api) return;

  if (!isVisible) {
    // sometimes positions of floating groups change when other grid groups are set to invisible
    // so we need to record their positions and restore later
    disableSaveLayout = true;
    floatingInsetInfo = [];
    api.groups.forEach((group) => {
      if (group.api.location.type === 'floating') {
        const element = group.element.parentElement;

        if (element) {
          floatingInsetInfo.push({ element, inset: element.style.inset });
        }
      }
    });
  }

  api.groups.forEach((group) => {
    if (!ignoredGroups.includes(group.id)) group.api.setVisible(isVisible);
  });

  if (isVisible) {
    floatingInsetInfo.forEach(({ element, inset }) => {
      element.style.inset = inset;
    });
    disableSaveLayout = false;
  }
};

useCanvasStore.subscribe(
  (state) => state.mode === CanvasMode.PathPreview,
  (isPathPreviewMode) => {
    setGroupVisible(!isPathPreviewMode, fixedGroupIds);
    beamboxGlobalInteraction.onCanvasModeChange(isPathPreviewMode);
  },
);

/**
 * Width at which a docked group shows every tab whole beside its float button. Tabs keep their natural width
 * (the strip scrolls when they do not fit), so the strip needs the sum of their widths.
 */
const getTabsFitWidth = (group: DockviewGroupPanel): number => {
  const header = group.element.querySelector<HTMLElement>('.dv-tabs-and-actions-container');

  if (!header) return 0;

  const tabs = [...header.querySelectorAll<HTMLElement>('.dv-tab')].reduce((sum, tab) => sum + tab.scrollWidth, 0);
  const actions = header.querySelector<HTMLElement>('.dv-right-actions-container')?.offsetWidth ?? 0;

  return Math.ceil(tabs + actions);
};

/**
 * The right-hand group starts at the panels' minimum width (260 px), where three tabs (Layers, Objects,
 * Canvases) fit in Chinese but not in English (about 300 px) or Japanese (about 355 px). A layout that is new
 * to the user (the default one, or Canvases added to a saved one) widens the group once to show every tab,
 * within the panels' maximum; a width the user dragged is never changed.
 */
const fitControlsGroupToTabs = (framesLeft = 30): void => {
  requestAnimationFrame(() => {
    const group = api?.getPanel('panelLayerControls')?.group;

    if (!group || group.api.location.type !== 'grid') return;

    // the tab components render a frame or more after the layout is applied (longer on the first start)
    if ([...group.element.querySelectorAll('.dv-tab')].some((tab) => !tab.textContent)) {
      if (framesLeft > 0) fitControlsGroupToTabs(framesLeft - 1);

      return;
    }

    const needed = Math.min(getTabsFitWidth(group), maximumWidth);

    if (needed > group.width) group.api.setSize({ width: needed });
  });
};

// ===== move panel =====
export const setMovedPanel = (panel: DockviewPanelApi | null) => {
  if (panel) {
    keepSizeInfo = { movedPanel: panel };
    api!.panels.forEach((p) => {
      if (fixedPanelIds.includes(p.id)) return;

      keepSizeInfo![p.id] = getPanelPosition(p.api);
    });
  } else {
    keepSizeInfo = null;
  }
};

const forceSize = (group: DockviewGroupPanelApi, size?: { height?: number; width?: number }) => {
  if (group.location.type === 'floating') return;

  // Note: setSize may change other panels' sizes; use strict constraints to prevent unexpected size changes
  const constraints = {
    maximumHeight: 9007199254740991,
    maximumWidth: 520,
    minimumHeight: 100,
    minimumWidth: 260,
  };

  if (size?.width) {
    const width = Math.max(Math.min(size.width, 520), 260);

    constraints.maximumWidth = constraints.minimumWidth = width;
  }

  if (size?.height) {
    constraints.maximumHeight = constraints.minimumHeight = size.height;
  }

  group.setConstraints(constraints);

  if (size) group.setSize(size);
};

const restoreSize = () => {
  if (!api || !keepSizeInfo) return;

  disableSaveLayout = true;
  try {
    api.groups.forEach((group) => {
      if (fixedGroupIds.includes(group.id)) return;

      forceSize(group.api, keepSizeInfo![group.panels[0].id]);
    });

    const movedGroup = keepSizeInfo.movedPanel.group;

    if (movedGroup.panels[1] && movedGroup.panels[0].id === keepSizeInfo.movedPanel.id) {
      // Moved into old group, set group size according to second panel instead of moved panel
      forceSize(movedGroup.api, keepSizeInfo[movedGroup.panels[1].id]);
    } else if (keepSizeInfo.targetGroup && !fixedGroupIds.includes(keepSizeInfo.targetGroup.id)) {
      // Split with dynamic group
      const refPanel = keepSizeInfo.targetGroup.panels[0];
      const refSize = keepSizeInfo[refPanel.id];

      if (['bottom', 'top'].includes(keepSizeInfo.position!)) {
        const size = { height: (refSize.height ?? 0) / 2, width: refSize.width };

        forceSize(movedGroup.api, size);
        forceSize(keepSizeInfo.targetGroup.api, size);
      } else if (['left', 'right'].includes(keepSizeInfo.position!)) {
        forceSize(movedGroup.api, {
          height: refSize.height,
          width: keepSizeInfo[keepSizeInfo.movedPanel.id].width,
        });
        forceSize(keepSizeInfo.targetGroup.api, { height: refSize.height, width: refSize.width });
      }
    }

    api.layout(window.innerWidth, window.innerHeight - layoutConstants.topBarHeight, true);

    api.groups.forEach(async (group) => {
      if (fixedGroupIds.includes(group.id)) return;

      forceSize(group.api);
    });
    api.layout(window.innerWidth, window.innerHeight - layoutConstants.topBarHeight, true);
  } finally {
    keepSizeInfo = null;
    disableSaveLayout = false;
  }
};

// ===== floating panel =====
export const addFloatingPanel = (panelId: string, option: FloatingGroupOptions): void => {
  if (!api || disableNewFloatingPanel) return;

  const panel = api.getPanel(panelId);

  if (!panel) return;

  if (option?.y !== undefined) {
    option.y -= layoutConstants.topBarHeight;
  }

  api.addFloatingGroup(panel, option);
  useDockableStore.setState({ [panelId]: true });
};

/**
 * Float a whole group. Without a height in `option` the group keeps the height it has now (as a tab dragged out
 * does), cut to what fits between its new top edge and the bottom of the dock area and never under
 * minFloatingHeight; dockview's own default would be a 300 px box that hides most of a docked panel.
 */
export const addFloatingGroup = (groupId: string, option: FloatingGroupOptions): void => {
  if (!api || disableNewFloatingPanel) return;

  const group = api.getGroup(groupId)?.panels[0].group;

  if (!group) return;

  if (option?.y !== undefined) {
    option.y -= layoutConstants.topBarHeight;
  }

  if (option.height === undefined) {
    const currentHeight = getGroupPosition(group, group.api.location.type === 'floating').height;
    // dockview does not place a floating box above the dock area
    const maxHeight = getMaxFloatingHeight(api.height, Math.max(option.y ?? 0, 0));

    if (currentHeight) option.height = Math.max(minFloatingHeight, Math.min(currentHeight + borderSize, maxHeight));
  }

  api.addFloatingGroup(group, option);
};

// ==== layout =====
/**
 * Panels an edit opened and closes again (Path Edit opened by a path edit). A layout that holds one
 * is not saved: after a reload it would come back with no edit running. A panel the user opened from
 * the menu is not transient and is saved as usual.
 */
const transientPanelIds = new Set<TDynamicPanelKey>();

export const setPanelTransient = (panelId: TDynamicPanelKey, isTransient: boolean): void => {
  if (isTransient) transientPanelIds.add(panelId);
  else transientPanelIds.delete(panelId);
};

export const saveLayout = () => {
  if (!api || disableSaveLayout || !tabController.isFocused) return;

  if ([...transientPanelIds].some((panelId) => api!.getPanel(panelId))) return;

  restoreSize();

  const layout = api.toJSON();

  // Ensure floating panels have minimum width
  layout.floatingGroups?.forEach((fg) => {
    if (fg.position.width < rightPanelWidth) {
      fg.position.width = rightPanelWidth;
      api!.getGroup(fg.data.id)!.api.setSize({ width: rightPanelWidth });
    }

    if (fg.position.height < minFloatingHeight) {
      fg.position.height = minFloatingHeight;
      api!.getGroup(fg.data.id)!.api.setSize({ height: minFloatingHeight });
    }
  });

  const layoutStr = JSON.stringify(layout);

  storage.set('dockviewLayout', layoutStr);
};

/**
 * Canvases is not part of the right-hand group any more: its tab crowded Layers and Objects, and the canvas pill
 * at the lower left of the drawing area is the chooser (owner, 2026-12-11). A saved layout that got the tab
 * automatically while it was (`canvases-pane-introduced`) loses it once; Window › Canvases still opens the pane on
 * demand, beside Layers. Returns whether the tab was taken out.
 */
const retireCanvasesPane = (): boolean => {
  if (!api || !storage.get('canvases-pane-introduced')) return false;

  storage.removeAt('canvases-pane-introduced');

  const panel = api.getPanel('panelCanvases');

  if (!panel) return false;

  api.removePanel(panel);

  return true;
};

export const loadLayout = (type: 'cached' | 'default' | 'storage' | 'tutorial') => {
  if (!api) return;

  let layout: SerializedDockview | string = defaultLayout;

  try {
    if (type === 'storage') {
      layout = storage.get('dockviewLayout');
    } else if (type === 'cached') {
      layout = cachedLayout;
    } else {
      cachedLayout = storage.get('dockviewLayout');
    }

    // Desktop storage.get returns object, skip parsing
    if (typeof layout === 'string') {
      layout = JSON.parse(layout) as SerializedDockview;
    }
  } catch (e) {
    console.error('Failed to load layout', e);
    layout = defaultLayout;
  }

  let isCanvasesPaneRetired = false;
  // a new user (nothing saved yet) gets the default layout too
  const isDefaultLayout = type === 'default' || !layout;

  try {
    disableSaveLayout = true;
    api.fromJSON(layout ?? defaultLayout);

    if (type === 'storage') isCanvasesPaneRetired = retireCanvasesPane();

    api.layout(window.innerWidth, window.innerHeight - layoutConstants.topBarHeight);

    if (type === 'tutorial') {
      // Grid sizes in the serialized layout are scaled proportionally to window width,
      // so pin the controls group; tutorial hints are positioned with a fixed rightPanelWidth.
      const controlsGroup = api.getGroup('groupControls');

      if (controlsGroup) forceSize(controlsGroup.api, { width: rightPanelWidth });
    }
  } catch (e) {
    console.error('Failed to load layout', e);
  } finally {
    workareaManager.resetView();
    viewMenu.updateZoomWithWindow(useGlobalPreferenceStore.getState().zoom_with_window);

    const panelTools = api.getPanel('panelTools');
    const newStore = structuredClone(defaultDockableState);

    if (panelTools) {
      panelTools.group.element.classList.add(styles.narrow);
      newStore.drawerRef = panelTools.group.element.parentElement!;
    }

    api.panels.forEach((panel) => {
      newStore[panel.id as TDynamicPanelKey] = true;
    });
    useDockableStore.setState(newStore);

    if (type !== 'tutorial') {
      disableSaveLayout = false;
    }

    // keep the layout without the tab, so the next start does not depend on a later layout change
    if (isCanvasesPaneRetired) saveLayout();

    // the resize is a layout change, saved like one the user makes
    if (isDefaultLayout) fitControlsGroupToTabs();
  }
};

// ===== api =====
export const onReady = (event: DockviewReadyEvent) => {
  api = event.api;

  // Setup custom behaviors
  api.onDidLayoutChange(saveLayout);
  api.onWillShowOverlay((e) => {
    const { group, kind, position } = e;

    // Disable most vertical grid
    if ((group?.locked || kind === 'edge') && ['bottom', 'top'].includes(position)) {
      e.preventDefault();
    }
  });
  api.onWillDrop((e) => {
    if (keepSizeInfo) {
      keepSizeInfo.targetGroup = e.group;
      keepSizeInfo.position = e.position;
    }

    // Prevent addFloatingGroup if already handled as normal drop
    disableNewFloatingPanel = true;
    setTimeout(() => {
      disableNewFloatingPanel = false;
    }, 300);
  });

  loadLayout('storage');
};

communicator.on(TabEvents.ReloadSettings, () => loadLayout('storage'));

export const disableDockview = () => {
  api = null;
};
