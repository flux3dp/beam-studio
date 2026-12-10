import React from 'react';

import alertCaller from '@core/app/actions/alert-caller';
import ObjectPanelController from '@core/app/components/beambox/RightPanel/contexts/ObjectPanelController';
import GoogleFontsPanel from '@core/app/components/beambox/RightPanel/OptionsBlocks/TextOptions/components/GoogleFontsPanel';
import Boxgen from '@core/app/components/boxgen/Boxgen';
import AboutBeamStudio from '@core/app/components/dialogs/AboutBeamStudio';
import AnnouncementPanel from '@core/app/components/dialogs/AnnouncementPanel';
import CartridgeSettingPanel from '@core/app/components/dialogs/CartridgeSettingPanel';
import ChangeLog from '@core/app/components/dialogs/ChangeLog';
import CodeGenerator from '@core/app/components/dialogs/CodeGenerator';
import DeviceSelector from '@core/app/components/dialogs/DeviceSelector';
import DocumentSettings from '@core/app/components/dialogs/DocumentSettings';
import DxfUnitDialog from '@core/app/components/dialogs/DxfUnitDialog';
import type { DxfDrawingSize } from '@core/app/components/dialogs/DxfUnitDialog';
import FluxCredit, { type FluxCreditReason } from '@core/app/components/dialogs/FluxCredit';
import FluxIdLogin from '@core/app/components/dialogs/FluxIdLogin';
import FluxPlusWarning from '@core/app/components/dialogs/FluxPlusWarning';
import CropPanel from '@core/app/components/dialogs/image/CropPanel';
import LayerColorConfigPanel from '@core/app/components/dialogs/LayerColorConfig';
import MaterialTestGeneratorPanel from '@core/app/components/dialogs/MaterialTestGeneratorPanel';
import InnerEngravingMaterialTestPanel from '@core/app/components/dialogs/MaterialTestGeneratorPanel/InnerEngraving';
import MediaTutorial from '@core/app/components/dialogs/MediaTutorial';
import MyCloud from '@core/app/components/dialogs/myCloud/MyCloud';
import SaveFileModal from '@core/app/components/dialogs/myCloud/SaveFileModal';
import NetworkTestingPanel from '@core/app/components/dialogs/NetworkTestingPanel';
import PreviewHeight from '@core/app/components/dialogs/PreviewHeight';
import ConnectionTest from '@core/app/components/dialogs/promark/ConnectionTest';
import Prompt from '@core/app/components/dialogs/Prompt';
import RadioSelectDialog from '@core/app/components/dialogs/RadioSelectDialog';
import type { RadioSelectOption } from '@core/app/components/dialogs/RadioSelectDialog';
import RatingPanel from '@core/app/components/dialogs/RatingPanel';
import SocialMediaModal from '@core/app/components/dialogs/SocialMediaModal';
import SvgNestButtons from '@core/app/components/dialogs/SvgNestButtons';
import ImageEditPanel from '@core/app/components/ImageEditPanel';
import StampMakerPanel from '@core/app/components/StampMakerPanel';
import TabPanel from '@core/app/components/TabPanel';
import InterfaceTour from '@core/app/components/tutorials/InterfaceTour';
import Tutorial from '@core/app/components/tutorials/Tutorial';
import { saveScrollPositions } from '@core/app/components/tutorials/utils/tourGeometry';
import alertConstants from '@core/app/constants/alert-constants';
import type { DevicePickerResult } from '@core/app/constants/connection-constants';
import { INTERFACE_TUTORIAL_ID } from '@core/app/constants/tutorial-constants';
import { eventEmitter } from '@core/app/contexts/DialogContext';
import { useGlobalPreferenceStore } from '@core/app/stores/globalPreferenceStore';
import selectionManager from '@core/app/svgedit/selection';
import DialogBox from '@core/app/widgets/Dialog-Box';
import { loadLayout } from '@core/app/widgets/dockable/utils';
import InputLightBox from '@core/app/widgets/InputLightbox';
import type { AlertConfigKey } from '@core/helpers/api/alert-config';
import { getCurrentUser, getInfo } from '@core/helpers/api/flux-id';
import { swiftrayClient } from '@core/helpers/api/swiftray-client';
import checkDeviceStatus from '@core/helpers/check-device-status';
import deviceMaster from '@core/helpers/device-master';
import eventEmitterFactory from '@core/helpers/eventEmitterFactory';
import { PATH_SEPARATORS } from '@core/helpers/file/export/utils/fileStem';
import i18n from '@core/helpers/i18n';
import versionChecker from '@core/helpers/version-checker';
import webNeedConnectionWrapper from '@core/helpers/web-need-connection-helper';
import type { ChipSettings } from '@core/interfaces/Cartridge';
import type { IAnnouncement } from '@core/interfaces/IAnnouncement';
import type { IDeviceInfo } from '@core/interfaces/IDevice';
import type { IDialogBoxStyle, IInputLightBox, InputType, IPrompt } from '@core/interfaces/IDialog';
import type { ICommand } from '@core/interfaces/IHistory';
import type { IMediaTutorial, ITutorial, TutorialOutcome } from '@core/interfaces/ITutorial';
import type { GlobalPreferenceKey } from '@core/interfaces/Preference';

const layerPanelEventEmitter = eventEmitterFactory.createEventEmitter('layer-panel');

const addDialogComponent = (id: string, component: React.JSX.Element): void => {
  eventEmitter.emit('ADD_DIALOG_COMPONENT', id, component);
};

const clearAllDialogComponents = (): void => {
  eventEmitter.emit('CLEAR_ALL_DIALOG_COMPONENTS');
};

const isIdExist = (id: string): boolean => {
  const response = { isIdExist: false };

  eventEmitter.emit('CHECK_ID_EXIST', id, response);

  return response.isIdExist;
};

/** True while any alert or progress is open (they show above every dialog) */
const hasAnyAlertOrProgress = (): boolean => {
  const alertProgress = { result: false };

  eventEmitterFactory.createEventEmitter('alert-progress').emit('CHECK_ANY_ALERT_PROGRESS', alertProgress);

  return alertProgress.result;
};

/** True while any dialog, alert or progress is open */
const hasAnyModal = (): boolean => {
  const dialog = { result: false };
  const alertProgress = { result: false };

  eventEmitter.emit('CHECK_ANY_DIALOG', dialog);
  eventEmitterFactory.createEventEmitter('alert-progress').emit('CHECK_ANY_ALERT_PROGRESS', alertProgress);

  return dialog.result || alertProgress.result;
};

const popDialogById = (id: string): void => {
  eventEmitter.emit('POP_DIALOG_BY_ID', id);
};

let promptIndex = 0;
const getPromptId = (): string => {
  const id = `prompt-${promptIndex}`;

  promptIndex = (promptIndex + 1) % 10000;

  return id;
};

interface LoginDialogOptions {
  /** One line under the title saying what needs the account; only for this invocation */
  context?: string;
}

const showLoginDialog = (callback?: () => void, silent = false, { context }: LoginDialogOptions = {}): void => {
  if (isIdExist('flux-id-login')) {
    return;
  }

  // Focus goes back to the opener through DialogContext's shared focus return (keyboard users)
  addDialogComponent(
    'flux-id-login',
    <FluxIdLogin
      context={context}
      onClose={() => {
        popDialogById('flux-id-login');
        callback?.();
      }}
      silent={silent}
    />,
  );
};

const forceLoginWrapper = (
  callback: () => Promise<void> | void,
  silent?: boolean,
  failCallback?: () => Promise<void> | void,
): void => {
  let user = getCurrentUser();

  if (!user) {
    showLoginDialog(() => {
      user = getCurrentUser();

      if (user) callback();
      else failCallback?.();
    }, silent);
  } else {
    callback();
  }
};

// TODO: decouple dialog caller and dialog modals
const showFluxPlusWarning = (monotype?: boolean): void => {
  if (isIdExist('flux-plus-warning')) {
    return;
  }

  addDialogComponent(
    'flux-plus-warning',
    <FluxPlusWarning monotype={monotype} onClose={() => popDialogById('flux-plus-warning')} />,
  );
};

eventEmitter.on('SHOW_FLUX_PLUS_WARNING', showFluxPlusWarning);

const showDeviceSelector = (onSelect: (device: DevicePickerResult) => void) => {
  addDialogComponent(
    'device-selector',
    <DeviceSelector onClose={() => popDialogById('device-selector')} onSelect={onSelect} />,
  );
};

const promptDialog = (args: IPrompt): void => {
  const id = getPromptId();

  promptIndex = (promptIndex + 1) % 10000;
  addDialogComponent(
    id,
    <Prompt
      caption={args.caption!}
      defaultValue={args.defaultValue}
      message={args.message}
      onCancel={args.onCancel}
      onClose={() => popDialogById(id)}
      onYes={args.onYes!}
      selectOnOpen={args.selectOnOpen}
    />,
  );
};

export default {
  addDialogComponent,
  clearAllDialogComponents,
  forceLoginWrapper,
  getPreviewHeight: (args: { initValue: number | undefined }): Promise<null | number> =>
    new Promise((resolve) => {
      const id = 'get-preview-height';

      if (isIdExist(id)) {
        popDialogById(id);
      }

      addDialogComponent(
        id,
        <PreviewHeight initValue={args.initValue} onClose={() => popDialogById(id)} onOk={(val) => resolve(val)} />,
      );
    }),
  getPromptValue: (args: IPrompt): Promise<null | string> =>
    new Promise((resolve) => {
      const onYes = (val?: string) => resolve(val ?? null);
      const onCancel = () => resolve(null);

      promptDialog({ ...args, onCancel, onYes });
    }),
  hasAnyAlertOrProgress,
  hasAnyModal,
  isIdExist,
  popDialogById,
  promptDialog,
  /**
   * Web Save / Save As: ask for the name of the downloaded scene file
   * @returns the file name without the `.beam` suffix, or null when cancelled
   */
  promptSceneDownloadName: (title: string): Promise<null | string> =>
    new Promise<null | string>((resolve) => {
      const { lang } = i18n;

      addDialogComponent(
        'scene-download-name',
        <SaveFileModal
          fieldLabel={lang.topmenu.file.file_name}
          hint={lang.topmenu.file.download_copy_hint}
          okText={lang.my_cloud.action.download}
          onClose={(fileName: null | string) => {
            popDialogById('scene-download-name');
            resolve(fileName);
          }}
          separators={PATH_SEPARATORS}
          suffix=".beam"
          title={title}
        />,
      );
    }),
  saveToCloud: (uuid?: string): Promise<{ fileName: null | string; isCancelled?: boolean }> =>
    new Promise<{ fileName: null | string; isCancelled?: boolean }>((resolve) => {
      addDialogComponent(
        'save-to-cloud',
        <SaveFileModal
          onClose={(fileName: null | string, isCancelled?: boolean) => {
            popDialogById('save-to-cloud');
            resolve({ fileName, isCancelled });
          }}
          uuid={uuid}
        />,
      );
    }),
  selectDevice: async (): Promise<DevicePickerResult> => {
    const device = await webNeedConnectionWrapper(
      () => new Promise<DevicePickerResult>((resolve) => showDeviceSelector(resolve)),
    );

    return device;
  },
  showAboutBeamStudio: (): void => {
    if (isIdExist('about-bs')) {
      return;
    }

    addDialogComponent('about-bs', <AboutBeamStudio onClose={() => popDialogById('about-bs')} />);
  },
  showAnnouncementDialog: (announcement: IAnnouncement): void => {
    const id = `announcement-${announcement.id}`;

    if (isIdExist(id)) {
      return;
    }

    addDialogComponent(id, <AnnouncementPanel announcement={announcement} onClose={() => popDialogById(id)} />);
  },
  showBoxGen: (onClose: () => void = () => {}): void => {
    if (isIdExist('box-gen')) {
      return;
    }

    addDialogComponent(
      'box-gen',
      <Boxgen
        onClose={() => {
          onClose();
          popDialogById('box-gen');
        }}
      />,
    );
  },
  showCartridgeSettingPanel: (initData: ChipSettings, inkLevel: number): void => {
    if (isIdExist('cartridge-setting')) {
      return;
    }

    addDialogComponent(
      'cartridge-setting',
      <CartridgeSettingPanel
        initData={initData}
        inkLevel={inkLevel}
        onClose={() => popDialogById('cartridge-setting')}
      />,
    );
  },
  showChangLog: (args: { callback?: () => void } = {}): void => {
    if (isIdExist('change-log')) {
      return;
    }

    const { callback } = args;

    addDialogComponent(
      'change-log',
      <ChangeLog
        onClose={() => {
          popDialogById('change-log');
          callback?.();
        }}
      />,
    );
  },
  showCodeGenerator: (onClose: () => void = () => {}): void => {
    if (isIdExist('code-generator')) {
      return;
    }

    addDialogComponent(
      'code-generator',
      <CodeGenerator
        onClose={() => {
          popDialogById('code-generator');
          onClose();
        }}
      />,
    );
  },
  showConfirmPromptDialog: (args: {
    alertConfigKey?: AlertConfigKey;
    caption?: string;
    confirmValue?: string;
    /** Rows listed between the title and the message, under `listTitle` */
    listItems?: string[];
    listTitle?: string;
    message?: string;
  }): Promise<boolean> =>
    new Promise((resolve) => {
      const id = getPromptId();

      addDialogComponent(
        id,
        <Prompt
          alertConfigKey={args.alertConfigKey}
          caption={args.caption!}
          confirmValue={args.confirmValue}
          listItems={args.listItems}
          listTitle={args.listTitle}
          message={args.message}
          onCancel={() => resolve(false)}
          onClose={() => popDialogById(id)}
          onYes={(value) => {
            if (value?.toLowerCase() === args.confirmValue?.toLowerCase()) {
              resolve(true);
            }
          }}
          placeholder={args.confirmValue}
        />,
      );
    }),
  showConnectionTest: async (device: IDeviceInfo): Promise<void> => {
    const vc = versionChecker(swiftrayClient.version);

    if (!vc.meetRequirement('SWIFTRAY_CONNECTION_TEST')) {
      alertCaller.popUp({
        buttonType: alertConstants.INFO,
        caption: i18n.lang.message.wrong_swiftray_version_title,
        id: 'swiftray-version-warning',
        message: i18n.lang.message.wrong_swiftray_version_message.replace('{version}', swiftrayClient.version),
      });

      return;
    }

    await deviceMaster.select(device);

    const res = await checkDeviceStatus(device);

    if (!res) {
      return;
    }

    const id = 'promark-connection-test';

    if (!isIdExist(id)) {
      addDialogComponent(id, <ConnectionTest device={device} onClose={() => popDialogById(id)} />);
    }
  },
  showCropPanel: (): void => {
    if (isIdExist('image-crop')) {
      return;
    }

    if (selectionManager.isMultiSelecting) {
      return;
    }

    const element = selectionManager.getSelectedElements()[0];

    if (!element || element.tagName !== 'image') {
      return;
    }

    const src = element.getAttribute('origImage') || element.getAttribute('xlink:href');

    addDialogComponent(
      'image-crop',
      <CropPanel
        image={element as SVGImageElement}
        onClose={() => {
          popDialogById('image-crop');
          ObjectPanelController.updateActiveKey(null);
        }}
        src={src!}
      />,
    );
  },
  showDialogBox: (id: string, style: IDialogBoxStyle, content: string): void => {
    if (isIdExist(id)) {
      return;
    }

    console.log(style);

    addDialogComponent(
      id,
      <DialogBox
        arrowColor={style.arrowColor}
        arrowDirection={style.arrowDirection}
        arrowHeight={style.arrowHeight}
        arrowPadding={style.arrowPadding}
        arrowWidth={style.arrowWidth}
        content={content}
        onClose={() => popDialogById(id)}
        position={style.position}
      />,
    );
  },
  /** `focusWorkarea` puts focus on the machine field when the dialog opens */
  showDocumentSettings: (opts?: { focusWorkarea?: boolean }): void => {
    if (isIdExist('docu-setting')) {
      return;
    }

    const unmount = () => popDialogById('docu-setting');

    addDialogComponent('docu-setting', <DocumentSettings focusWorkarea={opts?.focusWorkarea} unmount={unmount} />);
  },
  /** Asks for the DXF drawing unit; resolves the millimetres per drawing unit, or null when cancelled */
  showDxfDpiSelector: ({
    bbox,
    insunits,
  }: {
    bbox: DxfDrawingSize | null;
    insunits?: number;
  }): Promise<null | number> =>
    new Promise<null | number>((resolve) => {
      addDialogComponent(
        'dxf-dpi-select',
        <DxfUnitDialog
          bbox={bbox}
          insunits={insunits}
          onCancel={() => {
            popDialogById('dxf-dpi-select');
            resolve(null);
          }}
          onOk={(factor) => {
            popDialogById('dxf-dpi-select');
            resolve(factor);
          }}
        />,
      );
    }),
  showFluxCreditDialog: (reason: FluxCreditReason = 'account'): void => {
    if (isIdExist('flux-id-credit')) {
      return;
    }

    // The dialog is unmounted when it closes, so it cannot hand focus back by itself
    const opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;

    forceLoginWrapper(async () => {
      await getInfo({ silent: true });

      if (isIdExist('flux-id-credit')) {
        return;
      }

      addDialogComponent(
        'flux-id-credit',
        <FluxCredit
          onClose={() => {
            popDialogById('flux-id-credit');

            if (opener?.isConnected) opener.focus();
          }}
          reason={reason}
        />,
      );
    }, true);
  },
  showGoogleFontsPanel: (
    onFontSelect: (fontFamily: string) => void,
    initialPreviewText = '',
    onClosed?: () => void,
  ): void => {
    const id = 'google-fonts-panel';

    if (isIdExist(id)) {
      return;
    }

    addDialogComponent(
      id,
      <GoogleFontsPanel
        initialPreviewText={initialPreviewText}
        onClose={() => {
          popDialogById(id);
          onClosed?.();
        }}
        onFontSelect={(fontFamily: string) => {
          onFontSelect(fontFamily);
          popDialogById(id);
          onClosed?.();
        }}
        visible={true}
      />,
    );
  },
  showImageEditPanel: (onClose: () => void = () => {}): void => {
    if (isIdExist('image-edit-panel')) {
      return;
    }

    if (selectionManager.isMultiSelecting) {
      return;
    }

    const element = selectionManager.getSelectedElements()[0];

    if (!element || element.tagName !== 'image') {
      return;
    }

    const src = element.getAttribute('origImage') || element.getAttribute('xlink:href');

    addDialogComponent(
      'image-edit-panel',
      <ImageEditPanel
        image={element as SVGImageElement}
        onClose={() => {
          onClose();
          ObjectPanelController.updateActiveKey(null);
          popDialogById('image-edit-panel');
        }}
        src={src!}
      />,
    );
  },
  showInnerEngravingMaterialTestGenerator: (onClose: () => void = () => {}): void => {
    if (isIdExist('material-test-generator')) {
      return;
    }

    addDialogComponent(
      'material-test-generator',
      <InnerEngravingMaterialTestPanel
        onClose={() => {
          popDialogById('material-test-generator');
          onClose();
        }}
      />,
    );
  },
  showInputLightbox: <T extends InputType>(id: string, args: IInputLightBox<T>): void => {
    addDialogComponent(
      id,
      <InputLightBox
        accept={args.accept}
        caption={args.caption}
        confirmText={args.confirmText!}
        defaultValue={args.defaultValue!}
        fileError={args.fileError}
        inputHeader={args.inputHeader!}
        maxLength={args.maxLength!}
        onCancel={args.onCancel}
        onClose={() => popDialogById(id)}
        onSubmit={args.onSubmit}
        type={args.type || 'text'}
      />,
    );
  },
  showLayerColorConfig: (): void => {
    if (isIdExist('layer-color-config')) {
      return;
    }

    addDialogComponent(
      'layer-color-config',
      <LayerColorConfigPanel onClose={() => popDialogById('layer-color-config')} />,
    );
  },
  showLoadingWindow: (): void => {
    const id = 'loading-window';

    if (isIdExist(id)) {
      return;
    }

    addDialogComponent(
      id,
      <div className="loading-background">
        <div className="spinner-roller absolute-center" />
      </div>,
    );
  },
  showLoginDialog,
  showMaterialTestGenerator: (onClose: () => void = () => {}): void => {
    if (isIdExist('material-test-generator')) {
      return;
    }

    addDialogComponent(
      'material-test-generator',
      <MaterialTestGeneratorPanel
        onClose={() => {
          popDialogById('material-test-generator');
          onClose();
        }}
      />,
    );
  },
  showMediaTutorial: (data: IMediaTutorial[]): Promise<void> =>
    new Promise<void>((resolve) => {
      addDialogComponent(
        'media-tutorial',
        <MediaTutorial
          data={data}
          onClose={() => {
            popDialogById('media-tutorial');
            resolve();
          }}
        />,
      );
    }),
  showMyCloud: (onClose?: () => void): void => {
    if (isIdExist('my-cloud')) {
      return;
    }

    forceLoginWrapper(() => {
      if (isIdExist('my-cloud')) {
        return;
      }

      addDialogComponent(
        'my-cloud',
        <MyCloud
          onClose={() => {
            onClose?.();
            popDialogById('my-cloud');
          }}
        />,
      );
    }, true);
  },
  showNetworkTestingPanel: (ip?: string): void => {
    if (isIdExist('network-test')) {
      return;
    }

    addDialogComponent('network-test', <NetworkTestingPanel ip={ip!} onClose={() => popDialogById('network-test')} />);
  },

  showRadioSelectDialog: <T,>({
    options,
    defaultValue = options[0].value,
    description,
    id = 'radio-select',
    title,
  }: {
    defaultValue?: T;
    description?: React.ReactNode;
    id?: string;
    options: Array<RadioSelectOption<T>>;
    title: string;
  }): Promise<null | T> =>
    new Promise((resolve) => {
      if (isIdExist(id)) {
        return;
      }

      addDialogComponent(
        id,
        <RadioSelectDialog<T>
          defaultValue={defaultValue}
          description={description}
          onCancel={() => {
            popDialogById(id);
            resolve(null);
          }}
          onOk={(val) => {
            popDialogById(id);
            useGlobalPreferenceStore.getState().set(id as GlobalPreferenceKey, val as any);
            resolve(val);
          }}
          options={options}
          title={title}
        />,
      );
    }),
  showRatingDialog: (onSubmit: (score: number) => void): void => {
    if (isIdExist('rating-dialog')) {
      return;
    }

    addDialogComponent(
      'rating-dialog',
      <RatingPanel onClose={() => popDialogById('rating-dialog')} onSubmit={onSubmit} />,
    );
  },
  showSocialMedia: (autoPopup?: boolean): void => {
    const id = 'social-media';

    if (isIdExist(id)) {
      return;
    }

    addDialogComponent(id, <SocialMediaModal autoPopup={autoPopup} onClose={() => popDialogById(id)} />);
  },
  showStampMakerPanel: (onClose: () => void = () => {}): void => {
    if (isIdExist('stamp-maker-panel')) {
      return;
    }

    if (selectionManager.isMultiSelecting) {
      return;
    }

    const element = selectionManager.getSelectedElements()[0];

    if (!element || element.tagName !== 'image') {
      return;
    }

    const src = element.getAttribute('origImage') || element.getAttribute('xlink:href');

    addDialogComponent(
      'stamp-maker-panel',
      <StampMakerPanel
        image={element as SVGImageElement}
        onClose={() => {
          onClose();
          ObjectPanelController.updateActiveKey(null);
          popDialogById('stamp-maker-panel');
        }}
        src={src!}
      />,
    );
  },
  showSvgNestButtons: (): void => {
    if (isIdExist('svg-nest')) {
      return;
    }

    addDialogComponent('svg-nest', <SvgNestButtons onClose={() => popDialogById('svg-nest')} />);
  },
  showTabPanel: (
    { bbox, command, onClose }: { bbox: DOMRect; command?: ICommand; onClose: () => void } = {
      bbox: new DOMRect(0, 0, 0, 0),
      onClose: () => {},
    },
  ): void => {
    if (isIdExist('tab-panel')) {
      return;
    }

    if (selectionManager.isMultiSelecting) {
      return;
    }

    const element = selectionManager.getSelectedElements()[0];

    if (!element) {
      return;
    }

    addDialogComponent(
      'tab-panel',
      <TabPanel
        bbox={bbox}
        command={command}
        element={element}
        onClose={() => {
          onClose();
          ObjectPanelController.updateActiveKey(null);
          popDialogById('tab-panel');
        }}
      />,
    );
  },
  showTutorial: async (tutorial: ITutorial, callback: (outcome: TutorialOutcome) => void): Promise<void> => {
    const { id } = tutorial;

    if (isIdExist(id)) {
      return;
    }

    const isInterfaceTour = id === INTERFACE_TUTORIAL_ID;
    // the interface tour is read-only: it keeps the user's selection and puts the panels' scroll back
    const restoreScroll = isInterfaceTour
      ? saveScrollPositions(tutorial.dialogStylesAndContents.flatMap(({ refElementId }) => refElementId ?? []))
      : null;

    if (!isInterfaceTour) selectionManager.clearSelection();

    loadLayout('tutorial');
    await new Promise((resolve) => setTimeout(resolve, 50)); // wait for layout to load
    layerPanelEventEmitter.emit('startTutorial');

    if (isInterfaceTour) {
      addDialogComponent(
        id,
        <InterfaceTour
          onClose={(outcome) => {
            popDialogById(id);
            layerPanelEventEmitter.emit('endTutorial');
            loadLayout('cached');
            requestAnimationFrame(() => restoreScroll?.());
            callback(outcome);
          }}
          steps={tutorial.dialogStylesAndContents}
        />,
      );

      return;
    }

    addDialogComponent(
      id,
      <Tutorial
        dialogStylesAndContents={tutorial.dialogStylesAndContents}
        end_alert={tutorial.end_alert!}
        hasNextButton={tutorial.hasNextButton!}
        onClose={(outcome) => {
          popDialogById(id);
          layerPanelEventEmitter.emit('endTutorial');
          loadLayout('cached');
          callback(outcome);
        }}
      />,
    );
  },
};
