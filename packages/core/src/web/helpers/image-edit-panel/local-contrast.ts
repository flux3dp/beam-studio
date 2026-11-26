import { dpmm } from '@core/app/actions/beambox/constant';
import type { ClaheOptions } from '@core/helpers/image-edit-panel/clahe';
import { claheRgba, getTileGrid } from '@core/helpers/image-edit-panel/clahe';
import jimpHelper from '@core/helpers/jimp-helper';

/** Side of one CLAHE tile on the workarea, in mm. */
export const LOCAL_CONTRAST_TILE_MM = 5;

export type TileGrid = Pick<ClaheOptions, 'tilesX' | 'tilesY'>;

/**
 * Tile grid of an image element, from its size on the canvas (not its pixels): the same picture gives the
 * same grid whatever its resolution, so the downscaled preview and the full-size apply use one grid.
 * An element without a usable size falls back to a single tile on that side.
 */
export const getLocalContrastTileGrid = (element: Element, tileSizeMm = LOCAL_CONTRAST_TILE_MM): TileGrid => {
  const toMm = (attr: string): number => {
    const value = Number.parseFloat(element.getAttribute(attr) ?? '');

    return Number.isFinite(value) && value > 0 ? value / dpmm : 0;
  };

  return getTileGrid(toMm('width'), toMm('height'), tileSizeMm);
};

/**
 * Runs CLAHE on the image behind `url` and returns a blob url of the result (the caller revokes it).
 * `strength` is the clip limit; callers must skip the call for strength 0, which is not a no-op here.
 */
export const applyLocalContrast = async (url: string, strength: number, grid: TileGrid): Promise<string> => {
  const image = await jimpHelper.urlToImage(url);
  const { data, height, width } = image.bitmap;

  data.set(claheRgba(data, width, height, { clipLimit: strength, ...grid }));

  return jimpHelper.imageToUrl(image);
};
