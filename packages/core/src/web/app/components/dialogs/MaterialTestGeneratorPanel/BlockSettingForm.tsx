import React, { useId } from 'react';

import UnitInput from '@core/app/widgets/UnitInput';
import useI18n from '@core/helpers/useI18n';

import AxisGrid from './AxisGrid';
import type { BlockSetting } from './BlockSetting';
import { blockSettingParams, blockSettingScopes } from './BlockSetting';
import styles from './Form.module.scss';

interface Props {
  /** Head the two input groups 'Rows (Y)' and 'Columns (X)' (2D grid) instead of 'Columns' and 'Rows' */
  axisHeadings?: boolean;
  blockSetting: BlockSetting;
  className?: string;
  handleChange: (blockSetting: BlockSetting) => void;
  isInch: boolean;
}

type Scope = (typeof blockSettingScopes)[number];
type Param = (typeof blockSettingParams)[number];

export default function BlockSettingForm({
  axisHeadings = false,
  blockSetting,
  className,
  handleChange,
  isInch,
}: Props): React.JSX.Element {
  const t = useI18n();
  const lengthUnit = isInch ? 'in' : 'mm';
  const idPrefix = useId();
  const getHeadingId = (scope: Scope) => `${idPrefix}-heading-${scope}`;
  const getLabelId = (param: Param) => `${idPrefix}-${param}`;
  const getHeading = (scope: Scope): string => {
    const { material_test_generator: tMaterial } = t;

    // the 'column' scope sets the blocks down the grid (Y), the 'row' scope the blocks across it (X)
    if (axisHeadings) return scope === 'column' ? tMaterial.rows_y : tMaterial.columns_x;

    return tMaterial[scope === 'row' ? 'rows' : 'columns'];
  };
  const handleValueChange = (scope: Scope, param: Param, value: number) => {
    const { max, min } = blockSetting[scope][param];
    const committed = param === 'count' ? Math.round(value) : isInch ? value : Math.round(value * 10000) / 10000;

    handleChange({
      ...blockSetting,
      [scope]: {
        ...blockSetting[scope],
        [param]: { ...blockSetting[scope][param], value: Math.min(max, Math.max(min, committed)) },
      },
    });
  };

  const renderInput = (scope: Scope, param: Param) => {
    const setting = blockSetting[scope][param];
    const useInch = isInch && param !== 'count';

    return (
      <UnitInput
        addonAfter={param === 'count' ? '' : lengthUnit}
        aria-labelledby={`${getHeadingId(scope)} ${getLabelId(param)}`}
        className={styles.input}
        data-testid={`${scope}-${param}`}
        isInch={useInch}
        key={`${scope}-${param}`}
        max={setting.max}
        min={setting.min}
        onChange={(value) => handleValueChange(scope, param, value)}
        precision={param === 'count' ? 0 : 4}
        step={useInch ? 25.4 : 1}
        value={setting.value}
      />
    );
  };

  return (
    <AxisGrid
      axes={blockSettingScopes.map((scope) => ({ id: getHeadingId(scope), label: getHeading(scope) }))}
      className={className}
      rows={blockSettingParams.map((param) => ({
        cells: blockSettingScopes.map((scope) => renderInput(scope, param)),
        id: getLabelId(param),
        label: t.material_test_generator[param],
      }))}
      title={t.material_test_generator.block_settings}
    />
  );
}
