import fs from 'fs';
import path from 'path';

import { presetNames } from '@core/app/constants/presetNames';

import {
  getMaterialFamily,
  getMaterialPhotoSrc,
  MATERIAL_PHOTO_DIR,
  materialFamilies,
  materialPhotos,
} from './materialThumbnails';

// packages/core/src/web/assets/img/materials, served as core-img/materials
const photoDir = path.resolve(__dirname, '../../../../../assets/img/materials');

describe('materialThumbnails', () => {
  test('every material of presetNames.ts has a family for its tile', () => {
    Object.values(presetNames).forEach(({ material }) => expect(materialFamilies[material]).toBeDefined());
  });

  test('every photo is bundled, and every bundled photo is used', () => {
    const files = new Set(Object.values(materialPhotos));

    files.forEach((file) => expect(fs.existsSync(path.join(photoDir, file!))).toBe(true));
    expect(fs.readdirSync(photoDir).sort()).toEqual([...files].sort());
    expect(MATERIAL_PHOTO_DIR).toBe('core-img/materials');
  });

  test('only exact and close matches have a photo', () => {
    expect(getMaterialPhotoSrc('wood')).toBe('core-img/materials/wood-board.jpg');
    expect(getMaterialPhotoSrc('mdf')).toBe('core-img/materials/mdf.jpg');
    // clear acrylic, leather, glass: no photo; black ABS, iron, galvanised steel: too weak a match
    ['acrylic', 'leather', 'glass', 'black_abs', 'iron', 'galvanized_steel'].forEach((material) =>
      expect(getMaterialPhotoSrc(material)).toBeNull(),
    );
    expect(getMaterialPhotoSrc(undefined)).toBeNull();
  });

  test('gives the family of a material, or none', () => {
    expect(getMaterialFamily('denim')).toBe('textile');
    expect(getMaterialFamily('copper')).toBe('copper');
    expect(getMaterialFamily('unknown')).toBeNull();
    expect(getMaterialFamily(undefined)).toBeNull();
  });
});
