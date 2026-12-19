import type { ILang } from '@core/interfaces/ILang';

import type { tableParams } from './TableSetting';

type TableParams = (typeof tableParams)[number];
export function axisLabels(
  tLaserPanel: ILang['beambox']['right_panel']['laser_panel'],
  tInnerEngraving: ILang['inner_engraving_settings'],
) {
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

  return labels;
}
export function axisUnits(lengthUnit: string) {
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

  return units;
}
