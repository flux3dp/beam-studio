import { LayerModule } from '@core/app/constants/layer-module/layer-modules';
import { workArea } from '@core/app/constants/workarea-constants';

import { hasLaserModule, sampleLimits } from './sampleLimits';

const standard = LayerModule.LASER_UNIVERSAL;

it('offers artwork coupons on every laser work area but skips the printer-only Miro UV', () => {
  expect(workArea.filter((model) => !hasLaserModule(model))).toEqual(['fuv1']);
});

it('matches the work area, source and curve limits used by the layer controls', () => {
  expect(sampleLimits('fbm1', standard, false, false).speed.max).toBe(300);
  expect(sampleLimits('fbb2', standard, false, false).speed.max).toBe(900);
  expect(sampleLimits('fhx2rf', standard, false, false).speed.max).toBe(2000);
  expect(sampleLimits('fhx2rf', standard, false, true).speed.max).toBe(50);
  expect(sampleLimits('fbm2', LayerModule.LASER_1064, false, false).speed.max).toBe(150);
  expect(sampleLimits('fpm1', standard, true, false).speed.max).toBe(10000);
  expect(sampleLimits('fpm1', standard, true, false).power.min).toBe(15.556);
  expect(sampleLimits('flv1', standard, false, false).speed.min).toBe(1);
});
