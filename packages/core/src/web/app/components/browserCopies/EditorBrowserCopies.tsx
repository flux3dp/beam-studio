import React, { useEffect, useRef, useState } from 'react';

import { Button } from 'antd';
import classNames from 'classnames';
import { useShallow } from 'zustand/react/shallow';

import currentFileManager from '@core/app/svgedit/currentFileManager';
import { useFreshDocumentStore } from '@core/app/svgedit/freshDocumentStore';
import { initDraftWriter } from '@core/helpers/browserCopies/draftWriter';
import { readSessionHint } from '@core/helpers/browserCopies/liveDrafts';
import { openBrowserCopy } from '@core/helpers/browserCopies/openCopy';
import { pickRecoveryDraft } from '@core/helpers/browserCopies/pickRecoveryDraft';
import { dismissSuggestion, loadBrowserCopies } from '@core/helpers/browserCopies/service';
import { useBrowserCopiesStore } from '@core/helpers/browserCopies/store';
import { saveFile } from '@core/helpers/file/export/handlers/save';
import isWeb from '@core/helpers/is-web';
import useI18n from '@core/helpers/useI18n';

import styles from './BrowserCopies.module.scss';
import RecoverySuggestion from './RecoverySuggestion';
import RetentionChoice from './RetentionChoice';
import { showManageCopies } from './showManageCopies';
import { formatTimeForCopies } from './utils/copyLabels';
import { getDraftStatus } from './utils/getDraftStatus';

/**
 * The web editor's browser copies, near the top of the canvas: the draft status (which opens the
 * manager in place), the retention choice at an undecided user's first committed change or eligible
 * open, and — on a direct reload, above an untouched canvas only — the draft to recover.
 */
const EditorBrowserCopiesContent = (): React.JSX.Element => {
  const { browser_copies: t } = useI18n();
  const { askRetention, drafts, isDocumentDirty, lastKeptAt, retention, status, suggestionDismissed, writeState } =
    useBrowserCopiesStore(
      useShallow((state) => ({
        askRetention: state.askRetention,
        drafts: state.drafts,
        isDocumentDirty: state.isDocumentDirty,
        lastKeptAt: state.lastKeptAt,
        retention: state.retention,
        status: state.status,
        suggestionDismissed: state.suggestionDismissed,
        writeState: state.writeState,
      })),
    );
  const isFresh = useFreshDocumentStore((state) => state.isFresh);
  const [suggestedId, setSuggestedId] = useState<null | string>(null);
  const [announcement, setAnnouncement] = useState('');
  const chipRef = useRef<HTMLButtonElement>(null);
  const isOn = status === 'ready' && retention === 'keep';
  const showRetentionChoice = status === 'ready' && retention === null && askRetention;

  useEffect(() => {
    initDraftWriter();

    // An explicit file handoff wins over any offer. This effect runs before the editor's own, which
    // is the one that opens (and consumes) the handed-off file.
    const hasExplicitOpen = Boolean(window.importingFile);
    let isMounted = true;

    void (async () => {
      await loadBrowserCopies();

      if (!isMounted || hasExplicitOpen) return;

      const { drafts: latest, liveDraftIds, retention: choice } = useBrowserCopiesStore.getState();

      if (choice !== 'keep') return;

      setSuggestedId(pickRecoveryDraft({ drafts: latest, hintId: readSessionHint(), liveDraftIds })?.id ?? null);
    })();

    return () => {
      isMounted = false;
    };
  }, []);

  const suggestion = drafts.find(({ id }) => id === suggestedId);
  // only before the first edit, above an untouched canvas; the manager keeps every draft
  const isSuggestionShown = Boolean(isOn && suggestion && isFresh && !isDocumentDirty && !suggestionDismissed);
  const draftStatus = getDraftStatus({
    formatTime: (time) => formatTimeForCopies(time),
    isCloudDocument: isOn && currentFileManager.isCloudFile,
    isDirty: isDocumentDirty,
    isUnavailable: status === 'unavailable',
    lastKeptAt,
    t,
    writeState: isOn ? writeState : 'idle',
  });
  const problemText = draftStatus?.isProblem ? draftStatus.text : '';

  // a write failure is announced once; successful periodic writes are not
  useEffect(() => {
    if (problemText) setAnnouncement(problemText);
  }, [problemText]);

  return (
    <div
      className={classNames(styles.editor, { [styles.choosing]: showRetentionChoice })}
      data-testid="editor-browser-copies"
    >
      {draftStatus && (
        <div className={styles.status}>
          <button
            aria-haspopup="dialog"
            className={classNames(styles.chip, { [styles.problem]: draftStatus.isProblem })}
            data-testid="draft-status"
            onClick={() =>
              showManageCopies({ inEditor: true, onClosed: () => setTimeout(() => chipRef.current?.focus()) })
            }
            ref={chipRef}
            title={draftStatus.text}
            type="button"
          >
            {draftStatus.text}
          </button>
          {draftStatus.isProblem && (
            <Button onClick={() => void saveFile()} size="small">
              {t.save_file}
            </Button>
          )}
        </div>
      )}
      {showRetentionChoice && <RetentionChoice />}
      {isSuggestionShown && (
        <RecoverySuggestion
          draft={suggestion!}
          onLater={dismissSuggestion}
          onRestore={() => void openBrowserCopy({ id: suggestion!.id, kind: 'draft', revision: suggestion!.revision })}
        />
      )}
      <div className={styles['visually-hidden']} role="status">
        {announcement}
      </div>
    </div>
  );
};

const EditorBrowserCopies = (): React.ReactNode => (isWeb() ? <EditorBrowserCopiesContent /> : null);

export default EditorBrowserCopies;
