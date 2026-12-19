import React from 'react';

import { LinkOutlined, PictureOutlined } from '@ant-design/icons';
import { Button } from 'antd';
import classNames from 'classnames';

import { useIsMobile } from '@core/app/stores/screenStore';
import { useStorageStore } from '@core/app/stores/storageStore';
import UnitInput from '@core/app/widgets/UnitInput';
import useI18n from '@core/helpers/useI18n';

import type { NestedStateKey, PuzzleState, PuzzleStateUpdate, PuzzleTypeConfig } from '../types';
import { resolveTypeName } from '../utils';

import styles from './OptionsPanel.module.scss';
import PropertyRenderer from './PropertyRenderer';
import { sampleImage } from './sampleImage';

interface OptionsPanelProps {
  onNestedStateChange: <K extends NestedStateKey>(key: K, updates: Partial<PuzzleState[K]>) => void;
  onStateChange: (updates: PuzzleStateUpdate) => void;
  state: PuzzleState;
  typeConfig: PuzzleTypeConfig;
}

const OptionsPanel = ({
  onNestedStateChange,
  onStateChange,
  state,
  typeConfig,
}: OptionsPanelProps): React.JSX.Element => {
  const { global, puzzle_generator: t } = useI18n();
  const isInch = useStorageStore((s) => s.isInch);
  const border = state.border.enabled ? 2 * state.border.width : 0;
  const piece = typeConfig.properties.find((p) => p.key === 'pieceSize');
  const field = (count: number, label: string) =>
    piece?.type === 'slider' && (
      <UnitInput
        addonAfter={isInch ? 'in' : 'mm'}
        aria-label={label}
        isInch={isInch}
        max={piece.max * count + border}
        min={piece.min * count + border}
        onChange={(value) => {
          if (value !== null) onStateChange({ pieceSize: (value - border) / count });
        }}
        precision={isInch ? 4 : 2}
        step={isInch ? 0.254 : 1}
        value={count * state.pieceSize + border}
      />
    );
  const isMobile = useIsMobile();

  return (
    <div className={classNames(styles['options-panel'], { [styles.mobile]: isMobile })}>
      <div className={styles['options-header']}>
        {resolveTypeName(t, typeConfig.nameKey)}
        {!state.image.dataUrl && (
          <Button
            icon={<PictureOutlined />}
            onClick={() => onNestedStateChange('image', { dataUrl: sampleImage(), enabled: true })}
            type="link"
          >
            {t.use_sample}
          </Button>
        )}
      </div>
      <div className={styles['options-content']}>
        <div className={styles.dimensions}>
          <label>
            {global.width}
            {field(state.columns, global.width)}
          </label>
          <LinkOutlined aria-hidden />
          <label>
            {global.height}
            {field(state.rows, global.height)}
          </label>
        </div>
        {typeConfig.properties.map((property) => (
          <PropertyRenderer
            key={property.key}
            onNestedStateChange={onNestedStateChange}
            onStateChange={onStateChange}
            property={property}
            state={state}
          />
        ))}
      </div>
    </div>
  );
};

OptionsPanel.displayName = 'OptionsPanel';

export default OptionsPanel;
