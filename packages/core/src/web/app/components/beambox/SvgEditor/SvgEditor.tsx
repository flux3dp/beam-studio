import type { ReactNode } from 'react';
import React, { memo, useMemo, useRef } from 'react';
import { useEffect } from 'react';

import classNames from 'classnames';

import svgEditor from '@core/app/actions/beambox/svg-editor';
import AiGenerate from '@core/app/components/AiGenerate';
import MobileAiGenerate from '@core/app/components/AiGenerate/mobile/MobileAiGenerate';
import InnerEngravingCanvas from '@core/app/components/beambox/InnerEngraving/InnerEngravingCanvas';
import LayerColorBar from '@core/app/components/beambox/LayerColorBar';
import { useLayerColorBarVisible } from '@core/app/components/beambox/LayerColorBar/useLayerColorBarVisible';
import PathPreview from '@core/app/components/beambox/PathPreview';
import EditorBrowserCopies from '@core/app/components/browserCopies/EditorBrowserCopies';
import Chat from '@core/app/components/Chat';
import MobileBeamy from '@core/app/components/Chat/MobileBeamy';
import ElementPanel from '@core/app/components/dialogs/ElementPanel/ElementPanel';
import { CanvasMode } from '@core/app/constants/canvasMode';
import { TimeEstimationButtonContextProvider } from '@core/app/contexts/TimeEstimationButtonContext';
import { useCanvasStore } from '@core/app/stores/canvas/canvasStore';
import { useIsMobile } from '@core/app/stores/screenStore';
import setupTextInputEvents from '@core/app/svgedit/text/setupTextInputEvents';
import ToolBarDrawer from '@core/app/widgets/dockable/ToolBarDrawer';
import { useInnerEngravingActive } from '@core/helpers/addOn/innerEngraving';
import { importFileInCurrentTab } from '@core/helpers/fileImportHelper';
import { getOS } from '@core/helpers/getOS';
import { isUvDev } from '@core/helpers/is-dev';
import { takeTemplateLaunchFromLocation } from '@core/helpers/projectTemplates/launch';
import { setupSelectAllShortCut } from '@core/helpers/shortcuts';

import Generators from '../../Generators';
import MobileGenerators from '../../Generators/mobile/MobileGenerators';

import Banner from './Banner';
import CanvasControl from './CanvasControl';
import DpiInfo from './DpiInfo';
import ElementTitle from './ElementTitle';
import EmptyCanvasHint from './EmptyCanvasHint';
import FileDropOverlay from './FileDropOverlay';
import KeyboardShapeHint from './KeyboardShapeHint';
import LandscapeHint from './LandscapeHint';
import PreviewFloatingBar from './PreviewFloatingBar';
import Ruler from './Ruler';
import SelectionStatus from './SelectionStatus';
import styles from './SvgEditor.module.scss';
import TimeEstimationButton from './TimeEstimationButton';
import useDpiClearance from './useDpiClearance';
import Workarea from './Workarea';

const SvgEditor = (): ReactNode => {
  const isMobile = useIsMobile();
  const { drawerMode, mode } = useCanvasStore();
  const innerEngraving = useInnerEngravingActive();
  const colorBar = useLayerColorBarVisible();
  const osName = useMemo(() => getOS(), []);
  const bottomRightRef = useRef<HTMLDivElement>(null);
  const controlsRef = useRef<HTMLDivElement>(null);
  const dpiWrapperRef = useRef<HTMLDivElement>(null);

  useDpiClearance(bottomRightRef, controlsRef, dpiWrapperRef, mode !== CanvasMode.PathPreview);

  useEffect(() => {
    if (window.$) {
      $(svgEditor.init);
      setupTextInputEvents();
      setupSelectAllShortCut();

      // a browser tab opened for a project template carries it in the address: taken once, like a handed-over file
      window.importingFile ??= takeTemplateLaunchFromLocation();

      if (window.importingFile) {
        importFileInCurrentTab(window.importingFile);
        window.importingFile = undefined;
      }
    } else {
      console.warn('jQuery ($) is not available for svgEditor.init');
    }
  }, []);

  return (
    <div style={{ display: 'flex', height: '100%', width: '100%' }}>
      <div
        className={styles.container}
        id="svg_editor"
        style={mode === CanvasMode.PathPreview ? { maxWidth: 0, visibility: 'hidden' } : {}}
      >
        <Banner />
        <LandscapeHint />
        <div className={styles['workarea-container']} id="workarea-container">
          <ElementTitle />
          <SelectionStatus />
          <KeyboardShapeHint />
          <EmptyCanvasHint />
          {/* web only: draft status, retention choice and the recovery offer of a direct reload */}
          <EditorBrowserCopies />
          {!innerEngraving && <Ruler />}
          {/* svgcontent still holds the layers and the projection rects, so the SVG canvas stays
              mounted underneath the 3D canvas rather than being unmounted */}
          <Workarea
            className={classNames(styles.workarea, {
              mac: osName === 'MacOS',
              [styles.hidden]: innerEngraving,
              [styles.mac]: osName === 'MacOS',
            })}
            isActiveSurface={!innerEngraving}
          />
          {innerEngraving && <InnerEngravingCanvas />}
          <FileDropOverlay />
        </div>
        {/* the last row of the canvas column; the overlays below keep clear of it through
            --layer-color-bar-height (LayerColorBar.module.scss) */}
        {colorBar && mode !== CanvasMode.PathPreview && <LayerColorBar />}
        <div className={styles['invisible-tools']}>
          <div id="tool_import" style={{ display: 'none' }} />
          {/* focused by text editing (textactions); kept out of the Tab order so Tab never lands off-screen */}
          <input id="text" size={32} tabIndex={-1} type="text" />
        </div>

        {mode !== CanvasMode.PathPreview && (
          <>
            {!isMobile && <PreviewFloatingBar />}
            <div className={styles['dpi-wrapper']} ref={dpiWrapperRef}>
              {!innerEngraving && <DpiInfo />}
            </div>
            <div className={styles['bottom-right']} ref={bottomRightRef}>
              <div className={styles.controls} ref={controlsRef}>
                <TimeEstimationButtonContextProvider>
                  <TimeEstimationButton />
                  <CanvasControl />
                </TimeEstimationButtonContextProvider>
              </div>
              {isMobile && <PreviewFloatingBar />}
            </div>
          </>
        )}

        {isMobile ? (
          drawerMode === 'ai-generate' && <MobileAiGenerate />
        ) : (
          <ToolBarDrawer enableResizable={false} mode="ai-generate">
            <AiGenerate />
          </ToolBarDrawer>
        )}
        {/* the generators all produce 2D artwork (boxgen, code, keychain, puzzle...), which an inner
            engraving document has nowhere to put — V1 only holds STL objects. The only exception is
            the 3D material test, still in development */}
        {(!innerEngraving || (!isMobile && isUvDev())) &&
          (isMobile ? (
            drawerMode === 'generator' && <MobileGenerators />
          ) : (
            <ToolBarDrawer enableResizable={false} mode="generator">
              <Generators />
            </ToolBarDrawer>
          ))}
        {/* phones have no room for the resizable side drawer: Beamy takes the whole screen there */}
        {isMobile ? (
          drawerMode === 'ai-chat' && <MobileBeamy />
        ) : (
          <ToolBarDrawer enableResizable={{ right: true }} mode="ai-chat">
            <Chat />
          </ToolBarDrawer>
        )}
        <ElementPanel />
      </div>
      {mode === CanvasMode.PathPreview && <PathPreview />}
    </div>
  );
};

export default memo(SvgEditor);
