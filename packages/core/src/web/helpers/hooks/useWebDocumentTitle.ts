import { useEffect, useRef } from 'react';

import { sprintf } from 'sprintf-js';

import TopBarController from '@core/app/components/beambox/TopBar/contexts/TopBarController';
import currentFileManager from '@core/app/svgedit/currentFileManager';
import eventEmitterFactory from '@core/helpers/eventEmitterFactory';
import isWeb from '@core/helpers/is-web';
import useI18n from '@core/helpers/useI18n';

/** the <title> of apps/web/src/index.html, shown again once the editor is left */
export const WEB_DEFAULT_TITLE = 'Beam Studio Web';

const topBarEventEmitter = eventEmitterFactory.createEventEmitter('top-bar');

/**
 * Web only: the browser tab shows the file being edited, '<name>[*] - Beam Studio'.
 * The title is written only when its text changes (file open, rename, Save As, a dirty <-> clean
 * transition, a language change), so a page that sets document.title for a moment of its own
 * (the maintenance checklist print) is not overwritten by unrelated edits.
 * The desktop app keeps its own window and tab titles.
 */
const useWebDocumentTitle = (): void => {
  const lang = useI18n();
  const lastWritten = useRef<null | string>(null);

  useEffect(() => {
    if (!isWeb()) return undefined;

    const update = () => {
      const name = currentFileManager.getName() || lang.topbar.untitled;
      const title = sprintf(
        lang.beambox.accessibility.document_title,
        `${name}${currentFileManager.getHasUnsavedChanges() ? '*' : ''}`,
      );

      if (title === lastWritten.current) return;

      lastWritten.current = title;
      document.title = title;
    };

    update();
    TopBarController.onTitleChange(update);
    topBarEventEmitter.on('SET_HAS_UNSAVED_CHANGE', update);

    return () => {
      TopBarController.offTitleChange(update);
      topBarEventEmitter.removeListener('SET_HAS_UNSAVED_CHANGE', update);
    };
  }, [lang]);

  useEffect(
    () => () => {
      if (!isWeb()) return;

      lastWritten.current = null;
      document.title = WEB_DEFAULT_TITLE;
    },
    [],
  );
};

export default useWebDocumentTitle;
