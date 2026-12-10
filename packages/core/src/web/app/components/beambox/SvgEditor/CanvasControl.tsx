import type { ReactNode } from 'react';
import React, { useEffect, useMemo, useState } from 'react';

import { AimOutlined, DownOutlined, EyeOutlined } from '@ant-design/icons';
import { Dropdown } from 'antd';
import type { MenuProps } from 'antd';
import classNames from 'classnames';

import constant from '@core/app/actions/beambox/constant';
import { ObjectControls, ViewControls } from '@core/app/components/beambox/InnerEngraving/CanvasControls';
import { DEFAULT_VIEW, getDefaultZoomLevel, useViewStore } from '@core/app/components/beambox/InnerEngraving/viewStore';
import ZoomBlock from '@core/app/components/common/ZoomBlock';
import WorkareaIcons from '@core/app/icons/workarea/WorkareaIcons';
import { useCameraPreviewStore } from '@core/app/stores/cameraPreview';
import workareaManager from '@core/app/svgedit/workarea';
import { useInnerEngravingActive } from '@core/helpers/addOn/innerEngraving';
import { toBcp47 } from '@core/helpers/locale-codes';
import useI18n from '@core/helpers/useI18n';

import styles from './CanvasControl.module.scss';
import OpacitySlider from './OpacitySlider';
import PreviewSlider from './PreviewSlider';
import formatPreviewPhotoTime from './utils/formatPreviewPhotoTime';

type CanvasControlMode = 'exposure' | 'innerEngravingObject' | 'innerEngravingView' | 'opacity' | 'zoom';

const CanvasControl = (): ReactNode => {
  const [activeMode, setActiveMode] = useState<CanvasControlMode>('zoom');
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const isInnerEngraving = useInnerEngravingActive();
  const isPreviewMode = useCameraPreviewStore((state) => state.isPreviewMode);
  const isClean = useCameraPreviewStore((state) => state.isClean);
  const previewPhotoTime = useCameraPreviewStore((state) => state.previewPhotoTime);
  const i18n = useI18n();
  const lang = i18n.canvas_control;
  // static text: no ticking timer, it only changes when a photo is drawn or cleared
  const previewPhotoCaption = useMemo(
    () => (previewPhotoTime === undefined ? null : formatPreviewPhotoTime(previewPhotoTime, lang, toBcp47())),
    [lang, previewPhotoTime],
  );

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
          ratioClassName={styles.ratio}
          resetView={workareaManager.resetView}
          setZoom={(zoom) => workareaManager.zoom(zoom / constant.dpmm)}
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

  return (
    <div className={classNames(styles.surface, { [styles['with-caption']]: previewPhotoCaption })}>
      {previewPhotoCaption && <div className={styles.caption}>{previewPhotoCaption}</div>}
      <div className={styles.container} data-canvas-control-row>
        {hasOtherModes && (
          <>
            <Dropdown
              menu={{
                items: menuItems,
                onClick: ({ key }) => setActiveMode(key as CanvasControlMode),
                selectedKeys: [activeMode],
              }}
              onOpenChange={setIsMenuOpen}
              placement="top"
              trigger={['click']}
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
            </Dropdown>
            <div className={styles.divider} />
          </>
        )}
        {renderContent()}
      </div>
    </div>
  );
};

export default CanvasControl;
