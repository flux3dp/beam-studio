import React, { useCallback, useState } from 'react';

import { Button, Empty, Flex, List, Modal } from 'antd';
import { sprintf } from 'sprintf-js';

import alertCaller from '@core/app/actions/alert-caller';
import { addDialogComponent, isIdExist, popDialogById } from '@core/app/actions/dialog-controller';
import alertConstants from '@core/app/constants/alert-constants';
import undoManager from '@core/app/svgedit/history/undoManager';
import selectionManager from '@core/app/svgedit/selection';
import { SymbolAttr } from '@core/app/svgedit/symbolDef/constants';
import { enterSymbolEditMode } from '@core/app/svgedit/symbolDef/editMode/session';
import { deleteSymbolDef, insertSymbolInstance } from '@core/app/svgedit/symbolDef/fileSymbols';
import { countInstances, getSymbolDefs, getSymbolName } from '@core/app/svgedit/symbolDef/getters';
import { unlinkAllInstancesOf } from '@core/app/svgedit/symbolDef/unlinkSymbol';
import useNewShortcutsScope from '@core/helpers/hooks/useNewShortcutsScope';
import { getSVGAsync } from '@core/helpers/svg-editor-helper';
import useI18n from '@core/helpers/useI18n';
import type ISVGCanvas from '@core/interfaces/ISVGCanvas';

let svgCanvas: ISVGCanvas;

getSVGAsync(({ Canvas }) => {
  svgCanvas = Canvas;
});

interface SymbolRow {
  count: number;
  id: string;
  name: string;
}

const readRows = (): SymbolRow[] =>
  getSymbolDefs().map((def) => {
    const id = def.getAttribute(SymbolAttr.def)!;

    return { count: countInstances(id), id, name: getSymbolName(def) };
  });

const confirm = (message: string): Promise<boolean> =>
  new Promise((resolve) => {
    alertCaller.popUp({
      buttonType: alertConstants.CONFIRM_CANCEL,
      message,
      onCancel: () => resolve(false),
      onConfirm: () => resolve(true),
    });
  });

interface FileSymbolsModalProps {
  onClose: () => void;
}

/**
 * The "This file" list of docs/prd/symbol.md S12, as a plain dialog until the Symbols drawer (PR 4)
 */
const FileSymbolsModal = ({ onClose }: FileSymbolsModalProps): React.JSX.Element => {
  const { alert: tAlert, symbol: t } = useI18n();
  const [rows, setRows] = useState<SymbolRow[]>(readRows);
  const refresh = useCallback(() => setRows(readRows()), []);

  useNewShortcutsScope();

  const edit = ({ id }: SymbolRow) => {
    onClose();
    enterSymbolEditMode(id);
  };

  const insert = ({ id }: SymbolRow) => {
    const res = insertSymbolInstance(id);

    if (!res) return;

    undoManager.addCommandToHistory(res.cmd);
    selectionManager.selectOnly([res.instance], true);
    svgCanvas.call('changed', [res.instance]);
    refresh();
  };

  const unlinkAll = async ({ count, id, name }: SymbolRow) => {
    if (!(await confirm(sprintf(t.unlink_all_confirm, count, name)))) return;

    selectionManager.clearSelection();

    const cmd = unlinkAllInstancesOf(id);

    if (cmd && !cmd.isEmpty()) undoManager.addCommandToHistory(cmd);

    refresh();
  };

  const remove = async ({ count, id, name }: SymbolRow) => {
    if (!(await confirm(sprintf(t.delete_confirm, name, count)))) return;

    selectionManager.clearSelection();

    const cmd = deleteSymbolDef(id);

    if (cmd && !cmd.isEmpty()) undoManager.addCommandToHistory(cmd);

    refresh();
  };

  return (
    <Modal
      centered
      footer={<Button onClick={onClose}>{tAlert.close}</Button>}
      onCancel={onClose}
      open
      title={t.file_symbols}
      width={480}
    >
      {rows.length === 0 ? (
        <Empty description={t.no_symbols} image={Empty.PRESENTED_IMAGE_SIMPLE} />
      ) : (
        <List
          dataSource={rows}
          renderItem={(row) => (
            <List.Item
              actions={[
                <Button key="edit" onClick={() => edit(row)} size="small" type="link">
                  {t.edit}
                </Button>,
                <Button key="insert" onClick={() => insert(row)} size="small" type="link">
                  {t.insert}
                </Button>,
                <Button disabled={!row.count} key="unlink" onClick={() => unlinkAll(row)} size="small" type="link">
                  {t.unlink_all}
                </Button>,
                <Button danger key="delete" onClick={() => remove(row)} size="small" type="link">
                  {t.delete}
                </Button>,
              ]}
            >
              <Flex gap={8} vertical={false}>
                <span>{row.name}</span>
                <span style={{ opacity: 0.6 }}>{sprintf(t.instance_count, row.count)}</span>
              </Flex>
            </List.Item>
          )}
        />
      )}
    </Modal>
  );
};

export const showFileSymbolsModal = (): void => {
  const id = 'file-symbols-modal';

  if (isIdExist(id)) return;

  addDialogComponent(id, <FileSymbolsModal onClose={() => popDialogById(id)} />);
};

export default FileSymbolsModal;
