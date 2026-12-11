import { workAreaSet } from '@core/app/constants/workarea-constants';

import type { AuthoredTemplate } from './types';
import { templateGroups, templateOperations, templateSeasons, templateStocks } from './types';

/** How far the measured sample may be from the size on the card */
export const SIZE_TOLERANCE_MM = 0.5;
export const MAX_THUMBNAIL_BYTES = 100 * 1024;

const assetPrefix = 'assets/project-templates/';

/**
 * What the check needs to know about a shipped file; undefined when the file is missing. For a
 * `.bvg.gz` scene, `checksum` and `text` are of the inflated scene, `size` of the file as shipped.
 */
export type ReadAsset = (path: string) => undefined | { checksum: string; size: number; text?: string };

/**
 * Checks authored catalog entries before they ship. Returns one message per problem; an empty
 * list means the catalog may be published. Machine examples are not listed here: they come from
 * the existing example mapping and make no stock or result claim.
 */
export const validateCatalog = (templates: AuthoredTemplate[], readAsset: ReadAsset): string[] => {
  const errors: string[] = [];
  const ids = new Set<string>();

  templates.forEach((item) => {
    const at = `template "${item.id}"`;

    if (ids.has(item.id)) errors.push(`${at}: duplicate id`);

    ids.add(item.id);

    if (!Number.isInteger(item.revision) || item.revision < 1) {
      errors.push(`${at}: revision must be a positive integer`);
    }

    if (!item.titleKey) errors.push(`${at}: missing title`);

    if (!item.content?.maintainer || !item.content?.provenance) {
      errors.push(`${at}: missing maintainer or artwork provenance`);
    }

    if (!(item.widthMm > 0) || !(item.heightMm > 0)) errors.push(`${at}: missing finished size`);

    if (!templateStocks.includes(item.stock) || !(item.thicknessMm > 0)) errors.push(`${at}: unknown stock`);

    (item.otherStocks ?? [])
      .filter((stock) => !templateStocks.includes(stock))
      .forEach((stock) => errors.push(`${at}: unknown stock "${stock}"`));

    if (item.group !== undefined && !templateGroups.includes(item.group)) {
      errors.push(`${at}: unknown group "${item.group}"`);
    }

    if (item.group === 'seasonal' && !(item.season && templateSeasons.includes(item.season))) {
      errors.push(`${at}: a seasonal template needs a known season`);
    }

    if (item.operations.length === 0) errors.push(`${at}: no operations`);

    item.operations
      .filter((operation) => !templateOperations.includes(operation))
      .forEach((operation) => errors.push(`${at}: unsupported operation "${operation}"`));

    if (!item.thumbnail?.startsWith(assetPrefix)) {
      errors.push(`${at}: thumbnail must be in ${assetPrefix}`);
    } else {
      const thumbnail = readAsset(item.thumbnail);

      if (!thumbnail) errors.push(`${at}: missing thumbnail ${item.thumbnail}`);
      else if (thumbnail.size > MAX_THUMBNAIL_BYTES) errors.push(`${at}: thumbnail over 100 KiB`);
    }

    if (item.variants.length === 0) errors.push(`${at}: no variants`);

    const variantIds = new Set<string>();

    item.variants.forEach((variant) => {
      const vat = `${at} variant "${variant.id}"`;

      if (variantIds.has(variant.id)) errors.push(`${vat}: duplicate id`);

      variantIds.add(variant.id);

      if (variant.status === 'draft') errors.push(`${vat}: draft variants cannot ship`);

      if (variant.sheets !== undefined && !(Number.isInteger(variant.sheets) && variant.sheets >= 1)) {
        errors.push(`${vat}: sheets must be a positive integer`);
      }

      if (!workAreaSet.has(variant.workarea)) errors.push(`${vat}: unknown model "${variant.workarea}"`);

      variant.layers
        .filter(({ operation }) => !templateOperations.includes(operation))
        .forEach(({ operation }) => errors.push(`${vat}: unsupported operation "${operation}"`));

      const layerOperations = new Set(variant.layers.map(({ operation }) => operation));

      if (item.operations.some((operation) => !layerOperations.has(operation))) {
        errors.push(`${vat}: no layer for every operation on the card`);
      }

      const scene = variant.scene?.startsWith(assetPrefix) ? readAsset(variant.scene) : undefined;

      if (!scene) {
        errors.push(`${vat}: missing source ${variant.scene}`);
      } else {
        if (scene.checksum !== variant.checksum) errors.push(`${vat}: source does not match its checksum`);

        // bundled scenes stand alone: no scripts, no files or pages fetched from elsewhere (a `.gz`
        // scene is checked on its decompressed text)
        if (scene.text && /<script|(?:xlink:)?href="(?:https?:|file:|\/\/)/i.test(scene.text)) {
          errors.push(`${vat}: source refers to scripts or external files`);
        }
      }

      const { signOff } = variant;

      // a FLUX pick listed before QA cut it: its card and detail say so instead of a sign-off
      if (variant.status === 'unverified') return;

      if (!signOff) {
        errors.push(`${vat}: no QA sign-off`);

        return;
      }

      if (signOff.checksum !== variant.checksum) errors.push(`${vat}: QA signed off other bytes`);

      if (signOff.stock !== item.stock || signOff.thicknessMm !== item.thicknessMm) {
        errors.push(`${vat}: QA signed off another stock`);
      }

      if (
        Math.abs(signOff.measuredWidthMm - item.widthMm) > SIZE_TOLERANCE_MM ||
        Math.abs(signOff.measuredHeightMm - item.heightMm) > SIZE_TOLERANCE_MM
      ) {
        errors.push(`${vat}: measured sample is not the size on the card`);
      }
    });
  });

  return errors;
};
