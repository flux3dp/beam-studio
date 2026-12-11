import type { DragEventHandler, FocusEventHandler, KeyboardEventHandler } from 'react';
import React, { memo, use, useCallback, useEffect, useRef, useState } from 'react';

import { FolderOpenOutlined } from '@ant-design/icons';
import { match } from 'ts-pattern';

import alertCaller from '@core/app/actions/alert-caller';
import AlertConstants from '@core/app/constants/alert-constants';
import DeviceConstants from '@core/app/constants/device-constants';
import { ItemType } from '@core/app/constants/monitor-constants';
import { MonitorContext } from '@core/app/contexts/MonitorContext';
import DeviceMaster from '@core/helpers/device-master';
import i18n from '@core/helpers/i18n';
import useI18n from '@core/helpers/useI18n';

import styles from './MonitorFilelist.module.scss';
import MonitorTabExtraContent from './MonitorTabExtraContent';
import Breadcrumbs from './widgets/Breadcrumbs';
import DirectoryItem from './widgets/DirectoryItem';
import FileItem from './widgets/FileItem';
import focusActiveTab from './widgets/focusActiveTab';
import SelectedItemRow from './widgets/SelectedItemRow';
import type { MonitorItem } from './widgets/useOpenItem';
import useOpenItem from './widgets/useOpenItem';

interface Props {
  path: string;
}

/**
 * `ls` rejects with the machine's whole response (`{ status: 'error', error: ['NOT_EXIST'] }`, a timeout's
 * `{ error: 'TIMEOUT', text }`), not a bare code: compare its first code and show its text
 */
const describeLsError = (error: unknown): { code: string; message: string } => {
  if (typeof error === 'string') return { code: error, message: error };

  const { error: detail, text } = (error ?? {}) as { error?: string | string[]; text?: string };

  if (Array.isArray(detail)) return { code: detail[0] ?? '', message: detail.join(' ') };

  return { code: detail ?? '', message: detail ?? text ?? String(error) };
};

const getOptionItem = (option: Element | null): MonitorItem | null => {
  const name = option?.getAttribute('data-filename');
  const type = option?.getAttribute('data-item-type') as ItemType | null;

  return name && type ? { name, type } : null;
};

/** The tile to move to for an arrow key, in rendered rows (by offsetTop), or null at an edge. */
const getTargetIndex = (key: string, options: HTMLElement[], current: number): null | number => {
  const tile = options[current];
  const rowTops = [...new Set(options.map((option) => option.offsetTop))].sort((a, b) => a - b);
  const toRow = (step: number) => {
    const top = rowTops[rowTops.indexOf(tile.offsetTop) + step];

    if (top === undefined) return null;

    // the tile in the same column, or the nearest one, e.g. the last tile of a shorter row
    let best: null | number = null;

    options.forEach((option, i) => {
      if (option.offsetTop !== top) return;

      if (
        best === null ||
        Math.abs(option.offsetLeft - tile.offsetLeft) < Math.abs(options[best].offsetLeft - tile.offsetLeft)
      ) {
        best = i;
      }
    });

    return best;
  };
  const inRow = (index: number) => (options[index]?.offsetTop === tile.offsetTop ? index : null);

  return match(key)
    .with('ArrowLeft', () => inRow(current - 1))
    .with('ArrowRight', () => inRow(current + 1))
    .with('ArrowUp', () => toRow(-1))
    .with('ArrowDown', () => toRow(1))
    .with('Home', () => 0)
    .with('End', () => options.length - 1)
    .otherwise(() => null);
};

const MonitorFilelist = ({ path }: Props): React.JSX.Element => {
  const lang = useI18n();
  const request = useRef(0);
  // the tile keyboard focus was last on: the grid's single tab stop
  const [focusedItem, setFocusedItem] = useState<MonitorItem | null>(null);
  const loadedPathRef = useRef<string | undefined>(undefined);
  const { openItem } = useOpenItem();
  const doUsbExist = useRef<boolean | undefined>(undefined);
  const [contents, setContents] = useState<{
    directories: string[];
    files: string[];
    path?: string;
    status: 'error' | 'loading' | 'success';
  }>({
    directories: [],
    files: [],
    status: 'loading',
  });
  const {
    fileListRef,
    highlightedItem,
    onHighlightItem,
    setListedFiles,
    setShouldUpdateFileList,
    shouldUpdateFileList,
    uploadFile,
  } = use(MonitorContext);

  const preventDefaultEvent: DragEventHandler<HTMLDivElement> = useCallback((e) => e.preventDefault(), []);

  const handleContainerDrop: DragEventHandler<HTMLDivElement> = (e) => {
    const [file] = e.dataTransfer.files;

    if (!file) return;

    if (file.name.endsWith('.fc')) {
      uploadFile(file);
    } else {
      alertCaller.popUp({
        message: i18n.lang.monitor.extensionNotSupported,
        type: AlertConstants.SHOW_POPUP_INFO,
      });
    }
  };

  const updateContents = useCallback(async () => {
    const id = ++request.current;

    setContents((previous) => ({ ...previous, status: 'loading' }));

    try {
      const res = await DeviceMaster.ls(path);

      if (id !== request.current) return;

      if (res.error) throw res.error;

      if (!path && doUsbExist.current === undefined) {
        let hasUsb = true;

        try {
          await DeviceMaster.ls('USB');
        } catch {
          hasUsb = false;
        }

        if (id !== request.current) return;

        doUsbExist.current = hasUsb;
      }

      const directories =
        !path && !doUsbExist.current ? res.directories.filter((name) => name !== 'USB') : res.directories;

      setContents({ directories, files: res.files, path, status: 'success' });
      setListedFiles(res.files);
    } catch (error) {
      if (id !== request.current) return;

      const { code, message } = describeLsError(error);

      if (code !== DeviceConstants.NOT_EXIST) alertCaller.popUpError({ id: 'ls error', message });

      setContents({ directories: [], files: [], path, status: 'error' });
      setListedFiles([]);
    }
  }, [path, setListedFiles]);

  useEffect(() => {
    setListedFiles([]);
    void updateContents();

    return () => {
      request.current += 1;
    };
  }, [setListedFiles, updateContents]);

  useEffect(() => {
    if (shouldUpdateFileList) {
      setShouldUpdateFileList(false);
      void updateContents();
    }
  }, [setShouldUpdateFileList, shouldUpdateFileList, updateContents]);

  const { directories, files, path: contentsPath, status } = contents;
  const isShown = contentsPath === path && status !== 'loading';
  const items: MonitorItem[] =
    contentsPath === path
      ? [
          ...directories.map((name) => ({ name, type: ItemType.FOLDER })),
          ...files.map((name) => ({ name, type: ItemType.FILE })),
        ]
      : [];
  const findItem = (item?: null | { name?: string; type?: ItemType }) =>
    item ? items.findIndex(({ name, type }) => name === item.name && type === item.type) : -1;
  const focusedIndex = findItem(focusedItem);
  const selectedIndex = findItem(highlightedItem);
  const tabStopIndex = focusedIndex >= 0 ? focusedIndex : Math.max(selectedIndex, 0);

  // after a folder change, start on its first tile (or the empty list); not on the first load
  useEffect(() => {
    if (!isShown) return;

    const previousPath = loadedPathRef.current;

    loadedPathRef.current = contentsPath;

    if (previousPath === undefined || previousPath === contentsPath) return;

    setFocusedItem(null);

    const container = fileListRef.current;

    (container?.querySelector<HTMLElement>('[role="option"]') ?? container)?.focus();
    // eslint-disable-next-line hooks/exhaustive-deps
  }, [contentsPath, isShown]);

  const getOptions = () => Array.from(fileListRef.current?.querySelectorAll<HTMLElement>('[role="option"]') ?? []);

  const handleFocus: FocusEventHandler<HTMLDivElement> = (e) => {
    const item = getOptionItem((e.target as HTMLElement).closest('[role="option"]'));

    if (item) setFocusedItem(item);
  };

  const handleKeyDown: KeyboardEventHandler<HTMLDivElement> = (e) => {
    const options = getOptions();
    const current = options.findIndex((option) => option === document.activeElement);

    if (current < 0) return;

    if (e.key === ' ') {
      e.preventDefault();

      const item = getOptionItem(options[current]);

      if (item) onHighlightItem(item);

      return;
    }

    if (e.key === 'Enter') {
      e.preventDefault();

      const item = getOptionItem(options[current]);

      // open the focused item once; a held key does not repeat it
      if (item && !e.repeat) openItem(item, () => focusActiveTab(fileListRef.current));

      return;
    }

    const target = getTargetIndex(e.key, options, current);

    if (target === null) {
      // arrows stop at the edges instead of scrolling the grid
      if (e.key.startsWith('Arrow')) e.preventDefault();

      return;
    }

    e.preventDefault();
    options[target].focus();
    options[target].scrollIntoView?.({ block: 'nearest' });
  };

  return (
    <div className={styles.pane}>
      <div className={styles.body}>
        <div className={styles.route}>
          <Breadcrumbs />
          <div className={styles.tools}>
            <MonitorTabExtraContent />
          </div>
        </div>
        <div
          aria-label={lang.monitor.machine_storage}
          className={styles.container}
          onDragEnter={preventDefaultEvent}
          onDragOver={preventDefaultEvent}
          onDrop={handleContainerDrop}
          onFocus={handleFocus}
          onKeyDown={handleKeyDown}
          ref={fileListRef}
          role="listbox"
          tabIndex={items.length === 0 ? 0 : -1}
        >
          {isShown && status === 'success' && items.length === 0 && (
            <div className={styles.empty}>
              <FolderOpenOutlined aria-hidden />
              {lang.monitor.empty_folder}
            </div>
          )}
          {items.map(({ name, type }, i) =>
            type === ItemType.FOLDER ? (
              <DirectoryItem key={`${path}/${name}`} name={name} tabIndex={i === tabStopIndex ? 0 : -1} />
            ) : (
              <FileItem fileName={name} key={`${path}/${name}`} path={path} tabIndex={i === tabStopIndex ? 0 : -1} />
            ),
          )}
        </div>
      </div>
      <SelectedItemRow />
    </div>
  );
};

export default memo(MonitorFilelist);
