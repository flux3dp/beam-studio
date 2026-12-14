import alertCaller from '@core/app/actions/alert-caller';
import { modelsWithPrinter4C } from '@core/app/actions/beambox/constant';
import { registerDocumentLocalFontFaces } from '@core/app/actions/beambox/font-funcs';
import presprayArea from '@core/app/actions/canvas/prespray-area';
import rotaryAxis from '@core/app/actions/canvas/rotary-axis';
import { getAddOnInfo } from '@core/app/constants/addOn';
import alertConstants from '@core/app/constants/alert-constants';
import { fullColorHeadModules, LayerModule } from '@core/app/constants/layer-module/layer-modules';
import type { EngraveDpiOption } from '@core/app/constants/resolutions';
import type { WorkAreaModel } from '@core/app/constants/workarea-constants';
import { changeMultipleDocumentStoreValues, useDocumentStore } from '@core/app/stores/documentStore';
import { useStlStore } from '@core/app/stores/stlStore';
import currentFileManager from '@core/app/svgedit/currentFileManager';
import history, { type BatchCommand } from '@core/app/svgedit/history/history';
import changeWorkarea from '@core/app/svgedit/operations/changeWorkarea';
import { resolveInnerEngravingForFile } from '@core/app/svgedit/operations/import/innerEngravingGate';
import { parseRotary, ROTARY_ATTRIBUTE } from '@core/app/svgedit/rotary/document';
import { downgradeInnerEngravingElements } from '@core/app/svgedit/stl/downgrade';
import findDefs from '@core/app/svgedit/utils/findDef';
import workareaManager from '@core/app/svgedit/workarea';
import { getInnerEngravingCustomizedDimension } from '@core/helpers/addOn/innerEngraving';
import { MATERIAL_ATTRIBUTE, parseMaterial } from '@core/helpers/addOn/innerEngravingMaterial';
import { pauseCapture } from '@core/helpers/browserCopies/signals';
import { applyExclusiveModePatch } from '@core/helpers/exclusiveModes';
import { loadContextGoogleFonts } from '@core/helpers/fonts/googleFontService';
import i18n from '@core/helpers/i18n';
import {
  isPromarkUV,
  postPresetChange,
  toggleModuleAfterWorkareaChange,
  writeDataLayer,
} from '@core/helpers/layer/layer-config-helper';
import { changeLayersModule } from '@core/helpers/layer-module/change-module';
import { getDefaultModule, getLayersByModule, hasModuleLayer } from '@core/helpers/layer-module/layer-module-helper';
import { regulateEngraveDpiOption } from '@core/helpers/regulateEngraveDpi';
import { getSVGAsync } from '@core/helpers/svg-editor-helper';
import symbolMaker from '@core/helpers/symbol-helper/symbolMaker';
import type { HistoryActionOptions } from '@core/interfaces/IHistory';
import type { DocumentState } from '@core/interfaces/Preference';

import { handleHistoryActionOptions } from '../../history/utils/handleHistoryActionOptions';
import layerManager from '../../layer/layerManager';

import { parseProjectSvg } from './parseProjectSvg';
import setSvgContent from './setSvgContent';

let svgedit: any;

getSVGAsync((globalSVG) => {
  svgedit = globalSVG.Edit;
});

interface ImportBvgOptions extends HistoryActionOptions {
  /** A containing BEAM load owns the pause until its extension blocks are installed too. */
  beforeInstall?: () => void;
  /** A BEAM has already decoded its image sources into this detached document. */
  project?: Document;
}

/** Only publish the load command after every part of the scene has been installed. */
export const importBvgString = async (str: string, opts: ImportBvgOptions = {}): Promise<boolean> => {
  const batchCmd = new history.BatchCommand('Import Bvg');
  let resumeCapture: (() => void) | undefined;
  const beforeInstall =
    opts.beforeInstall ??
    (() => {
      resumeCapture = pauseCapture();
    });

  try {
    const project = opts.project ?? parseProjectSvg(str);

    await applyBvgString(str, project, batchCmd, opts, beforeInstall);
    handleHistoryActionOptions(batchCmd, opts);

    // BEAM still needs to install the extension blocks. It retires the old meshes itself.
    if (!opts.project) useStlStore.getState().clear();

    return true;
  } catch (error) {
    if (!batchCmd.isEmpty()) batchCmd.unapply();

    console.error('Failed to read the project', error);

    if (!opts.project) {
      alertCaller.popUp({
        id: 'load SVG fail',
        message: i18n.lang.beambox.popup.failed_to_load_svg,
        type: alertConstants.SHOW_POPUP_WARNING,
      });
    }

    return false;
  } finally {
    resumeCapture?.();
  }
};

const applyBvgString = async (
  str: string,
  project: Document,
  batchCmd: BatchCommand,
  opts: HistoryActionOptions,
  beforeInstall: () => void,
): Promise<void> => {
  const currentWorkarea: WorkAreaModel = workareaManager.model;
  const revision = currentFileManager.getRevision();
  const innerEngraving = str.match(/data-inner-engraving="([a-z]+)"/)?.[1] === 'true';
  const innerEngravingResult = await resolveInnerEngravingForFile(innerEngraving, currentWorkarea);

  // Ask about the incoming layers before the swap. The old document stays intact
  // throughout either workarea dialog, including when an edit supersedes this load.
  const modules = new Set(
    Array.from(project.querySelectorAll('g.layer[data-module]'), (g) => g.getAttribute('data-module')),
  );
  const has4CLayer = fullColorHeadModules.some((module) => modules.has(String(module)));
  const shouldChangeToAdor = currentWorkarea !== 'ado1' && modules.has(String(LayerModule.PRINTER));
  const shouldChangeToBeamo2 = !modelsWithPrinter4C.includes(currentWorkarea) && has4CLayer;
  const { lang } = i18n;
  let newWorkarea = innerEngravingResult.workarea ?? currentWorkarea;

  if (shouldChangeToAdor || shouldChangeToBeamo2) {
    const message = shouldChangeToBeamo2
      ? lang.layer_module.notification.importedDocumentContainsPrinting4C
      : lang.layer_module.notification.importedDocumentContainsPrinting;
    const res = await new Promise<boolean>((resolve) => {
      alertCaller.popUp({
        buttonType: alertConstants.YES_NO,
        id: 'ask-change-workarea',
        message,
        onNo: () => resolve(false),
        onYes: () => resolve(true),
      });
    });

    if (res) {
      newWorkarea = shouldChangeToAdor ? 'ado1' : 'fbm2';
    } else {
      alertCaller.popUp({
        message: lang.layer_module.notification.printingLayersConverted,
        type: alertConstants.SHOW_POPUP_INFO,
      });
    }
  }

  if (currentFileManager.getRevision() !== revision) throw new Error('Document changed during project open');

  // While the dialog is open, the live document can still produce a final edit.
  // Only the swap itself must be hidden from the draft writer.
  beforeInstall();

  const rotaryObject = parseRotary(project.documentElement.getAttribute(ROTARY_ATTRIBUTE));
  const content = setSvgContent(project);

  if (!content) throw new Error('Could not install project SVG');

  batchCmd.addSubCommand(content);

  // loadFromString will lose data-xform and data-wireframe of `use` so set it back here
  if (typeof str === 'string') {
    const tmp = str.substring(str.indexOf('<use')).split('<use');

    for (let i = 1; i < tmp.length; i++) {
      tmp[i] = tmp[i].substring(0, tmp[i].indexOf('/>'));

      const id = tmp[i].match(/id="(svg_\d+)"/)?.[1];
      const elem = document.getElementById(id!);

      if (elem) {
        const xform = tmp[i].match(/data-xform="([^"]*)"/)?.[1];

        if (xform) elem.setAttribute('data-xform', xform);

        const wireframe = tmp[i].match(/data-wireframe="([a-z]*)"/)?.[1];

        if (wireframe) elem?.setAttribute('data-wireframe', String(wireframe === 'true'));
      }
    }

    let matched = str.match(/data-rotary_mode="([^"]*)"/);
    const addOnInfo = getAddOnInfo(currentWorkarea as WorkAreaModel);
    const newDocumentState: Partial<DocumentState> = rotaryObject;

    if (matched) {
      let rotaryMode: string = matched[1];

      if (['0', '1'].includes(rotaryMode)) {
        rotaryMode = rotaryMode === '1' ? 'true' : 'false';
      }

      if (addOnInfo.rotary) {
        const enabled = rotaryMode === 'true';

        applyExclusiveModePatch(newDocumentState, 'rotary', enabled, {
          addOnInfo,
          applyRuntime: enabled,
          workarea: currentWorkarea,
        });
      } else {
        applyExclusiveModePatch(newDocumentState, 'rotary', false);
      }
    }

    if (innerEngraving && !innerEngravingResult.innerEngraving) {
      downgradeInnerEngravingElements(document.getElementById('svgcontent')!);
    }

    const innerEngravingDimension = innerEngravingResult.innerEngraving
      ? getInnerEngravingCustomizedDimension()
      : undefined;

    applyExclusiveModePatch(newDocumentState, 'inner-engraving', innerEngravingResult.innerEngraving, {
      applyRuntime: innerEngravingResult.innerEngraving,
      values: innerEngravingDimension ? { 'customized-dimension': innerEngravingDimension } : undefined,
      workarea: innerEngravingResult.workarea ?? currentWorkarea,
    });

    // the material settings saved with the document win over the app's current ones: they decide
    // the refraction compensation and the engravable Z range, so the file engraves the same depth
    // wherever it is opened. A file that stays 2D (downgraded or not) leaves the settings alone.
    if (innerEngravingResult.innerEngraving) {
      const material = str.match(new RegExp(`${MATERIAL_ATTRIBUTE}="([^"]*)"`))?.[1];

      Object.assign(newDocumentState, parseMaterial(material));
    }

    const engraveDpi = str.match(/data-engrave_dpi="([a-zA-Z]+)"/)?.[1];

    if (engraveDpi) {
      // Backward compatibility for global preference 'engrave_dpi'
      const regulatedDpi = regulateEngraveDpiOption(currentWorkarea, engraveDpi as EngraveDpiOption);

      layerManager.getDocumentLayers().forEach((layer) => {
        writeDataLayer(layer.getGroup(), 'dpi', regulatedDpi);
      });
    }

    if (addOnInfo.hybridLaser) {
      matched = str.match(/data-en_diode="([a-zA-Z]+)"/);

      if (matched && matched[1]) {
        if (matched[1] === 'true') {
          newDocumentState['enable-diode'] = true;
        } else {
          newDocumentState['enable-diode'] = false;
        }
      }
    }

    if (addOnInfo.autoFocus) {
      matched = str.match(/data-en_af="([a-zA-Z]+)"/);

      if (matched && matched[1]) {
        if (matched[1] === 'true') {
          newDocumentState['enable-autofocus'] = true;
        } else {
          newDocumentState['enable-autofocus'] = false;
        }
      }
    }

    if (addOnInfo.passThrough) {
      matched = str.match(/data-pass_through="([0-9.]+)"/);

      if (matched && matched[1]) {
        const height = Number.parseFloat(matched[1]);

        if (!Number.isNaN(height) && height > 0) {
          applyExclusiveModePatch(newDocumentState, 'pass-through', true, {
            addOnInfo,
            applyRuntime: true,
            workarea: currentWorkarea,
          });
          newDocumentState['pass-through-height'] = height;
        }
      }
    }

    if (addOnInfo.autoFeeder) {
      matched = str.match(/data-auto-feeder-height="([0-9.]+)"/);

      if (matched && matched[1]) {
        const height = Number.parseFloat(matched[1]);

        if (!Number.isNaN(height) && height > 0) {
          applyExclusiveModePatch(newDocumentState, 'auto-feeder', true, {
            addOnInfo,
            applyRuntime: true,
            workarea: currentWorkarea,
          });
          newDocumentState['auto-feeder-height'] = height;
        }
      }
    }

    const cmd = changeMultipleDocumentStoreValues(newDocumentState, { parentCmd: batchCmd });

    rotaryAxis.toggleDisplay();

    cmd.onAfter = () => {
      rotaryAxis.toggleDisplay();
    };

    layerManager.resync();
  }

  // recorded with the load: undoing it gives the previous document its own modules back, and with
  // them beamo II's printing band (see isTopExpansionShown)
  if (getAddOnInfo(newWorkarea).multiModules) {
    if (has4CLayer) {
      changeMultipleDocumentStoreValues({ 'enable-4c': true, 'enable-1064': false }, { parentCmd: batchCmd });

      const layers = getLayersByModule([LayerModule.LASER_1064]);

      if (layers.length > 0) {
        await changeLayersModule(Array.from(layers), LayerModule.LASER_1064, getDefaultModule(newWorkarea));
      }
    } else if (hasModuleLayer([LayerModule.LASER_1064])) {
      changeMultipleDocumentStoreValues({ 'enable-4c': false, 'enable-1064': true }, { parentCmd: batchCmd });
    }
  }

  console.log('Change workarea to', newWorkarea);

  const changeWorkareaCmd = changeWorkarea(newWorkarea, { toggleModule: false });

  batchCmd.addSubCommand(changeWorkareaCmd);

  const defs = findDefs();
  const { nextSibling, parentNode } = defs;

  defs.remove();
  batchCmd.addSubCommand(new history.RemoveElementCommand(defs, nextSibling!, parentNode!));
  svgedit.utilities.moveDefsOutfromSvgContent();

  const newDefs = findDefs();

  batchCmd.addSubCommand(new history.InsertElementCommand(newDefs));

  const { parentCmd } = opts;
  const postImportBvgString = async () => {
    const { workarea } = useDocumentStore.getState();

    // Change modules not supported to default module of the new workarea
    toggleModuleAfterWorkareaChange();

    // A UV layer's frequency has to be the one its power stands for (power is the source of truth,
    // see writeUvPowerFrequency). A file may carry the pair out of step: saved before the rule,
    // hand-edited, or written on another source. Nothing else re-reads the layers when the work
    // area is unchanged, so the file is brought in line here.
    if (isPromarkUV()) postPresetChange();

    presprayArea.togglePresprayArea();
    layerManager.setSelectedLayers([]);

    if (!parentCmd) {
      workareaManager.setWorkarea(workarea);
      workareaManager.resetView();
    }

    await symbolMaker.reRenderAllImageSymbols();
  };

  await postImportBvgString();
  loadContextGoogleFonts();
  registerDocumentLocalFontFaces();
  batchCmd.onAfter = postImportBvgString;
};

/** Open a .bvg; resolves whether its scene was applied */
const importBvg = async (file: Blob): Promise<boolean> => {
  const revision = currentFileManager.getRevision();
  const text = await new Promise<null | string>((resolve) => {
    const reader = new FileReader();

    reader.onloadend = () => resolve(typeof reader.result === 'string' ? reader.result : null);
    reader.readAsText(file);
  });
  const isApplied = text !== null && currentFileManager.getRevision() === revision && (await importBvgString(text));

  if (isApplied) currentFileManager.setHasUnsavedChanges(false);

  return isApplied;
};

export default importBvg;
