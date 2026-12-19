import NS from '@core/app/constants/namespaces';
import { groupSelectedElements } from '@core/app/svgedit/group/group';
import history from '@core/app/svgedit/history/history';
import selectionManager from '@core/app/svgedit/selection';
import { getRotationAngle, setRotationAngle } from '@core/app/svgedit/transform/rotation';

import { rasterizeGenericSvgElement } from './rasterizeGenericSvgElement';
import type { ConvertSvgToImageParams, ConvertToImageResult, MainConverterFunc } from './types';

/**
 * Recursively converts elements inside a <g> group to images.
 * @param params - The standard conversion parameters.
 * @param mainConverter - The main `convertSvgToImage` function, injected as a dependency.
 */
export const convertGroupToImage = async (
  { isToSelect, parentCmd = new history.BatchCommand('Convert Group to Image'), svgElement }: ConvertSvgToImageParams,
  mainConverter: MainConverterFunc,
): Promise<ConvertToImageResult> => {
  // Rasterize ordinary vector groups as one scene. Splitting them into
  // independent images loses inherited paint, clipping and group opacity.
  // Embedded bitmaps can be composited in the same pass, preserving
  // group opacity, clips, and the rotation pivot. Keep specialized handlers
  // for editable text, linked resources and temporary selections.
  if (
    isToSelect &&
    svgElement.getAttribute('data-tempgroup') !== 'true' &&
    !svgElement.querySelector('text,use,foreignObject,[data-imageborder="true"]') &&
    Array.from(svgElement.querySelectorAll('image')).every((image) =>
      /^data:image\/(?:png|jpeg|webp|gif);/i.test(image.href?.baseVal ?? ''),
    )
  ) {
    return rasterizeGenericSvgElement({ isToSelect, parentCmd, svgElement });
  }

  const angle = getRotationAngle(svgElement);
  const children = [...Array.from(svgElement.children)];
  const imageElements: SVGImageElement[] = [];
  const svgElements: SVGGElement[] = [];
  const otherTransforms: SVGMatrix[] = [];
  const transforms = svgElement.transform.baseVal;

  for (let i = 0; i < transforms.numberOfItems; i++) {
    const t = transforms.getItem(i);

    if (t.type !== SVGTransform.SVG_TRANSFORM_ROTATE) {
      otherTransforms.push(t.matrix);
    }
  }

  // Rebuild a single matrix from all non-rotation transforms.
  const svg = document.createElementNS(NS.SVG, 'svg');
  const combinedMatrix = otherTransforms.reduce((acc, matrix) => acc.multiply(matrix), svg.createSVGMatrix());
  let transformString = '';

  // Check if the matrix is not the identity matrix to avoid adding an unnecessary transform.
  if (!combinedMatrix.isIdentity) {
    const { a, b, c, d, e, f } = combinedMatrix;

    transformString = `matrix(${a},${b},${c},${d},${e},${f})`;
  }

  // remove temporary group to prevent the element cannot be inserted during undo
  if (svgElement.getAttribute('data-tempgroup') === 'true') {
    selectionManager.ungroupTempGroup(svgElement);
  }

  for await (const child of children) {
    const result = await mainConverter({ isToSelect: false, parentCmd, svgElement: child as SVGGElement });

    if (!result) continue;

    svgElements.push(...result.svgElements);
    imageElements.push(...result.imageElements);
  }

  // Group the newly created images
  if (imageElements.length > 0) {
    selectionManager.selectOnly(imageElements);

    const groupResult = groupSelectedElements(true, { intoOneLayer: true });

    if (groupResult) {
      parentCmd.addSubCommand(groupResult.command);

      if (transformString) groupResult.group.setAttribute('transform', transformString);

      if (angle) setRotationAngle(groupResult.group, angle, { parentCmd });

      imageElements.length = 0;
      imageElements.push(groupResult.group as any);
    }
  }

  return imageElements.length ? { imageElements, svgElements } : undefined;
};
