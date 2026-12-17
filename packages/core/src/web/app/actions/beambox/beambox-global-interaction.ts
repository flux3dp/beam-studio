import tabController from '@core/app/actions/tabController';
import { isConnectionIssueGuideAvailable } from '@core/app/components/dialogs/ConnectionIssueGuide/resolveConnectionIssueModel';
import { CanvasMode } from '@core/app/constants/canvasMode';
import { useCanvasStore } from '@core/app/stores/canvas/canvasStore';
import { useCanvasesStore } from '@core/app/stores/canvases/canvasesStore';
import { useDocumentStore } from '@core/app/stores/documentStore';
import { isMobile } from '@core/app/stores/screenStore';
import { useSelectedElementStore } from '@core/app/stores/selectedElementStore';
import { isBitmap, isBitmapUse } from '@core/app/svgedit/bitmapInstances/model';
import { getArrangeSelection } from '@core/app/svgedit/operations/arrangeSelection';
import { canPasteWithLayers } from '@core/app/svgedit/operations/clipboard/canPasteWithLayers';
import { useClipboardStore } from '@core/app/svgedit/operations/clipboard/useClipboardStore';
import selectionManager from '@core/app/svgedit/selection';
import {
  INNER_ENGRAVING_DISABLED_MENU_ITEMS,
  isInnerEngravingActive,
  resolveInnerEngravingActive,
} from '@core/helpers/addOn/innerEngraving';
import eventEmitterFactory from '@core/helpers/eventEmitterFactory';
import { isAtPage } from '@core/helpers/hashHelper';
import { isUvDev } from '@core/helpers/is-dev';
import { getSelectionArrayNestAvailability } from '@core/helpers/menubar/arrayNestAvailability';
import menu from '@core/implementations/menu';
import type { IDeviceInfo } from '@core/interfaces/IDevice';

class BeamboxGlobalInteraction {
  constructor() {
    tabController.onFocused(() => {
      this.attach();
    });
    // both menus are toggled by id (native menu / menuItemStatusStore), so the mode has to push its
    // changes when it flips
    // outside the editor `attach` decides the menu, and applies the mode when the editor is entered
    useDocumentStore.subscribe(resolveInnerEngravingActive, (active) => {
      if (isAtPage('editor')) this.onInnerEngravingChange(active);
    });
    // Help > Troubleshoot Connection follows the machine it would be about, on every page
    useDocumentStore.subscribe(
      (state) => state.workarea,
      () => this.updateConnectionGuide(),
    );
    // sent before the machine is connected: judge by the machine just picked
    eventEmitterFactory
      .createEventEmitter('top-bar')
      .on('SET_SELECTED_DEVICE', (device: IDeviceInfo | null) => this.updateConnectionGuide(device?.model));
    // A copy may finish after switching canvases. Recheck both the copy and its destination.
    useClipboardStore.subscribe((state, previous) => {
      if (state.layerCopy !== previous.layerCopy) this.updateLayerPaste();
    });
    useCanvasesStore.subscribe(() => this.updateLayerPaste());
    useCanvasStore.subscribe(
      (state) => state.mode,
      (mode) => {
        if (isAtPage('editor')) {
          this.updateSameSize();
          this.updateMeasurement(mode);
          this.updateLayerPaste(mode);
          this.updateAskBeamy(mode);
        }
      },
    );
    useCanvasStore.subscribe(
      (state) => state.mouseMode,
      () => this.updateMeasurement(),
    );
  }

  private updateMeasurement(mode = useCanvasStore.getState().mode) {
    if (!isAtPage('editor')) return;

    if (mode === CanvasMode.Draw && useCanvasStore.getState().mouseMode === 'select' && !isInnerEngravingActive()) {
      menu.enable(['MEASURE_POINTS']);
    } else {
      menu.disable(['MEASURE_POINTS']);
    }
  }

  private updateLayerPaste(mode = useCanvasStore.getState().mode) {
    if (!isAtPage('editor')) return;

    if (mode === CanvasMode.Draw && !isInnerEngravingActive() && canPasteWithLayers()) {
      menu.enable(['PASTE_WITH_LAYERS']);
    } else {
      menu.disable(['PASTE_WITH_LAYERS']);
    }
  }

  /**
   * Help > Ask Beamy opens the editor's Beamy drawer, which only the drawing mode shows. Not in
   * MENU_ITEMS, so attach/detach leave it alone and it stays available on the welcome page.
   */
  updateAskBeamy(mode = useCanvasStore.getState().mode) {
    if (mode === CanvasMode.Draw) menu.enable(['ASK_BEAMY']);
    else menu.disable(['ASK_BEAMY']);
  }

  /**
   * Switch off what inner engraving mode cannot do — see the list for why each item is there.
   */
  onInnerEngravingChange(active = isInnerEngravingActive()) {
    this.updateSameSize();
    this.updateLayerPaste();
    this.updateMeasurement();

    if (active) {
      menu.disable(INNER_ENGRAVING_DISABLED_MENU_ITEMS);

      // the 3D material test generator is only offered with uvDev, as in the toolbar
      if (!isUvDev()) menu.disable(['GENERATOR_MATERIAL_TEST']);
    } else {
      menu.enable([...INNER_ENGRAVING_DISABLED_MENU_ITEMS, 'GENERATOR_MATERIAL_TEST']);
      // curve engraving (rotary, pass-through, auto-feeder), rotary setup (curve engraving) and
      // decompose path (selection) have conditions of their own, which the blanket enable above
      // would trample
      menu.checkCurveEngraving();
      menu.checkRotarySetup();
      this.onObjectBlur();
      this.onObjectFocus();
    }
  }

  /** Promark connects over USB, so the Wi-Fi / IP connection guide is not offered for it. */
  updateConnectionGuide(model?: IDeviceInfo['model']) {
    if (isConnectionIssueGuideAvailable(model)) menu.enable(['CONNECTION_ISSUE_GUIDE']);
    else menu.disable(['CONNECTION_ISSUE_GUIDE']);
  }

  attach = () => {
    this.updateConnectionGuide();

    if (isAtPage('welcome')) {
      menu.attach(['CLEAR_SCENE', 'OPEN', 'RECENT', 'SAMPLES', 'ASK_BEAMY']);
    } else if (isAtPage('editor')) {
      // enable all
      menu.attach();
      menu.checkCurveEngraving();
      menu.checkRotarySetup();
      this.onObjectBlur();
      this.onObjectFocus();
      this.onCanvasModeChange();
      this.updateMeasurement();
      this.updateAskBeamy();
      this.updateLayerPaste();

      // `menu.attach()` above has just enabled everything, so the mode has to be applied after it
      if (isInnerEngravingActive()) this.onInnerEngravingChange(true);
    } else {
      // disable all
      menu.attach([]);
      menu.disable(['ASK_BEAMY']);
    }
  };

  onObjectFocus(elems?: Element[]) {
    let selectedElements = elems || selectionManager.getSelectedElements();

    if (!selectedElements?.length) {
      return;
    }

    const firstElement = selectedElements[0];
    const { tagName } = firstElement;

    menu.enable(['DUPLICATE', 'DELETE', 'PATH']);

    // the 2D canvas is not on screen in Path Preview or inner engraving
    if (useCanvasStore.getState().mode !== CanvasMode.PathPreview && !isInnerEngravingActive()) {
      menu.enable(['ZOOM_TO_SELECTION']);
    }

    if (isBitmap(firstElement)) {
      menu.enable(['PHOTO_EDIT']);
      menu.disable(['PATH']);
    } else if (tagName === 'use') {
      menu.enable(['SVG_EDIT']);

      if (firstElement.getAttribute('data-svg') === 'true' || firstElement.getAttribute('data-dxf') === 'true') {
        menu.disable(['PATH']);
      }
    } else if (tagName === 'path') {
      menu.enable(['DECOMPOSE_PATH']);
    } else if (
      firstElement.getAttribute('data-tempgroup') === 'true' &&
      Array.from(firstElement.children).some((child) => child.tagName === 'use' && !isBitmapUse(child))
    ) {
      menu.enable(['SVG_EDIT']);
    }

    const { canGroup, canUngroupOrDisassemble } = useSelectedElementStore.getState();

    if (canGroup) menu.enable(['GROUP']);

    if (canUngroupOrDisassemble) menu.enable(['UNGROUP']);

    this.updateSameSize();
    this.updateArrayNest();
  }

  private updateSameSize() {
    const { selectedElement } = useSelectedElementStore.getState();
    const ids = ['SAME_WIDTH', 'SAME_HEIGHT'];

    if (
      useCanvasStore.getState().mode === CanvasMode.Draw &&
      !isInnerEngravingActive() &&
      getArrangeSelection(selectedElement).length >= 2
    ) {
      menu.enable(ids);
    } else {
      menu.disable(ids);
    }
  }

  /** Edit > Array / Smart Nest: enabled exactly when the object panel offers them, never in Path Preview. */
  updateArrayNest(isPathPreviewMode = useCanvasStore.getState().mode === CanvasMode.PathPreview) {
    const { array, smartNest } = isPathPreviewMode
      ? { array: false, smartNest: false }
      : getSelectionArrayNestAvailability(isMobile());

    if (array) menu.enable(['ARRAY']);
    else menu.disable(['ARRAY']);

    if (smartNest) menu.enable(['SMART_NEST']);
    else menu.disable(['SMART_NEST']);
  }

  onObjectBlur() {
    menu.disable([
      'GROUP',
      'UNGROUP',
      'SAME_WIDTH',
      'SAME_HEIGHT',
      'DUPLICATE',
      'DELETE',
      'PATH',
      'DECOMPOSE_PATH',
      'PHOTO_EDIT',
      'SVG_EDIT',
      'ZOOM_TO_SELECTION',
      'ARRAY',
      'SMART_NEST',
    ]);
  }

  onCanvasModeChange(isPathPreviewMode = useCanvasStore.getState().mode === CanvasMode.PathPreview) {
    const menuItems = [
      'SHOW_CANVASES_PANEL',
      'SHOW_LAYER_CONTROLS_PANEL',
      'SHOW_OBJECT_CONTROLS_PANEL',
      'SHOW_PATH_CONTROLS_PANEL',
      'RESET_LAYOUT',
      'SELECT_ALL',
    ];

    if (isAtPage('editor') && !isPathPreviewMode) {
      menu.enable(menuItems);

      if (selectionManager.getSelectedElements()?.length && !isInnerEngravingActive()) {
        menu.enable(['ZOOM_TO_SELECTION']);
      }

      // back from Path Preview: the selection's tools come back
      if (selectionManager.getSelectedElements()?.length) this.updateArrayNest(false);
    } else {
      menu.disable([...menuItems, 'ZOOM_TO_SELECTION', 'ARRAY', 'SMART_NEST']);
    }
  }

  detach() {
    menu.detach();
  }
}

const beamboxGlobalInteraction = new BeamboxGlobalInteraction();

export default beamboxGlobalInteraction;
