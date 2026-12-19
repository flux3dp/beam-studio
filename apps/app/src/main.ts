// Run before the editor imports read and re-save preferences in each preloaded tab.
import './V3-initialization';

import { app } from '@electron/remote';
import { Titlebar, TitlebarColor } from 'custom-electron-titlebar';

import globalEvents from '@core/app/actions/global';
import { MenuEvents, MiscEvents } from '@core/app/constants/ipcEvents';
import router from '@core/app/router';
import { useAppearanceStore } from '@core/app/stores/appearanceStore';
import { getTitlebarColor } from '@core/helpers/appearance/applyAppearance';
import { handleWindowClose } from '@core/helpers/autoSaveRecovery/handleWindowClose';
import { setFileInAnotherTab } from '@core/helpers/fileImportHelper';
import { getOS } from '@core/helpers/getOS';
import { setCurrentVersion } from '@core/helpers/websocket';
import communicator from '@core/implementations/communicator';

import initBackendEvents from './init-backend-events';

import './loader';

declare global {
  var requireNode: (_name: string) => any;

  interface Window {
    $: any;
    electron?: {
      events: { [key: string]: string };
      ipc: any;
      remote: any;
    };
    FLUX: {
      allowTracking: boolean;
      backendAlive: boolean;
      /** Backend exited without ever coming up: waiting longer will not help. */
      backendFailed?: boolean;
      debug: boolean;
      dev: boolean;
      ghostPort: number;
      logFile?: any;
      timestamp: number;
      version: string;
    };
    jQuery: any;
    requirejs: (_deps: string[], _callback: (..._modules: any[]) => void) => void;
    svgCanvas: any;
    svgedit: any;
    svgEditor: any;
    titlebar?: any;
  }
}

function menuBar() {
  if (getOS() !== 'Windows') {
    return;
  }

  $('.content').css({ height: 'calc(100% - 30px)' });

  const titlebar = new Titlebar({
    backgroundColor: TitlebarColor.fromHex('#333'),
    icon: 'win-title-icon.png',
    shadow: false,
  });

  titlebar.updateTitle(' ');
  window.titlebar = titlebar;
  // recoloured in place for the palette in use, only with the appearance development setting on
  useAppearanceStore.subscribe((state) => {
    const color = getTitlebarColor(state);

    if (color) titlebar.updateBackground(TitlebarColor.fromHex(color));
  });
  communicator.on(MenuEvents.UpdateCustomTitlebar, () => {
    window.dispatchEvent(new Event('mousedown'));
  });
}

export default function main(): void {
  window.FLUX.version = app.getVersion();
  console.log(`Beam-Studio: ${window.FLUX.version}`);
  setCurrentVersion(window.FLUX.version);

  menuBar();

  communicator.on(MiscEvents.OpenFile, (_event: any, filePath: string) => {
    if (filePath) {
      // Use the helper to open the file in a new tab
      setFileInAnotherTab({ filePath, type: 'open' });
    }
  });

  // asks about unsaved changes, then replies; a tab closed this way leaves no backup to recover
  communicator.on(MiscEvents.WindowClose, handleWindowClose);

  globalEvents(() => {
    $('body').addClass(getOS().toLowerCase());
    router($('section.content')[0]);
  });
}

initBackendEvents();
main();
