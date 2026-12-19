import Alert from '@core/app/actions/alert-caller';
import ExportFuncs from '@core/app/actions/beambox/export-funcs';
import FnWrapper from '@core/app/actions/beambox/svgeditor-function-wrapper';
import Tutorials from '@core/app/actions/beambox/tutorials';
import curveEngravingModeController from '@core/app/actions/canvas/curveEngravingModeController';
import Dialog from '@core/app/actions/dialog-caller';
import { showConnectionIssueGuide } from '@core/app/actions/dialog-controller';
import MessageCaller, { MessageLevel } from '@core/app/actions/message-caller';
import TopBarController from '@core/app/components/beambox/TopBar/contexts/TopBarController';
import { showArrayModal } from '@core/app/components/dialogs/ArrayModal';
import { isConnectionIssueGuideAvailable } from '@core/app/components/dialogs/ConnectionIssueGuide/resolveConnectionIssueModel';
import { showExportSymbolsModal } from '@core/app/components/dialogs/ExportSymbolsModal';
import { showFindInBeamStudio } from '@core/app/components/dialogs/FindInBeamStudio';
import { canOpenFindNow } from '@core/app/components/dialogs/FindInBeamStudio/useFindShortcut';
import { showFlux101 } from '@core/app/components/dialogs/Flux101';
import { showCurvePanel, showSharpenPanel } from '@core/app/components/dialogs/image';
import { showKeyboardShortcuts } from '@core/app/components/dialogs/KeyboardShortcuts';
import { showMachineChecklistFromHelp } from '@core/app/components/dialogs/MachineChecklist/showMachineChecklist';
import { showMaintenanceChecklist } from '@core/app/components/dialogs/MaintenanceChecklist/showMaintenanceChecklist';
import { showOffsetModal } from '@core/app/components/dialogs/OffsetModal';
import { showPrintAndCut } from '@core/app/components/dialogs/PrintAndCut';
import { showRotarySettings } from '@core/app/components/dialogs/RotarySettings';
import { getGenerators } from '@core/app/components/Generators/generators.config';
import { openJobHistory } from '@core/app/components/JobHistory/open';
import { showSettingsModal } from '@core/app/components/settings/modal/SettingsModal';
import { openSymbolsDrawer } from '@core/app/components/SymbolsDrawer';
import { getGestureIntroduction } from '@core/app/constants/media-tutorials';
import { openMachineSetup } from '@core/app/pages/InitializeMachine/EditorSetup/openMachineSetup';
import { useCanvasStore } from '@core/app/stores/canvas/canvasStore';
import { getMouseMode } from '@core/app/stores/canvas/utils/mouseMode';
import { useDocumentStore } from '@core/app/stores/documentStore';
import { useGlobalPreferenceStore } from '@core/app/stores/globalPreferenceStore';
import { isMobile } from '@core/app/stores/screenStore';
import autoAlign from '@core/app/svgedit/autoAlign';
import { groupSelectedElements, ungroupSelectedElement } from '@core/app/svgedit/group/group';
import historyUtils from '@core/app/svgedit/history/utils';
import { KerfError } from '@core/app/svgedit/kerf/error';
import { cloneSelectedElements, pasteElements, pasteWithDefaultPosition } from '@core/app/svgedit/operations/clipboard';
import disassembleUse from '@core/app/svgedit/operations/disassembleUse';
import { importSymbols } from '@core/app/svgedit/symbolDef/library/importPicker';
import textActions from '@core/app/svgedit/text/textactions';
import textEdit from '@core/app/svgedit/text/textedit';
import workareaManager from '@core/app/svgedit/workarea';
import zoomToSelection from '@core/app/svgedit/zoomToSelection';
import { loadLayout, togglePanel } from '@core/app/widgets/dockable/utils';
import { isInnerEngravingActive } from '@core/helpers/addOn/innerEngraving';
import { externalLinkMemberDashboard, signOut } from '@core/helpers/api/flux-id';
import checkIPFormat from '@core/helpers/check-ip-format';
import checkQuestionnaire from '@core/helpers/check-questionnaire';
import eventEmitterFactory from '@core/helpers/eventEmitterFactory';
import {
  exportAsBVG,
  exportAsImage,
  exportAsSVG,
  exportUvPrintAsPdf,
  saveAsFile,
  saveFile,
  saveToCloud,
} from '@core/helpers/file/export';
import { isAtPage } from '@core/helpers/hashHelper';
import i18n from '@core/helpers/i18n';
import imageEdit from '@core/helpers/image-edit';
import { isUvDev } from '@core/helpers/is-dev';
import { isCanvasEmpty } from '@core/helpers/layer/checkContent';
import { getSelectionArrayNestAvailability } from '@core/helpers/menubar/arrayNestAvailability';
import viewMenu from '@core/helpers/menubar/view';
import OutputError from '@core/helpers/output-error';
import { isFocusingOnInputs } from '@core/helpers/shortcuts';
import { getSVGAsync } from '@core/helpers/svg-editor-helper';
import browser from '@core/implementations/browser';
import type { IBatchCommand } from '@core/interfaces/IHistory';
import type ISVGCanvas from '@core/interfaces/ISVGCanvas';

import type { ISVGEditor } from './svg-editor';

let svgCanvas: ISVGCanvas;
let svgEditor: ISVGEditor;

getSVGAsync((globalSVG) => {
  svgCanvas = globalSVG.Canvas;
  svgEditor = globalSVG.Editor;
});

/**
 * Edit > Select All, mirroring the Cmd/Ctrl+A keyboard paths: canvas text being edited selects its
 * whole text (checked first, its hidden input is an <input> too), a focused field selects its text,
 * otherwise every selectable object on the canvas.
 */
const selectAll = (): void => {
  if (getMouseMode() === 'textedit') {
    textActions.selectAll();
    textEdit.setTextContent((document.getElementById('text') as HTMLInputElement | null)?.value ?? '');
  } else if (isFocusingOnInputs()) {
    document.execCommand('selectAll');
  } else {
    svgCanvas.selectAll();
  }
};

/**
 * Tools > Generators: open one generator's dialog the way the Generators drawer does, closing the
 * drawer first so that only the dialog is left. Inner engraving only has the 3D material test.
 */
const openGenerator = (generatorId: string): void => {
  const isInnerEngraving = isInnerEngravingActive();

  if (isInnerEngraving && !isUvDev()) return;

  const generator = getGenerators({
    isInnerEngraving,
    isMobile: false,
    workarea: useDocumentStore.getState().workarea,
  }).find(({ id }) => id === generatorId);

  if (!generator) return;

  useCanvasStore.getState().setDrawerMode('none');
  generator.onClick();
};

const toggleToolbarPreference = (key: 'arrange_buttons' | 'standard_toolbar') => {
  const preferences = useGlobalPreferenceStore.getState();

  if (key === 'standard_toolbar' || preferences.standard_toolbar) preferences.set(key, !preferences[key]);
};

// Menu callbacks run without an awaiting caller. Keep cancellation quiet and report a failure once.
const runExport = async (exportFile: () => Promise<void>): Promise<void> => {
  try {
    await exportFile();
  } catch (error) {
    if (error instanceof Error && error.name === 'AbortError') return;

    if (error instanceof KerfError) {
      error.reportOnce((message) => Alert.popUpError({ message }));

      return;
    }

    console.error('Failed to export file', error);
    Alert.popUpError({ message: i18n.lang.my_assets.save_failed });
  }
};

export default {
  ABOUT_BEAM_STUDIO: (): void => Dialog.showAboutBeamStudio(),
  // over the drawing in the editor, the full-page setup elsewhere (the welcome page)
  ADD_NEW_MACHINE: (): Promise<void> => openMachineSetup(),
  ANTI_ALIASING: (): boolean => viewMenu.toggleAntiAliasing(),
  ARRANGE_BUTTONS: () => toggleToolbarPreference('arrange_buttons'),
  // the object panel's Array and Smart Nest; the selection may have changed since the menu was enabled
  ARRAY: (): void => {
    if (getSelectionArrayNestAvailability(isMobile()).array) showArrayModal();
  },
  ASK_BEAMY: (): void => {
    // the Welcome page has Beamy as a tab; in the editor it is the drawer the toolbar button toggles,
    // set here rather than toggled, so asking again leaves it open
    if (isAtPage('welcome')) eventEmitterFactory.createEventEmitter('welcome').emit('select-tab', 'beamy');
    else useCanvasStore.getState().setDrawerMode('ai-chat');
  },
  AUTO_ALIGN: (): boolean => autoAlign.toggle(),
  BUG_REPORT: (): void => void OutputError.downloadErrorLog(),
  CHANGE_LOGS: (): void => Dialog.showChangLog(),
  CLEAR_SCENE: (): Promise<void> => FnWrapper.clearScene(),
  // no model: the guide resolves the connected machine or the document's; Promark has no use for it
  CONNECTION_ISSUE_GUIDE: (): void => {
    if (isConnectionIssueGuideAvailable()) showConnectionIssueGuide();
  },
  COPY: (): void => svgEditor.copySelected(),
  CUT: (): void => svgEditor.cutSelected(),
  DECOMPOSE_PATH: (): Promise<void> => (svgCanvas as any).decomposePath(),
  DELETE: (): void => svgEditor.deleteSelected(),
  DISASSEMBLE_USE: () => disassembleUse(),
  DOCUMENT_SETTING: (): void => Dialog.showDocumentSettings(),
  DUPLICATE: (): Promise<null | {
    cmd: IBatchCommand;
    elems: Element[];
  }> => cloneSelectedElements(20, 20),
  EXPORT_BVG: (): Promise<boolean> => exportAsBVG(),
  EXPORT_CANVASES: async (): Promise<void> => {
    const { showCanvasPngExport } = await import('@core/app/components/dialogs/CanvasPngExport/open');

    showCanvasPngExport();
  },
  EXPORT_FLUX_TASK: async (): Promise<void> => {
    if (isCanvasEmpty()) return;

    await runExport(() => ExportFuncs.exportFcode());
  },
  // An empty canvas would only produce a blank file: say so instead, as FLUX task does
  EXPORT_JPG: async (): Promise<void> => {
    if (isCanvasEmpty()) return;

    await runExport(() => exportAsImage('jpg'));
  },
  EXPORT_PNG: async (): Promise<void> => {
    if (isCanvasEmpty()) return;

    await runExport(() => exportAsImage('png'));
  },
  EXPORT_SVG: async (): Promise<void> => {
    if (isCanvasEmpty()) return;

    await runExport(exportAsSVG);
  },
  EXPORT_SYMBOLS: () => showExportSymbolsModal(),
  EXPORT_UV_PRINT: (): Promise<void> => runExport(exportUvPrintAsPdf),
  // asked for explicitly (menu entry or its opener key), never as a fallback
  FIND_IN_BEAM_STUDIO: (): void => showFindInBeamStudio(),
  // the desktop accelerator (⌘K / Ctrl+K): never in the middle of typing or over another dialog
  FIND_IN_BEAM_STUDIO_SHORTCUT: (): void => {
    if (canOpenFindNow()) showFindInBeamStudio();
  },
  FITS_TO_WINDOW: (): void => workareaManager.resetView(),
  FOLLOW_US: (): void => Dialog.showSocialMedia(),
  GENERATOR_BOX: (): void => openGenerator('box'),
  GENERATOR_COASTER: (): void => openGenerator('coaster'),
  GENERATOR_CODE: (): void => openGenerator('code'),
  GENERATOR_GRADIENT_CALIBRATION: (): void => openGenerator('gradient-calibration'),
  GENERATOR_KEYCHAIN: (): void => openGenerator('keychain'),
  GENERATOR_MATERIAL_TEST: (): void => openGenerator('material-test'),
  GENERATOR_NAMEPLATE: (): void => openGenerator('nameplate'),
  GENERATOR_PUZZLE: (): void => openGenerator('puzzle'),
  GENERATOR_STAMP: (): void => openGenerator('stamp'),
  GROUP: () => groupSelectedElements(),
  IMAGE_CROP: (): void => Dialog.showCropPanel(),
  IMAGE_CURVE: (): void => showCurvePanel(),
  IMAGE_INVERT: (): Promise<void> => imageEdit.colorInvert(),
  IMAGE_SHARPEN: (): Promise<void> | void => showSharpenPanel(),
  IMAGE_STAMP: (): void => Dialog.showStampMakerPanel(),
  IMAGE_VECTORIZE: (): Promise<void> => imageEdit.traceImage(),
  IMPORT: (): void => void FnWrapper.importArtwork(),
  IMPORT_SYMBOLS: () => importSymbols(),
  KEYBOARD_SHORTCUTS: (): void => showKeyboardShortcuts(),
  LAYER_COLOR_BAR: (): void => {
    const preferences = useGlobalPreferenceStore.getState();

    // unset counts as on
    preferences.set('layer_color_bar', preferences.layer_color_bar === false);
  },
  LAYER_COLOR_CONFIG: (): void => Dialog.showLayerColorConfig(),
  // the selected machine, else the list last opened here, else "select a machine"; editor only (MENU_ITEMS)
  MACHINE_CHECKLIST: (): void => showMachineChecklistFromHelp(),
  MAINTENANCE_CHECKLIST: (): void => showMaintenanceChecklist(),
  MANAGE_ACCOUNT: (): Promise<void> => externalLinkMemberDashboard(),
  MEASURE_POINTS: async (): Promise<void> => {
    const { startMeasurePoints } = await import('@core/app/components/beambox/MeasurePoints');

    startMeasurePoints();
  },
  NETWORK_TESTING: (): void => {
    // prefill the machine selected in the top bar; never guess another one
    const ip = TopBarController.getSelectedDevice()?.ipaddr;

    Dialog.showNetworkTestingPanel(ip && ip !== '0.0.0.0' && checkIPFormat(ip) ? ip : undefined);
  },
  OFFSET: () => showOffsetModal(),
  OPEN: (): void => void FnWrapper.importImage(),
  PASTE: (): Promise<null | {
    cmd: IBatchCommand;
    elems: Element[];
  }> => pasteWithDefaultPosition(),
  PASTE_IN_PLACE: (): Promise<null | {
    cmd: IBatchCommand;
    elems: Element[];
  }> => pasteElements({ type: 'inPlace' }),
  PASTE_WITH_LAYERS: async (): Promise<void> => {
    const { pasteWithLayers } = await import('@core/app/svgedit/operations/clipboard/pasteWithLayers');

    await pasteWithLayers();
  },
  PCB_PROTOTYPE: async (): Promise<void> => {
    const { showPcb } = await import('@core/app/components/dialogs/PcbPrototype/show');

    await showPcb();
  },
  PREFERENCE: (): void => {
    Dialog.clearAllDialogComponents();
    showSettingsModal();
  },
  PRINT_AND_CUT: (): Promise<void> => showPrintAndCut(),
  QUESTIONNAIRE: async (): Promise<void> => {
    const res = await checkQuestionnaire({ allowOldVersion: true });

    if (!res) {
      Alert.popUp({ message: i18n.lang.beambox.popup.questionnaire.unable_to_get_url });

      return;
    }

    let url: string = '';

    if (res.version > 0 && res.urls) {
      url = res.urls[i18n.getActiveLang()] || res.urls.en;
    }

    if (!url.length) {
      Alert.popUp({
        message: i18n.lang.beambox.popup.questionnaire.no_questionnaire_available,
      });

      return;
    }

    browser.open(url);
  },
  RECENT_ERRORS: async (): Promise<void> => {
    const { showRecentErrors } = await import('@core/app/components/dialogs/RecentErrors/open');

    showRecentErrors();
  },
  REDO: (): void => historyUtils.redo(),
  RESET_LAYOUT: () => loadLayout('default'),
  ROTARY_SETUP: () => showRotarySettings(),
  SAME_HEIGHT: () => svgCanvas.makeSameSize('height'),
  SAME_WIDTH: () => svgCanvas.makeSameSize('width'),
  SAVE_AS: (): Promise<boolean> => saveAsFile(),
  SAVE_SCENE: (): Promise<boolean> => saveFile(),
  SAVE_TO_CLOUD: (): Promise<boolean> => saveToCloud(),
  SELECT_ALL: (): void => selectAll(),
  SHOW_CANVASES_PANEL: () => togglePanel('panelCanvases'),
  SHOW_GRIDS: (): boolean => viewMenu.toggleGrid(),
  SHOW_LAYER_COLOR: (): boolean => viewMenu.toggleLayerColor(),
  SHOW_LAYER_CONTROLS_PANEL: () => togglePanel('panelLayerControls'),
  SHOW_MY_CLOUD: () => Dialog.showMyCloud(),
  SHOW_OBJECT_CONTROLS_PANEL: () => togglePanel('panelObjectProperties'),
  SHOW_PATH_CONTROLS_PANEL: () => togglePanel('panelPathEdit'),
  SHOW_RULERS: (): boolean => viewMenu.toggleRulers(),
  SIGN_IN: (): void => Dialog.showLoginDialog(),
  SIGN_OUT: (): Promise<boolean> => signOut(),
  SMART_NEST: (): void => {
    // opens the setup only, as the panel button does
    if (getSelectionArrayNestAvailability(isMobile()).smartNest) Dialog.showSvgNestButtons();
  },
  SNAP_TO_OBJECT_CENTER: (): boolean => viewMenu.toggleSnapToObjectCenter(),
  STANDARD_TOOLBAR: () => toggleToolbarPreference('standard_toolbar'),
  START_101_COURSE: (): void => {
    // the Welcome page embeds the course as a tab; opening the window there would mount a second player
    if (isAtPage('welcome')) eventEmitterFactory.createEventEmitter('welcome').emit('select-tab', 'flux-101');
    else showFlux101();
  },
  START_CURVE_ENGRAVING_MODE: () => curveEngravingModeController.start(),
  START_GESTURE_INTRO: (): Promise<void> => Dialog.showMediaTutorial(getGestureIntroduction()),
  START_TUTORIAL: (): void => {
    const globalPreference = useGlobalPreferenceStore.getState();
    const continuousDrawing = globalPreference['continuous_drawing'];

    globalPreference.set('continuous_drawing', false, false);

    Tutorials.startNewUserTutorial(
      (outcome) => {
        globalPreference.set('continuous_drawing', continuousDrawing, false);

        if (outcome === 'completed') {
          MessageCaller.openMessage({
            content: i18n.lang.tutorial.tutorial_complete,
            level: MessageLevel.SUCCESS,
          });
        }
      },
      // no machine found or none picked: the tutorial never started, so give continuous drawing back
      () => globalPreference.set('continuous_drawing', continuousDrawing, false),
    );
  },
  START_UI_INTRO: (): Promise<void> => Tutorials.startInterfaceTutorial(() => {}),
  SYMBOLS_IN_FILE: () => openSymbolsDrawer('file'),
  UNDO: (): void => historyUtils.undo(),
  UNGROUP: () => ungroupSelectedElement(),
  // all machines; an open manager is focused rather than opened twice
  WORK_MANAGER: (): Promise<void> => openJobHistory(),
  ZOOM_IN: (): void => workareaManager.zoomIn(),
  ZOOM_OUT: (): void => workareaManager.zoomOut(),
  ZOOM_TO_SELECTION: (): void => zoomToSelection(),
  ZOOM_WITH_WINDOW: (): boolean => viewMenu.toggleZoomWithWindow(),
};
