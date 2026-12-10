import React from 'react';

import { Button } from 'antd';

import dialogCaller from '@core/app/actions/dialog-caller';
import MessageCaller, { MessageLevel } from '@core/app/actions/message-caller';
import { useCanvasStore } from '@core/app/stores/canvas/canvasStore';
import { isAtPage } from '@core/helpers/hashHelper';
import i18n from '@core/helpers/i18n';

import { useAiGenerateStore } from '../useAiGenerateStore';

const DURATION_S = 10;
const POLL_MS = 1000;

const messageKey = (uuid: string) => `ai-ready-${uuid}`;

/** Generations already announced; each is announced at most once */
const announced = new Set<string>();

let pending: null | { email: string | undefined; uuid: string } = null;
let pollTimer: null | ReturnType<typeof setInterval> = null;
let visibleKey: null | string = null;

const stopWaiting = () => {
  if (pollTimer) clearInterval(pollTimer);

  pollTimer = null;
  document.removeEventListener('visibilitychange', tryShowPending);
  pending = null;
};

/** Opens AI Create on its results, with the Results heading focused */
const viewResults = (uuid: string) => {
  MessageCaller.closeMessage(messageKey(uuid));
  visibleKey = null;
  useAiGenerateStore.getState().setState({ focusResultsOnOpen: true, showHistory: false });
  useCanvasStore.getState().setDrawerMode('ai-generate');
};

const show = (uuid: string) => {
  const key = messageKey(uuid);
  const t = i18n.lang.beambox.ai_generate.results;
  // the timer stops while the action has keyboard focus (hover already pauses it)
  const open = (duration: number) =>
    MessageCaller.openMessage({
      content: (
        <span>
          <span role="status">{t.ready}</span>
          <Button
            onBlur={() => open(DURATION_S)}
            onClick={() => viewResults(uuid)}
            onFocus={() => open(0)}
            size="small"
            style={{ marginLeft: 8 }}
            type="link"
          >
            {t.view_results}
          </Button>
        </span>
      ),
      duration,
      key,
      level: MessageLevel.SUCCESS,
      onClose: () => {
        if (visibleKey === key) visibleKey = null;
      },
    });

  announced.add(uuid);
  visibleKey = key;
  open(DURATION_S);
};

function tryShowPending(): void {
  if (!pending) return;

  const { email, uuid } = pending;
  const { generationUuid, user } = useAiGenerateStore.getState();

  // Out of date: the user opened AI Create, a newer generation finished, the account changed, or the
  // editor is gone
  if (
    useCanvasStore.getState().drawerMode === 'ai-generate' ||
    generationUuid !== uuid ||
    user?.email !== email ||
    !isAtPage('editor')
  ) {
    stopWaiting();

    return;
  }

  // Wait until the tab is visible and nothing is in front of the editor
  if (document.hidden || dialogCaller.hasAnyModal()) return;

  stopWaiting();
  show(uuid);
}

/**
 * Tells the user that a generation finished while AI Create was closed, with a "View results" action.
 * Deferred while the tab is hidden or a dialog is open.
 */
export const notifyGenerationReady = (uuid: string): void => {
  if (announced.has(uuid)) return;

  stopWaiting();
  pending = { email: useAiGenerateStore.getState().user?.email, uuid };
  tryShowPending();

  if (!pending) return;

  document.addEventListener('visibilitychange', tryShowPending);
  pollTimer = setInterval(tryShowPending, POLL_MS);
};

/** AI Create was opened: a pending or visible ready message is no longer needed */
export const dismissGenerationReady = (): void => {
  stopWaiting();

  if (visibleKey) {
    MessageCaller.closeMessage(visibleKey);
    visibleKey = null;
  }
};

export const exportedForTesting = { viewResults };
