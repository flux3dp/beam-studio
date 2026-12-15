import React, { useId, useLayoutEffect, useRef, useState } from 'react';

import { InfoCircleOutlined } from '@ant-design/icons';
import { Flex, Input, Segmented, Switch } from 'antd';
import { sprintf } from 'sprintf-js';

import { GeneratorWorkspace, PreviewHeading } from '@core/app/components/Generators/GeneratorDialog';
import GeneratorField from '@core/app/components/Generators/GeneratorField';
import UnitInput from '@core/app/widgets/UnitInput';
import useI18n from '@core/helpers/useI18n';
import browser from '@core/implementations/browser';

import styles from './QRCodeGenerator.module.scss';
import QRCodePreview from './QRCodePreview';
import type { QRcodeRef } from './QRCodePreview';
import { readQrMatrixSize } from './qrMatrixSize';
import type { ErrorLevel } from './sizeUtils';
import { DEFAULT_ERROR_LEVEL, formatLength, isLengthInRange, MIN_QR_SIDE_LENGTH, parseLength } from './sizeUtils';

interface Props {
  /** error correction level; kept by the caller when given */
  errorLevel?: ErrorLevel;
  isInch?: boolean;
  isInvert: boolean;
  /** whether the side length (`sideLength`) is a number inside its range */
  isSideLengthValid?: boolean;
  isVariable?: boolean;
  /** longest side length in mm, the shorter side of the work area */
  maxSideLength?: number;
  onErrorLevelChange?: (errorLevel: ErrorLevel) => void;
  /** called with the side length in mm while it is typed, or null when the text is not a number */
  onSideLengthChange?: (sideLength: null | number) => void;
  setIsInvert: (isInvert: boolean) => void;
  setText: (text: string) => void;
  /** side length of the imported code in mm */
  sideLength?: null | number;
  tabSlot?: React.ReactNode;
  text: string;
  variableSettings?: React.ReactNode;
}

const errorOptions: Array<{ label: string; value: ErrorLevel }> = [
  { label: '7%', value: 'L' },
  { label: '15%', value: 'M' },
  { label: '25%', value: 'Q' },
  { label: '30%', value: 'H' },
];

const QRCodeGenerator = ({
  errorLevel: controlledErrorLevel,
  isInch = false,
  isInvert,
  isSideLengthValid = true,
  isVariable = false,
  maxSideLength = Number.MAX_SAFE_INTEGER,
  onErrorLevelChange,
  onSideLengthChange,
  ref,
  setIsInvert,
  setText,
  sideLength = null,
  tabSlot,
  text,
  variableSettings,
}: Props & { ref?: React.Ref<QRcodeRef> }) => {
  const { code_generator: tCode, qr_code_generator: t } = useI18n();
  const [localErrorLevel, setLocalErrorLevel] = React.useState<ErrorLevel>(DEFAULT_ERROR_LEVEL);
  const errorLevel = controlledErrorLevel ?? localErrorLevel;
  const setErrorLevel = onErrorLevelChange ?? setLocalErrorLevel;
  const [isSideLengthTouched, setIsSideLengthTouched] = useState(false);
  const sideLengthId = useId();
  const unit = isInch ? 'in' : 'mm';
  const showSideLengthError = isSideLengthTouched && !isSideLengthValid;
  const previewRef = useRef<HTMLDivElement>(null);
  const [moduleCount, setModuleCount] = useState<null | number>(null);
  const moduleSizeId = `${sideLengthId}-module-size`;
  const canMeasure =
    !isVariable &&
    !!text.trim() &&
    isSideLengthValid &&
    isLengthInRange(sideLength, MIN_QR_SIDE_LENGTH, maxSideLength, isInch);

  useLayoutEffect(() => {
    const svg = canMeasure ? previewRef.current?.querySelector<SVGSVGElement>('svg[role="img"]') : null;

    setModuleCount(readQrMatrixSize(svg, isInvert));
  }, [canMeasure, errorLevel, isInvert, text]);

  const moduleSize =
    canMeasure && moduleCount && sideLength !== null
      ? (sideLength / moduleCount / (isInch ? 25.4 : 1)).toFixed(isInch ? 4 : 2)
      : null;

  return (
    <GeneratorWorkspace
      preview={
        <div className={styles.preview} ref={previewRef}>
          <PreviewHeading />
          <QRCodePreview errorLevel={errorLevel} isInvert={isInvert} ref={ref} value={text} />
        </div>
      }
    >
      {tabSlot}
      <GeneratorField id={`${sideLengthId}-content`} label={tCode.content}>
        {(control) => (
          <Input.TextArea
            {...control}
            className={styles.input}
            maxLength={200}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => e.stopPropagation()}
            placeholder={t.placeholder}
            rows={4}
            showCount
            value={text}
          />
        )}
      </GeneratorField>
      {onSideLengthChange && (
        <div className={styles.field}>
          <label className={styles.label} htmlFor={`${sideLengthId}-input`} id={`${sideLengthId}-label`}>
            {t.side_length}
          </label>
          <UnitInput
            addonAfter={unit}
            aria-describedby={showSideLengthError ? `${sideLengthId}-error` : undefined}
            aria-invalid={showSideLengthError}
            changeOnBlur={false}
            className={styles['side-length']}
            clipValue={false}
            containerClassName={styles['side-length']}
            // uncontrolled: an empty or out-of-range value stays as typed until it is corrected
            defaultValue={sideLength ?? undefined}
            id={`${sideLengthId}-input`}
            isInch={isInch}
            max={maxSideLength}
            min={MIN_QR_SIDE_LENGTH}
            onBlur={() => setIsSideLengthTouched(true)}
            onChange={(value) => onSideLengthChange(value)}
            onInput={(value) => onSideLengthChange(parseLength(value, isInch))}
            onKeyDown={(e) => e.stopPropagation()}
            precision={isInch ? 4 : 2}
            status={showSideLengthError ? 'error' : undefined}
            step={isInch ? 0.254 : 1}
          />
          {showSideLengthError && (
            <div className={styles.error} id={`${sideLengthId}-error`}>
              {sprintf(
                tCode.dimension_range,
                formatLength(MIN_QR_SIDE_LENGTH, isInch),
                formatLength(maxSideLength, isInch),
                unit,
              )}
            </div>
          )}
        </div>
      )}
      <div className={styles.field}>
        <div className={styles.label}>
          {t.error_tolerance}
          <InfoCircleOutlined onClick={() => browser.open(t.error_tolerance_link)} />
        </div>
        <Segmented<ErrorLevel>
          aria-describedby={moduleSize ? moduleSizeId : undefined}
          aria-label={t.error_tolerance}
          block
          onChange={setErrorLevel}
          options={errorOptions}
          value={errorLevel}
        />
        {moduleSize && (
          <output className={styles['module-size']} id={moduleSizeId}>
            {t.module_size}{' '}
            <bdi dir="ltr">
              ≈ {moduleSize} {unit} · {moduleCount} × {moduleCount}
            </bdi>
            <br />
            {t.test_scan}
          </output>
        )}
      </div>
      <Flex align="center" className={styles.toggle} justify="space-between">
        <span className={styles.label}>{t.invert}</span>
        <Switch checked={isInvert} onChange={() => setIsInvert(!isInvert)} />
      </Flex>
      {variableSettings}
    </GeneratorWorkspace>
  );
};

export default QRCodeGenerator;
