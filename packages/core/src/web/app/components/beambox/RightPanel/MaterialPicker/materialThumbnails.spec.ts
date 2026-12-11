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

  test('every material of presetNames.ts has a photo of its own substrate', () => {
    Object.values(presetNames).forEach(({ material }) => expect(materialPhotos[material]).toBeDefined());
    expect(getMaterialPhotoSrc('wood')).toBe('core-img/materials/wood-board.jpg');
    expect(getMaterialPhotoSrc('galvanized_steel')).toBe('core-img/materials/galvanized-steel.jpg');
    // grades of one material share its photo
    expect(getMaterialPhotoSrc('stainless_steel_430')).toBe(getMaterialPhotoSrc('stainless_steel'));
    expect(getMaterialPhotoSrc('unknown')).toBeNull();
    expect(getMaterialPhotoSrc(undefined)).toBeNull();
  });

  test('every photo is a 160 × 160 JPEG under 14 KB', () => {
    new Set(Object.values(materialPhotos)).forEach((file) => {
      const data = fs.readFileSync(path.join(photoDir, file!));
      // the SOF0 (baseline) frame header holds the height and width
      const sof = data.indexOf(Buffer.from([0xff, 0xc0]));

      expect(data.subarray(0, 2)).toEqual(Buffer.from([0xff, 0xd8]));
      expect(sof).toBeGreaterThan(0);
      expect([data.readUInt16BE(sof + 5), data.readUInt16BE(sof + 7)]).toEqual([160, 160]);
      expect(data.length).toBeLessThan(14 * 1024);
    });
  });

  test('gives the family of a material, or none', () => {
    expect(getMaterialFamily('denim')).toBe('textile');
    expect(getMaterialFamily('copper')).toBe('copper');
    expect(getMaterialFamily('unknown')).toBeNull();
    expect(getMaterialFamily(undefined)).toBeNull();
  });
});
