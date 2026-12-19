import React, { useEffect, useId, useMemo } from 'react';

import { promarkModels } from '@core/app/actions/beambox/constant';
import type { LaserType } from '@core/app/constants/promark-constants';
import type { WorkAreaModel } from '@core/app/constants/workarea-constants';
import Select from '@core/app/widgets/AntdSelect';
import UnitInput from '@core/app/widgets/UnitInput';
import useI18n from '@core/helpers/useI18n';

import AxisGrid from './AxisGrid';
import styles from './Form.module.scss';
import type { Detail, tableParams, TableSetting } from './TableSetting';

interface Props {
  /** Head the two input groups 'Rows (Y)' and 'Columns (X)' (2D grid) instead of 'Columns' and 'Rows' */
  axisHeadings?: boolean;
  blockOption?: 'cut' | 'engrave';
  className?: string;
  handleChange: (tableSetting: TableSetting) => void;
  isInch: boolean;
  laserType?: LaserType;
  tableSetting: TableSetting;
  workarea?: WorkAreaModel;
}

type TableParams = (typeof tableParams)[number];

/** Params of the fill, which only an engraved (filled) block has. */
const ENGRAVE_ONLY_PARAMS = new Set(['fillDwellTime', 'fillInterleave', 'fillInterval']);

export default function TableSettingForm({
  axisHeadings = false,
  blockOption,
  className,
  handleChange,
  isInch,
  laserType,
  tableSetting,
  workarea,
}: Props): React.JSX.Element {
  const {
    beambox: {
      right_panel: { laser_panel: tLaserPanel },
    },
    inner_engraving_settings: tInnerEngraving,
    material_test_generator: tMaterial,
  } = useI18n();
  const lengthUnit = isInch ? 'in' : 'mm';
  const idPrefix = useId();
  const rowLabelIds = { max: `${idPrefix}-max`, min: `${idPrefix}-min`, parameter: `${idPrefix}-parameter` };
  const getHeading = (index: number): string => {
    if (axisHeadings) return index ? tMaterial.columns_x : tMaterial.rows_y;

    return index ? tMaterial.rows : tMaterial.columns;
  };
  const { options, settingEntries } = useMemo(() => {
    // Only the table parameters are valid axes, independent of other laser panel fields.
    const labels: Record<TableParams, string> = {
      dottingTime: tLaserPanel.dottingTime,
      fillDwellTime: tLaserPanel.fill_dwell,
      fillInterleave: tLaserPanel.fill_interleave,
      fillInterval: tLaserPanel.fill_interval,
      frequency: tLaserPanel.frequency,
      pointSpacing: tInnerEngraving.point_spacing,
      pulseWidth: tLaserPanel.pulse_width,
      qPulseWidth: tLaserPanel.q_pulse_width,
      repeat: tLaserPanel.repeat,
      speed: tLaserPanel.speed,
      strength: tLaserPanel.strength,
    };
    const settingEntries = Object.entries(tableSetting) as Array<[TableParams, Detail]>;

    return {
      options: settingEntries
        .filter(([key]) => blockOption === 'engrave' || !ENGRAVE_ONLY_PARAMS.has(key))
        .map(([value]) => ({ label: labels[value], value })),
      settingEntries,
    };
  }, [blockOption, tInnerEngraving, tLaserPanel, tableSetting]);

  const handleOptionChange = () => {
    const availableOptions = new Set(options.map(({ value }) => value));
    const invalidEntries = settingEntries.filter(([key, { selected }]) => !availableOptions.has(key) && selected !== 2);

    if (!invalidEntries.length) {
      return;
    }

    const modifiedTableSetting = structuredClone(tableSetting);

    // swap the selected value of invalid entries with the first available option
    invalidEntries.forEach(([key, { selected }]) => {
      const current = modifiedTableSetting[key];
      const replacement = options
        .map(({ value }) => modifiedTableSetting[value])
        .find((detail) => detail?.selected === 2);

      if (!current || !replacement) return;

      current.selected = 2;
      replacement.selected = selected;
    });

    handleChange(modifiedTableSetting);
  };

  const handleBlockOptionChange = (value: 'cut' | 'engrave') => {
    // for promark models, when blockOption is 'cut', fillInterval should be set to default value
    if (promarkModels.has(workarea) || value === 'cut') {
      handleOptionChange();
    }
  };

  useEffect(() => {
    handleBlockOptionChange(blockOption);
    // eslint-disable-next-line hooks/exhaustive-deps
  }, [blockOption, laserType, workarea]);

  const handleSelectChange = (value: string, index: number) => {
    const currentKey = settingEntries.find(([, { selected }]) => selected === index)?.[0];

    if (!currentKey) {
      return;
    }

    handleChange({
      ...tableSetting,
      [currentKey]: { ...tableSetting[currentKey], selected: tableSetting[value].selected },
      [value]: { ...tableSetting[value], selected: index },
    });
  };

  const handleValueChange = (key: TableParams, prefix: 'max' | 'min', value: number) => {
    const { max, min } = tableSetting[key];
    const limitValue = (v: number) => {
      const rangedValue = Math[prefix](v, tableSetting[key][prefix === 'min' ? 'maxValue' : 'minValue']);

      return Math.min(max, Math.max(min, rangedValue));
    };

    handleChange({
      ...tableSetting,
      [key]: { ...tableSetting[key], [`${prefix}Value`]: limitValue(value) },
    });
  };

  const axes = [0, 1].map((index) => ({ id: `${idPrefix}-heading-${index}`, label: getHeading(index) }));
  const units: Partial<Record<TableParams, string>> = {
    dottingTime: 'us',
    fillDwellTime: 'us',
    fillInterval: 'mm',
    frequency: 'kHz',
    pointSpacing: 'mm',
    pulseWidth: 'ns',
    qPulseWidth: 'us',
    speed: `${lengthUnit}/s`,
    strength: '%',
  };
  const rows = (['parameter', 'min', 'max'] as const).map((prefix) => ({
    cells: axes.map(({ id: headingId }, index) => {
      const [key, detail] = settingEntries.find(([, entry]) => entry.selected === index)!;
      const useInch = isInch && key === 'speed';

      if (prefix === 'parameter') {
        return (
          <Select
            aria-labelledby={`${headingId} ${rowLabelIds.parameter}`}
            className={styles.input}
            labelRender={({ label }) => <span title={String(label)}>{label}</span>}
            onChange={(value) => handleSelectChange(value, index)}
            options={options}
            value={key}
          />
        );
      }

      const precision = useInch || detail.allowDecimal ? 4 : Number.isInteger(detail.min) ? 0 : 1;
      const step = detail.allowDecimal ? 0.0001 : useInch ? 25.4 : 1;

      return (
        <UnitInput
          addonAfter={units[key] ?? ''}
          aria-labelledby={`${headingId} ${rowLabelIds[prefix]}`}
          className={styles.input}
          data-testid={`${prefix}-${key}`}
          isInch={useInch}
          key={`${prefix}-${key}`}
          max={detail.max}
          min={detail.min}
          onChange={(value) => {
            if (value != null) handleValueChange(key, prefix, precision === 0 ? Math.round(value) : value);
          }}
          precision={precision}
          step={step}
          value={detail[`${prefix}Value`]}
        />
      );
    }),
    id: rowLabelIds[prefix],
    label: tMaterial[prefix],
  }));

  return <AxisGrid axes={axes} className={className} rows={rows} title={tMaterial.table_settings} />;
}
