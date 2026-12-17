import { sprintf } from 'sprintf-js';

import alertCaller from '@core/app/actions/alert-caller';
import { dpmm } from '@core/app/actions/beambox/constant';
import dialogCaller from '@core/app/actions/dialog-caller';
import { addDialogComponent, isIdExist, popDialogById } from '@core/app/actions/dialog-controller';
import { isBitmap, originalUrl } from '@core/app/svgedit/bitmapInstances/model';
import selectionManager from '@core/app/svgedit/selection';
import { matrixToCanvas } from '@core/app/svgedit/text/curve/model';
import { getCurrentUser } from '@core/helpers/api/flux-id';
import i18n from '@core/helpers/i18n';
import { MAX_UPSCALE_INPUT_SIZE } from '@core/helpers/image-edit';
import { reportImageEditError } from '@core/helpers/image-edit-panel/useImageEditTask';
import { getLayerDpmm } from '@core/helpers/layer/layer-config-helper';
import { getObjectLayer } from '@core/helpers/layer/layer-helper';

import Curve from './Curve';
import RotaryWarped from './RotaryWarped';
import Sharpen from './Sharpen';
import UpscaleModal from './UpscaleModal';

const getProps = (elem?: SVGImageElement) => {
  const element = elem ?? selectionManager.getSelectedElements()[0];

  if (!element || !isBitmap(element)) return;

  const src = originalUrl(element);

  if (!src) return;

  return {
    element: element as SVGImageElement,
    src,
  };
};

export const showSharpenPanel = () => {
  if (isIdExist('sharpen-panel')) return;

  const data = getProps();

  if (!data) return;

  const { element, src } = data;
  const onClose = () => popDialogById('sharpen-panel');

  addDialogComponent('sharpen-panel', <Sharpen element={element} onClose={onClose} src={src} />);
};

export const showCurvePanel = () => {
  if (isIdExist('curve-panel')) return;

  const data = getProps();

  if (!data) return;

  const { element, src } = data;
  const onClose = () => popDialogById('curve-panel');

  addDialogComponent('curve-panel', <Curve element={element} onClose={onClose} src={src} />);
};

/** Checks size and login, works out the layer-DPI recommendation, then opens the upscale dialog. */
export const showUpscaleModal = async (elem?: SVGImageElement): Promise<void> => {
  const id = 'upscale-modal';

  if (isIdExist(id)) return;

  const data = getProps(elem);

  if (!data) return;

  const { element, src } = data;
  const current = () => element.isConnected && originalUrl(element) === src && !isIdExist(id);
  const image = new Image();

  try {
    await new Promise<void>((resolve, reject) => {
      image.onload = () => resolve();
      image.onerror = reject;
      image.src = src;
    });
  } catch (error) {
    if (current()) reportImageEditError(error);

    return;
  }

  if (!current()) return;

  const imageSize = { height: image.naturalHeight, width: image.naturalWidth };

  if (imageSize.width * imageSize.height > MAX_UPSCALE_INPUT_SIZE ** 2) {
    alertCaller.popUp({
      message: sprintf(
        i18n.lang.beambox.right_panel.object_panel.actions_panel.ai_upscale_too_large,
        MAX_UPSCALE_INPUT_SIZE,
        MAX_UPSCALE_INPUT_SIZE,
      ),
    });

    return;
  }

  if (!getCurrentUser()) {
    dialogCaller.showLoginDialog(undefined, false, {
      context: sprintf(
        i18n.lang.flux_id_login.ai_image_sign_in,
        i18n.lang.beambox.right_panel.object_panel.actions_panel.ai_upscale,
      ),
    });

    return;
  }

  const exportDpmm = getLayerDpmm(getObjectLayer(element)?.elem);

  // Layer DPI follows the placed image axes, not its untransformed SVG attributes.
  const { a, b, c, d } = matrixToCanvas(element);
  const requiredScale = Math.max(
    (Number(element.getAttribute('width')) * Math.hypot(a, b) * exportDpmm) / dpmm / imageSize.width,
    (Number(element.getAttribute('height')) * Math.hypot(c, d) * exportDpmm) / dpmm / imageSize.height,
  );

  addDialogComponent(
    id,
    <UpscaleModal
      element={element}
      imageSize={imageSize}
      onClose={() => popDialogById(id)}
      requiredScale={requiredScale}
    />,
  );
};

export const showRotaryWarped = (elem?: SVGImageElement): void => {
  if (isIdExist('rotary-warped')) return;

  let targetElem = elem;

  if (!targetElem) {
    const data = getProps();

    if (!data) return;

    targetElem = data.element;
  }

  if (!targetElem) return;

  addDialogComponent(
    'rotary-warped',
    <RotaryWarped elem={targetElem} onClose={() => popDialogById('rotary-warped')} />,
  );
};
