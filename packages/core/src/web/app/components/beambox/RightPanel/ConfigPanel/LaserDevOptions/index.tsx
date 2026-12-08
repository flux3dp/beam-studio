import { memo } from 'react';

import isDev from '@core/helpers/is-dev';

import NumberBlock from '../NumberBlock';

import OneWayEngraving from './OneWayEngraving';

interface Props {
  /** false when one-way engraving is shown elsewhere */
  showOneWay?: boolean;
  type?: 'default' | 'modal' | 'panel-item';
}

const LaserDevOptions = ({ showOneWay = true, type = 'default' }: Props) => {
  if (!isDev()) return null;

  return (
    <>
      {showOneWay && <OneWayEngraving type={type} />}
      <NumberBlock
        configKey="travelSpeed"
        hasSlider
        id="travel-speed"
        max={4000}
        min={0}
        precision={0}
        title="Travel Speed"
        type={type}
        unit="mm/s"
      />
      <NumberBlock
        configKey="accX"
        hasSlider
        id="acc-x"
        max={50000}
        min={0}
        precision={0}
        title="Acc X"
        type={type}
        unit="mm/s²"
      />
      <NumberBlock
        configKey="accY"
        hasSlider
        id="acc-y"
        max={50000}
        min={0}
        precision={0}
        title="Acc Y"
        type={type}
        unit="mm/s²"
      />
    </>
  );
};

export default memo(LaserDevOptions);
