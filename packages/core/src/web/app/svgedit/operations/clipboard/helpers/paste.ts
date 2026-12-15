import { href, isBitmapUse, setHref } from '@core/app/svgedit/bitmapInstances/model';
import history from '@core/app/svgedit/history/history';
import { handleHistoryActionOptions } from '@core/app/svgedit/history/utils/handleHistoryActionOptions';
import { instanceSelector } from '@core/app/svgedit/symbolDef/constants';
import findDefs from '@core/app/svgedit/utils/findDef';
import updateElementColor from '@core/helpers/color/updateElementColor';
import { getSVGAsync } from '@core/helpers/svg-editor-helper';
import symbolMaker from '@core/helpers/symbol-helper/symbolMaker';
import type { HistoryActionOptions, IBatchCommand } from '@core/interfaces/IHistory';
import type ISVGCanvas from '@core/interfaces/ISVGCanvas';

import { clipboardCore } from '../singleton';

import { updateSymbolStyle } from './updateSymbolStyle';

let svgCanvas: ISVGCanvas;

getSVGAsync(({ Canvas }) => {
  svgCanvas = Canvas;
});

const pasteRef = async (
  useElement: SVGUseElement,
  refElement: Element,
  options?: HistoryActionOptions,
): Promise<void> => {
  const batchCmd = new history.BatchCommand('Paste Ref');
  const copiedRef = refElement.cloneNode(true) as SVGSymbolElement;

  copiedRef.id = svgCanvas.getNextId();
  copiedRef.setAttribute('data-image-symbol', `${copiedRef.id}_image`);
  updateSymbolStyle(copiedRef, refElement.id);

  const defs = findDefs();

  defs.appendChild(copiedRef);
  batchCmd.addSubCommand(new history.InsertElementCommand(copiedRef));
  setHref(useElement, `#${copiedRef.id}`);

  // Undo can run before the worker returns. Enlist the vector now and let the preview
  // register its insertion in this same batch at the moment it enters the DOM.
  if (options?.parentCmd) options.parentCmd.addSubCommand(batchCmd);

  const imageSymbol = await symbolMaker.makeImageSymbol(copiedRef, { parentCmd: batchCmd });

  if (imageSymbol) {
    setHref(useElement, `#${imageSymbol.id}`);
    // Re-render to apply color, scale, etc.
    await symbolMaker.reRenderImageSymbol(useElement);
  }

  if (!options?.parentCmd) handleHistoryActionOptions(batchCmd, options);

  if (useElement.isConnected) updateElementColor(useElement);
};

export const handlePastedRef = async (
  copy: SVGGElement,
  opts: { parentCmd?: IBatchCommand; resolveRef?: (id: string) => Element | undefined } = {},
): Promise<void> => {
  const promises = Array.of<Promise<void>>();
  // the <use> inside an instance is rebuilt from the definition and shares its symbol with the
  // definition and every other instance, so it is not given a copy of its own
  const uses = Array.from(copy.querySelectorAll('use')).filter((use) => !use.closest(instanceSelector));

  if (copy.tagName === 'use') {
    uses.push(copy as SVGUseElement);
  }

  uses.forEach((use: SVGUseElement) => {
    if (isBitmapUse(use)) return;

    // Layer cloning and pass-through resolve the live document, without modifying the clipboard.
    const local: Record<string, Element> = {};

    if (!opts.resolveRef) clipboardCore.addRefToClipboard(use, local);

    const ref = opts.resolveRef ? opts.resolveRef(href(use)) : local[href(use)];

    if (ref) promises.push(pasteRef(use, ref, { parentCmd: opts.parentCmd }));
  });

  const passThroughObjects = Array.from(copy.querySelectorAll('[data-pass-through]')) as SVGGElement[];

  if (copy.getAttribute('data-pass-through')) passThroughObjects.push(copy);

  passThroughObjects.forEach((element: SVGGElement) => {
    const clipPath = element.querySelector(':scope > clipPath');

    if (clipPath) {
      (element.childNodes as NodeListOf<SVGGraphicsElement>).forEach((child: SVGGraphicsElement) => {
        if (child.getAttribute('clip-path')?.startsWith('url')) {
          child.setAttribute('clip-path', `url(#${clipPath.id})`);
        }
      });
    }
  });

  const textPathGroups = Array.from(copy.querySelectorAll('[data-textpath-g="1"]')) as SVGGElement[];

  if (copy.getAttribute('data-textpath-g') === '1') textPathGroups.push(copy);

  textPathGroups.forEach((element: SVGGElement) => {
    const newTextPath = element.querySelector('textPath');
    const newPath = element.querySelector('path');

    if (newPath?.id) newTextPath?.setAttribute('href', `#${newPath.id}`);
  });

  await Promise.allSettled(promises);
};
