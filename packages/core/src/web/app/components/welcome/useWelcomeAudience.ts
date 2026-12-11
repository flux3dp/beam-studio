import { useStorageStore } from '@core/app/stores/storageStore';
import { useBrowserCopiesStore } from '@core/helpers/browserCopies/store';
import isWeb from '@core/helpers/is-web';

export interface WelcomeAudience {
  /** A machine was added in setup or picked in the editor (`selected-device`) */
  hasMachine: boolean;
  /**
   * Nothing to come back to yet: no machine and no files. Start, with its first steps, is for this person;
   * anyone else goes straight to their files.
   */
  isNewcomer: boolean;
}

/**
 * Who the welcome page is talking to. Files are the desktop's recent files on disk (`recent_files`), or on
 * the web the drafts and copies kept in this browser. Those are read after the first render: until they are,
 * nobody counts as new, so Start never shows only to vanish a moment later.
 */
const useWelcomeAudience = (): WelcomeAudience => {
  const isWebApp = isWeb();
  const hasMachine = useStorageStore((state) => Boolean(state['selected-device']));
  const hasRecentFiles = useStorageStore((state) => (state.recent_files?.length ?? 0) > 0);
  // null while the browser's lists are still being read
  const hasBrowserFiles = useBrowserCopiesStore(({ drafts, recents, status }) => {
    if (status === 'idle' || status === 'loading') return null;

    return drafts.length > 0 || recents.length > 0;
  });
  const hasFiles = isWebApp ? hasBrowserFiles : hasRecentFiles;

  return { hasMachine, isNewcomer: !hasMachine && hasFiles === false };
};

export default useWelcomeAudience;
