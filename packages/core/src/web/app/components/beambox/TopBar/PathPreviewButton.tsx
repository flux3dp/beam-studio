import React from 'react';

import { EditOutlined, EyeOutlined } from '@ant-design/icons';
import { sprintf } from 'sprintf-js';

import { CanvasMode } from '@core/app/constants/canvasMode';
import { useCanvasStore } from '@core/app/stores/canvas/canvasStore';
import { useIsMobile } from '@core/app/stores/screenStore';
import { useInnerEngravingActive } from '@core/helpers/addOn/innerEngraving';
import checkWebGL from '@core/helpers/check-webgl';
import isWeb from '@core/helpers/is-web';
import { isCanvasEmpty } from '@core/helpers/layer/checkContent';
import useI18n from '@core/helpers/useI18n';

import { usePreviewLabels } from '../PathPreview/usePreviewLabels';

import DisabledReasonTooltip from './DisabledReasonTooltip';
import styles from './PathPreviewButton.module.scss';

interface Props {
  isDeviceConnected: boolean;
}

function PathPreviewButton({ isDeviceConnected }: Props) {
  const lang = useI18n().topbar;
  const labels = usePreviewLabels();
  const isMobile = useIsMobile();
  const inner = useInnerEngravingActive();
  const mode = useCanvasStore((state) => state.mode);
  const toggle = useCanvasStore((state) => state.togglePathPreview);
  const active = mode === CanvasMode.PathPreview;

  if (isMobile || !checkWebGL() || (!active && mode !== CanvasMode.Draw)) return null;

  // Inner engraving goes straight to the machine path. Flat art has a local 3D preview.
  const disabled = !active && inner && !isDeviceConnected && isWeb();

  const open = (event: React.MouseEvent<HTMLButtonElement>) => {
    if (disabled || active) {
      event.stopPropagation();

      return;
    }

    // Restore temporary multi-selections to their layers before checking for visible art.
    if (!isCanvasEmpty()) toggle();
  };

  return (
    <div aria-label={labels.modes} className={styles.modes} role="group">
      <button
        aria-label={labels.design}
        aria-pressed={!active}
        id="topbar-design"
        onClick={(event) => (active ? toggle() : event.stopPropagation())}
        title={labels.design}
        type="button"
      >
        <EditOutlined />
        <span className={styles.label}>{labels.design}</span>
      </button>
      <DisabledReasonTooltip
        actionName={labels.preview}
        reason={disabled ? sprintf(lang.no_machine_for_action, lang.menu.add_new_machine) : null}
      >
        {(props) => (
          <button
            {...props}
            aria-label={labels.preview}
            aria-pressed={active}
            id="topbar-path-preview"
            onClick={open}
            title={disabled ? undefined : labels.preview}
            type="button"
          >
            <EyeOutlined />
            <span className={styles.label}>{labels.preview}</span>
          </button>
        )}
      </DisabledReasonTooltip>
    </div>
  );
}

export default PathPreviewButton;
