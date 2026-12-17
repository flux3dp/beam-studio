import React, { use, useCallback, useEffect, useMemo, useRef } from 'react';

import { promarkModels } from '@core/app/actions/beambox/constant';
import DepthBlock from '@core/app/components/beambox/RightPanel/OptionsBlocks/ImageOptions/DepthBlock';
import GradientBlock from '@core/app/components/beambox/RightPanel/OptionsBlocks/ImageOptions/GradientBlock';
import PwmBlock from '@core/app/components/beambox/RightPanel/OptionsBlocks/ImageOptions/PwmBlock';
import ThresholdBlock from '@core/app/components/beambox/RightPanel/OptionsBlocks/ImageOptions/ThresholdBlock';
import { useIsMobile } from '@core/app/stores/screenStore';
import { writableBitmap } from '@core/app/svgedit/bitmapInstances/changes';
import { bitmapSource, originalUrl } from '@core/app/svgedit/bitmapInstances/model';
import history from '@core/app/svgedit/history/history';
import undoManager from '@core/app/svgedit/history/undoManager';
import selectionManager from '@core/app/svgedit/selection';
import { isPhotoPlaneProjection } from '@core/app/svgedit/stl/getters';
import { photoPlaneEvents } from '@core/app/svgedit/stl/photoPlane';
import { setHref } from '@core/app/svgedit/utils/href';
import { useInnerEngravingActive } from '@core/helpers/addOn/innerEngraving';
import { useAsyncTask } from '@core/helpers/hooks/useAsyncTask';
import useWorkarea from '@core/helpers/hooks/useWorkarea';
import { trackBitmapProcessing } from '@core/helpers/image/bitmapProcessing';
import ImageData from '@core/helpers/image-data';
import { reportImageEditError } from '@core/helpers/image-edit-panel/useImageEditTask';
import type { IBatchCommand } from '@core/interfaces/IHistory';

import { ObjectPanelContext } from '../../contexts/ObjectPanelContext';
import ObjectPanelController from '../../contexts/ObjectPanelController';

import styles from './ImageOptions.module.scss';

// Canvas dimensions truncate. Preserve a whole pixel after a round trip through a locked ratio.
const pixelSize = (size: null | string) => {
  const value = Number.parseFloat(size || '0');

  return Math.abs(value - Math.round(value)) < 1e-7 ? Math.round(value) : value;
};

const getCacheIndex = (isShading: boolean, threshold: number) => (isShading ? 0 : threshold);

interface Props {
  elem: Element;
}

const ImageOptions = ({ elem }: Props): React.ReactNode => {
  const isMobile = useIsMobile();
  const isInnerEngravingMode = useInnerEngravingActive();
  const { updateObjectPanel } = use(ObjectPanelContext);
  // thresholdCache: index 0 means gradient, 1-255 means threshold value
  const thresholdCache = useRef(Array.from<null | string>({ length: 256 }).fill(null));
  const { checkIsLatestCall, getNextCallID } = useAsyncTask();
  const elemRef = useRef(-1);
  const cachedSource = useRef('');
  const workarea = useWorkarea();
  const isPromark = useMemo(() => promarkModels.has(workarea), [workarea]);
  const isGradient = elem.getAttribute('data-shading') === 'true';
  const threshold = Number.parseInt(elem.getAttribute('data-threshold') ?? '128', 10) || 128;

  useEffect(() => {
    elemRef.current = getNextCallID();
    cachedSource.current = originalUrl(elem);
    thresholdCache.current = Array.from<null | string>({ length: 256 }).fill(null);
    thresholdCache.current[getCacheIndex(isGradient, threshold)] =
      bitmapSource(elem)?.getAttribute('xlink:href') ?? null;
    // eslint-disable-next-line hooks/exhaustive-deps
  }, [elem]);

  const changeAttribute = useCallback(
    (changes: { [key: string]: boolean | number | string }): void => {
      if (changes['xlink:href'] === '') return;

      const batchCommand: IBatchCommand = new history.BatchCommand('Image Option Panel');
      const target = changes['xlink:href'] ? writableBitmap(elem, batchCommand) : elem;
      const setAttribute = (key: string, value: boolean | number | string) => {
        undoManager.beginUndoableChange(key, [target]);

        if (key === 'xlink:href' && isPhotoPlaneProjection(elem)) {
          // the 3D canvas reads the texture through the namespaced href
          setHref(elem as SVGElement, String(value));
          photoPlaneEvents.emit('texture-changed', elem.id, String(value));
        } else {
          target.setAttribute(key, value as string);
        }

        const cmd = undoManager.finishUndoableChange();

        if (!cmd.isEmpty()) {
          batchCommand.addSubCommand(cmd);
        }
      };
      const keys = Object.keys(changes);

      for (let i = 0; i < keys.length; i += 1) {
        const key = keys[i];

        setAttribute(key, changes[key]);
      }

      if (changes['data-pwm']) {
        ObjectPanelController.events.emit('pwm-changed');
        batchCommand.onAfter = () => {
          ObjectPanelController.events.emit('pwm-changed');
        };
      }

      if (!batchCommand.isEmpty()) {
        undoManager.addCommandToHistory(batchCommand);
      }

      if (target !== elem) selectionManager.selectOnly([target as SVGElement], true);

      // Force update this component
      updateObjectPanel();
    },
    [elem, updateObjectPanel],
  );

  const generateImageData = useCallback(
    async (isShading: boolean, threshold: number): Promise<string> => {
      const source = originalUrl(elem);

      // Replacement and undo can change pixels while keeping the same SVG node.
      if (source !== cachedSource.current) {
        cachedSource.current = source;
        thresholdCache.current.fill(null);
        elemRef.current = getNextCallID();
      }

      const callID = elemRef.current;
      const index = getCacheIndex(isShading, threshold);

      if (thresholdCache.current[index]) return thresholdCache.current[index];

      const rendering = new Promise<string>((resolve, reject) => {
        ImageData(source, {
          grayscale: {
            is_rgba: true,
            is_shading: isShading,
            is_svg: false,
            threshold,
          },
          height: pixelSize(elem.getAttribute('height')),
          onComplete: (result) => {
            resolve(result.pngBase64);
          },
          onError: reject,
          width: pixelSize(elem.getAttribute('width')),
        }).catch(reject);
      });

      const pngBase64 = await trackBitmapProcessing(elem, rendering).catch((error) => {
        reportImageEditError(error);

        return '';
      });

      if (source !== originalUrl(elem)) return '';

      if (checkIsLatestCall(callID)) {
        thresholdCache.current[index] = pngBase64;
      }

      return pngBase64;
    },
    [elem, checkIsLatestCall, getNextCallID],
  );

  const content = useMemo(() => {
    const blocks = [
      <GradientBlock
        changeAttribute={changeAttribute}
        generateImageData={generateImageData}
        isGradient={isGradient}
        key="gradient"
      />,
    ];

    if (isGradient) {
      if (isPromark) {
        if (!isMobile && !isInnerEngravingMode) {
          blocks.push(<DepthBlock changeAttribute={changeAttribute} elem={elem} key="depth" />);
        }
      } else if (workarea !== 'fbg1') {
        blocks.push(<PwmBlock changeAttribute={changeAttribute} elem={elem} key="pwm" />);
      }
    } else {
      blocks.push(
        <ThresholdBlock
          changeAttribute={changeAttribute}
          generateImageData={generateImageData}
          key="threshold"
          threshold={threshold}
        />,
      );
    }

    return blocks;
  }, [
    changeAttribute,
    generateImageData,
    isGradient,
    isPromark,
    isMobile,
    isInnerEngravingMode,
    elem,
    threshold,
    workarea,
  ]);

  return isMobile ? content : <div className={styles.options}>{content}</div>;
};

export default ImageOptions;
