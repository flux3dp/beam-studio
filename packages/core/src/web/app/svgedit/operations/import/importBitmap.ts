import { modelsWithModules } from '@core/app/actions/beambox/constant';
import { printingModules } from '@core/app/constants/layer-module/layer-modules';
import workareaManager from '@core/app/svgedit/workarea';
import { isInnerEngravingActive } from '@core/helpers/addOn/innerEngraving';
import { getData } from '@core/helpers/layer/layer-config-helper';

import layerManager from '../../layer/layerManager';

import importPhotoPlane from './importPhotoPlane';
import readBitmapFile from './readBitmapFile';

// TODO: add unit test
const importBitmap = async (file: File): Promise<void> => {
  if (isInnerEngravingActive()) {
    await importPhotoPlane(file);

    return;
  }

  // Fit from the machine origin. A work area's expansion above y = 0 is outside this rectangle.
  const fit = { height: workareaManager.maxY, width: workareaManager.width };

  if (modelsWithModules.has(workareaManager.model)) {
    const currentLayer = layerManager.getCurrentLayerElement()!;

    if (printingModules.has(getData(currentLayer, 'module')!) && getData(currentLayer, 'fullcolor')) {
      await readBitmapFile(file, { fit, gray: false });

      return;
    }
  }

  await readBitmapFile(file, { fit });
};

export default importBitmap;
