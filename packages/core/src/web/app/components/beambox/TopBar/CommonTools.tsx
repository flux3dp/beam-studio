import React from 'react';

import classNames from 'classnames';

import type { ISVGEditor } from '@core/app/actions/beambox/svg-editor';
import { menuItems } from '@core/app/constants/menuItems';
import TopBarIcons from '@core/app/icons/top-bar/TopBarIcons';
import { useCanvasStore } from '@core/app/stores/canvas/canvasStore';
import { useIsMobile } from '@core/app/stores/screenStore';
import { useSelectedElementStore } from '@core/app/stores/selectedElementStore';
import { useHistoryStore } from '@core/app/svgedit/history/historyStore';
import historyUtils from '@core/app/svgedit/history/utils';
import { useWarpDraft } from '@core/app/svgedit/warp/draft';
import { getSVGAsync } from '@core/helpers/svg-editor-helper';
import useI18n from '@core/helpers/useI18n';

import styles from './CommonTools.module.scss';

let svgEditor: ISVGEditor;

getSVGAsync((globalSVG) => {
  svgEditor = globalSVG.Editor;
});

interface Props {
  hide: boolean;
}

const withShortcut = (label: string, key: 'redo' | 'undo'): string => {
  const representation = menuItems[key]?.representation;

  return representation ? `${label} (${representation})` : label;
};

function CommonTools({ hide }: Props): React.ReactNode {
  const t = useI18n().topbar.menu;
  const isMobile = useIsMobile();
  const editingShape = useWarpDraft((state) => Boolean(state.draft));
  const canUndo = useHistoryStore((state) => state.canUndo) || editingShape;
  const canRedo = useHistoryStore((state) => state.canRedo) || editingShape;
  const hasSelection = useSelectedElementStore((state) => state.selectedElement !== null);
  // in path edit, Delete removes the selected nodes rather than a selected element
  const isPathEditing = useCanvasStore((state) => state.mouseMode === 'pathedit');
  const canDelete = !editingShape && (hasSelection || isPathEditing);

  // phones get Undo and Redo from the bottom tab bar (CanvasTabBar), so the top bar leaves them out
  if (hide || isMobile) {
    return null;
  }

  return (
    <div className={styles['common-tools-container']}>
      <button
        className={classNames(styles.button, { [styles.disabled]: !canUndo })}
        disabled={!canUndo}
        onClick={() => historyUtils.undo({ checkShortCutsScope: false })}
        title={withShortcut(t.undo, 'undo')}
      >
        <TopBarIcons.Undo />
      </button>
      <button
        className={classNames(styles.button, { [styles.disabled]: !canRedo })}
        disabled={!canRedo}
        onClick={() => historyUtils.redo({ checkShortCutsScope: false })}
        title={withShortcut(t.redo, 'redo')}
      >
        <TopBarIcons.Redo />
      </button>
      <button
        className={classNames(styles.button, { [styles.disabled]: !canDelete })}
        disabled={!canDelete}
        onClick={() => svgEditor.deleteSelected()}
        title={t.delete}
      >
        <TopBarIcons.Trash />
      </button>
    </div>
  );
}

export default CommonTools;
