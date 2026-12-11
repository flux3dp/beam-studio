import { useCallback } from 'react';

import type { MenuProps } from 'antd';

import type { CanvasRecord } from '@core/app/svgedit/canvases/constants';
import useI18n from '@core/helpers/useI18n';

interface Options {
  onRename: (canvasId: string) => void;
}

/** The "…" menu of a canvas row */
const useCanvasMenuItems = ({ onRename }: Options): ((canvas: CanvasRecord) => MenuProps['items']) => {
  const lang = useI18n().beambox.right_panel.canvas_panel;

  return useCallback(
    (canvas: CanvasRecord): MenuProps['items'] => [
      { key: 'rename', label: lang.rename, onClick: () => onRename(canvas.id) },
    ],
    [lang, onRename],
  );
};

export default useCanvasMenuItems;
