import React, { useEffect } from 'react';

import { CloseOutlined } from '@ant-design/icons';
import { Button, ConfigProvider, Segmented } from 'antd';

import { useCanvasStore } from '@core/app/stores/canvas/canvasStore';
import { isInnerEngravingActive, useInnerEngravingActive } from '@core/helpers/addOn/innerEngraving';
import { getCompatColor } from '@core/helpers/designTokens';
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
  const innerEngraving = useInnerEngravingActive();

  // symbols are not available on the 3D canvas; the drawer may be open when the document turns to it
  useEffect(() => {
    if (innerEngraving) setDrawerMode('none');
  }, [innerEngraving, setDrawerMode]);

  return (
    <div className={styles.container}>
      <div className={styles.header}>
        <h2 className={styles.title}>{t.symbols}</h2>
        <Button
          className={styles['icon-button']}
          icon={<CloseOutlined />}
          onClick={() => setDrawerMode('none')}
          shape="circle"
          type="text"
        />
      </div>
      <div className={styles.body}>
        <ConfigProvider theme={{ components: { Segmented: { itemSelectedColor: getCompatColor('primary-blue') } } }}>
          <Segmented<SymbolsDrawerTab>
            block
            className={styles.segmented}
            onChange={(value) => useSymbolsDrawerStore.setState({ tab: value })}
            options={[
              { label: t.this_file, value: 'file' },
              { label: t.library, value: 'library' },
            ]}
            value={tab}
          />
        </ConfigProvider>
        {tab === 'file' ? <FileSymbols /> : <LibrarySymbols />}
      </div>
    </div>
  );
};

export default SymbolsDrawer;

/** Opens the drawer on `tab` (Edit > Symbols in This File opens it on the file tab) */
export const openSymbolsDrawer = (tab: SymbolsDrawerTab): void => {
  if (isInnerEngravingActive()) return;

  useSymbolsDrawerStore.setState({ tab });
  useCanvasStore.getState().setDrawerMode('symbols');
};
