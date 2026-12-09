import React, { useEffect, useState } from 'react';

import { Checkbox, Empty, Flex, Modal, Typography } from 'antd';

import { addDialogComponent, isIdExist, popDialogById } from '@core/app/actions/dialog-controller';
import { SymbolAttr } from '@core/app/svgedit/symbolDef/constants';
import { getSymbolDefs, getSymbolName } from '@core/app/svgedit/symbolDef/getters';
import type { SymbolSource } from '@core/app/svgedit/symbolDef/library/actions';
import { exportSymbols } from '@core/app/svgedit/symbolDef/library/actions';
import useNewShortcutsScope from '@core/helpers/hooks/useNewShortcutsScope';
import useI18n from '@core/helpers/useI18n';
import symbolLibrary from '@core/implementations/symbolLibrary';

interface Row {
  key: string;
  name: string;
  source: SymbolSource;
}

interface ExportSymbolsModalProps {
  onClose: () => void;
}

/** File > Export Symbols: the symbols of this file and of the library, all checked (docs/prd/symbol.md S11) */
const ExportSymbolsModal = ({ onClose }: ExportSymbolsModalProps): React.JSX.Element => {
  const { symbol: t } = useI18n();
  const [fileRows] = useState<Row[]>(() =>
    getSymbolDefs().map((def) => {
      const id = def.getAttribute(SymbolAttr.def)!;

      return { key: `file:${id}`, name: getSymbolName(def), source: { id, kind: 'file' } };
    }),
  );
  const [libraryRows, setLibraryRows] = useState<Row[]>([]);
  const [checked, setChecked] = useState<Set<string>>(() => new Set(fileRows.map(({ key }) => key)));

  useNewShortcutsScope();

  useEffect(() => {
    symbolLibrary.list().then((entries) => {
      const rows = entries.map(({ id, name }) => ({
        key: `library:${id}`,
        name,
        source: { id, kind: 'library' } as SymbolSource,
      }));

      setLibraryRows(rows);
      setChecked((prev) => new Set([...prev, ...rows.map(({ key }) => key)]));
    });
  }, []);

  const toggle = (key: string, on: boolean) =>
    setChecked((prev) => {
      const next = new Set(prev);

      if (on) next.add(key);
      else next.delete(key);

      return next;
    });

  const renderRows = (title: string, rows: Row[]) =>
    rows.length > 0 && (
      <Flex gap={4} vertical>
        <Typography.Text strong>{title}</Typography.Text>
        {rows.map(({ key, name }) => (
          <Checkbox checked={checked.has(key)} key={key} onChange={(e) => toggle(key, e.target.checked)}>
            {name}
          </Checkbox>
        ))}
      </Flex>
    );

  const all = [...fileRows, ...libraryRows];

  return (
    <Modal
      centered
      okButtonProps={{ disabled: checked.size === 0 }}
      okText={t.export}
      onCancel={onClose}
      onOk={async () => {
        const sources = all.filter(({ key }) => checked.has(key)).map(({ source }) => source);

        onClose();
        await exportSymbols(sources);
      }}
      open
      title={t.export_symbols}
      width={420}
    >
      {all.length === 0 ? (
        <Empty description={t.no_symbols_to_export} image={Empty.PRESENTED_IMAGE_SIMPLE} />
      ) : (
        <Flex gap={16} style={{ maxHeight: 400, overflowY: 'auto' }} vertical>
          {renderRows(t.this_file, fileRows)}
          {renderRows(t.library, libraryRows)}
        </Flex>
      )}
    </Modal>
  );
};

export const showExportSymbolsModal = (): void => {
  const id = 'export-symbols-modal';

  if (isIdExist(id)) return;

  addDialogComponent(id, <ExportSymbolsModal onClose={() => popDialogById(id)} />);
};

export default ExportSymbolsModal;
