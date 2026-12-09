import React, { useState } from 'react';

import { Button } from 'antd';

import { applySymbolEdit, cancelSymbolEdit } from '@core/app/svgedit/symbolDef/editMode/session';
import useI18n from '@core/helpers/useI18n';

import styles from './SymbolEditControls.module.scss';

/** Takes the place of the machine controls while a symbol is edited (docs/prd/symbol.md §5.6) */
const SymbolEditControls = (): React.JSX.Element => {
  const { symbol: t } = useI18n();
  const [isApplying, setIsApplying] = useState(false);

  const apply = async () => {
    setIsApplying(true);

    try {
      await applySymbolEdit();
    } finally {
      setIsApplying(false);
    }
  };

  return (
    <div className={styles.controls} data-testid="symbol-edit-controls">
      <Button disabled={isApplying} onClick={cancelSymbolEdit}>
        {t.cancel_edit}
      </Button>
      <Button loading={isApplying} onClick={apply} type="primary">
        {t.apply}
      </Button>
    </div>
  );
};

export default SymbolEditControls;
