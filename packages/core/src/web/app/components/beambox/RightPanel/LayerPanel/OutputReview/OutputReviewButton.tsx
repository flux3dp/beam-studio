import React, { useLayoutEffect } from 'react';

import { ProfileOutlined } from '@ant-design/icons';
import { Tooltip } from 'antd';

import { usePreparingJob } from '@core/app/actions/beambox/export/GoButton/preparingJob';
import { CanvasMode } from '@core/app/constants/canvasMode';
import { useCameraPreviewStore } from '@core/app/stores/cameraPreview';
import { useCanvasStore } from '@core/app/stores/canvas/canvasStore';
import { useCurveEngravingStore } from '@core/app/stores/curveEngravingStore';
import { useDocumentStore } from '@core/app/stores/documentStore';
import { isCanvasSwitchLocked } from '@core/app/svgedit/canvases/canvasLock';
import { useIsSymbolEditing } from '@core/app/svgedit/symbolDef/editMode/store';
import { getAutoFeeder } from '@core/helpers/addOn/autoFeeder';
import { useInnerEngravingActive } from '@core/helpers/addOn/innerEngraving';
import { getPassThrough } from '@core/helpers/addOn/passThrough';
import useI18n from '@core/helpers/useI18n';

import styles from './OutputReview.module.scss';

interface OutputReviewButtonProps {
  onClose: () => void;
  onOpen: () => void;
  open: boolean;
}

const OutputReviewButton = ({ onClose, onOpen, open }: OutputReviewButtonProps) => {
  const t = useI18n().output_review;
  const preparing = usePreparingJob();
  const isDesign = useCanvasStore((state) => state.mode === CanvasMode.Draw);
  const camera = useCameraPreviewStore((state) => state.isPreviewMode || state.isStarting);
  const curve = useCurveEngravingStore((state) => state.hasData);
  const inner = useInnerEngravingActive();
  const editing = useIsSymbolEditing();
  const special = useDocumentStore(
    (values) => values.rotary_mode || getAutoFeeder({ values }) || getPassThrough({ values }),
  );
  const available = isDesign && !preparing && !camera && !curve && !inner && !editing && !special;

  useLayoutEffect(() => {
    if (open && !available) onClose();
  }, [available, onClose, open]);

  if (!available) return null;

  return (
    <Tooltip title={t.title}>
      <button
        aria-label={t.title}
        className={styles.toggle}
        id="output-review-button"
        onClick={() => {
          if (!isCanvasSwitchLocked()) onOpen();
        }}
        // The panel's mouse-out handler resets layer opacity after a layer hover. This tool never highlights a layer.
        onMouseOut={(event) => event.stopPropagation()}
        type="button"
      >
        <ProfileOutlined aria-hidden />
      </button>
    </Tooltip>
  );
};

export default OutputReviewButton;
