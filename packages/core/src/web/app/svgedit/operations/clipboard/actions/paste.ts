import alertCaller from '@core/app/actions/alert-caller';
import alertConstants from '@core/app/constants/alert-constants';
import type { StlObject } from '@core/app/stores/stlStore';
import { hasValidBitmapRefs, installBitmaps } from '@core/app/svgedit/bitmapInstances/copy';
import { getGroupIds, remapGroupIds } from '@core/app/svgedit/group/crossLayerGroup';
import type { BatchCommand } from '@core/app/svgedit/history/history';
import history from '@core/app/svgedit/history/history';
import layerManager from '@core/app/svgedit/layer/layerManager';
import { moveElements } from '@core/app/svgedit/operations/move';
import selectionManager from '@core/app/svgedit/selection';
import selector from '@core/app/svgedit/selector';
import { createPastedStlObject } from '@core/app/svgedit/stl/clipboard';
import { is3dProjection } from '@core/app/svgedit/stl/getters';
import { convertPastedTo3d, get2dCounterpart } from '@core/app/svgedit/stl/pasteConversion';
import { syncStlObjectsWithDom } from '@core/app/svgedit/stl/sync';
import { addPastedSymbolDefs } from '@core/app/svgedit/symbolDef/clipboard';
import {
  completePastedInstances,
  createPasteSymbolContext,
  getPastedSymbolLayers,
  preparePastedSymbols,
} from '@core/app/svgedit/symbolDef/paste';
import { getBBoxFromElements } from '@core/app/svgedit/utils/getBBox';
import { isInnerEngravingActive } from '@core/helpers/addOn/innerEngraving';
import { getDocumentGeneration } from '@core/helpers/browserCopies/signals';
import updateElementColor from '@core/helpers/color/updateElementColor';
import i18n from '@core/helpers/i18n';
import { getSVGAsync } from '@core/helpers/svg-editor-helper';
import type { ClipboardCopy, ClipboardData } from '@core/interfaces/Clipboard';
import type { IBatchCommand } from '@core/interfaces/IHistory';
import type ISVGCanvas from '@core/interfaces/ISVGCanvas';

import undoManager from '../../../history/undoManager';
import { captureRead } from '../helpers/destination';
import { handlePastedRef } from '../helpers/paste';
import { clipboardCore } from '../singleton';
import { updateSignatureClipboardCommand, useClipboardStore } from '../useClipboardStore';

const { svgedit } = window;

let svgCanvas: ISVGCanvas;

getSVGAsync(({ Canvas }) => {
  svgCanvas = Canvas;
});

/** Why elements on the clipboard were not pasted, so the user can be told once per paste. */
interface SkippedPaste {
  /** 3D objects with nothing 2D behind them (a mesh from an STL file, a point cloud) */
  no2dVersion: number;
  /** 2D elements the inner engraving canvas cannot extrude */
  notExtrudable: number;
  /** 3D objects copied in another tab, which cannot carry their mesh */
  otherTab: number;
}

const showSkippedPasteAlert = ({ no2dVersion, notExtrudable, otherTab }: SkippedPaste): void => {
  const t = i18n.lang.inner_engraving;
  const messages = [
    otherTab ? t.paste_from_other_tab : null,
    no2dVersion ? t.paste_no_2d_version : null,
    notExtrudable ? t.paste_not_extrudable : null,
  ].filter((message): message is string => Boolean(message));

  if (!messages.length) return;

  alertCaller.popUp({ id: 'paste-3d-skipped', message: messages.join('\n'), type: alertConstants.SHOW_POPUP_WARNING });
};

interface PasteOptions {
  /** Local copies carry their own references as well as their detached artwork. */
  cache?: Partial<Pick<ClipboardCopy, 'refs' | 'stl'>> & Pick<ClipboardCopy, 'elements' | 'isCurrent'>;
  isSubCmd?: boolean;
  /** Enlist immediately when the caller must be able to roll back even a partially failed paste. */
  parentCmd?: IBatchCommand;
  selectElement?: boolean;
  type: 'coordinate' | 'inPlace' | 'mouse';
  x?: number;
  y?: number;
}

const pasteIntoBatch = async (
  batchCmd: BatchCommand,
  { cache, parentCmd, selectElement = true, type, x, y }: PasteOptions,
): Promise<null | { cmd: IBatchCommand; elems: Element[] }> => {
  const isCurrent = cache?.isCurrent ?? captureRead();
  const clipboard = cache?.elements ?? (await clipboardCore.getData());

  if (!clipboard?.length || !isCurrent()) return null;

  const current = layerManager.getCurrentLayer();

  if (!current) return null;

  // Resolve the entire batch before installing even one bitmap definition. A locked or
  // hidden member may only follow an editable member of its cross-layer group.
  const targets = clipboard.map((element) => {
    const origin = clipboard.length > 1 && element?.getAttribute('data-origin-layer');

    return (origin && layerManager.getLayerByName(origin)) || current;
  });
  const editable = targets.map((layer) => layer.isVisible() && layer.getGroup().getAttribute('data-lock') !== 'true');

  if (editable.includes(false)) {
    const groups = new Set(clipboard.flatMap((elem, i) => (elem && editable[i] ? getGroupIds(elem) : [])));

    if (clipboard.some((elem, i) => elem && !editable[i] && !getGroupIds(elem).some((id) => groups.has(id)))) {
      return null;
    }
  }

  const resolveRef = (id: string) => (cache?.refs ? cache.refs[id] : clipboardCore.getRefFromClipboard(id, clipboard));
  const resolveStl = (id: string) => (cache?.stl ? cache.stl[id] : clipboardCore.getStlFromClipboard(id, clipboard));

  if (clipboard.some((elem) => elem && !hasValidBitmapRefs(elem, resolveRef))) {
    alertCaller.popUp({
      message: i18n.lang.beambox.svg_editor.unable_to_fetch_clipboard_img,
      type: alertConstants.SHOW_POPUP_WARNING,
    });

    return null;
  }

  const pasted = Array.of<SVGGElement>();
  // the projection rects among `pasted`, paired with the object they were copied from: their mesh
  // has to be rebuilt once the paste offset is known
  const pastedStl = Array.of<{ copy: SVGElement; source: StlObject }>();
  // 3D objects made out of pasted 2D elements: the conversion places them, not the paste offset
  const converted = new Set<Element>();
  // photo planes among `converted`: their mesh is not carried by any element command either
  const convertedPhotos = Array.of<StlObject>();
  const skipped: SkippedPaste = { no2dVersion: 0, notExtrudable: 0, otherTab: 0 };
  const innerEngraving = isInnerEngravingActive();
  const drawing = svgCanvas.getCurrentDrawing();
  const symbolContext = createPasteSymbolContext();

  // instances copied in another tab bring their definitions (docs/prd/symbol.md S2)
  parentCmd?.addSubCommand(batchCmd);

  // Keyboard paste buffers decoded elements to preserve gesture order. Only
  // private copies already carry the references they need.
  if (!cache?.refs) {
    const packages = clipboardCore.getSymbolPackages(clipboard);

    if (Object.keys(packages).length) {
      await addPastedSymbolDefs(clipboard, packages, batchCmd);

      if (!isCurrent()) {
        if (!parentCmd) batchCmd.unapply();

        return null;
      }
    }
  }

  for (const name of getPastedSymbolLayers(clipboard)) {
    const layer = layerManager.getLayerByName(name);

    if (layer && (!layer.isVisible() || layer.getGroup().getAttribute('data-lock') === 'true')) {
      if (!parentCmd && !batchCmd.isEmpty()) batchCmd.unapply();

      return null;
    }
  }

  for (const [index, elem] of clipboard.entries()) {
    if (!elem) continue;

    const is3d = is3dProjection(elem);
    const stlSource = is3d ? resolveStl(elem.id) : undefined;

    if (is3d && !stlSource) {
      // no mesh to attach — copied in another tab, which cannot carry one. A rect on its own is a
      // broken STL object (invisible in 3D, and it would fail to export), so it is not pasted.
      skipped.otherTab += 1;
      continue;
    }

    // a 3D object pasted on a 2D canvas is pasted as the 2D element it was made from
    const to2d = Boolean(stlSource) && !innerEngraving;
    const source = to2d ? get2dCounterpart(elem, stlSource!) : elem;

    if (!source) {
      skipped.no2dVersion += 1;
      continue;
    }

    const copy = installBitmaps(drawing.copyElem(source), batchCmd, resolveRef, innerEngraving) as SVGGElement;

    if (!svgedit.utilities.getElem(elem.id)) {
      copy.id = elem.id;
    }

    // Return a temporary selection to its layers before recording the first insertion.
    // Otherwise deselecting puts the originals above the copies, but redo appends the copies.
    if (selectElement && !pasted.length) selectionManager.getSelectedElements(true);

    pasted.push(copy);

    if (stlSource && !to2d) pastedStl.push({ copy: copy as unknown as SVGElement, source: stlSource });

    const symbolLayer = preparePastedSymbols(copy, symbolContext);
    const target = (symbolLayer && layerManager.getLayerByName(symbolLayer)) || targets[index];

    try {
      target.appendChildren([copy]);
    } catch (error) {
      // The insertion is not in the batch until appendChildren returns.
      copy.remove();
      throw error;
    }

    const promise = handlePastedRef(copy, { parentCmd: batchCmd, resolveRef });

    batchCmd.addSubCommand(new history.InsertElementCommand(copy));
    (svgCanvas as any).restoreRefElems(copy);
    promise.then(() => {
      if (copy.isConnected) updateElementColor(copy, { preserveFillOpacity: true, preserveStrokeWidth: true });
    });

    if (to2d) {
      // the 2D source sits wherever its own markup puts it; bring it to where the 3D object's
      // projection rect was, so the paste lands where the copy was taken from
      const bbox = getBBoxFromElements([copy], { ignoreRotation: false, withStroke: false });
      const rectX = Number(elem.getAttribute('x')) + Number(elem.getAttribute('width')) / 2;
      const rectY = Number(elem.getAttribute('y')) + Number(elem.getAttribute('height')) / 2;
      const cmd = moveElements(
        [rectX - bbox.x - bbox.width / 2],
        [rectY - bbox.y - bbox.height / 2],
        [copy],
        false,
        true,
      );

      if (cmd && !cmd.isEmpty()) batchCmd.addSubCommand(cmd);
    }
  }

  // the parts of a pasted instance follow the current layers of its definition
  completePastedInstances(pasted, batchCmd);

  if (innerEngraving) {
    // 2D elements have nowhere to go on the inner engraving canvas as they are: they are extruded
    // (an image laid flat as a photo plane) exactly as the element panel and the text tool do
    for (const copy of [...pasted]) {
      if (is3dProjection(copy)) continue;

      const object = await convertPastedTo3d(copy as unknown as SVGElement, batchCmd);

      if (!isCurrent()) {
        if (!parentCmd) batchCmd.unapply();

        return null;
      }

      const index = pasted.indexOf(copy);

      if (!object) {
        skipped.notExtrudable += 1;
        batchCmd.addSubCommand(new history.RemoveElementCommand(copy, copy.nextSibling, copy.parentNode!));
        copy.remove();
        pasted.splice(index, 1);
        continue;
      }

      const elem = document.getElementById(object.id) as unknown as SVGGElement;

      pasted.splice(index, 1, elem);
      converted.add(elem);

      if (object.kind === 'photo') convertedPhotos.push(object);
    }
  }

  if (!pasted.length) {
    showSkippedPasteAlert(skipped);

    return null;
  }

  // copies of a cross-layer group form a group of their own
  remapGroupIds(pasted);

  if (selectElement) selectionManager.selectOnly(pasted, true);

  // the paste offset applies to what landed as pasted; converted 3D objects are already placed
  const movable = pasted.filter((elem) => !converted.has(elem));

  let dx: number | undefined;
  let dy: number | undefined;

  if (type === 'inPlace' && (x !== undefined || y !== undefined)) {
    // Paste in place with an offset
    dx = x;
    dy = y;
  } else if (type === 'mouse' || type === 'coordinate') {
    // Paste at a specific point (mouse or coordinate)
    let ctrX = 0;
    let ctrY = 0;

    if (type === 'mouse') {
      const lastClickPoint = (svgCanvas as any).getLastClickPoint();

      ctrX = lastClickPoint.x;
      ctrY = lastClickPoint.y;
    } else {
      ctrX = x!;
      ctrY = y!;
    }

    const bbox = getBBoxFromElements(movable, { ignoreRotation: false, withStroke: true });

    dx = ctrX - (bbox.x + bbox.width / 2);
    dy = ctrY - (bbox.y + bbox.height / 2);
  }

  // Apply the move command if an offset is calculated
  if (dx !== undefined && dy !== undefined && movable.length) {
    const dxArr = Array(movable.length).fill(dx);
    const dyArr = Array(movable.length).fill(dy);
    const cmd = moveElements(dxArr, dyArr, movable, false, true);

    if (cmd && !cmd.isEmpty()) batchCmd.addSubCommand(cmd);
  }

  // after the move, so the offset the rects actually received is what gets routed into the 3D
  // transforms. The mesh is not in the DOM and no element command can carry it, so undo and redo
  // put it back through `onAfter` (see `stl/sync.ts`).
  const objects = [...pastedStl.map(({ copy, source }) => createPastedStlObject(copy, source)), ...convertedPhotos];

  if (objects.length) {
    syncStlObjectsWithDom(objects);
    batchCmd.onAfter = () => syncStlObjectsWithDom(objects);
  }

  if (selectElement) {
    if (pasted.length === 1) {
      const selectorManager = selector.getSelectorManager();

      selectorManager.requestSelector(pasted[0])?.resize();
    } else {
      selectionManager.tempGroupSelectedElements();
    }
  }

  showSkippedPasteAlert(skipped);

  return { cmd: batchCmd, elems: pasted };
};

export const pasteElements = async (options: PasteOptions) => {
  const batch = new history.BatchCommand('Paste elements');
  let result;

  try {
    result = await pasteIntoBatch(batch, options);
  } catch (error) {
    // An explicit parent (e.g. Auto Fit) already owns the partially populated command.
    if (!options.parentCmd) batch.unapply();

    throw error;
  }

  if (result && !options.isSubCmd && !options.parentCmd) {
    undoManager.addCommandToHistory(batch);
    svgCanvas.call('changed', result.elems);
  }

  return result;
};

let pendingPaste: undefined | { done: Promise<void>; generation: number };

const pasteSnapshot = async (snapshot: ClipboardData, isCurrent: () => boolean, x: number, y: number) => {
  const elements = await clipboardCore.getData(snapshot);

  if (!elements?.length || !isCurrent()) return null;

  const batchCommand = new history.BatchCommand('Paste elements with default position');
  const updateSignatureCommand = new updateSignatureClipboardCommand(snapshot.id);
  const { counter, signature } = useClipboardStore.getState();
  const consecutivePasteCounter = signature === snapshot.id ? counter + 1 : 0;
  const offsetX = x * consecutivePasteCounter;
  const offsetY = y * consecutivePasteCounter;
  const pasteCommand = await pasteElements({
    cache: { elements, isCurrent },
    isSubCmd: true,
    type: 'inPlace',
    x: offsetX,
    y: offsetY,
  });

  if (!pasteCommand) return null;

  updateSignatureCommand.apply();
  batchCommand.addSubCommand(updateSignatureCommand);
  batchCommand.addSubCommand(pasteCommand.cmd);

  undoManager.addCommandToHistory(batchCommand);
  svgCanvas.call('changed', pasteCommand.elems);

  return { cmd: batchCommand, elems: pasteCommand.elems };
};

/**
 * Start the native read during the user gesture. Decode and commit in request order so
 * the offset and undo state reflect only earlier successful pastes in this document.
 */
export const pasteWithDefaultPosition = (
  x = 100,
  y = 100,
  eventText?: string,
): Promise<null | { cmd: IBatchCommand; elems: Element[] }> => {
  const isCurrent = captureRead();
  const generation = getDocumentGeneration();
  const previous = pendingPaste?.generation === generation ? pendingPaste.done : undefined;
  const paste = async () => {
    const [, read] = await Promise.allSettled([previous, clipboardCore.getRawData(eventText)]);

    if (read.status === 'rejected') throw read.reason;

    if (!read.value?.id || !isCurrent()) return null;

    return pasteSnapshot(read.value, isCurrent, x, y);
  };
  const result = paste();

  // Keep only the completion signal. A rejected read must not block the next paste.
  pendingPaste = {
    done: result.then(
      () => undefined,
      () => undefined,
    ),
    generation,
  };

  return result;
};
