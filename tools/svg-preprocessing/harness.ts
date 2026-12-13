import { prepareLayerTransforms } from '@core/app/svgedit/operations/import/vectorImport/layerTransforms';
import { resolveLinkedImages } from '@core/app/svgedit/operations/import/vectorImport/linkedImages';
import { prepareSvg } from '@core/app/svgedit/operations/import/vectorImport/prepareSvg';
import { preprocessSvg } from '@core/helpers/svg-preprocessing/preprocess';

// Match the production font cache without loading the full editor and system font APIs.
let montserrat: import('fontkit').Font | undefined;

Object.assign(window, {
  prepareSvgForCompare: async (source: string, byLayer: boolean) => {
    const { doc, normalized } = await prepareSvg(new Blob([source]));
    return (byLayer && prepareLayerTransforms(doc)) || normalized || source;
  },
  resolveLinkedImages,
  preprocessSvg: (text: string, byLayer: boolean, editable = false) =>
    preprocessSvg(
      text,
      byLayer,
      async (family, weight, italic) => {
        if (family !== 'Montserrat' || weight !== 500 || italic) return undefined;
        if (montserrat) return montserrat;
        const { create } = await import('fontkit');
        const response = await fetch('assets/fonts/Montserrat-Medium.ttf');
        const font = create(new Uint8Array(await response.arrayBuffer()) as Buffer);
        if ('fonts' in font) return undefined;
        montserrat = font;
        return font;
      },
      editable,
    ),
});
