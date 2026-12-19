import React, { useCallback, useEffect, useMemo, useState } from 'react';

import { DownOutlined, ImportOutlined, SearchOutlined } from '@ant-design/icons';
import { Alert, Button, Dropdown, Input } from 'antd';

import dialogCaller from '@core/app/actions/dialog-caller';
import { useCanvasStore } from '@core/app/stores/canvas/canvasStore';
import {
  deleteLibrarySymbol,
  exportSymbols,
  insertLibrarySymbol,
  renameLibrarySymbol,
} from '@core/app/svgedit/symbolDef/library/actions';
import { openLibrarySymbolEditor } from '@core/app/svgedit/symbolDef/library/editTab';
import { importDroppedSymbols, importSymbols } from '@core/app/svgedit/symbolDef/library/importPicker';
import isWeb from '@core/helpers/is-web';
import useI18n from '@core/helpers/useI18n';
import symbolLibrary from '@core/implementations/symbolLibrary';
import type { SymbolLibraryEntry } from '@core/interfaces/ISymbolLibrary';

import type { SymbolGridItem } from './SymbolGrid';
import SymbolGrid from './SymbolGrid';
import styles from './SymbolsDrawer.module.scss';
import useMultiSelect from './useMultiSelect';

/** The library tab of the Symbols drawer (docs/prd/symbol.md S8–S11) */
const LibrarySymbols = (): React.JSX.Element => {
  const { symbol: t } = useI18n();
  const setDrawerMode = useCanvasStore((state) => state.setDrawerMode);
  const [entries, setEntries] = useState<SymbolLibraryEntry[]>([]);
  const [search, setSearch] = useState('');
  const load = useCallback(async () => {
    const list = await symbolLibrary.list();

    if (!list.length) setSearch('');

    setEntries(list.sort((a, b) => a.name.localeCompare(b.name)));
  }, []);
  const shown = useMemo(() => {
    const keyword = search.trim().normalize().toLowerCase();

    return keyword ? entries.filter(({ name }) => name.normalize().toLowerCase().includes(keyword)) : entries;
  }, [entries, search]);
  const ids = useMemo(() => shown.map(({ id }) => id), [shown]);
  const { onItemClick, selectAll, selected } = useMultiSelect(ids);

  useEffect(() => {
    void load();

    return symbolLibrary.subscribe(() => void load());
  }, [load]);

  // inserting goes on on the canvas, so the drawer closes (a cancelled insert keeps it open); editing
  // goes on in another tab or page, and the drawer stays to show the result on the way back
  const insert = async (id: string) => {
    if (await insertLibrarySymbol(id)) setDrawerMode('none');
  };

  const rename = async ({ id, name }: SymbolGridItem) => {
    const value = await dialogCaller.getPromptValue({ caption: t.name_caption, defaultValue: name });

    if (value !== null) await renameLibrarySymbol(id, value);
  };

  const exportSelected = (only?: string) =>
    exportSymbols((only ? [only] : Array.from(selected)).map((id) => ({ id, kind: 'library' as const })));

  const getMenu = (item: SymbolGridItem) => [
    { key: 'insert', label: t.insert, onClick: () => insert(item.id) },
    { key: 'edit', label: t.edit, onClick: () => openLibrarySymbolEditor(item.id) },
    { key: 'rename', label: t.rename, onClick: () => rename(item) },
    { key: 'export', label: t.export, onClick: () => exportSelected(selected.has(item.id) ? undefined : item.id) },
    { danger: true, key: 'delete', label: t.delete, onClick: () => deleteLibrarySymbol(item.id, item.name) },
  ];

  const importButton = (
    <Dropdown
      menu={{
        items: [
          { key: 'files', label: t.import_files, onClick: () => importSymbols() },
          { key: 'folder', label: t.import_folder, onClick: () => importSymbols({ folder: true }) },
        ],
      }}
      trigger={['hover', 'click']}
    >
      <Button icon={<ImportOutlined />}>
        {t.import} <DownOutlined />
      </Button>
    </Dropdown>
  );

  return (
    <div
      className={styles.drop}
      data-testid="symbol-library-drop"
      onDragOver={(event) => {
        if (event.dataTransfer.types.includes('Files')) event.preventDefault();
      }}
      onDrop={(event) => {
        event.preventDefault();
        event.stopPropagation();
        void importDroppedSymbols(event.dataTransfer);
      }}
    >
      {isWeb() && <Alert className={styles.reminder} message={t.web_backup_reminder} showIcon type="warning" />}
      {entries.length > 0 && (
        <div className={styles.toolbar}>
          <Input
            allowClear
            aria-label={t.search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={t.search}
            prefix={<SearchOutlined />}
            value={search}
          />
          {importButton}
          <Button disabled={!shown.length} onClick={selectAll}>
            {t.select_all}
          </Button>
          <Button disabled={!selected.size} onClick={() => exportSelected()}>
            {t.export}
          </Button>
        </div>
      )}
      <SymbolGrid
        emptyAction={entries.length ? undefined : importButton}
        emptyText={entries.length ? t.no_match : t.library_empty}
        getMenu={getMenu}
        items={shown.map(({ id, name, thumbnail }) => ({ id, name, thumbnail }))}
        onItemClick={onItemClick}
        onOpen={({ id }) => insert(id)}
        onSelectAll={selectAll}
        selected={selected}
      />
    </div>
  );
};

export default LibrarySymbols;
