import React, { createContext, useCallback, useEffect, useMemo, useRef, useState } from 'react';

import type { MessageInstance } from 'antd/es/message/interface';

import { MessageLevel } from '@core/app/actions/message-caller';
import AlertConstants from '@core/app/constants/alert-constants';
import { formatSupportMessage } from '@core/helpers/error/formatSupportMessage';
import { saveEvent } from '@core/helpers/error/recentErrors';
import { captureEvent } from '@core/helpers/error/supportEvent';
import eventEmitterFactory from '@core/helpers/eventEmitterFactory';
import i18n from '@core/helpers/i18n';
import type { AlertButton, IAlert } from '@core/interfaces/IAlert';
import type { IMessage } from '@core/interfaces/IMessage';
import { type IProgressDialog, ProgressTypes } from '@core/interfaces/IProgress';

import { getKeyboardOpener, returnFocus } from './utils/focusReturn';

interface IAlertProgressContext {
  alertProgressStack: Array<IAlert | IProgressDialog>;
  popById: (id: string) => void;
  /** Removes the item with this stack key (the last one, should two share it) */
  popByKey: (key: number) => void;
  popFromStack: () => void;
}

export const AlertProgressContext = createContext<IAlertProgressContext>({
  alertProgressStack: [],
  popById: () => {},
  popByKey: () => {},
  popFromStack: () => {},
});

const eventEmitter = eventEmitterFactory.createEventEmitter('alert-progress');

const generateRandomKey = () => Math.floor(10000000 * Math.random());

const buttonsGenerator = (args: IAlert): AlertButton[] => {
  let { buttons } = args;

  if (buttons) {
    return buttons;
  }

  const t = i18n.lang.alert;
  const { buttonType, id } = args;
  let { buttonLabels, callbacks, onCancel, onConfirm, onNo, onRetry, onYes, primaryButtonIndex } = args;
  // Esc has to press one of the visible buttons, or a flow awaiting the answer never settles. Only
  // the generated No / Cancel / lone OK qualify: a custom label can be an action ("Abort", "Install")
  // that must not run just because the alert was dismissed.
  let dismissIndex = -1;

  switch (buttonType) {
    case AlertConstants.YES_NO:
      onYes = onYes || (() => {});
      onNo = onNo || (() => {});
      buttonLabels = [t.yes, t.no];
      callbacks = [onYes, onNo];
      primaryButtonIndex = primaryButtonIndex || 0;
      dismissIndex = 1;
      break;
    case AlertConstants.CONFIRM_CANCEL:
      onConfirm = onConfirm || (() => {});
      onCancel = onCancel || (() => {});
      buttonLabels = [t.confirm, t.cancel];
      primaryButtonIndex = primaryButtonIndex || 0;
      callbacks = [onConfirm, onCancel];
      dismissIndex = 1;
      break;
    case AlertConstants.RETRY_CANCEL:
      onRetry = onRetry || (() => {});
      onCancel = onCancel || (() => {});
      buttonLabels = [t.retry, t.cancel];
      primaryButtonIndex = primaryButtonIndex || 0;
      callbacks = [onRetry, onCancel];
      dismissIndex = 1;
      break;
    case AlertConstants.CUSTOM_CANCEL:
      onCancel = onCancel || (() => {});
      primaryButtonIndex = primaryButtonIndex || 0;
      buttonLabels = [...(buttonLabels ?? []), t.cancel];
      callbacks = [callbacks as () => void, onCancel];
      dismissIndex = buttonLabels.length - 1;
      break;
    default:
      if (!buttonLabels) {
        buttonLabels = [t.ok];
        callbacks = callbacks || (() => {});
        dismissIndex = 0;
      }

      break;
  }
  buttons = buttonLabels.map((label, i) => {
    const b: AlertButton = {
      className:
        buttonLabels.length === 1 || i === primaryButtonIndex || primaryButtonIndex === undefined
          ? 'btn-default primary'
          : 'btn-default',
      label,
      onClick: () => {},
    };

    if (i === dismissIndex) {
      b.isDismiss = true;
    }

    if (callbacks && typeof callbacks === 'function') {
      b.onClick = () => {
        (callbacks as (id: string | undefined) => void)(id);
      };
    } else if (callbacks && callbacks.length > i) {
      b.onClick = () => {
        callbacks[i](id);
      };
    }

    return b;
  });

  return buttons;
};

interface AlertProgressContextProviderProps {
  children: React.ReactNode;
  messageApi: MessageInstance;
}

export const AlertProgressContextProvider = ({
  children,
  messageApi,
}: AlertProgressContextProviderProps): React.JSX.Element => {
  const [alertProgressStack, setAlertProgressStack] = useState<Array<IAlert | IProgressDialog>>([]);

  const stackRef = useRef(alertProgressStack);

  stackRef.current = alertProgressStack;

  const pendingCallbacks = useRef<Array<() => void>>([]);

  useEffect(() => {
    // React may commit several opens at once. Callbacks can enqueue another dialog.
    const callbacks = pendingCallbacks.current;

    pendingCallbacks.current = [];
    callbacks.forEach((callback) => callback());
  }, [alertProgressStack]);

  // Keyboard users get focus back on the control they opened an alert or progress from, when it
  // closes or is hidden (see utils/focusReturn), keyed by stack key
  const openersRef = useRef(new Map<number, HTMLElement>());

  useEffect(() => {
    const openers = openersRef.current;

    if (openers.size === 0) return;

    const shownKeys = new Set(
      alertProgressStack.filter((item) => !(item.isProgress && item.hidden)).map(({ key }) => key),
    );

    openers.forEach((opener, key) => {
      if (shownKeys.has(key)) return;

      openers.delete(key);
      returnFocus(opener);
    });
  }, [alertProgressStack]);

  const pushToStack = useCallback((item: IAlert | IProgressDialog, callback = () => {}) => {
    if (item.id) {
      console.log('alert/progress pushed', item.id);
    }

    const key = generateRandomKey();
    const opener = getKeyboardOpener();

    if (opener) openersRef.current.set(key, opener);

    pendingCallbacks.current.push(callback);
    setAlertProgressStack((prev) => [...prev, { ...item, key }]);
  }, []);

  const popFromStack = useCallback(() => {
    setAlertProgressStack((prev) => {
      const newStack = [...prev];

      newStack.pop();

      return newStack;
    });
  }, []);

  const popById = useCallback((id: string) => {
    setAlertProgressStack((prev) => prev.filter((item) => item.id !== id));
  }, []);

  const popByKey = useCallback((key: number) => {
    setAlertProgressStack((prev) => {
      const index = prev.findLastIndex((item) => item.key === key);

      return index < 0 ? prev : prev.toSpliced(index, 1);
    });
  }, []);

  // A hidden progress (IProgressDialog.hidden) is still in the stack, so the three checks below
  // keep counting it until the operation ends
  const checkIdExist = useCallback((id: string, response: { idExist: boolean }) => {
    const res = stackRef.current.filter((item) => item.id === id && !('isProgress' in item));

    response.idExist = res.length > 0;
  }, []);

  const checkAnyAlertProgress = useCallback((response: { result: boolean }) => {
    response.result = stackRef.current.length > 0;
  }, []);

  const checkProgressExist = useCallback((id: string, response: { result: boolean }) => {
    const res = stackRef.current.filter((item) => item.id === id && item.isProgress);

    response.result = res.length > 0;
  }, []);

  const openProgress = useCallback(
    (args: IProgressDialog, callback = () => {}) => {
      const { caption, id, message, type } = args;

      pushToStack({ ...args, caption: caption || '', id, isProgress: true, message: message || '', type }, callback);
    },
    [pushToStack],
  );

  const closeMessage = useCallback(
    (id: string) => {
      messageApi.destroy(id);
    },
    [messageApi],
  );

  const openMessage = useCallback(
    (args: IMessage) => {
      const { level } = args;

      if (level === MessageLevel.WARNING || level === MessageLevel.ERROR) {
        const event = captureEvent({ message: args.content }, i18n.lang);

        if (event) saveEvent(event);
      }

      switch (level) {
        case MessageLevel.SUCCESS:
          messageApi.success(args);
          break;
        case MessageLevel.LOADING:
          messageApi.loading(args);
          break;
        case MessageLevel.WARNING:
          messageApi.warning({ ...args, content: formatSupportMessage(args.content) });
          break;
        case MessageLevel.ERROR:
          messageApi.error({ ...args, content: formatSupportMessage(args.content) });
          break;
        case MessageLevel.INFO:
          messageApi.info(args);
          break;
        default:
          break;
      }
    },
    [messageApi],
  );

  const popLastProgress = useCallback(() => {
    setAlertProgressStack((prev) => {
      let i;

      for (i = prev.length - 1; i >= 0; i -= 1) {
        if ('isProgress' in prev[i]) {
          break;
        }
      }

      if (i >= 0) {
        const newStack = [...prev];

        newStack.splice(i, 1);

        return newStack;
      }

      return prev;
    });
  }, []);

  const updateProgress = useCallback((id: string, args: IProgressDialog) => {
    setAlertProgressStack((prev) => {
      const newStack = [...prev];
      const targetObjects = newStack.filter(({ id: itemId, isProgress }) => isProgress && itemId === id);

      if (targetObjects.length === 0) {
        return prev;
      }

      const targetObject = targetObjects[targetObjects.length - 1];

      if (targetObject.type === ProgressTypes.NONSTOP && !args.caption && args.message) {
        args.caption = args.message;
      }

      Object.assign(targetObject, args);

      return newStack;
    });
  }, []);

  const popUp = useCallback(
    (args: IAlert, callback = () => {}) => {
      const { message, type } = args;
      let { caption } = args;
      const t = i18n.lang.alert;

      switch (type) {
        case AlertConstants.SHOW_POPUP_INFO:
          caption = caption || t.info;
          break;
        case AlertConstants.SHOW_POPUP_WARNING:
          caption = caption || t.warning;
          break;
        case AlertConstants.SHOW_POPUP_ERROR:
          caption = caption || t.error;
          break;
        case AlertConstants.SHOW_POPUP_INSTRUCTION:
          caption = caption || t.instruction;
          break;
        default:
          break;
      }

      const buttons = buttonsGenerator(args);

      pushToStack({ ...args, buttons, caption, message }, callback);
    },
    [pushToStack],
  );

  useEffect(() => {
    eventEmitter.on('OPEN_PROGRESS', openProgress);
    eventEmitter.on('OPEN_MESSAGE', openMessage);
    eventEmitter.on('CLOSE_MESSAGE', closeMessage);
    eventEmitter.on('POP_LAST_PROGRESS', popLastProgress);
    eventEmitter.on('UPDATE_PROGRESS', updateProgress);
    eventEmitter.on('POP_BY_ID', popById);
    eventEmitter.on('POP_UP', popUp);
    eventEmitter.on('CHECK_ID_EXIST', checkIdExist);
    eventEmitter.on('CHECK_PROGRESS_EXIST', checkProgressExist);
    eventEmitter.on('CHECK_ANY_ALERT_PROGRESS', checkAnyAlertProgress);

    return () => {
      eventEmitter.removeListener('OPEN_PROGRESS', openProgress);
      eventEmitter.removeListener('OPEN_MESSAGE', openMessage);
      eventEmitter.removeListener('CLOSE_MESSAGE', closeMessage);
      eventEmitter.removeListener('POP_LAST_PROGRESS', popLastProgress);
      eventEmitter.removeListener('UPDATE_PROGRESS', updateProgress);
      eventEmitter.removeListener('POP_BY_ID', popById);
      eventEmitter.removeListener('POP_UP', popUp);
      eventEmitter.removeListener('CHECK_ID_EXIST', checkIdExist);
      eventEmitter.removeListener('CHECK_PROGRESS_EXIST', checkProgressExist);
      eventEmitter.removeListener('CHECK_ANY_ALERT_PROGRESS', checkAnyAlertProgress);
    };
  }, [
    openProgress,
    openMessage,
    closeMessage,
    popLastProgress,
    updateProgress,
    popById,
    popUp,
    checkIdExist,
    checkProgressExist,
    checkAnyAlertProgress,
  ]);

  const value = useMemo(
    () => ({ alertProgressStack, popById, popByKey, popFromStack }),
    [alertProgressStack, popById, popByKey, popFromStack],
  );

  return <AlertProgressContext value={value}>{children}</AlertProgressContext>;
};
