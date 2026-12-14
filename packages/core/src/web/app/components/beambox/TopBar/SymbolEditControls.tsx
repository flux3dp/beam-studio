import React, { useState } from 'react';

import { Button } from 'antd';
import { sprintf } from 'sprintf-js';

import alertCaller from '@core/app/actions/alert-caller';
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
    } catch (error) {
      // applySymbolEdit puts the canvas back itself; this only catches what it did not foresee. The
      // edit mode may still be on then, and Cancel stays available to leave it.
      console.error('Failed to apply the symbol edit', error);
      alertCaller.popUpError({
        message: sprintf(t.apply_failed, error instanceof Error ? error.message : String(error)),
      });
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
