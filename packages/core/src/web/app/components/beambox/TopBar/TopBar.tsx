import React, { memo, use, useEffect, useMemo, useRef, useState } from 'react';

import classNames from 'classnames';
import { pipe } from 'remeda';

import ObjectPanelController from '@core/app/components/beambox/RightPanel/contexts/ObjectPanelController';
import { useFindShortcut } from '@core/app/components/dialogs/FindInBeamStudio/useFindShortcut';
import JobActionsButton from '@core/app/components/JobHistory/JobActionsButton';
import { CanvasMode } from '@core/app/constants/canvasMode';
import { MiscEvents } from '@core/app/constants/ipcEvents';
import { CanvasContext } from '@core/app/contexts/CanvasContext';
import { useCanvasStore } from '@core/app/stores/canvas/canvasStore';
import { useGlobalPreferenceStore } from '@core/app/stores/globalPreferenceStore';
import { useIsMobile, useIsTabletOrMobile } from '@core/app/stores/screenStore';
import { useIsSymbolEditing } from '@core/app/svgedit/symbolDef/editMode/store';
import { discoverManager } from '@core/helpers/api/discover';
import checkSoftwareForAdor from '@core/helpers/check-software';
import { getOS } from '@core/helpers/getOS';
import { isListedDevice } from '@core/helpers/hooks/useDeviceList';
import getIsWeb from '@core/helpers/is-web';
import useI18n from '@core/helpers/useI18n';
import communicator from '@core/implementations/communicator';
import storage from '@core/implementations/storage';

import { usePreviewMachine } from '../PathPreview/previewMachine';

import AutoFocusButton from './AutoFocusButton';
import CommonTools from './CommonTools';
import DocumentButton from './DocumentButton';
import DrawerMenu from './DrawerMenu';
import FileName from './FileName';
import FrameButton from './FrameButton';
import GoButton from './GoButton';
import Menu from './Menu';
import PathPreviewButton from './PathPreviewButton';
import SelectMachineButton from './SelectMachineButton';
import StandardToolbar from './StandardToolbar';
import { getToolbarLayout } from './StandardToolbar/layout';
import { useWebToolbarLayout } from './StandardToolbar/useWebToolbarLayout';
import SymbolEditControls from './SymbolEditControls';
import Tabs from './tabs/Tabs';
import styles from './TopBar.module.scss';
import useToastAnchor from './useToastAnchor';
import WelcomePageButton from './WelcomePageButton';

const UnmemorizedTopBar = (): React.JSX.Element => {
  const { isDragRegion, isWeb } = useMemo(
    () => pipe(getIsWeb(), (isWeb) => ({ isDragRegion: getOS() === 'MacOS' && !isWeb, isWeb })),
    [],
  );
  const standard = useGlobalPreferenceStore((state) => state.standard_toolbar);
  const phone = useIsMobile();
  const layout = getToolbarLayout(isWeb, standard, phone);
  const webLayout = useWebToolbarLayout(isWeb, phone, layout);
  const isTablet = useIsTabletOrMobile();
  const editorLabel = useI18n().settings.groups.editor;

  // web only: the desktop app opens Find from its native Help menu accelerator
  useFindShortcut(isWeb);
  useToastAnchor(webLayout.bar);

  const mode = useCanvasStore((state) => state.mode);
  const isSymbolEditing = useIsSymbolEditing();
  const { currentUser, hasUnsavedChange, setSelectedDevice } = use(CanvasContext);
  const hasDiscoveredMachine = usePreviewMachine();
  const defaultDeviceUUID = useRef<null | string>(storage.get('selected-device') ?? null);
  const [isFullScreen, setIsFullScreen] = useState(false);

  useEffect(() => {
    const onFullScreenChange = (_: unknown, isFullScreen: boolean) => setIsFullScreen(isFullScreen);

    communicator.on(MiscEvents.WindowFullscreen, onFullScreenChange);

    return () => {
      communicator.off(MiscEvents.WindowFullscreen, onFullScreenChange);
    };
  }, []);

  useEffect(() => {
    let mounted = true;
    const unregister = discoverManager.register('top-bar', (deviceList) => {
      if (!mounted) return;

      usePreviewMachine.setState(deviceList.some(isListedDevice));
      setSelectedDevice((previous) => {
        if (previous || !defaultDeviceUUID.current) return previous;

        const defaultDevice = deviceList.find(({ uuid }) => uuid === defaultDeviceUUID.current);

        if (defaultDevice && !checkSoftwareForAdor(defaultDevice, false)) defaultDeviceUUID.current = null;
        else return defaultDevice || null;

        return previous;
      });
    });

    return () => {
      mounted = false;
      unregister();
      usePreviewMachine.setState(false);
    };
  }, [setSelectedDevice]);

  return (
    // box-less, so the bar, its hints and the web menu trigger lay out exactly as before
    <header
      aria-label={editorLabel}
      className={classNames(styles.banner, { [styles['with-toolbar']]: layout === 'desktop' })}
    >
      {/* first in the DOM so Tab reaches it first, as it sits at the far left of the bar; it is
          absolutely positioned at the top-left corner of the editor, so the order does not move it */}
      {isWeb && (
        <div className={styles['top-bar-menu-container']} data-testid="top-bar-menu">
          {isTablet ? <DrawerMenu email={currentUser?.email} /> : <Menu email={currentUser?.email} />}
        </div>
      )}
      <div
        className={classNames(styles['top-bar'], {
          [styles.draggable]: isDragRegion,
          [styles.web]: isWeb,
        })}
        data-compact={webLayout.compact}
        data-machine-icon={webLayout.machineWidth === 0}
        onClick={() => ObjectPanelController.updateActiveKey(null)}
        ref={webLayout.bar}
        style={webLayout.style}
      >
        <div
          className={classNames(styles.controls, styles.left, {
            [styles.space]: (isDragRegion && !isFullScreen) || isWeb,
          })}
          ref={webLayout.left}
        >
          {layout === 'web' ? (
            <StandardToolbar dirty={hasUnsavedChange} layout={layout} level={webLayout.level} webDocument={isWeb} />
          ) : isWeb ? (
            <>
              <WelcomePageButton />
              {!layout && mode === CanvasMode.Draw && <span aria-hidden className={styles['home-divider']} />}
              {!layout && <CommonTools hide={mode !== CanvasMode.Draw} />}
            </>
          ) : (
            <Tabs />
          )}
        </div>
        {isWeb && <FileName fitted={webLayout.fitted} hasUnsavedChange={hasUnsavedChange} />}
        <div className={classNames(styles.controls, styles.right)} ref={webLayout.machines}>
          {isSymbolEditing ? (
            <SymbolEditControls />
          ) : (
            <>
              <PathPreviewButton isDeviceConnected={hasDiscoveredMachine} />
              <DocumentButton />
              <SelectMachineButton />
              <div className={styles.tools}>
                <AutoFocusButton />
                <FrameButton />
              </div>
              <div className={styles.job}>
                <GoButton hasDiscoverdMachine={hasDiscoveredMachine} />
                <JobActionsButton compact={webLayout.compact} />
              </div>
            </>
          )}
        </div>
      </div>
      {layout === 'desktop' && <StandardToolbar dirty={hasUnsavedChange} layout={layout} webDocument={isWeb} />}
    </header>
  );
};

const TopBar = memo(UnmemorizedTopBar);

export default TopBar;
