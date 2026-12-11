/**
 * After a generator import that creates cut layers, tells the user that those layers use default
 * settings and offers to open the Layers panel on the first one. Showing the notice changes nothing in
 * the document, the selection or the undo history.
 */
import React from 'react';

import { Button, Flex, notification } from 'antd';

import RightPanelController from '@core/app/components/beambox/RightPanel/contexts/RightPanelController';
import { PanelType } from '@core/app/constants/right-panel-types';
import { useLayerStore } from '@core/app/stores/layer/layerStore';
import { isMobile } from '@core/app/stores/screenStore';
import { showCanvasLater } from '@core/app/svgedit/canvases/showCanvasLater';
import layerManager from '@core/app/svgedit/layer/layerManager';
import { toDisplayLayerName } from '@core/app/svgedit/layer/layerNames';
import selectionManager from '@core/app/svgedit/selection';
import { showPanel } from '@core/app/widgets/dockable/utils';
import i18n from '@core/helpers/i18n';

import styles from './cutSettingsNotice.module.scss';

export interface CutLayer {
  element: SVGGElement;
  /** the name the layer was created with; still shown after a rename */
  name: string;
}

export const CUT_SETTINGS_NOTICE_KEY = 'generator-cut-settings';

let unsubscribe: (() => void) | null = null;

const stopWatching = (): void => {
  unsubscribe?.();
  unsubscribe = null;
};

export const closeCutSettingsNotice = (): void => {
  stopWatching();
  notification.destroy(CUT_SETTINGS_NOTICE_KEY);
};

/** Moves focus back to the editor when it was inside the notice, so closing it by keyboard does not strand it */
const releaseFocus = (): void => {
  const active = document.activeElement as HTMLElement | null;

  if (active?.closest('.ant-notification')) active.blur();
};

const reviewSettings = async (layers: CutLayer[]): Promise<void> => {
  const target = layers.find(({ element }) => element.isConnected);

  releaseFocus();
  closeCutSettingsNotice();

  if (!target) return;

  // the layers are on the canvas the import was made on: show it first, as Undo would (not while an
  // output holds the canvas, such as Path Preview)
  if (!(await showCanvasLater(layerManager.getLayerCanvasId(target.element)))) return;

  // the current name: the layer may have been renamed since the import
  const name = target.element.querySelector('title')?.textContent ?? target.name;

  if (isMobile()) {
    RightPanelController.setDisplayLayer(true);
  } else {
    // the same way the L shortcut opens the Layers panel
    RightPanelController.setPanelType(PanelType.Layer);
    showPanel('panelLayerControls');
  }

  // the same way clicking a layer in the panel selects it
  selectionManager.clearSelection();
  layerManager.setSelectedLayers([name]);

  requestAnimationFrame(() => {
    const row = document.querySelector<HTMLElement>(`[data-layer="${CSS.escape(name)}"]`);

    row?.scrollIntoView({ block: 'nearest' });

    if (row && row.tabIndex >= 0) row.focus();
  });
};

/**
 * Shows the notice for the cut layers of one import, replacing any earlier one. It closes on Review
 * settings, Close, or once none of its layers is in the document any more (Undo, a new document).
 */
export const showCutSettingsNotice = (layers: CutLayer[]): void => {
  if (layers.length === 0) return;

  stopWatching();

  const { alert: tAlert, generators: t } = i18n.lang;
  const mobile = isMobile();

  notification.info({
    btn: (
      <Flex gap={8}>
        <Button onClick={() => reviewSettings(layers)}>{t.review_settings}</Button>
        <Button
          onClick={() => {
            releaseFocus();
            closeCutSettingsNotice();
          }}
          type="text"
        >
          {tAlert.close}
        </Button>
      </Flex>
    ),
    description: (
      <>
        <div>{t.cut_settings_body}</div>
        <ul className={styles.layers}>
          {layers.map(({ name }) => (
            <li key={name}>{toDisplayLayerName(name)}</li>
          ))}
        </ul>
      </>
    ),
    duration: 0,
    key: CUT_SETTINGS_NOTICE_KEY,
    message: t.cut_settings_title,
    onClose: stopWatching,
    placement: mobile ? 'top' : 'topRight',
    role: 'status',
    style: mobile ? { width: 'calc(100vw - 32px)' } : undefined,
  });

  unsubscribe = useLayerStore.subscribe(() => {
    if (layers.every(({ element }) => !element.isConnected)) closeCutSettingsNotice();
  });
};

/** The cut layers to list, from the layer names an import created; layers that are not found are left out */
export const getCutLayers = (names: string[]): CutLayer[] =>
  names
    .map((name) => ({ element: layerManager.getLayerByName(name)?.getGroup() as SVGGElement | undefined, name }))
    .filter((layer): layer is CutLayer => Boolean(layer.element));

export default showCutSettingsNotice;
