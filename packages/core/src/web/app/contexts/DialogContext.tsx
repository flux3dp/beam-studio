import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import eventEmitterFactory from '@core/helpers/eventEmitterFactory';

import { getKeyboardOpener, returnFocus } from './utils/focusReturn';

interface IDialogComponent {
  component: React.JSX.Element;
  id: string;
}

export const DialogContext = React.createContext({
  dialogComponents: [] as IDialogComponent[],
});

export const eventEmitter = eventEmitterFactory.createEventEmitter();

interface DialogContextProviderProps {
  children: React.ReactNode;
}

export const DialogContextProvider = ({ children }: DialogContextProviderProps): React.JSX.Element => {
  const [dialogComponents, setDialogComponents] = useState<IDialogComponent[]>([]);

  const dialogComponentsRef = useRef(dialogComponents);

  dialogComponentsRef.current = dialogComponents;

  // Keyboard users get focus back on the control they opened a dialog from (see utils/focusReturn)
  const openersRef = useRef(new Map<string, HTMLElement>());

  const addDialogComponent = useCallback((id: string, dialogComponent: React.JSX.Element) => {
    const opener = getKeyboardOpener();

    if (opener) openersRef.current.set(id, opener);

    setDialogComponents((prev) => [...prev, { component: dialogComponent, id }]);
  }, []);

  useEffect(() => {
    const openers = openersRef.current;

    if (openers.size === 0) return;

    const openIds = new Set(dialogComponents.map(({ id }) => id));

    openers.forEach((opener, id) => {
      if (openIds.has(id)) return;

      openers.delete(id);
      returnFocus(opener);
    });
  }, [dialogComponents]);

  const isIdExist = useCallback((id: string, response: { isIdExist: boolean }) => {
    response.isIdExist = dialogComponentsRef.current.some((dialog) => dialog.id === id);
  }, []);

  const checkAnyDialog = useCallback((response: { result: boolean }) => {
    response.result = dialogComponentsRef.current.length > 0;
  }, []);

  const popDialogById = useCallback((id: string) => {
    setDialogComponents((prev) => prev.filter((dialog) => dialog.id !== id));
  }, []);

  const clearAllDialogComponents = useCallback(() => {
    openersRef.current.clear();
    setDialogComponents([]);
  }, []);

  useEffect(() => {
    eventEmitter.on('ADD_DIALOG_COMPONENT', addDialogComponent);
    eventEmitter.on('CLEAR_ALL_DIALOG_COMPONENTS', clearAllDialogComponents);
    eventEmitter.on('CHECK_ID_EXIST', isIdExist);
    eventEmitter.on('CHECK_ANY_DIALOG', checkAnyDialog);
    eventEmitter.on('POP_DIALOG_BY_ID', popDialogById);

    return () => {
      eventEmitter.off('ADD_DIALOG_COMPONENT', addDialogComponent);
      eventEmitter.off('CLEAR_ALL_DIALOG_COMPONENTS', clearAllDialogComponents);
      eventEmitter.off('CHECK_ID_EXIST', isIdExist);
      eventEmitter.off('CHECK_ANY_DIALOG', checkAnyDialog);
      eventEmitter.off('POP_DIALOG_BY_ID', popDialogById);
    };
  }, [addDialogComponent, checkAnyDialog, clearAllDialogComponents, isIdExist, popDialogById]);

  const value = useMemo(() => ({ dialogComponents }), [dialogComponents]);

  return <DialogContext value={value}>{children}</DialogContext>;
};
