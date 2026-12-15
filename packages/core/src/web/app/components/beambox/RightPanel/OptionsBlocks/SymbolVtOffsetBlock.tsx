import React, { useState } from 'react';

import { ConfigProvider } from 'antd';

import { objectPanelInputTheme, selectTheme } from '@core/app/constants/antd-config';
import undoManager from '@core/app/svgedit/history/undoManager';
import { getInstanceVtOffset, setInstanceVtOffset } from '@core/app/svgedit/symbolDef/vtOffset';
import UnitInput from '@core/app/widgets/UnitInput';
import useI18n from '@core/helpers/useI18n';

import styles from './VariableTextBlock.module.scss';

interface SymbolVtOffsetBlockProps {
  /** every part of the selected instance */
  parts: SVGGElement[];
}

/**
 * The variable text offset of a symbol instance: what this instance adds to the offsets set in the
 * definition (docs/prd/symbol.md §5.8). Mount it with the instance id as key.
 */
const SymbolVtOffsetBlock = ({ parts }: SymbolVtOffsetBlockProps): React.JSX.Element => {
  const t = useI18n().symbol;
  const [value, setValue] = useState(() => getInstanceVtOffset(parts[0]));

  const onChange = (newValue: null | number) => {
    if (newValue === null) return;

    const cmd = setInstanceVtOffset(parts, newValue);

    if (cmd) undoManager.addCommandToHistory(cmd);

    setValue(newValue);
  };

  return (
    <ConfigProvider theme={selectTheme}>
      <div className={styles['option-block']}>
        <div className={styles.label}>{t.vt_offset_instance}</div>
        <UnitInput
          className={styles.input}
          controls={false}
          id="symbol-instance-vt-offset"
          min={0}
          onChange={onChange}
          precision={0}
          theme={objectPanelInputTheme}
          underline
          value={value}
        />
      </div>
    </ConfigProvider>
  );
};

export default SymbolVtOffsetBlock;
