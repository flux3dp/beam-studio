import React from 'react';

import { Button } from 'antd';
import { sprintf } from 'sprintf-js';

import presprayArea from '@core/app/actions/canvas/prespray-area';
import MessageCaller, { MessageLevel } from '@core/app/actions/message-caller';
import { useHistoryStore } from '@core/app/svgedit/history/historyStore';
import undoManager from '@core/app/svgedit/history/undoManager';
import historyUtils from '@core/app/svgedit/history/utils';
import layerManager from '@core/app/svgedit/layer/layerManager';
import { toDisplayLayerName } from '@core/app/svgedit/layer/layerNames';
import i18n from '@core/helpers/i18n';
import type { ICommand } from '@core/interfaces/IHistory';

import { deleteLayers } from './deleteLayer';

export const DELETE_LAYER_MESSAGE_KEY = 'delete-layer-feedback';
export const DELETE_LAYER_MESSAGE_DURATION = 8000;

const UNDO_BUTTON_ID = 'delete-layer-feedback-undo';

let timer: null | ReturnType<typeof setTimeout> = null;
let unsubscribe: (() => void) | null = null;

/** Where focus goes when the message disappears while its Undo button is focused. */
const moveFocusToFallback = () => {
  const currentLayerName = layerManager.getCurrentLayerName();
  const menuButton = currentLayerName
    ? document.querySelector<HTMLElement>(
        `#layerlist .layer-item[data-layer="${CSS.escape(currentLayerName)}"] button[aria-haspopup="menu"]`,
      )
    : null;
  const newLayerButton = document.querySelector<HTMLElement>(
    `button[aria-label="${CSS.escape(i18n.lang.beambox.right_panel.layer_panel.layers.new)}"]`,
  );

  (menuButton ?? newLayerButton)?.focus();
};

const closeFeedback = (): void => {
  if (timer) clearTimeout(timer);

  timer = null;
  unsubscribe?.();
  unsubscribe = null;

  const hadFocus = document.activeElement?.id === UNDO_BUTTON_ID;

  MessageCaller.closeMessage(DELETE_LAYER_MESSAGE_KEY);

  if (hadFocus) moveFocusToFallback();
};

const undoDeletion = (cmd: ICommand): void => {
  // Only undo when the deletion is still the latest step, so this never reverts an unrelated edit
  const isLatest = undoManager.getNextUndoCommand() === cmd;

  closeFeedback();

  if (isLatest) historyUtils.undo({ checkFocus: false, checkShortCutsScope: false });
};

/**
 * Deletes layers from a user command (layer menu, mobile bottom bar, swipe) and shows a message with an
 * Undo button for a fixed 8 seconds. The message goes away early on any other history change.
 * Internal removals (merge etc.) call deleteLayers directly and stay silent.
 */
export const deleteLayersWithFeedback = async (layerNames: string[]): Promise<void> => {
  const { cmd, deletedNames } = await deleteLayers(layerNames);

  presprayArea.togglePresprayArea();

  if (!cmd || deletedNames.length === 0) return;

  // A newer deletion replaces the previous message (same key) and restarts the full 8 seconds
  if (timer) clearTimeout(timer);

  unsubscribe?.();

  const t = i18n.lang;
  const text =
    deletedNames.length === 1
      ? sprintf(t.beambox.right_panel.layer_panel.notification.deleted_layer, toDisplayLayerName(deletedNames[0]))
      : sprintf(t.beambox.right_panel.layer_panel.notification.deleted_layers, deletedNames.length);

  MessageCaller.openMessage({
    content: (
      <span>
        {text}
        <Button
          id={UNDO_BUTTON_ID}
          onClick={() => undoDeletion(cmd)}
          size="small"
          style={{ marginLeft: 8 }}
          type="link"
        >
          {t.global.editing.undo}
        </Button>
      </span>
    ),
    duration: 0,
    key: DELETE_LAYER_MESSAGE_KEY,
    level: MessageLevel.INFO,
  });

  timer = setTimeout(closeFeedback, DELETE_LAYER_MESSAGE_DURATION);
  unsubscribe = useHistoryStore.subscribe((state, prevState) => {
    if (state.version !== prevState.version) closeFeedback();
  });
};

export default deleteLayersWithFeedback;
