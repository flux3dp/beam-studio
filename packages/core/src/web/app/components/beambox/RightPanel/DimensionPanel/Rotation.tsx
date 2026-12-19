import React, { memo, useCallback, useEffect, useMemo, useRef } from 'react';

import classNames from 'classnames';

import { objectPanelInputTheme } from '@core/app/constants/antd-config';
import DimensionPanelIcons from '@core/app/icons/dimension-panel/DimensionPanelIcons';
import { useIsMobile } from '@core/app/stores/screenStore';
import UnitInput from '@core/app/widgets/UnitInput';
import { evaluateExpression, PLAIN_NUMBER } from '@core/helpers/evaluateExpression';
import eventEmitterFactory from '@core/helpers/eventEmitterFactory';
import useI18n from '@core/helpers/useI18n';

import ObjectPanelItem from '../ObjectPanelItem';

import styles from './DimensionPanel.module.scss';

interface Props {
  onChange: (value: number, addToHistory?: boolean) => void;
  onPreviewStart?: () => () => void;
  value: number;
}

const Rotation = ({ onChange, onPreviewStart, value }: Props): React.JSX.Element => {
  const inputRef = useRef<HTMLInputElement>(null);
  const objectPanelEventEmitter = useMemo(() => eventEmitterFactory.createEventEmitter('object-panel'), []);
  const isMobile = useIsMobile();
  const i18n = useI18n();
  const t = i18n.topbar.menu;
  const previewRef = useRef<null | { original: number; restore: () => void }>(null);

  useEffect(() => {
    const handler = (newValues?: { rotation?: number }) => {
      if (newValues?.rotation !== undefined && inputRef.current) {
        inputRef.current.value = newValues.rotation.toFixed(2);
      }
    };

    objectPanelEventEmitter.on('UPDATE_DIMENSION_VALUES', handler);

    return () => {
      objectPanelEventEmitter.removeListener('UPDATE_DIMENSION_VALUES', handler);
    };
  }, [objectPanelEventEmitter]);

  const onPreview = useCallback(
    (val: null | number) => {
      if (val === null) return;

      if (!previewRef.current) {
        previewRef.current = { original: value, restore: onPreviewStart?.() ?? (() => onChange(value, false)) };
      }

      onChange(val, false);
    },
    [onChange, onPreviewStart, value],
  );
  const onChangeComplete = useCallback(
    (val: null | number) => {
      if (val === null) return;

      previewRef.current?.restore();
      previewRef.current = null;

      onChange(val, true);
    },
    [onChange],
  );

  const cancelPreview = () => {
    if (!previewRef.current) return;

    const { original, restore } = previewRef.current;

    previewRef.current = null;
    restore();

    if (inputRef.current) inputRef.current.value = original.toFixed(2);
  };

  const finishPreview = () => {
    const input = inputRef.current;

    if (!input || !previewRef.current) return;

    // While typing an expression its numeric prefix has already rotated the artwork.
    const raw = input.value
      .trim()
      .replace(/(?:deg|°)$/i, '')
      .trim()
      .replaceAll(',', '.');
    const result = PLAIN_NUMBER.test(raw) ? Number(raw) : evaluateExpression(raw);

    if (!Number.isFinite(result)) {
      cancelPreview();

      return;
    }

    onChangeComplete(value);
  };

  if (isMobile) {
    return (
      <ObjectPanelItem.Number
        id="rotate"
        label={t.rotate}
        unit="degree"
        updateValue={onChangeComplete}
        value={value || 0}
      />
    );
  }

  return (
    <div
      className={styles.dimension}
      onKeyDownCapture={(evt) => {
        if (evt.key !== 'Escape' || evt.nativeEvent.isComposing || !previewRef.current) return;

        cancelPreview();
      }}
    >
      <div aria-hidden className={classNames(styles.label, styles.img)}>
        <DimensionPanelIcons.Rotate />
      </div>
      <UnitInput
        allowExpression
        aria-label={i18n.beambox.right_panel.object_panel.dimension.rotation}
        cancelOnEscape
        className={styles.input}
        containerClassName={styles.field}
        controls={false}
        displayFractionDigits={2}
        fireOnChange
        id="rotate"
        onBlur={finishPreview}
        onChange={onPreview}
        onPressEnter={finishPreview}
        precision={2}
        ref={inputRef}
        theme={objectPanelInputTheme}
        underline
        unit="deg"
        value={value || 0}
      />
    </div>
  );
};

export default memo(Rotation);
