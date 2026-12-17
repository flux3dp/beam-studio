import { useCallback, useEffect, useMemo, useState } from 'react';

import ObjectPanelController from '@core/app/components/beambox/RightPanel/contexts/ObjectPanelController';
import { useSetState } from '@core/helpers/hooks/useSetState';
import calculateBase64 from '@core/helpers/image-edit-panel/calculate-base64';
import { filterPreview } from '@core/helpers/image-edit-panel/filterPreview';
import { reportImageEditError, useImageEditTask } from '@core/helpers/image-edit-panel/useImageEditTask';

export type ImageEditState = {
  displaySrc: string;
  imageHeight: number;
  imageWidth: number;
  isShowingOriginal?: boolean;
  origHeight: number;
  origWidth: number;
  previewSrc: string;
};

const emptyState: ImageEditState = {
  displaySrc: '',
  imageHeight: 0,
  imageWidth: 0,
  isShowingOriginal: false,
  origHeight: 0,
  origWidth: 0,
  previewSrc: '',
};

export const useImageEdit = (element: SVGElement, src: string, onClose: () => void) => {
  const { run } = useImageEditTask(element, src);
  const [state, setState] = useSetState<ImageEditState>(emptyState);
  const [compareBase64, setCompareBase64] = useState('');
  const [displayBase64, setDisplayBase64] = useState('');
  const { isFullColor, shading, threshold } = useMemo(
    () => ({
      isFullColor: element.getAttribute('data-fullcolor') === '1',
      shading: element.getAttribute('data-shading') === 'true',
      threshold: Number.parseInt(element.getAttribute('data-threshold') || '128', 10),
    }),
    [element],
  );

  const calculateImageData = useCallback(
    (url: string) => calculateBase64(url, shading, threshold, isFullColor),
    [shading, threshold, isFullColor],
  );

  useEffect(() => {
    let preview = '';
    let mounted = true;

    setState(emptyState);
    setCompareBase64('');
    setDisplayBase64('');

    const initialize = async () => {
      await run(
        async (isCurrent) => {
          const { blobUrl, height, originalHeight, originalWidth, width } = await filterPreview(src);

          try {
            if (!isCurrent()) return;

            const display = isFullColor ? blobUrl : await calculateImageData(blobUrl);

            if (!isCurrent() || !display) return;

            preview = blobUrl;
            setCompareBase64(display);
            setDisplayBase64(display);
            setState({
              displaySrc: blobUrl,
              imageHeight: height,
              imageWidth: width,
              origHeight: originalHeight,
              origWidth: originalWidth,
              previewSrc: blobUrl,
            });
          } finally {
            if (!preview && blobUrl !== src) URL.revokeObjectURL(blobUrl);
          }
        },
        { preview: true },
      );

      // A failed or stale initialization must not leave an invisible dialog registered.
      if (mounted && !preview) onClose();
    };

    initialize();

    return () => {
      mounted = false;

      if (preview && preview !== src) URL.revokeObjectURL(preview);

      ObjectPanelController.updateActiveKey(null);
    };
  }, [calculateImageData, isFullColor, onClose, run, setState, src]);

  const { displaySrc, previewSrc } = state;

  useEffect(() => {
    if (!displaySrc || displaySrc === previewSrc) {
      setDisplayBase64(compareBase64);

      return;
    }

    let current = true;

    const updateDisplay = async () => {
      try {
        const display = await calculateImageData(displaySrc);

        if (current) setDisplayBase64(display);
      } catch (error) {
        if (current) reportImageEditError(error);
      }
    };

    updateDisplay();

    return () => {
      current = false;
      URL.revokeObjectURL(displaySrc);
    };
  }, [calculateImageData, compareBase64, displaySrc, previewSrc]);

  const displayOptions = isFullColor ? null : { shading, threshold };

  return { calculateImageData, compareBase64, displayBase64, displayOptions, setState, state };
};
