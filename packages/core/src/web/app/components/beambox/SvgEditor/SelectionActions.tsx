import React, { useSyncExternalStore } from 'react';

import Icon, { EditOutlined } from '@ant-design/icons';
import { match } from 'ts-pattern';

import RightPanelController from '@core/app/components/beambox/RightPanel/contexts/RightPanelController';
import { PanelType } from '@core/app/constants/right-panel-types';
import TabBarIcons from '@core/app/icons/tab-bar/TabBarIcons';
import { useCameraPreviewStore } from '@core/app/stores/cameraPreview';
import { useCanvasStore } from '@core/app/stores/canvas/canvasStore';
import { useSelectedElementStore } from '@core/app/stores/selectedElementStore';
import { getPanelVisibility, onDockLayoutChange, showPanel } from '@core/app/widgets/dockable/utils';
import useI18n from '@core/helpers/useI18n';

import styles from './SelectionActions.module.scss';

const subscribe = (update: () => void) => {
  const subscription = onDockLayoutChange(update);

  return () => subscription?.dispose();
};

const getActions = () => {
  const objects = getPanelVisibility('panelObjectProperties');

  if (!objects) return null;

  // Layers is a way back to a missing tab. A present, inactive Layers tab is already accessible.
  const layersMissing = getPanelVisibility('panelLayerControls') === 'missing';

  if (objects === 'visible') return layersMissing ? 'layers' : null;

  return layersMissing ? 'both' : 'edit';
};

const openPanel = (type: PanelType.Layer | PanelType.Object, event: React.MouseEvent<HTMLButtonElement>) => {
  RightPanelController.setPanelType(type);
  showPanel(type === PanelType.Layer ? 'panelLayerControls' : 'panelObjectProperties');

  // When the activated button disappears, keep keyboard users on the editing surface.
  if (event.detail === 0) document.getElementById('workarea')?.focus({ preventScroll: true });
};

const PanelButtons = (): null | React.JSX.Element => {
  const actions = useSyncExternalStore(subscribe, getActions);
  const category = useSelectedElementStore((state) => state.nodeCategory);
  const { support, topbar } = useI18n();

  if (!actions) return null;

  const t = support.panels;
  const label = match(category)
    .with('text', 'text_path', () => t.edit_text)
    .with('image', () => t.edit_image)
    .with('shape', 'path', () => t.edit_shape)
    .otherwise(() => t.edit_object);

  return (
    <div className={styles.pill} data-selection-actions>
      {actions !== 'layers' && (
        <button
          aria-keyshortcuts="O"
          onClick={(event) => openPanel(PanelType.Object, event)}
          title={`${topbar.menu.tab_objects} (O)`}
          type="button"
        >
          <EditOutlined aria-hidden />
          <span>{label}</span>
          <kbd aria-hidden>O</kbd>
        </button>
      )}
      {actions !== 'edit' && (
        <button
          aria-keyshortcuts="L"
          onClick={(event) => openPanel(PanelType.Layer, event)}
          title={`${topbar.menu.tab_layers} (L)`}
          type="button"
        >
          <Icon aria-hidden component={TabBarIcons.Layers} />
          <span>{topbar.menu.tab_layers}</span>
          <kbd aria-hidden>L</kbd>
        </button>
      )}
    </div>
  );
};

const SelectionActions = (): null | React.JSX.Element => {
  const selected = useSelectedElementStore((state) => Boolean(state.selectedElement));
  const selecting = useCanvasStore((state) => state.mouseMode === 'select');
  const previewing = useCameraPreviewStore((state) => state.isPreviewMode || state.isStarting);

  return selected && selecting && !previewing ? <PanelButtons /> : null;
};

export default SelectionActions;
