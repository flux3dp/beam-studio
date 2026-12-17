import { createElement } from 'react';

import alertCaller from '@core/app/actions/alert-caller';
import { addDialogComponent, isIdExist, popDialogById } from '@core/app/actions/dialog-controller';
import MessageCaller, { MessageLevel } from '@core/app/actions/message-caller';
import alertConstants from '@core/app/constants/alert-constants';
import { useCanvasesStore } from '@core/app/stores/canvases/canvasesStore';
import { useHistoryStore } from '@core/app/svgedit/history/historyStore';
import undoManager from '@core/app/svgedit/history/undoManager';
import layerManager from '@core/app/svgedit/layer/layerManager';
import i18n from '@core/helpers/i18n';

import { canPasteWithLayers } from './canPasteWithLayers';
import { captureRead } from './helpers/destination';
import { commitPaste } from './layers/commit';
import PasteLayersDialog, { PasteResult } from './layers/PasteLayersDialog';
import { planPaste } from './layers/plan';
import { clipboardCore } from './singleton';
import { useClipboardStore } from './useClipboardStore';

const dialogId = 'paste-with-layers';
const warn = (message: string) => alertCaller.popUp({ message, type: alertConstants.SHOW_POPUP_WARNING });

let opening = false;

export const pasteWithLayers = async (): Promise<void> => {
  if (opening || isIdExist(dialogId)) return;

  const { layerCopy } = useClipboardStore.getState();
  const t = i18n.lang.paste_layers;

  if (!layerCopy || !canPasteWithLayers()) return warn(t.hint);

  const revision = undoManager.getRevision();
  const canvases = useCanvasesStore.getState();
  const isCurrent = captureRead();
  const targetNames = layerManager.getCanvasDisplayNames();
  const stillValid = async () => {
    const raw = await clipboardCore.getRawData();
    const names = layerManager.getCanvasDisplayNames();

    if (raw?.id !== layerCopy.signature) {
      if (layerCopy === useClipboardStore.getState().layerCopy) useClipboardStore.setState({ layerCopy: undefined });

      return false;
    }

    return (
      layerCopy === useClipboardStore.getState().layerCopy &&
      canvases === useCanvasesStore.getState() &&
      revision === undoManager.getRevision() &&
      names.length === targetNames.length &&
      names.every((name, i) => name === targetNames[i]) &&
      isCurrent() &&
      canPasteWithLayers()
    );
  };

  opening = true;

  try {
    if (!(await stillValid())) return warn(t.changed);

    const plan = planPaste(layerCopy);

    if (typeof plan === 'string') return warn(plan);

    const onClose = () => popDialogById(dialogId);
    const onConfirm = async () => {
      const valid = await stillValid();

      if (!isIdExist(dialogId)) return;

      onClose();

      if (!valid) return warn(t.changed);

      const checked = planPaste(layerCopy);

      if (typeof checked === 'string') return warn(checked);

      if (!plan.overlap && checked.overlap) return warn(t.changed);

      if (checked.layers.some(({ target }, index) => target !== plan.layers[index].target)) return warn(t.changed);

      const result = commitPaste(checked);

      if (typeof result === 'string') return warn(t[result]);

      void MessageCaller.openMessage({
        content: createElement(PasteResult, {
          command: result,
          plan: checked,
          version: useHistoryStore.getState().version,
        }),
        duration: 5,
        key: 'paste-layers-result',
        level: MessageLevel.SUCCESS,
      });
    };

    addDialogComponent(dialogId, createElement(PasteLayersDialog, { onClose, onConfirm, plan }));
  } finally {
    opening = false;
  }
};
