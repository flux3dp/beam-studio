import MessageCaller from '@core/app/actions/message-caller';
import { CanvasElements } from '@core/app/constants/canvasElements';
import { getCanvasLayerSelector } from '@core/app/svgedit/canvases/scope';
import selectionManager from '@core/app/svgedit/selection';
import i18n from '@core/helpers/i18n';
import { MessageLevel } from '@core/interfaces/IMessage';

/** Drawable elements on shown, running layers of the active canvas */
const getSelector = (): string =>
  CanvasElements.visibleElems
    .map((tag) => `g.layer${getCanvasLayerSelector()}:not([display="none"]):not([data-repeat="0"]) ${tag}`)
    .join(', ');

/**
 * Whether the canvas has nothing visible to process; shows the add-content message when empty.
 * Clears the selection first unless `clearSelection` is false.
 */
export const isCanvasEmpty = ({ clearSelection = true }: { clearSelection?: boolean } = {}): boolean => {
  if (clearSelection) selectionManager.clearSelection();

  const isEmpty = !document.querySelector(getSelector());

  if (isEmpty) {
    MessageCaller.openMessage({
      content: i18n.lang.topbar.alerts.add_content_first,
      duration: 3,
      level: MessageLevel.INFO,
    });
  }

  return isEmpty;
};
