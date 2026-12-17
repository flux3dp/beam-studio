import type { ReactNode } from 'react';
import React, { memo, useMemo, useRef } from 'react';
import { useEffect, useLayoutEffect } from 'react';

import classNames from 'classnames';

import svgEditor from '@core/app/actions/beambox/svg-editor';
import AiGenerate from '@core/app/components/AiGenerate';
import MobileAiGenerate from '@core/app/components/AiGenerate/mobile/MobileAiGenerate';
import EditorBackupRecovery from '@core/app/components/autoSaveRecovery/EditorBackupRecovery';
import ActiveCanvasChip, { CanvasChooserSheet } from '@core/app/components/beambox/CanvasesPanel/CanvasChooser';
import InnerEngravingCanvas from '@core/app/components/beambox/InnerEngraving/InnerEngravingCanvas';
import LayerColorBar from '@core/app/components/beambox/LayerColorBar';
import { useLayerColorBarVisible } from '@core/app/components/beambox/LayerColorBar/useLayerColorBarVisible';
import PathPreview from '@core/app/components/beambox/PathPreview';
import TopBarHints, { DRAWING_HINT_ID } from '@core/app/components/beambox/TopBar/TopBarHints';
import EditorBrowserCopies from '@core/app/components/browserCopies/EditorBrowserCopies';
import Chat from '@core/app/components/Chat';
import MobileBeamy from '@core/app/components/Chat/MobileBeamy';
import ElementPanel from '@core/app/components/dialogs/ElementPanel/ElementPanel';
import ObjectList from '@core/app/components/ObjectList';
import SymbolsDrawer from '@core/app/components/SymbolsDrawer';
import { CanvasMode } from '@core/app/constants/canvasMode';
import { SELECTION_COLOR } from '@core/app/constants/canvasOverlay';
import { TimeEstimationButtonContextProvider } from '@core/app/contexts/TimeEstimationButtonContext';
import { TopBarHintsContextProvider } from '@core/app/contexts/TopBarHintsContext';
import { useCanvasStore } from '@core/app/stores/canvas/canvasStore';
import { useIsMobile } from '@core/app/stores/screenStore';
import { getLibraryEditId } from '@core/app/svgedit/symbolDef/library/constants';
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
import ElementTitle from './ElementTitle';
import EmptyCanvasHint from './EmptyCanvasHint';
import FileDropOverlay from './FileDropOverlay';
import KeyboardShapeHint from './KeyboardShapeHint';
import LandscapeHint from './LandscapeHint';
import PreviewFloatingBar from './PreviewFloatingBar';
import Ruler from './Ruler';
import SelectionActions from './SelectionActions';
import SelectionStatus from './SelectionStatus';
import styles from './SvgEditor.module.scss';
import TextPlacementGuide from './TextPlacementGuide';
import TimeEstimationButton from './TimeEstimationButton';
import useOverlayClearance from './useOverlayClearance';
import Workarea from './Workarea';

const SvgEditor = (): ReactNode => {
  const isMobile = useIsMobile();
  const { drawerMode, mode } = useCanvasStore();
  const innerEngraving = useInnerEngravingActive();
  const colorBar = useLayerColorBarVisible();
  const osName = useMemo(() => getOS(), []);
  const guidanceRef = useRef<HTMLDivElement>(null);
  const overlaysRef = useRef<HTMLDivElement>(null);

  useOverlayClearance(overlaysRef, mode !== CanvasMode.PathPreview);

  useLayoutEffect(() => {
    const guidance = guidanceRef.current;
    const strip = guidance?.firstElementChild;
    const area = document.getElementById('workarea');
    const viewport = document.getElementById('workarea-container');

    if (!guidance || !strip || !area || !viewport || typeof ResizeObserver === 'undefined') return;

    let previousHeight: number | undefined;
    const update = () => {
      if (!guidance.clientWidth) return;

      const height = guidance.getBoundingClientRect().height;
      const floatingHeight = height ? 0 : strip.getBoundingClientRect().height;

      viewport.style.setProperty('--floating-guidance-height', `${floatingHeight}px`);

      if (previousHeight !== undefined && previousHeight !== height) {
        area.scrollTop += height - previousHeight;

        const ruler = document.getElementById('ruler_y');

        if (ruler) ruler.scrollTop = area.scrollTop;
      }

      previousHeight = height;
    };
    const observer = new ResizeObserver(update);

    observer.observe(guidance);
    observer.observe(strip);
    update();

    return () => observer.disconnect();
  }, []);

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
      } else {
        // a web page opened to edit a library symbol (docs/prd/symbol.md S10)
        const libraryId = getLibraryEditId();

        if (libraryId) importFileInCurrentTab({ id: libraryId, type: 'symbol-library' });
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
        style={
          {
            '--canvas-selection-color': SELECTION_COLOR,
            ...(mode === CanvasMode.PathPreview && { maxWidth: 0, visibility: 'hidden' }),
          } as React.CSSProperties
        }
      >
        <Banner />
        <LandscapeHint />
        <div className={styles.guidance} ref={guidanceRef}>
          <div
            className={styles.strip}
            data-inline-guidance={(!isMobile && !innerEngraving && mode === CanvasMode.Draw) || undefined}
          >
            <ElementTitle />
            <div className={styles.messages}>
              <TopBarHintsContextProvider>
                <TopBarHints />
              </TopBarHintsContextProvider>
              <KeyboardShapeHint />
              <EmptyCanvasHint />
            </div>
          </div>
        </div>
        <div className={styles['workarea-container']} id="workarea-container">
          <SelectionStatus />
          <div className={styles['top-center']}>
            <EditorBrowserCopies />
            <EditorBackupRecovery />
            {!isMobile && !innerEngraving && mode === CanvasMode.Draw && drawerMode === 'none' && <SelectionActions />}
          </div>
          {!innerEngraving && <Ruler />}
          {/* svgcontent still holds the layers and the projection rects, so the SVG canvas stays
              mounted underneath the 3D canvas rather than being unmounted */}
          <Workarea
            className={classNames(styles.workarea, {
              mac: osName === 'MacOS',
              [styles.hidden]: innerEngraving,
              [styles.mac]: osName === 'MacOS',
            })}
            drawingHintId={DRAWING_HINT_ID}
            isActiveSurface={!innerEngraving}
          />
          {!innerEngraving && mode === CanvasMode.Draw && <TextPlacementGuide />}
          {innerEngraving && <InnerEngravingCanvas />}
          <FileDropOverlay />
          {mode !== CanvasMode.PathPreview && (
            <>
              {!isMobile && <PreviewFloatingBar />}
              <div className={styles['bottom-right']} ref={overlaysRef}>
                <div className={styles.readouts}>
                  {/* the canvas being edited, first in the row: it opens the canvases */}
                  <ActiveCanvasChip />
                  {/* the layer colour pill; the resolution is in the layer parameters */}
                  <div className={styles['layer-colors']} data-canvas-obstacle>
                    {colorBar && <LayerColorBar />}
                  </div>
                  <div className={styles.controls} data-canvas-obstacle>
                    <TimeEstimationButtonContextProvider>
                      <TimeEstimationButton />
                      <CanvasControl />
                    </TimeEstimationButtonContextProvider>
                  </div>
                </div>
                {isMobile && (
                  <div data-canvas-obstacle>
                    <PreviewFloatingBar />
                  </div>
                )}
              </div>
            </>
          )}
        </div>
        <div className={styles['invisible-tools']}>
          <div id="tool_import" style={{ display: 'none' }} />
          {/* focused by text editing (textactions); kept out of the Tab order so Tab never lands off-screen */}
          <input id="text" size={32} tabIndex={-1} type="text" />
        </div>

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
        {!isMobile && !innerEngraving && (
          <ToolBarDrawer enableResizable={false} mode="symbols">
            <SymbolsDrawer />
          </ToolBarDrawer>
        )}
        {/* phones have no room for the resizable side drawer: Beamy takes the whole screen there */}
        {isMobile ? (
          drawerMode === 'ai-chat' && <MobileBeamy />
        ) : (
          <ToolBarDrawer enableResizable={{ right: true }} mode="ai-chat">
            <Chat />
          </ToolBarDrawer>
        )}
        <ElementPanel />
        <ObjectList />
        <CanvasChooserSheet />
      </div>
      {mode === CanvasMode.PathPreview && <PathPreview />}
    </div>
  );
};

export default memo(SvgEditor);
