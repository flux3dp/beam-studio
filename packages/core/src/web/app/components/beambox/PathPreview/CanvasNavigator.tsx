import React from 'react';

import { DownOutlined, LeftOutlined, RightOutlined } from '@ant-design/icons';

import { usePreviewCanvases } from '@core/app/actions/beambox/export/productionQueue/previewCanvas';
import { isCanvasSwitchLocked } from '@core/app/svgedit/canvases/canvasLock';
import useI18n from '@core/helpers/useI18n';

import styles from './Preview.module.scss';
import { usePreviewLabels } from './usePreviewLabels';

export default function CanvasNavigator() {
  const { activeCanvasId, canvases } = usePreviewCanvases();
  const lang = useI18n().beambox.right_panel.canvas_panel;
  const labels = usePreviewLabels();
  const index = canvases.findIndex(({ id }) => id === activeCanvasId);

  if (canvases.length <= 1 || index < 0) return null;

  const navigate = async (id: string) => {
    // Import on use. Canvas actions themselves import the editor.
    const { switchPreviewCanvas } = await import('@core/app/svgedit/canvases/canvasManager');

    if (!switchPreviewCanvas(id) && isCanvasSwitchLocked()) {
      const { default: messages, MessageLevel } = await import('@core/app/actions/message-caller');

      messages.openMessage({
        content: lang.switch_busy,
        duration: 3,
        key: 'canvas-switch-busy',
        level: MessageLevel.INFO,
      });
    }
  };

  return (
    <div aria-label={lang.canvases} className={styles.canvases} role="group">
      <button
        aria-label={labels.canvas_previous}
        disabled={!index}
        id="preview-previous-canvas"
        onClick={() => navigate(canvases[index - 1].id)}
        title={labels.canvas_previous}
        type="button"
      >
        <LeftOutlined />
      </button>
      <div className={styles.chooser}>
        <span aria-hidden="true" className={styles.name}>
          {canvases[index].name}
        </span>
        <span aria-hidden="true" className={styles.count}>
          {index + 1}/{canvases.length}
        </span>
        <DownOutlined aria-hidden="true" />
        <select
          aria-label={lang.switch_canvas}
          id="preview-canvas"
          onChange={(event) => navigate(event.target.value)}
          title={canvases[index].name}
          value={activeCanvasId}
        >
          {canvases.map(({ id, name }) => (
            <option key={id} value={id}>
              {name}
            </option>
          ))}
        </select>
      </div>
      <button
        aria-label={labels.canvas_next}
        disabled={index === canvases.length - 1}
        id="preview-next-canvas"
        onClick={() => navigate(canvases[index + 1].id)}
        title={labels.canvas_next}
        type="button"
      >
        <RightOutlined />
      </button>
    </div>
  );
}
