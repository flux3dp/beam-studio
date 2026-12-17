import { createElement } from 'react';

import MessageCaller, { MessageLevel } from '@core/app/actions/message-caller';
import layerManager from '@core/app/svgedit/layer/layerManager';
import i18n from '@core/helpers/i18n';

export const LAYER_UNAVAILABLE_MESSAGE_KEY = 'keyboard-shape-layer-unavailable';

/** Both keyboard and pointer insertion must target a layer the user can see and edit. */
export const ensureDrawingLayer = (): boolean => {
  const layer = layerManager.getCurrentLayer();
  const group = layer?.getGroup();

  if (layer && group && layer.isVisible() && group.getAttribute('data-lock') !== 'true') return true;

  MessageCaller.openMessage({
    content: createElement('span', { role: 'alert' }, i18n.lang.beambox.svg_editor.shape_layer_unavailable),
    key: LAYER_UNAVAILABLE_MESSAGE_KEY,
    level: MessageLevel.WARNING,
  });

  return false;
};
