import { use, useCallback, useRef, useState } from 'react';

import MessageCaller, { MessageLevel } from '@core/app/actions/message-caller';
import { ItemType } from '@core/app/constants/monitor-constants';
import { MonitorContext } from '@core/app/contexts/MonitorContext';
import useI18n from '@core/helpers/useI18n';

export interface MonitorItem {
  name: string;
  type: ItemType;
}

/**
 * Open a folder, or preview a file the way double-clicking it does (the Job tab, never a start).
 * A file preview runs once at a time; `onPreviewed` is called after it succeeded.
 */
const useOpenItem = (): {
  isLoading: boolean;
  openItem: (item: MonitorItem, onPreviewed?: () => void) => Promise<void>;
} => {
  const lang = useI18n();
  const { onSelectFile, onSelectFolder } = use(MonitorContext);
  const isBusyRef = useRef(false);
  const [isLoading, setIsLoading] = useState(false);

  const openItem = useCallback(
    async ({ name, type }: MonitorItem, onPreviewed?: () => void) => {
      if (isBusyRef.current) return;

      if (type === ItemType.FOLDER) {
        onSelectFolder(name);

        return;
      }

      isBusyRef.current = true;
      setIsLoading(true);

      try {
        await onSelectFile(name, undefined);
        onPreviewed?.();
      } catch (error) {
        console.error('Failed to open the file preview', error);
        MessageCaller.openMessage({
          content: lang.monitor.file_preview_failed,
          key: 'monitor.file_preview_failed',
          level: MessageLevel.ERROR,
        });
      } finally {
        isBusyRef.current = false;
        setIsLoading(false);
      }
    },
    [lang, onSelectFile, onSelectFolder],
  );

  return { isLoading, openItem };
};

/** Focus the active tab of the Tabs around `element`, e.g. the Job tab after a preview opened. */
export const focusActiveTab = (element: HTMLElement | null): void => {
  setTimeout(() => {
    element?.closest('.ant-tabs')?.querySelector<HTMLElement>('.ant-tabs-tab-active [role="tab"]')?.focus();
  });
};

export default useOpenItem;
