import React, { useEffect, useId, useMemo, useRef, useState } from 'react';

import type { RefSelectProps } from 'antd';
import { Checkbox, Input, Modal, Select } from 'antd';
import { sprintf } from 'sprintf-js';

import { toBcp47 } from '@core/helpers/locale-codes';
import useI18n from '@core/helpers/useI18n';

import { Endpoints } from './Endpoints';
import styles from './index.module.scss';
import type { EndpointRow } from './inspectEndpoints';
import type { DxfDrawingSize, DxfUnitChoice } from './utils';
import {
  DXF_UNIT_FACTORS,
  getDecimalSeparator,
  INSUNITS_CUSTOM_MM,
  INSUNITS_TO_UNIT,
  isMeasurable,
  parseScale,
  UNIT_ORDER,
} from './utils';

export type { DxfDrawingSize } from './utils';

export interface DxfUnitSelection {
  /** Millimetres per drawing unit */
  factor: number;
  includeText?: boolean;
  omitCenterlines: boolean;
}

export interface DxfUnitDialogProps {
  /** Extent of the drawing in drawing units, or null when it could not be measured */
  bbox: DxfDrawingSize | null;
  /** Extent if the outlying construction lines are excluded */
  centerlines?: { bbox?: DxfDrawingSize; count: number };
  endpoints?: EndpointRow[];
  excluded?: string;
  /** The file's $INSUNITS header value, if any */
  insunits?: number;
  onCancel: () => void;
  onOk: (selection: DxfUnitSelection) => void;
  /** Extents including visible text. A null geometry bbox means the drawing only contains labels. */
  text?: { bbox: DxfDrawingSize; count: number; reduced?: DxfDrawingSize };
}

const DxfUnitDialog = ({
  bbox,
  centerlines,
  endpoints,
  excluded,
  insunits,
  onCancel,
  onOk,
  text,
}: DxfUnitDialogProps): React.JSX.Element => {
  const lang = useI18n();
  const t = lang.beambox.popup.import_dxf;
  const locale = toBcp47();
  const decimalSeparator = useMemo(() => getDecimalSeparator(locale), [locale]);
  const numberFormat = useMemo(() => {
    try {
      return new Intl.NumberFormat(locale, { maximumSignificantDigits: 6 });
    } catch {
      return new Intl.NumberFormat('en', { maximumSignificantDigits: 6 });
    }
  }, [locale]);
  const headerUnit = insunits === undefined ? undefined : INSUNITS_TO_UNIT[insunits];
  const headerScale = insunits === undefined ? undefined : INSUNITS_CUSTOM_MM[insunits];
  const [unit, setUnit] = useState<DxfUnitChoice>(headerUnit ?? (headerScale ? 'custom' : 'mm'));
  const [hasPickedUnit, setHasPickedUnit] = useState(false);
  const [includeText, setIncludeText] = useState(!!text && !bbox);
  const [omitCenterlines, setOmitCenterlines] = useState(false);
  const [customText, setCustomText] = useState<null | string>(headerScale?.replace('.', decimalSeparator) ?? null);
  const isSettledRef = useRef(false);
  const selectRef = useRef<RefSelectProps>(null);
  const idPrefix = useId();
  const selectId = `${idPrefix}-unit`;
  const hintId = `${idPrefix}-hint`;
  const customId = `${idPrefix}-custom`;
  const errorId = `${idPrefix}-error`;

  const factor = unit === 'custom' ? parseScale(customText ?? '', decimalSeparator) : DXF_UNIT_FACTORS[unit];
  const fullSize = includeText && text ? text.bbox : bbox;
  const reducedSize = includeText && text ? text.reduced : centerlines?.bbox;
  const extent = omitCenterlines && reducedSize ? reducedSize : fullSize;
  const size =
    factor !== null && isMeasurable(extent) ? { height: extent.height * factor, width: extent.width * factor } : null;
  const isValid = factor !== null && (!size || (Number.isFinite(size.width) && Number.isFinite(size.height)));
  const showHint = !headerUnit && !headerScale && !hasPickedUnit;

  // After the Modal has opened (and moved focus into itself), start on the unit picker
  useEffect(() => {
    selectRef.current?.focus();
  }, []);

  const handleUnitSelect = (value: DxfUnitChoice) => {
    setHasPickedUnit(true);

    if (value === 'custom' && customText === null) {
      // start from the scale the user was looking at
      const previous = unit === 'custom' ? 1 : DXF_UNIT_FACTORS[unit];

      setCustomText(String(previous).replace('.', decimalSeparator));
    }

    setUnit(value);
  };

  const handleOk = () => {
    if (isSettledRef.current || !isValid || factor === null) return;

    isSettledRef.current = true;
    onOk({ factor, ...(text && { includeText }), omitCenterlines: omitCenterlines && !!reducedSize });
  };

  const handleCancel = () => {
    if (isSettledRef.current) return;

    isSettledRef.current = true;
    onCancel();
  };

  return (
    <Modal
      cancelText={lang.alert.cancel}
      centered
      maskClosable={false}
      okButtonProps={{ disabled: !isValid }}
      okText={lang.alert.ok}
      onCancel={handleCancel}
      onOk={handleOk}
      open
      title={t.title}
    >
      <div className={styles.container}>
        <div className={styles.field}>
          <label htmlFor={selectId}>{t.drawing_unit}</label>
          <Select<DxfUnitChoice>
            aria-describedby={showHint ? hintId : undefined}
            className={styles.control}
            id={selectId}
            // onSelect, not onChange: picking the preselected unit is also an explicit choice
            onSelect={handleUnitSelect}
            options={UNIT_ORDER.map((value) => ({ label: t[value], value }))}
            ref={selectRef}
            showSearch={false}
            value={unit}
          />
          {showHint && (
            <div className={styles.hint} id={hintId}>
              {t.check_unit}
            </div>
          )}
        </div>
        {unit === 'custom' && (
          <div className={styles.field}>
            <label htmlFor={customId}>{t.custom_scale}</label>
            <Input
              aria-describedby={isValid ? undefined : errorId}
              aria-invalid={!isValid}
              className={styles.control}
              id={customId}
              inputMode="decimal"
              onChange={(e) => setCustomText(e.target.value)}
              onPressEnter={handleOk}
              status={isValid ? undefined : 'error'}
              value={customText ?? ''}
            />
            {!isValid && (
              <div className={styles.error} id={errorId}>
                {t.invalid_scale}
              </div>
            )}
          </div>
        )}
        {text && (
          <Checkbox checked={includeText} disabled={!bbox} onChange={(event) => setIncludeText(event.target.checked)}>
            {sprintf(t.include_text, text.count)}
          </Checkbox>
        )}
        {excluded && (
          <div className={styles.hint}>
            {t.excluded} {excluded}
          </div>
        )}
        {centerlines && reducedSize && (
          <Checkbox checked={omitCenterlines} onChange={(event) => setOmitCenterlines(event.target.checked)}>
            {sprintf(t.omit_centerlines, centerlines.count)}
          </Checkbox>
        )}
        <div aria-live="polite" className={styles.size}>
          {isValid && size ? sprintf(t.size, numberFormat.format(size.width), numberFormat.format(size.height)) : null}
        </div>
        {endpoints && <Endpoints factor={isValid ? factor : null} rows={endpoints} />}
      </div>
    </Modal>
  );
};

export default DxfUnitDialog;
