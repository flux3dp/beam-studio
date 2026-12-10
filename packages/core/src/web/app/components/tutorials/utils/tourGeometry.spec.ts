import { computeCardPosition, measureUnion, saveScrollPositions } from './tourGeometry';

const rect = (left: number, top: number, width: number, height: number) => ({
  bottom: top + height,
  height,
  left,
  right: left + width,
  top,
  width,
});
const viewport = { height: 600, width: 800 };
const card = { height: 100, width: 200 };

const addElement = (id: string, box: ReturnType<typeof rect>, parent: HTMLElement = document.body) => {
  const element = document.createElement('div');

  element.id = id;
  element.getBoundingClientRect = () => ({ ...box, x: box.left, y: box.top }) as DOMRect;
  parent.appendChild(element);

  return element;
};

describe('computeCardPosition', () => {
  it('puts the card beside the target with the arrow at its middle', () => {
    expect(computeCardPosition(rect(10, 200, 40, 40), card, 'right', viewport)).toEqual({
      arrowOffset: 50,
      left: 68,
      side: 'right',
      top: 170,
    });
    expect(computeCardPosition(rect(400, 10, 40, 40), card, 'bottom', viewport)).toEqual({
      arrowOffset: 100,
      left: 320,
      side: 'bottom',
      top: 68,
    });
  });

  it('shifts the card along the edge to stay 8 px inside the window, the arrow still on the target', () => {
    const position = computeCardPosition(rect(10, 4, 40, 40), card, 'right', viewport);

    expect(position.top).toBe(8);
    expect(position.arrowOffset).toBe(16);
  });

  it('flips to the opposite side when the preferred one has no room', () => {
    expect(computeCardPosition(rect(700, 200, 40, 40), card, 'right', viewport)).toMatchObject({
      left: 482,
      side: 'left',
    });
    expect(computeCardPosition(rect(400, 560, 40, 30), card, 'bottom', viewport)).toMatchObject({
      side: 'top',
      top: 442,
    });
  });

  it('keeps the preferred side when neither side has room', () => {
    const position = computeCardPosition(rect(100, 200, 600, 40), { height: 100, width: 300 }, 'right', viewport);

    expect(position.side).toBe('right');
    expect(position.left).toBe(492);
  });
});

describe('measureUnion', () => {
  beforeEach(() => {
    document.body.innerHTML = '';
  });

  it('bounds every shown element and ignores missing or empty ones', () => {
    addElement('a', rect(10, 100, 40, 40));
    addElement('b', rect(10, 150, 40, 40));
    addElement('hidden', rect(0, 0, 0, 0));

    expect(measureUnion(['a', 'b', 'hidden', 'missing'])).toEqual(rect(10, 100, 40, 90));
    expect(measureUnion(['hidden', 'missing'])).toBeNull();
  });
});

describe('saveScrollPositions', () => {
  it('puts the scrolled ancestors back', () => {
    document.body.innerHTML = '';

    const panel = document.createElement('div');

    document.body.appendChild(panel);
    addElement('target', rect(0, 0, 10, 10), panel);
    panel.scrollTop = 120;

    const restore = saveScrollPositions(['target', 'missing']);

    panel.scrollTop = 0;
    restore();
    expect(panel.scrollTop).toBe(120);
  });
});
