const mockUpdateElementColor = jest.fn();

jest.mock(
  '@core/helpers/color/updateElementColor',
  () =>
    (...args: any[]) =>
      mockUpdateElementColor(...args),
);

import updateCopyColor from './updateCopyColor';

const XLINK = 'http://www.w3.org/1999/xlink';

const setup = (
  layerFullColor: boolean,
  images: Array<{ displayFullColor?: boolean; href?: string; orig?: string }>,
) => {
  document.body.innerHTML = `<svg xmlns="http://www.w3.org/2000/svg" id="svgcontent"><g class="layer"${
    layerFullColor ? ' data-fullcolor="1"' : ''
  }><g id="part"></g></g></svg>`;

  const part = document.getElementById('part')!;

  images.forEach(({ displayFullColor, href, orig }, i) => {
    const image = document.createElementNS('http://www.w3.org/2000/svg', 'image');

    image.id = `img${i}`;

    if (href) image.setAttributeNS(XLINK, 'xlink:href', href);

    if (orig) image.setAttribute('origImage', orig);

    if (displayFullColor) image.setAttribute('display-fullcolor', '1');

    part.appendChild(image);
  });

  return part;
};

/** the origImage each image had while updateElementColor ran */
let origImagesSeen: Array<null | string> = [];

describe('test updateCopyColor', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    origImagesSeen = [];
    mockUpdateElementColor.mockImplementation((elem: Element) => {
      origImagesSeen = Array.from(elem.getElementsByTagName('image')).map((image) => image.getAttribute('origImage'));
    });
  });

  test('keeps the copied display of images that already suit the layer, then restores origImage', () => {
    const part = setup(false, [
      { href: 'data:gray', orig: 'blob:a' },
      // shown in full color on a layer that is not: needs a new display
      { displayFullColor: true, href: 'data:color', orig: 'blob:b' },
      // no display yet
      { orig: 'blob:c' },
    ]);

    updateCopyColor(part);

    expect(mockUpdateElementColor).toHaveBeenCalledWith(part);
    expect(origImagesSeen).toEqual([null, 'blob:b', 'blob:c']);
    expect(Array.from(part.getElementsByTagName('image')).map((image) => image.getAttribute('origImage'))).toEqual([
      'blob:a',
      'blob:b',
      'blob:c',
    ]);
    expect(document.getElementById('img0')!.hasAttribute('data-fullcolor')).toBe(false);
  });

  test('on a full color layer, keeps only the images already shown in full color', () => {
    const part = setup(true, [
      { displayFullColor: true, href: 'data:color', orig: 'blob:a' },
      { href: 'data:gray', orig: 'blob:b' },
    ]);

    updateCopyColor(part);

    expect(origImagesSeen).toEqual([null, 'blob:b']);
    expect(document.getElementById('img0')!.getAttribute('data-fullcolor')).toBe('1');
  });

  test('restores origImage even when coloring throws', () => {
    const part = setup(false, [{ href: 'data:gray', orig: 'blob:a' }]);

    mockUpdateElementColor.mockImplementation(() => {
      throw new Error('boom');
    });

    expect(() => updateCopyColor(part)).toThrow('boom');
    expect(document.getElementById('img0')!.getAttribute('origImage')).toBe('blob:a');
  });
});
