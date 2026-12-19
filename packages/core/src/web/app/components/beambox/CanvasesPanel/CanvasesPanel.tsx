import type { ReactNode } from 'react';
import React from 'react';

import Icon from '@ant-design/icons';
import { Tooltip } from 'antd';

import { CanvasMode } from '@core/app/constants/canvasMode';
import LayerPanelIcons from '@core/app/icons/layer-panel/LayerPanelIcons';
import { useCanvasStore } from '@core/app/stores/canvas/canvasStore';
import { useIsSymbolEditing } from '@core/app/svgedit/symbolDef/editMode/store';
import { useInnerEngravingActive } from '@core/helpers/addOn/innerEngraving';
import useI18n from '@core/helpers/useI18n';

import styles from './CanvasesPanel.module.scss';
import CanvasList from './CanvasList';
import { addCanvasWithFeedback } from './utils';

export interface CanvasesPanelProps {
  /** the compact sheet/popover: no panel chrome, closes after a row or Add */
  compact?: boolean;
  onActivated?: () => void;
}

/**
 * The Canvases pane (docs/prd/multi-canvas.md): every design of the document at the same bed, as
 * a picture and a name. Choosing one makes it the drawing, the Layers list and the next job.
 */
const CanvasesPanel = ({ compact = false, onActivated }: CanvasesPanelProps): ReactNode => {
  const lang = useI18n().beambox.right_panel.canvas_panel;
  const isEditing = useCanvasStore((state) => state.mode === CanvasMode.Draw);
  const editingSymbol = useIsSymbolEditing();
  const isInnerEngraving = useInnerEngravingActive();

  return (
    <div
      aria-label={lang.canvases}
      className={compact ? styles.compact : styles.panel}
      onKeyDown={(event) => {
        // Only the explicit menu action deletes a canvas. Backspace and Delete
        // on its controls must never remove the drawing's current selection.
        if ((event.key === 'Backspace' || event.key === 'Delete') && event.target instanceof HTMLButtonElement) {
          event.preventDefault();
          event.stopPropagation();
        }
      }}
      role="region"
    >
      <div className={styles.toolbar}>
        <Tooltip title={lang.add_canvas}>
          <button
            aria-label={lang.add_canvas}
            className={styles.add}
            disabled={!isEditing || isInnerEngraving || editingSymbol}
            onClick={() => {
              if (addCanvasWithFeedback()) onActivated?.();
            }}
            type="button"
          >
            <Icon component={LayerPanelIcons.Add} />
          </button>
        </Tooltip>
      </div>
      <CanvasList className={styles.scroll} onActivated={onActivated} />
    </div>
  );
};

export default CanvasesPanel;
