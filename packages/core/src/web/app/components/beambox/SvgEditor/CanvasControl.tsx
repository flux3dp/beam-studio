import type { ReactNode } from 'react';
import React, { useEffect, useMemo, useState } from 'react';

import { AimOutlined, CameraOutlined, DownOutlined, EyeOutlined } from '@ant-design/icons';
import { ConfigProvider, Dropdown, Tooltip } from 'antd';
import type { MenuProps, ThemeConfig } from 'antd';
import classNames from 'classnames';

import constant from '@core/app/actions/beambox/constant';
import { ObjectControls, ViewControls } from '@core/app/components/beambox/InnerEngraving/CanvasControls';
import { DEFAULT_VIEW, getDefaultZoomLevel, useViewStore } from '@core/app/components/beambox/InnerEngraving/viewStore';
import ZoomBlock from '@core/app/components/common/ZoomBlock';
import { CanvasMode } from '@core/app/constants/canvasMode';
import WorkareaIcons from '@core/app/icons/workarea/WorkareaIcons';
import { useCameraPreviewStore } from '@core/app/stores/cameraPreview';
import { useCanvasStore } from '@core/app/stores/canvas/canvasStore';
import { useSelectedElementStore } from '@core/app/stores/selectedElementStore';
import workareaManager from '@core/app/svgedit/workarea';
import zoomToSelection, { zoomAroundSelection } from '@core/app/svgedit/zoomToSelection';
import { useInnerEngravingActive } from '@core/helpers/addOn/innerEngraving';
import { toBcp47 } from '@core/helpers/locale-codes';
import useI18n from '@core/helpers/useI18n';

import styles from './CanvasControl.module.scss';
import MeasureTool from './MeasureTool';
import OpacitySlider from './OpacitySlider';
import PreviewSlider from './PreviewSlider';
import formatPreviewPhotoTime, { formatPreviewPhotoTimeShort } from './utils/formatPreviewPhotoTime';

type CanvasControlMode = 'exposure' | 'innerEngravingObject' | 'innerEngravingView' | 'opacity' | 'zoom';

// The sliders and the auto-exposure switch sit on dark glass, where antd's light-theme greys (a 4% black rail, an
// unchecked switch track at 25% black, a 20% blue focus halo) all but vanish. Light washes take their place; the
// blue track and knob are antd's own, the same for Exposure and Opacity.
const darkGlassTheme: ThemeConfig = {
  components: {
    Slider: {
      handleActiveOutlineColor: 'rgba(255, 255, 255, 0.24)',
      railBg: 'rgba(255, 255, 255, 0.24)',
      railHoverBg: 'rgba(255, 255, 255, 0.32)',
      trackBgDisabled: 'rgba(255, 255, 255, 0.5)',
    },
    Switch: {
      colorTextQuaternary: 'rgba(255, 255, 255, 0.3)',
      colorTextTertiary: 'rgba(255, 255, 255, 0.4)',
    },
  },
};

const CanvasControl = (): ReactNode => {
  const [activeMode, setActiveMode] = useState<CanvasControlMode>('zoom');
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const [isTooltipOpen, setIsTooltipOpen] = useState(false);
  const isInnerEngraving = useInnerEngravingActive();
  const isPreviewMode = useCameraPreviewStore((state) => state.isPreviewMode);
  const isDrawing = useCanvasStore((state) => state.mode === CanvasMode.Draw);
  const hasSelection = useSelectedElementStore((state) => Boolean(state.selectedElement));
  const canFocusSelection = isDrawing && !isPreviewMode;
  const isClean = useCameraPreviewStore((state) => state.isClean);
  const previewPhotoTime = useCameraPreviewStore((state) => state.previewPhotoTime);
  const i18n = useI18n();
  const lang = i18n.canvas_control;
  // static text: no ticking timer, it only changes when a photo is drawn or cleared
  const previewPhoto = useMemo(() => {
    if (previewPhotoTime === undefined) return null;

    const locale = toBcp47();

    return {
      caption: formatPreviewPhotoTime(previewPhotoTime, lang, locale),
      time: formatPreviewPhotoTimeShort(previewPhotoTime, lang, locale),
    };
  }, [lang, previewPhotoTime]);

  useEffect(() => {
    if (isPreviewMode) {
      setActiveMode('exposure');
    } else {
      setActiveMode((prev) => {
        if (prev === 'exposure') return isClean ? 'zoom' : 'opacity';

        if (prev.startsWith('innerEngraving') && !isInnerEngraving) return 'zoom';

        return prev;
      });
    }
  }, [isClean, isInnerEngraving, isPreviewMode]);

  const menuItems: MenuProps['items'] = useMemo(() => {
    const items: MenuProps['items'] = [
      {
        icon: <WorkareaIcons.Zoom />,
        key: 'zoom',
        label: lang.canvas_zoom,
      },
    ];

    if (isPreviewMode) {
      items.push({
        icon: <WorkareaIcons.Exposure />,
        key: 'exposure',
        label: lang.exposure,
      });
    } else if (!isClean) {
      items.push({
        icon: <WorkareaIcons.Opacity />,
        key: 'opacity',
        label: lang.opacity,
      });
    }

    if (isInnerEngraving) {
      items.push({
        icon: <AimOutlined />,
        key: 'innerEngravingObject',
        label: lang.inner_engraving_object_control,
      });
      items.push({
        icon: <EyeOutlined />,
        key: 'innerEngravingView',
        label: lang.inner_engraving_view_control,
      });
    }

    return items;
  }, [isClean, isInnerEngraving, isPreviewMode, lang]);

  // the picker only appears when there is something besides Zoom to switch to
  const hasOtherModes = menuItems.length > 1;
  const activeItem = menuItems.find((item) => item?.key === activeMode) as undefined | { label: string };

  useEffect(() => {
    const availableModes = menuItems.map((item) => item?.key);

    // fall back to zoom when the active mode is no longer available
    setActiveMode((prev) => (availableModes.includes(prev) ? prev : 'zoom'));
  }, [menuItems]);

  const renderContent = () => {
    if (activeMode === 'exposure') return <PreviewSlider />;

    if (activeMode === 'opacity') return <OpacitySlider />;

    if (activeMode === 'innerEngravingObject') return <ObjectControls />;

    if (activeMode === 'innerEngravingView') return <ViewControls />;

    if (activeMode === 'zoom') {
      if (isInnerEngraving) {
        return (
          <ZoomBlock
            className={styles.zoomContent}
            compact
            // scene units are 0.1mm, and ZoomBlock speaks in screen pixels per mm. Until the canvas
            // has measured itself it has published nothing, so the framing it is about to open at
            // stands in — the same number, one paint earlier
            getZoom={() => (useViewStore.getState().zoomLevel || getDefaultZoomLevel()) * constant.dpmm}
            ratioClassName={styles.ratio}
            resetView={() => useViewStore.getState().requestView(DEFAULT_VIEW)}
            setZoom={(zoom) => useViewStore.getState().requestZoom(zoom / constant.dpmm)}
          />
        );
      }

      return (
        <ZoomBlock
          className={styles.zoomContent}
          compact
          hasSelection={hasSelection}
          onZoomToSelection={canFocusSelection ? zoomToSelection : undefined}
          ratioClassName={styles.ratio}
          resetView={workareaManager.resetView}
          setZoom={(zoom) => {
            if (canFocusSelection && hasSelection) zoomAroundSelection(zoom / constant.dpmm);
            else workareaManager.zoom(zoom / constant.dpmm);
          }}
        />
      );
    }

    return null;
  };

  const renderModeIcon = () => {
    if (activeMode === 'exposure') return <WorkareaIcons.Exposure className={styles.icon} />;

    if (activeMode === 'opacity') return <WorkareaIcons.Opacity className={styles.icon} />;

    if (activeMode === 'innerEngravingObject') return <AimOutlined className={styles.icon} />;

    if (activeMode === 'innerEngravingView') return <EyeOutlined className={styles.icon} />;

    return <WorkareaIcons.Zoom className={styles.icon} />;
  };

  // With a photo on the canvas, a camera chip says when it was taken. Where the canvas is wide it leads the
  // control row inside the one pill; where it is narrow it rides above the pill as a small tag of its own, so the
  // row itself never wraps (CanvasControl.module.scss)
  return (
    <div className={classNames(styles.surface, { [styles['with-photo']]: previewPhoto })}>
      {previewPhoto && (
        <Tooltip placement="top" title={previewPhoto.caption}>
          <div className={styles.photo}>
            <CameraOutlined aria-hidden className={styles['photo-icon']} />
            <span aria-hidden className={styles['photo-time']}>
              {previewPhoto.time}
            </span>
            <span className={styles['visually-hidden']}>{previewPhoto.caption}</span>
          </div>
        </Tooltip>
      )}
      <div className={styles.container} data-canvas-control-row>
        {!isInnerEngraving && !isPreviewMode && <MeasureTool />}
        {hasOtherModes && (
          <>
            <Dropdown
              menu={{
                items: menuItems,
                onClick: ({ key }) => setActiveMode(key as CanvasControlMode),
                selectedKeys: [activeMode],
              }}
              onOpenChange={(open) => {
                setIsMenuOpen(open);
                setIsTooltipOpen(false);
              }}
              placement="top"
              trigger={['click']}
            >
              {/* the icon alone names the control: its name on hover, never over the open menu */}
              <Tooltip
                onOpenChange={setIsTooltipOpen}
                open={isTooltipOpen && !isMenuOpen}
                placement="top"
                title={activeItem?.label}
              >
                <button
                  aria-expanded={isMenuOpen}
                  aria-haspopup="menu"
                  aria-label={activeItem ? `${lang.choose_control}, ${activeItem.label}` : lang.choose_control}
                  className={styles.triggerArea}
                  type="button"
                >
                  {renderModeIcon()}
                  <DownOutlined style={{ fontSize: '10px' }} />
                </button>
              </Tooltip>
            </Dropdown>
            <div className={styles.divider} />
          </>
        )}
        <ConfigProvider theme={darkGlassTheme}>{renderContent()}</ConfigProvider>
      </div>
    </div>
  );
};

export default CanvasControl;
