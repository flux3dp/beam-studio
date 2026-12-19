import React, { useCallback, useEffect, useMemo, useState } from 'react';

import { Button } from 'antd';
import { sprintf } from 'sprintf-js';

import { useCanvasStore } from '@core/app/stores/canvas/canvasStore';
import undoManager from '@core/app/svgedit/history/undoManager';
import selectionManager from '@core/app/svgedit/selection';
import { SymbolAttr } from '@core/app/svgedit/symbolDef/constants';
import { enterSymbolEditMode } from '@core/app/svgedit/symbolDef/editMode/session';
import { deleteSymbolDef, insertSymbolInstance, selectInstanceParts } from '@core/app/svgedit/symbolDef/fileSymbols';
import { countInstances, getDefLayerGroups, getSymbolDefs, getSymbolName } from '@core/app/svgedit/symbolDef/getters';
import { addFileSymbolToLibrary, confirm, exportSymbols } from '@core/app/svgedit/symbolDef/library/actions';
import { collectReferencedDefs, makeSymbolThumbnail } from '@core/app/svgedit/symbolDef/library/symbolFile';
import { unlinkAllInstancesOf } from '@core/app/svgedit/symbolDef/unlinkSymbol';
import { escapeHtml } from '@core/app/svgedit/symbolDef/utils/escapeHtml';
import findDefs from '@core/app/svgedit/utils/findDef';
import { getSVGAsync } from '@core/helpers/svg-editor-helper';
import useI18n from '@core/helpers/useI18n';
import type ISVGCanvas from '@core/interfaces/ISVGCanvas';

import type { SymbolGridItem } from './SymbolGrid';
import SymbolGrid from './SymbolGrid';
import styles from './SymbolsDrawer.module.scss';
import useMultiSelect from './useMultiSelect';

let svgCanvas: ISVGCanvas;

getSVGAsync(({ Canvas }) => {
  svgCanvas = Canvas;
});

interface FileRow {
  count: number;
  id: string;
  name: string;
}

/** thumbnails by definition layer group: an apply replaces the group, which drops the stale one */
const thumbnails = new WeakMap<Element, Promise<string>>();

const getThumbnail = (def: SVGSymbolElement): Promise<string> => {
  const key = getDefLayerGroups(def)[0] ?? def;

  if (!thumbnails.has(key)) thumbnails.set(key, makeSymbolThumbnail(def, collectReferencedDefs(def)));

  return thumbnails.get(key)!;
};

const readRows = (): FileRow[] =>
  getSymbolDefs().map((def) => {
    const id = def.getAttribute(SymbolAttr.def)!;

    return { count: countInstances(id), id, name: getSymbolName(def) };
  });

/** The "This file" tab of the Symbols drawer (docs/prd/symbol.md S12) */
const FileSymbols = (): React.JSX.Element => {
  const { symbol: t } = useI18n();
  const setDrawerMode = useCanvasStore((state) => state.setDrawerMode);
  const [rows, setRows] = useState<FileRow[]>(readRows);
  const [images, setImages] = useState<Record<string, string>>({});
  const refresh = useCallback(() => setRows(readRows()), []);
  const ids = useMemo(() => rows.map(({ id }) => id), [rows]);
  const { onItemClick, selectAll, selected } = useMultiSelect(ids);

  // follow the document: definitions in the defs, instance counts in the canvas. Unlinking (and its
  // undo) only changes the link attributes, and renaming only the name, so those are watched too
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const observer = new MutationObserver(() => {
      clearTimeout(timer);
      timer = setTimeout(refresh, 300);
    });
    const svgcontent = document.getElementById('svgcontent');
    const options: Parameters<MutationObserver['observe']>[1] = {
      attributeFilter: [SymbolAttr.instance, SymbolAttr.name, SymbolAttr.ref],
      childList: true,
      subtree: true,
    };

    observer.observe(findDefs(), options);

    if (svgcontent) observer.observe(svgcontent, options);

    return () => {
      clearTimeout(timer);
      observer.disconnect();
    };
  }, [refresh]);

  useEffect(() => {
    let cancelled = false;

    getSymbolDefs().forEach(async (def) => {
      const id = def.getAttribute(SymbolAttr.def)!;
      const url = await getThumbnail(def);

      if (!cancelled) setImages((prev) => (prev[id] === url ? prev : { ...prev, [id]: url }));
    });

    return () => {
      cancelled = true;
    };
  }, [rows]);

  const items: SymbolGridItem[] = rows.map(({ count, id, name }) => ({
    id,
    name,
    sub: sprintf(t.instance_count, count),
    thumbnail: images[id] ?? '',
  }));

  const insert = (id: string) => {
    const res = insertSymbolInstance(id);

    if (!res) return;

    // the next step is on the canvas: moving or editing what was just placed
    setDrawerMode('none');
    undoManager.addCommandToHistory(res.cmd);
    selectInstanceParts(res.parts);
    svgCanvas.call('changed', res.parts);
  };

  const edit = (id: string) => {
    setDrawerMode('none');
    enterSymbolEditMode(id);
  };

  const unlinkAll = async ({ count, id, name }: FileRow) => {
    if (!(await confirm(sprintf(t.unlink_all_confirm, count, escapeHtml(name))))) return;

    selectionManager.clearSelection();

    const cmd = unlinkAllInstancesOf(id);

    if (cmd && !cmd.isEmpty()) undoManager.addCommandToHistory(cmd);
  };

  const remove = async ({ count, id, name }: FileRow) => {
    if (!(await confirm(sprintf(t.delete_confirm, escapeHtml(name), count)))) return;

    selectionManager.clearSelection();

    const cmd = deleteSymbolDef(id);

    if (cmd && !cmd.isEmpty()) undoManager.addCommandToHistory(cmd);
  };

  const exportSelected = (only?: string) =>
    exportSymbols((only ? [only] : Array.from(selected)).map((id) => ({ id, kind: 'file' as const })));

  const getMenu = (item: SymbolGridItem) => {
    const row = rows.find(({ id }) => id === item.id)!;

    return [
      { key: 'insert', label: t.insert, onClick: () => insert(row.id) },
      { key: 'edit', label: t.edit, onClick: () => edit(row.id) },
      { key: 'library', label: t.add_to_library, onClick: () => addFileSymbolToLibrary(row.id) },
      { key: 'export', label: t.export, onClick: () => exportSelected(selected.has(row.id) ? undefined : row.id) },
      { disabled: !row.count, key: 'unlink', label: t.unlink_all, onClick: () => unlinkAll(row) },
      { danger: true, key: 'delete', label: t.delete, onClick: () => remove(row) },
    ];
  };

  return (
    <>
      {rows.length > 0 && (
        <div className={styles.toolbar}>
          <Button onClick={selectAll}>{t.select_all}</Button>
          <Button disabled={!selected.size} onClick={() => exportSelected()}>
            {t.export}
          </Button>
          <Button
            disabled={!selected.size}
            onClick={async () => {
              for (const id of selected) await addFileSymbolToLibrary(id);
            }}
          >
            {t.add_to_library}
          </Button>
        </div>
      )}
      <SymbolGrid
        emptyHint={sprintf(t.create_hint, t.convert_to_symbol)}
        emptyText={t.no_symbols}
        getMenu={getMenu}
        items={items}
        onItemClick={onItemClick}
        onOpen={({ id }) => insert(id)}
        onSelectAll={selectAll}
        selected={selected}
      />
    </>
  );
};

export default FileSymbols;
