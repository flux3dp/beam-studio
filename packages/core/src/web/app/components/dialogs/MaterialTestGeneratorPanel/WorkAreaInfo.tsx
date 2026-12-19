import React from 'react';

import { QuestionCircleOutlined } from '@ant-design/icons';
import { Tooltip } from 'antd';

import useBoxgenWorkarea from '@core/app/components/boxgen/useBoxgenWorkarea';
import useI18n from '@core/helpers/useI18n';

import styles from './WorkAreaInfo.module.scss';

interface Props {
  isInch: boolean;
}

export default function WorkAreaInfo({ isInch }: Props): React.JSX.Element {
  const { boxgen: tBoxGen, global } = useI18n();

  const { workarea: workareaInfo } = useBoxgenWorkarea();
  const { decimal, unit, unitRatio } = isInch
    ? { decimal: 2, unit: 'in' as const, unitRatio: 25.4 }
    : { decimal: 0, unit: 'mm' as const, unitRatio: 1 };

  const width = (workareaInfo.canvasWidth / unitRatio).toFixed(decimal);
  const height = (workareaInfo.canvasHeight / unitRatio).toFixed(decimal);

  return (
    <div className={styles.workarea}>
      <Tooltip
        arrow={{ pointAtCenter: true }}
        placement="bottomLeft"
        title={`${global.width} ${width} ${unit} × ${global.height} ${height} ${unit}`}
      >
        <QuestionCircleOutlined className={styles.icon} />
      </Tooltip>
      <span>
        {tBoxGen.workarea} : {workareaInfo.label}{' '}
        <span className={styles.dimensions}>
          {`(${width} × ${height}\u00A0${unit}`}
          <sup>2</sup>)
        </span>
      </span>
    </div>
  );
}
