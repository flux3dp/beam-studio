import type { ReactNode } from 'react';
import React from 'react';

import classNames from 'classnames';
import { pick } from 'remeda';
import { sprintf } from 'sprintf-js';
import { useShallow } from 'zustand/shallow';

import { CanvasMode } from '@core/app/constants/canvasMode';
import TopBarIcons from '@core/app/icons/top-bar/TopBarIcons';
import { useCanvasStore } from '@core/app/stores/canvas/canvasStore';
import { useIsMobile } from '@core/app/stores/screenStore';
import selectionManager from '@core/app/svgedit/selection';
import checkWebGL from '@core/helpers/check-webgl';
import isWeb from '@core/helpers/is-web';
import { isCanvasEmpty } from '@core/helpers/layer/checkContent';
import useI18n from '@core/helpers/useI18n';

import { useLocalPreview } from '../PathPreview/useLocalPreview';

import DisabledReasonTooltip from './DisabledReasonTooltip';
import styles from './PathPreviewButton.module.scss';

interface Props {
  isDeviceConnected: boolean;
}

function PathPreviewButton({ isDeviceConnected }: Props): ReactNode {
  const lang = useI18n().topbar;
  const isMobile = useIsMobile();
  const canPreviewLocally = useLocalPreview();
  const { mode, togglePathPreview } = useCanvasStore(useShallow((state) => pick(state, ['mode', 'togglePathPreview'])));

  if (isMobile || !checkWebGL()) {
    return null;
  }

  const isDisabled = !isDeviceConnected && isWeb() && !canPreviewLocally;

  const changeToPathPreviewMode = (event: React.MouseEvent<HTMLButtonElement>): void => {
    if (isDisabled) {
      // a tap only shows the reason (the tooltip); canvas, selection, mode and the top bar are left alone
      event.stopPropagation();

      return;
    }

    // a second click leaves the preview, like its End Preview button
    if (mode === CanvasMode.PathPreview) {
      togglePathPreview();
    } else if (!isCanvasEmpty()) {
      selectionManager.clearSelection();
      togglePathPreview();
    }
  };
  const className = classNames(styles.button, {
    [styles.disabled]: isDisabled,
    [styles.highlighted]: mode === CanvasMode.PathPreview,
  });

  return (
    <DisabledReasonTooltip
      actionName={lang.task_preview}
      reason={isDisabled ? sprintf(lang.no_machine_for_action, lang.menu.add_new_machine) : null}
    >
      {(reasonProps) => (
        <button
          {...reasonProps}
          aria-label={lang.task_preview}
          className={className}
          id="topbar-path-preview"
          onClick={changeToPathPreviewMode}
          title={isDisabled ? undefined : lang.task_preview}
          type="button"
        >
          <TopBarIcons.PathPreview />
        </button>
      )}
    </DisabledReasonTooltip>
  );
}

export default PathPreviewButton;
