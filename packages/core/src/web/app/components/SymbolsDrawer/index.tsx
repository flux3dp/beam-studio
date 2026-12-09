import React from 'react';

import { CloseOutlined } from '@ant-design/icons';
import { Button, Tabs } from 'antd';

import { useCanvasStore } from '@core/app/stores/canvas/canvasStore';
import useI18n from '@core/helpers/useI18n';

import FileSymbols from './FileSymbols';
import LibrarySymbols from './LibrarySymbols';
import type { SymbolsDrawerTab } from './store';
import { useSymbolsDrawerStore } from './store';
import styles from './SymbolsDrawer.module.scss';

/** The Symbols drawer of the left panel: this file and the library (docs/prd/symbol.md §4.1 S8–S12) */
const SymbolsDrawer = (): React.JSX.Element => {
  const { symbol: t } = useI18n();
  const setDrawerMode = useCanvasStore((state) => state.setDrawerMode);
  const tab = useSymbolsDrawerStore((state) => state.tab);

  return (
    <div className={styles.container}>
      <div className={styles.header}>
        <h2 className={styles.title}>{t.symbols}</h2>
        <Button icon={<CloseOutlined />} onClick={() => setDrawerMode('none')} shape="circle" type="text" />
      </div>
      <Tabs
        activeKey={tab}
        className={styles.tabs}
        destroyInactiveTabPane
        items={[
          { children: <FileSymbols />, key: 'file', label: t.this_file },
          { children: <LibrarySymbols />, key: 'library', label: t.library },
        ]}
        onChange={(key) => useSymbolsDrawerStore.setState({ tab: key as SymbolsDrawerTab })}
      />
    </div>
  );
};

export default SymbolsDrawer;

/** Opens the drawer on `tab` (Edit > Symbols in This File opens it on the file tab) */
export const openSymbolsDrawer = (tab: SymbolsDrawerTab): void => {
  useSymbolsDrawerStore.setState({ tab });
  useCanvasStore.getState().setDrawerMode('symbols');
};
