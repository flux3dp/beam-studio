import type { ReactNode } from 'react';
import React, { memo } from 'react';

import { CloseOutlined, StopOutlined } from '@ant-design/icons';
import classNames from 'classnames';

import useI18n from '@core/helpers/useI18n';

import grid from '../IconSelectorGrid.module.scss';

import styles from './SelectedItemSlot.module.scss';

interface SelectedItemSlotProps {
  /** Only shapes outside the preset grid need a separate thumbnail. */
  children?: ReactNode;
  onClear?: () => void;
}

const SelectedItemSlot = ({ children, onClear }: SelectedItemSlotProps): ReactNode => {
  const { clear } = useI18n().noun_project_panel;

  return (
    <button
      aria-disabled={!onClear}
      aria-label={clear}
      aria-pressed={!children && !onClear}
      className={classNames(grid.item, styles.clear, { [grid.selected]: !onClear || children })}
      onClick={onClear}
      title={clear}
      type="button"
    >
      {children ? (
        <>
          <span aria-hidden className={grid.icon}>
            {children}
          </span>
          <CloseOutlined aria-hidden className={styles.badge} />
        </>
      ) : (
        <StopOutlined aria-hidden />
      )}
    </button>
  );
};

SelectedItemSlot.displayName = 'SelectedItemSlot';

export default memo(SelectedItemSlot);
