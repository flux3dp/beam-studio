import React, { lazy, Suspense, useRef, useState } from 'react';

import { TableOutlined } from '@ant-design/icons';

import { useCanvasesStore } from '@core/app/stores/canvases/canvasesStore';
import { useDocumentStore } from '@core/app/stores/documentStore';
import { useLayerStore } from '@core/app/stores/layer/layerStore';
import useI18n from '@core/helpers/useI18n';

import type { SampleGrid } from './session';
import { supportsSamples, useSampleGrids } from './session';

const SampleDialog = lazy(() => import('./SampleDialog'));

const CompareSamples = ({ className }: { className: string }) => {
  const t = useI18n().test_grid_reuse;
  const trigger = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState<null | SampleGrid>(null);
  const supported = useDocumentStore(supportsSamples);
  const canvas = useCanvasesStore((state) => state.activeCanvasId);
  const grid = useSampleGrids((state) => state[canvas]);
  // Undo detaches the grid. A redo can restore these very same groups.
  const imported = useLayerStore(() => Boolean(grid?.frame.isConnected));

  if (!supported || !grid || !imported) return null;

  return (
    <>
      <button
        className={className}
        data-testid="compare-samples"
        onClick={() => setOpen(grid)}
        ref={trigger}
        type="button"
      >
        <TableOutlined aria-hidden />
        <span>
          {t.compare} · {grid.width} × {grid.height}
        </span>
      </button>
      {open === grid && (
        <Suspense fallback={null}>
          <SampleDialog
            grid={grid}
            onClose={() => {
              setOpen(null);
              setTimeout(() => trigger.current?.focus());
            }}
          />
        </Suspense>
      )}
    </>
  );
};

export default CompareSamples;
