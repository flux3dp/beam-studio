import React from 'react';

import classNames from 'classnames';

import { useIsMobile } from '@core/app/stores/screenStore';
import useI18n from '@core/helpers/useI18n';

import type { PuzzleTypeConfig, ShapeType } from '../types';
import { resolveTypeName } from '../utils';

import styles from './TypeSelector.module.scss';

interface TypeSelectorProps {
  currentTypeId: ShapeType;
  onTypeChange: (typeId: ShapeType) => void;
  puzzleTypes: PuzzleTypeConfig[];
}

const TypeSelector = ({ currentTypeId, onTypeChange, puzzleTypes }: TypeSelectorProps): React.JSX.Element => {
  const { puzzle_generator: t } = useI18n();
  const isMobile = useIsMobile();

  return (
    <div className={classNames(styles['type-selector'], { [styles.mobile]: isMobile })}>
      {puzzleTypes.map((puzzleType) => (
        <button
          aria-pressed={puzzleType.id === currentTypeId}
          className={classNames(styles['type-item'], {
            [styles.selected]: puzzleType.id === currentTypeId,
          })}
          key={puzzleType.id}
          onClick={() => onTypeChange(puzzleType.id)}
          title={resolveTypeName(t, puzzleType.nameKey)}
          type="button"
        >
          {puzzleType.thumbnail ? (
            <img alt={resolveTypeName(t, puzzleType.nameKey)} src={puzzleType.thumbnail} />
          ) : (
            <div className={styles.placeholder}>{resolveTypeName(t, puzzleType.nameKey)}</div>
          )}
        </button>
      ))}
    </div>
  );
};

TypeSelector.displayName = 'TypeSelector';

export default TypeSelector;
