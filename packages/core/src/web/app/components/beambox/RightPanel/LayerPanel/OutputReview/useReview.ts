import { useLayoutEffect, useState } from 'react';

import { useCanvasesStore } from '@core/app/stores/canvases/canvasesStore';
import { useCurveEngravingStore } from '@core/app/stores/curveEngravingStore';
import { useDocumentStore } from '@core/app/stores/documentStore';
import { useLayerStore } from '@core/app/stores/layer/layerStore';
import { isCanvasSwitchLocked } from '@core/app/svgedit/canvases/canvasLock';
import { isLayerOnCanvas } from '@core/app/svgedit/canvases/scope';
import { getDocumentGeneration, subscribeDocumentSignals } from '@core/helpers/browserCopies/signals';
import eventEmitterFactory from '@core/helpers/eventEmitterFactory';
import { useSupportedModules } from '@core/helpers/hooks/useSupportedModules';

import { reviewLayers, type ReviewRow } from './review';

interface Summary {
  isCurrent: (row: ReviewRow, target?: Element) => boolean;
  rows: ReviewRow[];
}

export const useReview = (onClose: () => void) => {
  const [summary, setSummary] = useState<null | Summary>(null);
  const layers = useLayerStore((state) => state.layers);
  const workarea = useDocumentStore((state) => state.workarea);
  const curved = useCurveEngravingStore((state) => state.hasData);
  const dimensions = useDocumentStore((state) => state['customized-dimension']?.[state.workarea]);
  const modules = useSupportedModules(workarea);
  const printing = useDocumentStore((state) => state['enable-4c']);
  const canvasId = useCanvasesStore((state) => state.activeCanvasId);

  useLayoutEffect(() => {
    let frame = 0;
    let revision = 0;
    const invalidate = () => {
      revision += 1;
      cancelAnimationFrame(frame);
      setSummary(null);
      frame = requestAnimationFrame(start);
    };
    const observer = new MutationObserver(invalidate);

    function start() {
      observer.disconnect();

      const root = document.getElementById('svgcontent');
      const generation = getDocumentGeneration();
      const version = revision;

      if (!root || isCanvasSwitchLocked()) {
        onClose();

        return;
      }

      observer.observe(root, { attributes: true, characterData: true, childList: true, subtree: true });

      const iterator = reviewLayers(root, modules);
      const isCurrent = ({ group }: ReviewRow, target?: Element) =>
        version === revision &&
        generation === getDocumentGeneration() &&
        !isCanvasSwitchLocked() &&
        root.isConnected &&
        group.parentElement === root &&
        isLayerOnCanvas(group) &&
        (!target || target.parentNode === group);
      const advance = () => {
        if (version !== revision) return;

        if (isCanvasSwitchLocked()) {
          onClose();

          return;
        }

        const deadline = performance.now() + 8;

        do {
          const result = iterator.next();

          if (result.done) {
            setSummary({ isCurrent, rows: result.value });

            return;
          }
        } while (performance.now() < deadline);

        frame = requestAnimationFrame(advance);
      };

      advance();
    }

    invalidate();

    const events = eventEmitterFactory.createEventEmitter('canvas');
    const offDocument = subscribeDocumentSignals((signal) => {
      if (signal.type === 'replaced' || signal.type === 'resumed') invalidate();
    });

    events.on('promark-info-changed', invalidate);

    return () => {
      events.off('promark-info-changed', invalidate);
      revision += 1;
      cancelAnimationFrame(frame);
      observer.disconnect();
      offDocument();
    };
  }, [canvasId, curved, dimensions, layers, modules, onClose, printing, workarea]);

  return summary;
};
