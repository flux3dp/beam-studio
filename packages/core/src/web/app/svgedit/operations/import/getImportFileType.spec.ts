const mockIsDev = jest.fn();

jest.mock('@core/helpers/is-dev', () => () => mockIsDev());

import { getImportAccept, getImportFileType } from './getImportFileType';

const file = (name: string, type = '') => ({ name, type }) as File;

describe('test getImportFileType', () => {
  beforeEach(() => {
    mockIsDev.mockReturnValue(false);
  });

  test.each([
    ['Design.BEAM', '', 'beam'],
    ['design.bvg', '', 'bvg'],
    ['drawing.dxf', '', 'dxf'],
    ['model.stl', '', 'stl'],
    ['logo.svg', 'image/svg+xml', 'svg'],
    ['drawing.SVG', '', 'svg'],
    ['art.svg', 'application/octet-stream', 'svg'],
    ['drawing', 'image/vnd.dxf', 'dxf'],
    ['image.PNG', '', 'bitmap'],
    ['photo.jpg', 'image/jpeg', 'bitmap'],
    ['presets.json', 'application/json', 'json'],
    ['manual.pdf', 'application/pdf', 'pdf'],
    ['artwork.ai', 'image/x-illustrator', 'ai'],
    ['artwork.ai', '', 'ai'],
    ['notes.txt', 'text/plain', 'unknown'],
  ])('%s (%s) is %s', (name, type, expected) => {
    expect(getImportFileType(file(name, type))).toBe(expected);
  });

  test('offers both supported JPEG suffixes in the import picker', () => {
    expect(getImportAccept().split(',')).toEqual(expect.arrayContaining(['.jpeg', '.jpg']));
    expect(getImportFileType(file('photo.jpeg', 'image/jpeg'))).toBe('bitmap');
  });

  test('uses the path where the name has no extension', () => {
    expect(getImportFileType(file('vector'), '/Users/me/Artwork.SvG')).toBe('svg');
    expect(getImportFileType(file('vector'), '/Users/me/Artwork.DXF')).toBe('dxf');
    expect(getImportFileType(file('artwork'), '/Users/me/Artwork.AI')).toBe('ai');
    expect(getImportFileType(file('manual'), '/Users/me/manual.pdf')).toBe('pdf');
  });

  test('does not run a script outside developer mode', () => {
    expect(getImportFileType(file('script.js', 'text/javascript'))).toBe('unknown');
    expect(getImportAccept()).not.toContain('.js');

    mockIsDev.mockReturnValue(true);
    expect(getImportFileType(file('script.js', 'text/javascript'))).toBe('js');
    expect(getImportAccept().split(',')).toContain('.js');
  });
});
