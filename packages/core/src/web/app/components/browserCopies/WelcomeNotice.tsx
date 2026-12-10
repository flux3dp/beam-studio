import React, { useEffect, useMemo } from 'react';

import { useShallow } from 'zustand/react/shallow';

import { readSessionHint } from '@core/helpers/browserCopies/liveDrafts';
import { pickRecoveryDraft } from '@core/helpers/browserCopies/pickRecoveryDraft';
import { dismissSuggestion, ensureBrowserCopiesLoaded } from '@core/helpers/browserCopies/service';
import { useBrowserCopiesStore } from '@core/helpers/browserCopies/store';

import styles from './BrowserCopies.module.scss';
import openCopyInEditor from './openCopyInEditor';
import RecoverySuggestion from './RecoverySuggestion';
import RetentionChoice from './RetentionChoice';

/**
 * Above Start on the web Welcome page, whichever tab is selected: the compact retention choice
 * while it is undecided, then the newest draft no live editor is writing (Later hides it for this
 * visit; every draft stays under Recent Files).
 */
interface WelcomeNoticeProps {
  /** Recent Files is on screen and explains the choice itself */
  isRecentFilesOpen?: boolean;
}

const WelcomeNotice = ({ isRecentFilesOpen = false }: WelcomeNoticeProps): React.ReactNode => {
  const { drafts, liveDraftIds, retention, status, suggestionDismissed } = useBrowserCopiesStore(
    useShallow(({ drafts, liveDraftIds, retention, status, suggestionDismissed }) => ({
      drafts,
      liveDraftIds,
      retention,
      status,
      suggestionDismissed,
    })),
  );
  const draft = useMemo(
    () => pickRecoveryDraft({ drafts, hintId: readSessionHint(), liveDraftIds }),
    [drafts, liveDraftIds],
  );

  useEffect(() => {
    void ensureBrowserCopiesLoaded();
  }, []);

  if (status !== 'ready') return null;

  if (retention === null) return isRecentFilesOpen ? null : <RetentionChoice welcome />;

  if (retention !== 'keep' || suggestionDismissed || !draft) return null;

  return (
    <RecoverySuggestion
      className={styles.welcome}
      draft={draft}
      onLater={dismissSuggestion}
      onRestore={() => openCopyInEditor({ id: draft.id, kind: 'draft', revision: draft.revision })}
    />
  );
};

export default WelcomeNotice;
