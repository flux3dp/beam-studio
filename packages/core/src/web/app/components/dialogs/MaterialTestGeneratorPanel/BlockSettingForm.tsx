import React, { useId } from 'react';

import { Flex } from 'antd';

import UnitInput from '@core/app/widgets/UnitInput';
import useI18n from '@core/helpers/useI18n';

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

    handleChange({
      ...blockSetting,
      [scope]: {
        ...blockSetting[scope],
        [param]: { ...blockSetting[scope][param], value: Math.min(max, Math.max(min, value)) },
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
        precision={useInch ? 4 : 0}
        step={useInch ? 25.4 : 1}
        value={setting.value}
      />
    );
  };

  const renderColumn = (scope: Scope) => (
    <Flex aria-labelledby={getHeadingId(scope)} gap="8px" justify="space-between" key={scope} role="group" vertical>
      <div className={styles['sub-title']} id={getHeadingId(scope)}>
        {getHeading(scope)}
      </div>
      {blockSettingParams.map((param) => renderInput(scope, param))}
    </Flex>
  );

  return (
    <Flex className={className} justify="space-between">
      <Flex gap="8px" justify="space-between" vertical>
        <div className={styles.title}>{t.material_test_generator.block_settings}</div>
        {blockSettingParams.map((param) => (
          <div className={styles.label} id={getLabelId(param)} key={param}>
            {t.material_test_generator[param]}
          </div>
        ))}
      </Flex>

      <Flex className={styles.inputs} gap="20px" justify="flex-end">
        {blockSettingScopes.map(renderColumn)}
      </Flex>
    </Flex>
  );
}
