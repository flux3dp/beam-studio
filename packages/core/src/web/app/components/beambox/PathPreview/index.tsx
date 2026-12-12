import React, { useEffect, useState } from 'react';

import { CanvasMode } from '@core/app/constants/canvasMode';
import { useCanvasStore } from '@core/app/stores/canvas/canvasStore';

import PathPreview from './PathPreview';
import { usePreviewMachine } from './previewMachine';
import { useLocalPreview } from './useLocalPreview';

const closePreview = () => {
  const { mode, togglePathPreview } = useCanvasStore.getState();

  if (mode === CanvasMode.PathPreview) togglePathPreview();
};

export default function Preview() {
  const local = useLocalPreview();
  const available = usePreviewMachine();
  const [task, setTask] = useState(!local);

  // Discovery alone must not restart playback. Preparing a real job creates a
  // fresh player, so simulated geometry can never be sliced or sent.
  useEffect(() => {
    if (!task && !local) closePreview();
  }, [local, task]);

  if (task) return <PathPreview key="task" />;

  if (!local) return null;

  return (
    <PathPreview
      key="local"
      localOnly
      onLocalError={closePreview}
      onPrepareTask={available ? () => setTask(true) : undefined}
    />
  );
}
