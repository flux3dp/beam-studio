import type { ReactNode } from 'react';
import React, { memo, use, useEffect, useRef, useState } from 'react';

import classNames from 'classnames';
import { match, P } from 'ts-pattern';

import { CanvasMode } from '@core/app/constants/canvasMode';
import { PanelType } from '@core/app/constants/right-panel-types';
import { CanvasContext } from '@core/app/contexts/CanvasContext';
import { useCanvasStore } from '@core/app/stores/canvas/canvasStore';
import type { TDynamicPanelKey } from '@core/app/stores/dockableStore';
import { useDockableStore } from '@core/app/stores/dockableStore';
import { useGlobalPreferenceStore } from '@core/app/stores/globalPreferenceStore';
import { useIsMobile } from '@core/app/stores/screenStore';
import { useSelectedElementStore } from '@core/app/stores/selectedElementStore';
import { focusPanel, removePanel, setPanelTransient, showPanel } from '@core/app/widgets/dockable/utils';
import eventEmitterFactory from '@core/helpers/eventEmitterFactory';
import { getOS } from '@core/helpers/getOS';

import CanvasWarpEditor from './DimensionPanel/ShapeTransform/CanvasWarpEditor';
import LayerPanel from './LayerPanel';
import ObjectPanel from './ObjectPanel';
import ObjectPanelItem from './ObjectPanelItem';
import PathEditPanel from './PathEditPanel';
import styles from './RightPanel.module.scss';

const rightPanelEventEmitter = eventEmitterFactory.createEventEmitter('right-panel');

// TODO: Move panelType handler to another file
const RightPanel = (): ReactNode => {
  const mode = useCanvasStore((state) => state.mode);
  const { isPathEditing } = use(CanvasContext);
  const selectedElement = useSelectedElementStore((state) => state.selectedElement);
  const isMobile = useIsMobile();
  const [panelType, setPanelType] = useState(isMobile ? PanelType.None : PanelType.Layer);
  const isTabAutoSwitch = useGlobalPreferenceStore((state) => state['auto-switch-tab']);
  // Whether the path edit panel on screen was opened by entering node editing. Only that one is
  // closed again when the edit ends: a panel the user opened from the View menu is theirs to close.
  const isPathEditPanelOpenedByEdit = useRef(false);

  useEffect(() => {
    rightPanelEventEmitter.on('SET_PANEL_TYPE', setPanelType);

    return () => {
      rightPanelEventEmitter.off('SET_PANEL_TYPE', setPanelType);
    };
  }, []);

  useEffect(() => {
    const handler = (isDisplayLayer: boolean) => {
      if (!isMobile) return;

      setPanelType((prevType) => {
        if (isDisplayLayer) {
          return prevType !== PanelType.Layer ? PanelType.Layer : prevType;
        }

        return prevType === PanelType.Layer ? PanelType.None : prevType;
      });
    };

    rightPanelEventEmitter.on('DISPLAY_LAYER', handler);

    return () => {
      rightPanelEventEmitter.off('DISPLAY_LAYER', handler);
    };
  }, [isMobile]);

  useEffect(() => {
    const hasElement = Boolean(selectedElement);

    if (!isPathEditing) {
      if (isMobile) {
        setPanelType((prevType) =>
          match({ hasElement, prevType })
            .with({ prevType: PanelType.Layer }, () => prevType)
            .with({ hasElement: false, prevType: P.not(PanelType.None) }, () => PanelType.None)
            .with({ hasElement: true, prevType: P.not(PanelType.Object) }, () => PanelType.Object)
            .otherwise(() => prevType),
        );
      } else {
        setPanelType((prevType) => {
          if ([PanelType.None, PanelType.PathEdit].includes(prevType)) {
            return PanelType.Layer;
          }

          if (isTabAutoSwitch) {
            return hasElement ? PanelType.Object : PanelType.Layer;
          }

          return prevType;
        });
      }
    } else {
      setPanelType(PanelType.PathEdit);
    }
  }, [isPathEditing, selectedElement, isMobile, isTabAutoSwitch]);

  useEffect(() => {
    const panelIdMap: Partial<Record<PanelType, TDynamicPanelKey>> = {
      [PanelType.Layer]: 'panelLayerControls',
      [PanelType.Object]: 'panelObjectProperties',
      [PanelType.PathEdit]: 'panelPathEdit',
    };
    const panelId = panelIdMap[panelType] ?? null;

    if (panelId) {
      if (panelId === 'panelPathEdit') {
        if (!useDockableStore.getState().panelPathEdit) {
          isPathEditPanelOpenedByEdit.current = true;
          // not saved in the layout while open, so a reload mid-edit does not bring it back
          setPanelTransient('panelPathEdit', true);
        }

        showPanel(panelId);
      } else {
        focusPanel(panelId);
      }
    }
  }, [panelType]);

  // Tied to the edit itself rather than to panelType, which the L / O shortcuts change mid-edit
  useEffect(() => {
    if (isPathEditing || !isPathEditPanelOpenedByEdit.current) return;

    isPathEditPanelOpenedByEdit.current = false;
    // cleared first, so the layout change the removal fires is saved
    setPanelTransient('panelPathEdit', false);
    removePanel('panelPathEdit');
  }, [isPathEditing]);

  if (mode === CanvasMode.PathPreview) return null;

  // Note: keep RightPanel for non-mobile to handle panel type changes without displaying it
  if (!isMobile) return <CanvasWarpEditor />;

  const osName = getOS();
  const sideClass = classNames(styles.sidepanels, {
    [styles.objectBar]: panelType === PanelType.Object,
    [styles.wide]: osName !== 'MacOS',
  });

  return (
    <div style={{ flex: 'none' }}>
      <div className={sideClass}>
        <CanvasWarpEditor />
        <ObjectPanelItem.Mask />
        {panelType === PanelType.PathEdit && <PathEditPanel />}
        <ObjectPanel hide={panelType !== PanelType.Object} />
        <LayerPanel hide={panelType !== PanelType.Layer} />
      </div>
    </div>
  );
};

export default memo(RightPanel);
