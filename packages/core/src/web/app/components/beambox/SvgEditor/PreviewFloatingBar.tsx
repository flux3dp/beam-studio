import type { PointerEvent } from 'react';
import React, { memo, type ReactNode, useCallback, useEffect, useMemo, useRef, useState } from 'react';

import { CloseOutlined } from '@ant-design/icons';
import { Tooltip } from 'antd';
import classNames from 'classnames';

import alertCaller from '@core/app/actions/alert-caller';
import { adorModels, promarkModels } from '@core/app/actions/beambox/constant';
import previewModeBackgroundDrawer from '@core/app/actions/beambox/preview-mode-background-drawer';
import previewModeController from '@core/app/actions/beambox/preview-mode-controller';
import { PreviewMode } from '@core/app/constants/cameraConstants';
import { CanvasMode } from '@core/app/constants/canvasMode';
import CameraIcons from '@core/app/icons/camera/CameraIcons';
import LeftPanelIcons from '@core/app/icons/left-panel/LeftPanelIcons';
import beamboxStore from '@core/app/stores/beambox-store';
import { setCameraPreviewState, useCameraPreviewStore } from '@core/app/stores/cameraPreview';
import { useCanvasStore } from '@core/app/stores/canvas/canvasStore';
import { setMouseMode } from '@core/app/stores/canvas/utils/mouseMode';
import { useIsTabletOrMobile } from '@core/app/stores/screenStore';
import selectionManager from '@core/app/svgedit/selection';
import { endPreviewMode, handlePreviewClick } from '@core/helpers/device/camera/previewMode';
import useWorkarea from '@core/helpers/hooks/useWorkarea';
import localeHelper from '@core/helpers/locale-helper';
import useI18n from '@core/helpers/useI18n';

import styles from './PreviewFloatingBar.module.scss';

// touch has no hover: a stationary long-press opens the tooltip instead and does not trigger the button
export const LONG_PRESS_MS = 600;

const LONG_PRESS_MOVE_TOLERANCE = 8;
const LONG_PRESS_TOOLTIP_CLOSE_MS = 1500;

interface ButtonProps {
  active?: boolean;
  blue?: boolean;
  children: ReactNode;
  className?: string;
  disabled?: boolean;
  id: string;
  onClick?: () => void;
  /** aria-pressed for toggle-like buttons; leave undefined for plain actions */
  pressed?: boolean;
  title: string;
}

const Button = memo(
  ({ active, blue, children, className, disabled, id, onClick, pressed, title }: ButtonProps): React.JSX.Element => {
    const [isTooltipOpen, setIsTooltipOpen] = useState(false);
    const pressTimer = useRef<null | ReturnType<typeof setTimeout>>(null);
    const closeTimer = useRef<null | ReturnType<typeof setTimeout>>(null);
    const pressStart = useRef<null | { x: number; y: number }>(null);
    const isLongPressed = useRef(false);

    const clearPressTimer = useCallback(() => {
      if (pressTimer.current) clearTimeout(pressTimer.current);

      pressTimer.current = null;
      pressStart.current = null;
    }, []);

    useEffect(
      () => () => {
        clearPressTimer();

        if (closeTimer.current) clearTimeout(closeTimer.current);
      },
      [clearPressTimer],
    );

    const handlePointerDown = (e: PointerEvent<HTMLButtonElement>) => {
      isLongPressed.current = false;

      if (e.pointerType !== 'touch') return;

      clearPressTimer();
      pressStart.current = { x: e.clientX, y: e.clientY };
      pressTimer.current = setTimeout(() => {
        pressTimer.current = null;
        isLongPressed.current = true;

        if (closeTimer.current) clearTimeout(closeTimer.current);

        setIsTooltipOpen(true);
      }, LONG_PRESS_MS);
    };

    const handlePointerMove = (e: PointerEvent<HTMLButtonElement>) => {
      if (!pressStart.current) return;

      const { x, y } = pressStart.current;

      if (Math.hypot(e.clientX - x, e.clientY - y) > LONG_PRESS_MOVE_TOLERANCE) clearPressTimer();
    };

    const handlePointerEnd = () => {
      clearPressTimer();

      if (isLongPressed.current) {
        closeTimer.current = setTimeout(() => setIsTooltipOpen(false), LONG_PRESS_TOOLTIP_CLOSE_MS);
      }
    };

    return (
      <Tooltip onOpenChange={setIsTooltipOpen} open={isTooltipOpen} placement="bottom" title={title}>
        <button
          aria-label={title}
          aria-pressed={pressed}
          className={classNames(styles.button, className, {
            [styles.active]: active,
            [styles.blue]: blue,
            [styles.disabled]: disabled,
          })}
          disabled={disabled}
          id={id}
          onClick={() => {
            if (isLongPressed.current) {
              // the click that ends a long-press only showed the tooltip
              isLongPressed.current = false;

              return;
            }

            if (!disabled) onClick?.();
          }}
          onPointerCancel={handlePointerEnd}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerEnd}
          type="button"
        >
          {children}
        </button>
      </Tooltip>
    );
  },
);

export const PreviewFloatingBar = memo((): ReactNode => {
  const {
    auto_fit: { preview_first: langPreviewFirst },
    beambox: { left_panel: lang },
    support: { multipoint },
  } = useI18n();
  const workarea = useWorkarea();
  const isTouchLayout = useIsTabletOrMobile();
  const isAdorSeries = useMemo(() => adorModels.has(workarea), [workarea]);
  // full-area-only machines: the laser-head camera button captures the whole work area
  const isFullAreaOnly = useMemo(() => adorModels.has(workarea) || promarkModels.has(workarea), [workarea]);
  const mode = useCanvasStore((state) => state.mode);
  const mouseMode = useCanvasStore((state) => state.mouseMode);
  const {
    isClean,
    isDrawing,
    isLiveMode,
    isPreviewMode,
    isStarting,
    pendingPreviewMode,
    pointPreview,
    previewMode,
    supportedPreviewModes,
  } = useCameraPreviewStore();
  const activePreviewMode = pendingPreviewMode ?? previewMode;
  const isBusy = isDrawing || isStarting || pointPreview?.ready === false;
  const isCanvasEmpty = isDrawing || isClean;
  const isMouseInPreviewMode = useMemo(() => ['pre_preview', 'preview'].includes(mouseMode), [mouseMode]);

  if (mode !== CanvasMode.Draw) return null;

  if (!isPreviewMode && !isStarting && !isMouseInPreviewMode) return null;

  const startImageTrace = () => {
    endPreviewMode();
    selectionManager.clearSelection();
    beamboxStore.emitShowCropper();
  };

  const clearPreview = () => {
    if (!isClean) {
      previewModeBackgroundDrawer.resetCoordinates();
      previewModeBackgroundDrawer.clear();
    }
  };

  const selectPreviewMode = async (mode: PreviewMode) => {
    if (!isPreviewMode) {
      setCameraPreviewState({ pendingPreviewMode: mode });
    } else if (previewMode !== mode) {
      if (pointPreview) setMouseMode('select');

      try {
        await previewModeController.switchPreviewMode(mode);
      } catch (error) {
        console.error(error);
        alertCaller.popUpError({ message: langPreviewFirst });

        return;
      }
    }

    handlePreviewClick();
  };

  return (
    <div className={styles.wrap}>
      {pointPreview?.ready && mouseMode === 'preview' && isPreviewMode && !isBusy && (
        <div className={styles.hint} role="status">
          {isTouchLayout ? multipoint.touch : multipoint.next}
        </div>
      )}
      <div className={styles.container}>
        {supportedPreviewModes.length > 1 && supportedPreviewModes.includes(PreviewMode.FULL_AREA) && (
          <Button
            disabled={!isPreviewMode || isBusy}
            id="wide-angle-camera"
            onClick={() => selectPreviewMode(PreviewMode.FULL_AREA)}
            title={lang.label.capture_work_area}
          >
            <CameraIcons.Single />
          </Button>
        )}
        <Button
          blue={isMouseInPreviewMode && activePreviewMode === PreviewMode.REGION}
          disabled={isBusy}
          id="laser-head-camera"
          onClick={() => selectPreviewMode(PreviewMode.REGION)}
          pressed={isFullAreaOnly ? undefined : isMouseInPreviewMode && activePreviewMode === PreviewMode.REGION}
          title={isFullAreaOnly ? lang.label.capture_work_area : lang.label.select_preview_area}
        >
          <CameraIcons.Normal />
        </Button>
        {supportedPreviewModes.includes(PreviewMode.PRECISE_REGION) && (
          <Button
            blue={isMouseInPreviewMode && activePreviewMode === PreviewMode.PRECISE_REGION}
            disabled={isBusy}
            id="laser-head-camera-precise"
            onClick={() => selectPreviewMode(PreviewMode.PRECISE_REGION)}
            pressed={isMouseInPreviewMode && activePreviewMode === PreviewMode.PRECISE_REGION}
            title={lang.label.select_precise_preview_area}
          >
            <CameraIcons.Precise />
          </Button>
        )}
        <Button disabled={isCanvasEmpty} id="image-trace" onClick={startImageTrace} title={lang.label.trace}>
          <LeftPanelIcons.Trace />
        </Button>
        {isAdorSeries && !localeHelper.isNorthAmerica && (
          <Button
            active={isLiveMode}
            disabled={!isPreviewMode}
            id="preview-live"
            onClick={() => previewModeController.toggleFullWorkareaLiveMode()}
            pressed={isLiveMode}
            title={lang.label.live_feed}
          >
            <LeftPanelIcons.Live />
          </Button>
        )}
        {isAdorSeries && (
          <Button
            disabled={!isPreviewMode}
            id="adjust-height"
            onClick={() => previewModeController.resetFishEyeObjectHeight()}
            title={lang.label.adjust_height}
          >
            <LeftPanelIcons.AdjustHeight />
          </Button>
        )}
        <Button disabled={isCanvasEmpty} id="clear-preview" onClick={clearPreview} title={lang.label.clear_preview}>
          <LeftPanelIcons.Delete />
        </Button>
        <div className={styles.separator} />
        <Button className={styles.close} id="end-preview-mode" onClick={endPreviewMode} title={lang.label.end_preview}>
          <CloseOutlined />
        </Button>
      </div>
    </div>
  );
});

export default PreviewFloatingBar;
