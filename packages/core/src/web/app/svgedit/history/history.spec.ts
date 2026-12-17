const mockGetTransformList = jest.fn();

window.svgedit.transformlist = {
  getTransformList: mockGetTransformList,
  removeElementFromListMap: jest.fn(),
};
window.svgedit.utilities = {
  getRotationAngleFromTransformList: (tlist: any) => {
    for (let i = 0; i < (tlist?.numberOfItems ?? 0); i += 1) {
      const xform = tlist.getItem(i);

      if (xform.type === 4) return xform.angle;
    }

    return 0;
  },
};

import { ChangeElementCommand } from './history';

const makeTlist = (items: Array<{ angle?: number; type: number }>) => ({
  getItem: (i: number) => items[i],
  numberOfItems: items.length,
});

describe('ChangeElementCommand transform relocation', () => {
  beforeAll(() => {
    (SVGElement.prototype as any).getBBox = () => ({ height: 10, width: 10, x: 10, y: 20 });
  });

  const makeElem = (transform: string) => {
    const elem = document.createElementNS('http://www.w3.org/2000/svg', 'text');

    elem.setAttribute('transform', transform);
    elem.setAttribute('font-family', 'NewFont');

    return elem;
  };

  test('renaming a rotated text box keeps the box pivot even when the glyph bounds differ', () => {
    const transform = 'rotate(45 100 200)';
    const elem = makeElem(transform);

    elem.setAttribute('data-fit-text', '1');
    elem.setAttribute('data-object-name', 'Title');
    mockGetTransformList.mockReturnValue(makeTlist([{ angle: 45, type: 4 }]));

    const command = new ChangeElementCommand(elem, { 'data-object-name': 'Original' });

    command.unapply();
    expect(elem.getAttribute('transform')).toBe(transform);
    command.apply();
    expect(elem.getAttribute('transform')).toBe(transform);
  });

  test('keeps scale matrix on rotated element when undoing a non-transform attribute', () => {
    const transform = 'rotate(30 10 10) matrix(2 0 0 2 0 0)';
    const elem = makeElem(transform);

    mockGetTransformList.mockReturnValue(makeTlist([{ angle: 30, type: 4 }, { type: 1 }]));

    const cmd = new ChangeElementCommand(elem, { 'font-family': 'OldFont' });

    cmd.unapply();

    expect(elem.getAttribute('font-family')).toBe('OldFont');
    expect(elem.getAttribute('transform')).toBe(transform);
  });

  test('undoing and redoing a rename keeps a trimmed line on its original rotation axis', () => {
    const line = document.createElementNS('http://www.w3.org/2000/svg', 'line');
    const transform = 'rotate(90 300 300)';

    line.setAttribute('transform', transform);
    line.setAttribute('data-object-name', 'Top');
    line.setAttribute('x1', '100');
    line.setAttribute('x2', '200');
    line.setAttribute('y1', '300');
    line.setAttribute('y2', '300');
    line.getBBox = () => ({ height: 0, width: 100, x: 100, y: 300 }) as DOMRect;
    mockGetTransformList.mockReturnValue(makeTlist([{ angle: 90, type: 4 }]));

    const command = new ChangeElementCommand(line, { 'data-object-name': 'Original' });

    command.unapply();
    expect(line.getAttribute('transform')).toBe(transform);
    command.apply();
    expect(line.getAttribute('transform')).toBe(transform);
    expect(line.getAttribute('data-object-name')).toBe('Top');
  });

  test('undoing a pixel edit does not move an image rotated about an external point', () => {
    const photo = document.createElementNS('http://www.w3.org/2000/svg', 'image');
    const pivot = 'rotate(30 100 200)';

    photo.setAttribute('width', '80');
    photo.setAttribute('height', '60');
    photo.setAttribute('transform', pivot);
    photo.setAttribute('href', 'blob:inverted');
    mockGetTransformList.mockReturnValue(makeTlist([{ angle: 30, type: 4 }]));

    const command = new ChangeElementCommand(photo, { href: 'blob:original' });

    command.unapply();
    expect(photo.getAttribute('href')).toBe('blob:original');
    expect(photo.getAttribute('transform')).toBe(pivot);
    command.apply();
    expect(photo.getAttribute('transform')).toBe(pivot);
    expect(photo.getAttribute('href')).toBe('blob:inverted');
  });

  test('still re-centers a pure rotational transform', () => {
    const elem = makeElem('rotate(30 10 10)');

    mockGetTransformList.mockReturnValue(makeTlist([{ angle: 30, type: 4 }]));

    const cmd = new ChangeElementCommand(elem, { 'font-family': 'OldFont' });

    cmd.unapply();

    expect(elem.getAttribute('transform')).toBe('rotate(30 15, 25)');
  });
});
