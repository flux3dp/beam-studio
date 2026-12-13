import { setRotationAngle } from '@core/app/svgedit/transform/rotation';
import { prepareArtworkPreview } from '@core/helpers/image/prepareArtworkPreview';
import svgStringToCanvas from '@core/helpers/image/svgStringToCanvas';
import { buildWebFontFaceCss } from '@core/helpers/image/webFontFaceCss';

export const getArtworkCanvas = async (
  element: SVGElement,
  { height, width, x, y }: { height: number; width: number; x: number; y: number },
): Promise<HTMLCanvasElement> => {
  const source = document.querySelector<SVGSVGElement>('svg#svgcontent');

  if (
    !source?.contains(element) ||
    !element.id ||
    ![height, width, x, y].every(Number.isFinite) ||
    height <= 0 ||
    width <= 0
  ) {
    throw new Error('Invalid Auto Fit selection');
  }

  const scene = source.cloneNode(true) as SVGSVGElement;
  const selected = scene.getElementById(element.id) as null | SVGElement;

  if (!selected) throw new Error('Missing Auto Fit artwork');

  // Keep ancestors for their transforms and filters. Imported IDs are not CSS selectors.
  let branch: Element = selected;

  while (branch !== scene) {
    const parent = branch.parentElement!;

    for (const sibling of Array.from(parent.children)) {
      if (sibling !== branch && !sibling.matches('title,filter,defs,style,clipPath')) sibling.remove();
    }
    branch = parent;
  }
  setRotationAngle(selected, 0);
  scene.setAttribute('width', String(width + 2));
  scene.setAttribute('height', String(height + 2));
  scene.setAttribute('viewBox', `${x - 1} ${y - 1} ${width + 2} ${height + 2}`);

  await prepareArtworkPreview(scene);

  const fontFaceCss = await buildWebFontFaceCss([scene]);
  const xml = new XMLSerializer().serializeToString(scene).replace(/<svg[^>]*>/, (tag) => tag + fontFaceCss);

  return svgStringToCanvas(xml, width + 2, height + 2);
};
