import type { ComponentType } from 'react';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import { MemoryRouter } from 'react-router';

import { hashMap } from '@core/helpers/hashHelper';
import useNewShortcutsScope from '@core/helpers/hooks/useNewShortcutsScope';

import ConnectEthernet from '../ConnectEthernet';
import ConnectMachineIp from '../ConnectMachineIp';
import ConnectUsb from '../ConnectUsb';
import ConnectWiFi from '../ConnectWiFi';
import ConnectWired from '../ConnectWired';
import type { EditorSetupFlow } from '../flow/SetupFlowContext';
import { SetupFlowContext } from '../flow/SetupFlowContext';
import SelectConnectionType from '../SelectConnectionType';
import SelectMachineModel from '../SelectMachineModel';
import { useInitializeMachineStore } from '../store';

import styles from './EditorMachineSetup.module.scss';
import { openRoutedSetup } from './openMachineSetup';
import ReviewMachine from './ReviewMachine';
import type { SetupStepEntry } from './stepStack';
import { moveToStep, parseSetupHash, REVIEW_PATH } from './stepStack';

/** Marks the dialog, so that asking for it again can find the step on screen */
export const EDITOR_MACHINE_SETUP_ATTR = 'data-editor-machine-setup';

/** Marks the history entry the dialog adds, so the browser's Back stays inside it */
const HISTORY_KEY = 'editorMachineSetup';

/** The setup pages the dialog shows, by their route. Promark's own pages are not among them yet. */
const STEP_PAGES: Record<string, ComponentType> = {
  '/initialize/connect/connect-ethernet': ConnectEthernet,
  '/initialize/connect/connect-machine-ip': ConnectMachineIp,
  '/initialize/connect/connect-usb': ConnectUsb,
  '/initialize/connect/connect-wi-fi': ConnectWiFi,
  '/initialize/connect/connect-wired': ConnectWired,
  '/initialize/connect/select-connection-type': SelectConnectionType,
  '/initialize/connect/select-machine-model': SelectMachineModel,
};

const isOwnHistoryEntry = (): boolean =>
  Boolean((window.history.state as null | Record<string, unknown>)?.[HISTORY_KEY]);

const pushOwnHistoryEntry = (): void =>
  window.history.pushState({ ...(window.history.state as null | object), [HISTORY_KEY]: true }, '');

interface EditorMachineSetupProps {
  onClose: () => void;
}

/**
 * Machines → Add Machine… over the editor: the setup pages as the steps of one dialog, ending with the
 * explicit choice to use the machine. The drawing beneath stays mounted and untouched; leaving at any
 * step leaves the tab's machine as it was.
 */
const EditorMachineSetup = ({ onClose }: EditorMachineSetupProps): React.JSX.Element => {
  const [stack, setStack] = useState<SetupStepEntry[]>(() => [{ ...parseSetupHash(hashMap.machineSetup), key: 0 }]);
  const stackRef = useRef(stack);
  const nextKey = useRef(1);
  const typedIp = useRef('');
  // switching to the machine is under way: it finishes or fails before the dialog can go
  const isCommitting = useRef(false);
  const onCloseRef = useRef(onClose);

  stackRef.current = stack;
  onCloseRef.current = onClose;

  // the editor's shortcuts (F1 frame, F2 start, tools) do not reach the drawing behind the dialog
  useNewShortcutsScope();

  const goBack = useCallback(() => setStack((prev) => (prev.length > 1 ? prev.slice(0, -1) : prev)), []);

  const cancel = useCallback(() => {
    if (!isCommitting.current) onCloseRef.current();
  }, []);

  // The browser's Back goes back one step, or closes the dialog from its first one, staying in the editor
  const hasHistoryEntry = useRef(false);

  useEffect(() => {
    pushOwnHistoryEntry();
    hasHistoryEntry.current = true;

    const handlePopState = () => {
      if (isOwnHistoryEntry()) return;

      if (stackRef.current.length > 1 || isCommitting.current) {
        if (!isCommitting.current) goBack();

        pushOwnHistoryEntry();

        return;
      }

      hasHistoryEntry.current = false;
      onCloseRef.current();
    };
    // anything else that changes the page takes the dialog with it
    const handleHashChange = () => {
      hasHistoryEntry.current = false;
      onCloseRef.current();
    };

    window.addEventListener('popstate', handlePopState);
    window.addEventListener('hashchange', handleHashChange);

    return () => {
      window.removeEventListener('popstate', handlePopState);
      window.removeEventListener('hashchange', handleHashChange);

      if (hasHistoryEntry.current && isOwnHistoryEntry()) window.history.back();
    };
  }, [goBack]);

  // the machine picked from the found list belongs to this attempt only
  useEffect(() => () => useInitializeMachineStore.getState().set('pickedDevice', null), []);

  const current = stack.at(-1)!;

  const flow = useMemo<EditorSetupFlow>(
    () => ({
      cancel,
      continueInRoutedSetup: (hash: string) => {
        // the history entry of the dialog becomes the editor's again, under the setup page about to open
        if (isOwnHistoryEntry()) {
          const { [HISTORY_KEY]: _, ...state } = window.history.state as Record<string, unknown>;

          window.history.replaceState(state, '');
        }

        hasHistoryEntry.current = false;
        onCloseRef.current();
        openRoutedSetup(hash);
      },
      navigate: (hash: string) => {
        const target = parseSetupHash(hash);

        setStack((prev) => moveToStep(prev, target, nextKey.current++));
      },
      review: (device) => {
        setStack((prev) => [...prev, { device, key: nextKey.current++, path: REVIEW_PATH, search: '' }]);
      },
      search: current.search,
      setTypedIp: (ip: string) => {
        typedIp.current = ip;
      },
      get typedIp() {
        return typedIp.current;
      },
    }),
    [cancel, current.search],
  );

  const Page = STEP_PAGES[current.path] ?? SelectMachineModel;

  return (
    <div className={styles.wrapper} {...{ [EDITOR_MACHINE_SETUP_ATTR]: '' }}>
      {/* the drawing stays visible but out of reach; clicking beside the dialog does nothing */}
      <div aria-hidden className={styles.mask} />
      <SetupFlowContext value={flow}>
        {current.path === REVIEW_PATH && current.device ? (
          <ReviewMachine
            device={current.device}
            key={current.key}
            onBack={goBack}
            onCommitChange={(value) => {
              isCommitting.current = value;
            }}
            onDone={() => onCloseRef.current()}
          />
        ) : (
          // the setup pages read their parameters as the routed pages do
          <MemoryRouter initialEntries={[`${current.path}?${current.search}`]} key={current.key}>
            <Page />
          </MemoryRouter>
        )}
      </SetupFlowContext>
    </div>
  );
};

export default EditorMachineSetup;
