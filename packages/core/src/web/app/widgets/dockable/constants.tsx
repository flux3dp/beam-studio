import React from 'react';

import type { FloatingGroupOptions } from 'dockview';
import { type AddPanelOptions, Orientation, type SerializedDockview } from 'dockview';

import CanvasesPanel from '@core/app/components/beambox/CanvasesPanel';
import LeftPanel from '@core/app/components/beambox/LeftPanel';
import type { DockHintGeometry } from '@core/app/components/beambox/RightPanel/HintTooltip';
import LayerPanel from '@core/app/components/beambox/RightPanel/LayerPanel';
import ObjectPanel from '@core/app/components/beambox/RightPanel/ObjectPanel';
import PathEditPanel from '@core/app/components/beambox/RightPanel/PathEditPanel';
import SvgEditor from '@core/app/components/beambox/SvgEditor/RealSvgEditor';
import layoutConstants from '@core/app/constants/layout-constants';
import type { TDynamicPanelKey } from '@core/app/stores/dockableStore';

export const rightPanelWidth = layoutConstants.rightPanelWidth;
export const maximumWidth = 520; // more than windows width * 2
export const minFloatingHeight = 200;
export const borderSize = 2;

export const createComponents = (dockGeometry: DockHintGeometry) => ({
  leftPanel: LeftPanel,
  rightPanelCanvases: () => <CanvasesPanel />,
  rightPanelLayer: () => <LayerPanel />,
  rightPanelObject: () => <ObjectPanel dockGeometry={dockGeometry} />,
  rightPanelPath: PathEditPanel,
  svgEditor: SvgEditor,
});

export type TComponentKey = keyof ReturnType<typeof createComponents>;

// Note: keep key and id consistent
type TAddPanelOptions = AddPanelOptions & {
  component: TComponentKey;
  defaultFloatingOption: FloatingGroupOptions;
  id: TDynamicPanelKey;
};
export const panelConfigs: Record<TDynamicPanelKey, TAddPanelOptions> = {
  panelCanvases: {
    component: 'rightPanelCanvases',
    defaultFloatingOption: { position: { right: 20, top: 65 } },
    id: 'panelCanvases',
    maximumWidth,
    minimumWidth: rightPanelWidth,
  },
  panelLayerControls: {
    component: 'rightPanelLayer',
    defaultFloatingOption: { position: { right: 5, top: 5 } },
    id: 'panelLayerControls',
    maximumWidth,
    minimumWidth: rightPanelWidth,
  },
  panelObjectProperties: {
    component: 'rightPanelObject',
    defaultFloatingOption: { position: { right: 10, top: 25 } },
    id: 'panelObjectProperties',
    maximumWidth,
    minimumWidth: rightPanelWidth,
  },
  panelPathEdit: {
    component: 'rightPanelPath',
    defaultFloatingOption: { position: { right: 15, top: 45 } },
    id: 'panelPathEdit',
    maximumWidth,
    minimumWidth: rightPanelWidth,
  },
};

// Note: don't change id groupTools and groupCanvas
export const defaultLayout: SerializedDockview = {
  activeGroup: 'groupControls',
  grid: {
    height: 678,
    orientation: Orientation.HORIZONTAL,
    root: {
      data: [
        {
          data: {
            activeView: 'panelTools',
            hideHeader: true,
            id: 'groupTools',
            locked: true,
            views: ['panelTools'],
          },
          size: 50,
          type: 'leaf',
        },
        {
          data: {
            activeView: 'panelCanvas',
            hideHeader: true,
            id: 'groupCanvas',
            locked: true,
            views: ['panelCanvas'],
          },
          size: 1150,
          type: 'leaf',
        },
        {
          data: {
            activeView: 'panelLayerControls',
            id: 'groupControls',
            views: ['panelLayerControls', 'panelObjectProperties', 'panelCanvases'],
          },
          size: 260,
          type: 'leaf',
        },
      ],
      size: 678,
      type: 'branch',
    },
    width: 1440,
  },
  panels: {
    panelCanvas: {
      contentComponent: 'svgEditor',
      id: 'panelCanvas',
      tabComponent: 'props.defaultTabComponent',
      title: 'panelCanvas',
    },
    panelCanvases: {
      contentComponent: 'rightPanelCanvases',
      id: 'panelCanvases',
      maximumWidth: 520,
      minimumWidth: 260,
      tabComponent: 'props.defaultTabComponent',
      title: 'Canvases',
    },
    panelLayerControls: {
      contentComponent: 'rightPanelLayer',
      id: 'panelLayerControls',
      maximumWidth: 520,
      minimumWidth: 260,
      tabComponent: 'props.defaultTabComponent',
      title: 'Layers',
    },
    panelObjectProperties: {
      contentComponent: 'rightPanelObject',
      id: 'panelObjectProperties',
      maximumWidth: 520,
      minimumWidth: 260,
      tabComponent: 'props.defaultTabComponent',
      title: 'Objects',
    },
    panelTools: {
      contentComponent: 'leftPanel',
      id: 'panelTools',
      maximumWidth: 50,
      minimumWidth: 50,
      tabComponent: 'props.defaultTabComponent',
      title: 'panelTools',
    },
  },
};

export const fixedPanelIds = ['panelTools', 'panelCanvas'];
export const fixedGroupIds = ['groupTools', 'groupCanvas'];

export const drawerContainerId = 'drawer-container';
