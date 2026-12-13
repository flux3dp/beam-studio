import { PWM_BITMAP } from '@core/app/svgedit/bitmapInstances/model';
import layerManager from '@core/app/svgedit/layer/layerManager';

const checkPwmImages = (layerNames: string[]): boolean =>
  layerNames.some((layerName: string) => {
    const layer = layerManager.getLayerElementByName(layerName);

    return Boolean(layer?.querySelector(PWM_BITMAP));
  });

export default checkPwmImages;
