import MessageCaller, { MessageLevel } from '@core/app/actions/message-caller';
import { CanvasMode } from '@core/app/constants/canvasMode';
import { useCanvasStore } from '@core/app/stores/canvas/canvasStore';
import { isCanvasSwitchLocked } from '@core/app/svgedit/canvases/canvasLock';
import eventEmitterFactory from '@core/helpers/eventEmitterFactory';
import i18n from '@core/helpers/i18n';

// Native preparation temporarily edits the document. A transfer owns both the document and connection.
export const isPreviewMachineBusy = () =>
  useCanvasStore.getState().mode === CanvasMode.PathPreview && isCanvasSwitchLocked();

export const warnIfPreviewBusy = (): boolean => {
  if (!isPreviewMachineBusy()) return false;

  MessageCaller.openMessage({
    content: i18n.lang.add_machine.busy,
    duration: 3,
    key: 'preview-machine-busy',
    level: MessageLevel.INFO,
  });

  return true;
};

// Discovery and an in-flight connection aren't confirmed switches. Only refresh an open preview
// after the new machine is ready, including its machine-specific settings.
export const notifyPreviewMachineChange = () => {
  if (useCanvasStore.getState().mode === CanvasMode.PathPreview) {
    eventEmitterFactory.createEventEmitter('canvas').emit('preview-machine-changed');
  }
};
