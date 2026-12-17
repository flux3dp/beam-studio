import { pipe } from 'remeda';
import { match, P } from 'ts-pattern';

import { dpmm } from '@core/app/actions/beambox/constant';
import progressCaller from '@core/app/actions/progress-caller';
import { CanvasElements } from '@core/app/constants/canvasElements';
import { imageForUse, isBitmapUse } from '@core/app/svgedit/bitmapInstances/model';
import ungroupElement from '@core/app/svgedit/group/ungroup';
import history from '@core/app/svgedit/history/history';
import undoManager from '@core/app/svgedit/history/undoManager';
import layerManager from '@core/app/svgedit/layer/layerManager';
import { deleteElements } from '@core/app/svgedit/operations/delete';
import selectionManager from '@core/app/svgedit/selection';

import updateElementColor from '../color/updateElementColor';
import i18n from '../i18n';
import { getLayerDpmm } from '../layer/layer-config-helper';
import { sortLayerNamesByPosition } from '../layer/layer-helper';
import moveElementsToLayer from '../layer/moveToLayer';
import { convertTextOnPathToPath, convertTextToPath } from '../path/convertToPath';

import { combineImagesIntoSingleElement } from './combineImagesIntoSingleElement';
import { convertGroupToImage } from './convertGroupToImage';
import { convertUseToImage } from './convertUseToImage';
import { getLayerTitles } from './getLayerTitles';
import { rasterizeGenericSvgElement } from './rasterizeGenericSvgElement';
import type { MainConverterFunc } from './types';
import { waitForHrefTransformation } from './waitForHrefTransformation';

/**
 * Main entry point for converting any supported SVG element to an image.
 */
export const convertSvgToImage: MainConverterFunc = async ({
  isToSelect = true,
  parentCmd = new history.BatchCommand('Convert SVG to Image'),
  svgElement,
}) => {
  if (!svgElement || svgElement.getAttribute('data-imageborder') === 'true') {
    return undefined;
  }

  if (isToSelect) {
    progressCaller.openNonstopProgress({
      id: 'convert-svg-to-image',
      message: i18n.lang.beambox.photo_edit_panel.processing,
    });
    requestAnimationFrame(() => {});
  }

  const { nextSibling, parentNode } = svgElement;
  const sourceGroups =
    isToSelect && svgElement.tagName === 'g'
      ? [svgElement, ...svgElement.querySelectorAll('g')].filter(
          (group) => group.childElementCount && group.getAttribute('data-tempgroup') !== 'true',
        )
      : [];
  const layer = pipe(svgElement, getLayerTitles, sortLayerNamesByPosition, (titles) => titles.at(-1));

  const result = await match(svgElement)
    .when(
      (el) => isBitmapUse(el),
      async (el) => {
        const image = imageForUse(el);

        return image ? { imageElements: [image], svgElements: [el] } : undefined;
      },
    )
    .with({ tagName: 'use' }, async (el) => await convertUseToImage({ isToSelect, parentCmd, svgElement: el }))
    .with({ tagName: 'image' }, async (el) => ({ imageElements: [el as SVGImageElement], svgElements: [el] }))
    .when(
      (el) => el.getAttribute('data-textpath-g') === '1',
      async (el) => {
        const { group } = await convertTextOnPathToPath(el, { parentCmd });

        return await convertSvgToImage({ isToSelect: false, parentCmd, svgElement: group });
      },
    )
    .with({ tagName: 'g' }, async (el) => await convertGroupToImage({ parentCmd, svgElement: el }, convertSvgToImage))
    .with({ tagName: 'text' }, async (el) => {
      const { path } = await convertTextToPath(el, { isToSelect: false, parentCmd });

      return await convertSvgToImage({ isToSelect: false, parentCmd, svgElement: path! });
    })
    .with(
      { tagName: P.union(...CanvasElements.basicPaths) },
      async (el) => await rasterizeGenericSvgElement({ isToSelect, parentCmd, svgElement: el }),
    )
    .otherwise(async ({ tagName }) => {
      console.log('The provided SVG element is not convertible:', tagName);

      return await Promise.resolve(undefined);
    });

  if (isToSelect && result) {
    if (result.svgElements.length > 0) {
      const elements = [...result.imageElements];

      result.imageElements.length = 0;

      while (elements.length > 0) {
        const element = elements.pop() as SVGImageElement;

        if (element.tagName === 'g' && element.getAttribute('data-textpath-g') !== '1') {
          const { batchCmd, children } = ungroupElement(element)!;

          parentCmd.addSubCommand(batchCmd);

          elements.push(...(children as SVGImageElement[]));
        } else {
          result.imageElements.push(element);
        }
      }
    }

    // Wait for href transformation to complete from blob to base64
    try {
      await waitForHrefTransformation(result.imageElements);
    } catch (error) {
      console.error('Error waiting for image loads:', error);

      if (isToSelect) {
        progressCaller.popById('convert-svg-to-image');
      }

      return undefined;
    }

    const scale = getLayerDpmm(layer ? layerManager.getLayerElementByName(layer) : null) / dpmm;
    const combinedImage = await combineImagesIntoSingleElement(result.imageElements, { scale });

    const name = svgElement.getAttribute('data-object-name');

    if (name) combinedImage.setAttribute('data-object-name', name);

    parentCmd.addSubCommand(new history.InsertElementCommand(combinedImage));

    const converted = new Set<Element>([...result.svgElements, ...result.imageElements]);

    // Removing children in order before their wrappers lets undo restore the groups first.
    // Leave groups holding any unsupported artwork intact.
    for (const group of sourceGroups.reverse()) {
      if (Array.from(group.children).every((child) => converted.has(child))) converted.add(group);
    }

    parentCmd.addSubCommand(deleteElements([...converted], true));

    if (layer) {
      const moveCmd = moveElementsToLayer(layer, [combinedImage]);

      if (moveCmd) parentCmd.addSubCommand(moveCmd);
    }

    if (parentNode && nextSibling?.parentNode === parentNode && combinedImage.parentNode === parentNode) {
      const oldNext = combinedImage.nextSibling;

      parentNode.insertBefore(combinedImage, nextSibling);
      parentCmd.addSubCommand(new history.MoveElementCommand(combinedImage, oldNext, parentNode));
    }

    updateElementColor(combinedImage);
    selectionManager.selectOnly([combinedImage]);
    undoManager.addCommandToHistory(parentCmd);
  }

  if (isToSelect) {
    progressCaller.popById('convert-svg-to-image');
  }

  return result;
};
