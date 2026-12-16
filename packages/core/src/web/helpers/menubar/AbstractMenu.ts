import { sprintf } from 'sprintf-js';

import menuActions from '@core/app/actions/beambox/menuActions';
import menuDeviceActions, { checkCalibrationProject } from '@core/app/actions/beambox/menuDeviceActions';
import { isIdExist } from '@core/app/actions/dialog-controller';
import MessageCaller, { MessageLevel } from '@core/app/actions/message-caller';
import { isMeasuring, stopMeasurePoints } from '@core/app/components/beambox/MeasurePoints/openState';
import { isFindInBeamStudioOpen } from '@core/app/components/dialogs/FindInBeamStudio/openState';
import { isKeyboardShortcutsOpen } from '@core/app/components/dialogs/KeyboardShortcuts/openState';
import { isSampleDialogOpen } from '@core/app/components/dialogs/MaterialTestGeneratorPanel/samples/openState';
import { MenuEvents } from '@core/app/constants/ipcEvents';
import { checkMenuActionInSymbolEdit } from '@core/app/svgedit/symbolDef/editMode/gate';
import { finishWarp, useWarpDraft } from '@core/app/svgedit/warp/draft';
import DeviceMaster from '@core/helpers/device-master';
import {
  canStartCurveEngraving,
  getActiveExclusiveMode,
  subscribeExclusiveModeGate,
} from '@core/helpers/exclusiveModes';
import { isAtPage } from '@core/helpers/hashHelper';
import i18n from '@core/helpers/i18n';
import type { ExampleFileKey } from '@core/helpers/menubar/exampleFiles';
import { loadExampleFile } from '@core/helpers/menubar/exampleFiles';
import { MENU_ITEMS } from '@core/helpers/menubar/menuItemStatus';
import customMenuActionProvider from '@core/implementations/customMenuActionProvider';
import menuEventListenerFactory from '@core/implementations/menuEventListenerFactory';
import type { IDeviceInfo } from '@core/interfaces/IDevice';

type MenuActions = { [key: string]: (device?: IDeviceInfo) => void };

export default abstract class AbstractMenu {
  abstract init(): void;

  abstract enable(items: string[]): void;

  abstract disable(items: string[]): void;

  abstract updateLanguage(): void;

  /**
   * Applies enable/disable changes still waiting to reach the menu (the desktop app batches them),
   * so that Find in Beam Studio checks an entry against the menu as the user would see it now.
   */
  flushPendingChanges(): void {}

  private menuEventRegistered = false;

  protected initMenuEvents(): void {
    const registerMenuClickEvents = () => {
      this.menuEventRegistered = true;

      const menuEventListener = menuEventListenerFactory.createMenuEventListener();

      menuEventListener.on(
        MenuEvents.MenuClick,
        (
          _: any,
          menuItem: {
            id: string;
            machineName?: string;
            serial?: string;
            uuid?: string;
          },
        ) => {
          const actionId = menuItem.id;

          // reading the shortcut reference runs nothing, native accelerators included
          if (isKeyboardShortcutsOpen() && actionId !== 'KEYBOARD_SHORTCUTS') return;

          // nor does searching: a background accelerator must not edit the document under the palette
          if (isFindInBeamStudioOpen() && actionId !== 'FIND_IN_BEAM_STUDIO') return;

          // Desktop accelerators bypass the keyboard scope of the preview.
          if (isIdExist('image-crop') || isIdExist('paste-with-layers') || isIdExist('export-selected-svg')) return;

          if (isSampleDialogOpen()) return;

          if (isMeasuring() && !actionId.startsWith('ZOOM_') && actionId !== 'FITS_TO_WINDOW') {
            if (actionId === 'MEASURE_POINTS') stopMeasurePoints();

            return;
          }

          if (!checkMenuActionInSymbolEdit(actionId)) return;

          if (useWarpDraft.getState().draft) {
            if (
              actionId === 'MEASURE_POINTS' ||
              ['COPY', 'CUT', 'DELETE', 'PASTE', 'PASTE_IN_PLACE', 'PASTE_WITH_LAYERS', 'SELECT_ALL'].includes(actionId)
            ) {
              return;
            }

            // History consumes the draft itself. Zoom operates on the current editing view.
            if (!['REDO', 'UNDO'].includes(actionId) && !actionId.startsWith('ZOOM_')) finishWarp();
          }

          const commonActions: MenuActions = {
            ...menuActions,
            ...customMenuActionProvider.getCustomMenuActions(),
          };

          if (commonActions[actionId]) {
            commonActions[actionId]();
          } else if ((menuDeviceActions as MenuActions)[actionId]) {
            if (actionId.startsWith('CALIBRATE_') && isAtPage('welcome') && !checkCalibrationProject()) return;

            const callback = {
              onSuccess: (device: IDeviceInfo) => {
                setTimeout(() => MessageCaller.closeMessage('select-device'), 500);
                (menuDeviceActions as MenuActions)[actionId](device);
              },
              onTimeout: () => {
                MessageCaller.openMessage({
                  content: i18n.lang.message.connectionTimeout,
                  duration: 10,
                  key: 'select-device',
                  level: MessageLevel.ERROR,
                });
                console.log('select device timeout');
              },
              timeout: 20000,
            };

            MessageCaller.openMessage({
              content: sprintf(i18n.lang.message.connectingMachine, menuItem.machineName),
              duration: 20,
              key: 'select-device',
              level: MessageLevel.LOADING,
            });

            if (menuItem.serial) {
              DeviceMaster.getDiscoveredDevice('serial', menuItem.serial, callback);
            } else {
              DeviceMaster.getDiscoveredDevice('uuid', menuItem.uuid!, callback);
            }
          } else {
            loadExampleFile(actionId as ExampleFileKey);
          }
        },
      );
    };

    if (!this.menuEventRegistered) {
      registerMenuClickEvents();

      subscribeExclusiveModeGate('curve-engraving', this.checkCurveEngraving);
      subscribeExclusiveModeGate('rotary', () => this.checkRotarySetup());
    }
  }

  attach(enabledItems?: string[]): void {
    let itemsToEnable: string[] = [];
    let itemsToDisable: string[] = [];

    if (!enabledItems) {
      itemsToEnable = [...MENU_ITEMS];
    } else if (enabledItems.length === 0) {
      itemsToDisable = [...MENU_ITEMS];
    } else {
      itemsToEnable = enabledItems;
      itemsToDisable = MENU_ITEMS.filter((item) => !enabledItems.includes(item));
    }

    this.enable(itemsToEnable);
    this.disable(itemsToDisable);
  }

  detach(): void {
    this.disable([...MENU_ITEMS]);
  }

  checkCurveEngraving = (canStart = canStartCurveEngraving()) => {
    const supportCurveEngraving = isAtPage('editor') && canStart;

    if (supportCurveEngraving) {
      this.enable(['START_CURVE_ENGRAVING_MODE']);
    } else {
      this.disable(['START_CURVE_ENGRAVING_MODE']);
    }
  };

  /**
   * Rotary Setup stays available while no other exclusive mode is in effect (or the rotary itself
   * is): with curve engraving data on the canvas or in inner engraving mode, the dialog would turn
   * that mode off as a side effect of enabling the rotary. The document settings switch is gated
   * the same way.
   */
  checkRotarySetup = () => {
    const activeMode = getActiveExclusiveMode();
    const canOpen = isAtPage('editor') && (activeMode === null || activeMode === 'rotary');

    if (canOpen) {
      this.enable(['ROTARY_SETUP']);
    } else {
      this.disable(['ROTARY_SETUP']);
    }
  };
}
