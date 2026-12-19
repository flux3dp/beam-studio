const mockRecalculateDimensions = jest.fn();
const mockGetBBox = jest.fn((elem: SVGElement) => ({
  height: 10,
  width: (elem.textContent?.length ?? 0) * 10,
  x: 0,
  y: 0,
}));
const mockSetIsVertical = jest.fn();
const mockUpdateElementColor = jest.fn();

jest.mock('@core/app/components/beambox/RightPanel/contexts/ObjectPanelController', () => ({
  updateDimensionValues: jest.fn(),
}));
jest.mock('@core/app/svgedit/selector', () => ({
  getSelectorManager: () => ({
    requestSelector: jest.fn(),
    resizeSelectors: jest.fn(),
  }),
}));
jest.mock('@core/app/svgedit/text/textactions', () => ({
  setIsVertical: mockSetIsVertical,
}));
jest.mock('@core/app/svgedit/transform/recalculate', () => ({
  recalculateDimensions: mockRecalculateDimensions,
}));
jest.mock('@core/app/svgedit/utils/getBBox', () => ({
  getBBox: mockGetBBox,
}));
jest.mock('@core/helpers/color/updateElementColor', () => mockUpdateElementColor);

import ObjectPanelController from '@core/app/components/beambox/RightPanel/contexts/ObjectPanelController';

import { getTextContent } from './getters';
import { renderText } from './renderText';

const mockUpdateDimensionValues = ObjectPanelController.updateDimensionValues as jest.Mock;

const createText = (columnCount: null | number = null): SVGTextElement => {
  const text = document.createElementNS('http://www.w3.org/2000/svg', 'text') as SVGTextElement;

  text.setAttribute('font-size', '10');
  text.setAttribute('x', '10');
  text.setAttribute('y', '20');

  if (columnCount !== null) {
    text.setAttribute('data-column-count', columnCount.toString());
  }

  document.body.appendChild(text);

  return text;
};

const getPositions = (text: SVGTextElement): Array<{ x: null | string; y: null | string }> =>
  Array.from(text.querySelectorAll('tspan')).map((tspan) => ({
    x: tspan.getAttribute('x'),
    y: tspan.getAttribute('y'),
  }));

describe('renderText', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    document.body.innerHTML = '';
  });

  test('edits direct and styled inline text without losing the surrounding wording', () => {
    const text = createText();

    text.innerHTML = 'Front <tspan font-weight="bold">Core</tspan> Back';

    const core = text.firstElementChild;

    expect(getTextContent(text)).toBe('Front Core Back');
    renderText(text, 'Front Core Back!');
    renderText(text, 'Front Cure Back!');
    expect(getTextContent(text)).toBe('Front Cure Back!');
    expect(text.firstElementChild).toBe(core);
    expect(core).toHaveTextContent('Cure');
    expect(core).toHaveAttribute('font-weight', 'bold');
  });

  test('adjacent inline spans stay on the same line', () => {
    const text = createText();

    text.innerHTML = '<tspan>North</tspan><tspan>West</tspan>';
    expect(getTextContent(text)).toBe('NorthWest');
    renderText(text, 'NorthWest!');
    expect(getTextContent(text)).toBe('NorthWest!');
    expect(text.querySelector('tspan[y]')).toBeNull();
  });

  test.each([
    ['horizontal-tb', 'x="40" y="20"', 'x="40" y="30"'],
    ['horizontal-tb', 'x="10" y="20"', 'x="10" dy="1em"'],
    ['vertical-rl', 'x="10" y="20"', 'x="0" y="20"'],
  ])('preserves %s line positions %s and %s during a character edit', (mode, first, second) => {
    const text = createText();

    text.setAttribute('writing-mode', mode);
    text.innerHTML = '<tspan ' + first + '>Base</tspan><tspan ' + second + '>Lower</tspan>';

    const positions = getPositions(text);
    const dy = text.lastElementChild!.getAttribute('dy');

    renderText(text, 'Base\u0085Lower!');
    expect(getTextContent(text)).toBe('Base\nLower!');
    expect(getPositions(text)).toEqual(positions);
    expect(text.lastElementChild!.getAttribute('dy')).toBe(dy);
    expect(mockGetBBox).not.toHaveBeenCalled();
  });

  test('deleting the first line preserves the formatting of the surviving line', () => {
    const text = createText();

    text.innerHTML =
      '<tspan x="10" y="20" font-weight="bold">Base</tspan><tspan x="10" y="30" font-style="italic">Lower</tspan>';

    const lower = text.lastElementChild;

    renderText(text, 'Lower');
    expect(text.firstElementChild).toBe(lower);
    expect(lower).toHaveAttribute('font-style', 'italic');
    expect(lower).not.toHaveAttribute('font-weight');
    expect(lower).toHaveAttribute('y', '20.00');
  });

  test('keeps a nested styled word intact on append', () => {
    const text = createText();

    text.innerHTML = '<tspan x="10" y="20">Hello <tspan font-weight="bold">Kitty</tspan></tspan>';

    const word = text.querySelector('tspan tspan');

    renderText(text, 'Hello Kitty!');
    expect(getTextContent(text)).toBe('Hello Kitty!');
    expect(text.querySelector('tspan tspan')).toBe(word);
    expect(word).toHaveTextContent(/^Kitty$/);
  });

  test('wraps vertical text only when the column is shorter than an exact fit', () => {
    const text = createText();

    text.setAttribute('data-verti', 'true');
    text.setAttribute('font-size', '151');
    text.setAttribute('letter-spacing', '0.1em');
    text.setAttribute('data-fit-text', '1');
    text.setAttribute('data-fit-text-size', '483.2');
    renderText(text, 'ABC');
    expect(Array.from(text.children, (span) => span.textContent)).toEqual(['ABC']);

    text.setAttribute('data-fit-text-size', '483.19');
    renderText(text, 'ABC');
    expect(Array.from(text.children, (span) => span.textContent)).toEqual(['AB', 'C']);
  });

  test('should render lines without columns by default', () => {
    const text = createText();

    renderText(text, 'A\u0085BB\u0085CCC');

    expect(getPositions(text)).toEqual([
      { x: '10', y: '20.00' },
      { x: '10', y: '30.00' },
      { x: '10', y: '40.00' },
    ]);
    expect(mockGetBBox).not.toHaveBeenCalled();
  });

  test('should keep a spanning row out of the column widths wherever it sits', () => {
    const text = createText(3);

    // rows 0 and 1 span every column, only 'AAAA', 'BB' and 'CCC' set the column widths
    renderText(text, 'Heading\u0085\u0085\u0085LongFullRowValue\u0085\u0085\u0085AAAA\u0085BB\u0085CCC');

    expect(getPositions(text)).toEqual([
      { x: '10.00', y: '20.00' },
      { x: '50.00', y: '20.00' },
      { x: '70.00', y: '20.00' },
      { x: '10.00', y: '30.00' },
      { x: '50.00', y: '30.00' },
      { x: '70.00', y: '30.00' },
      { x: '10.00', y: '40.00' },
      { x: '50.00', y: '40.00' },
      { x: '70.00', y: '40.00' },
    ]);
  });

  test('should measure and arrange columns before recalculating dimensions', () => {
    const text = createText(3);
    let positionsAtRecalculation: ReturnType<typeof getPositions> = [];

    mockRecalculateDimensions.mockImplementationOnce(() => {
      positionsAtRecalculation = getPositions(text);
    });

    renderText(text, 'Heading\u0085\u0085\u0085AAAA\u0085BB\u0085CCC\u0085D\u0085EEEEE\u0085F');

    expect(mockGetBBox).toHaveBeenCalledTimes(6);
    expect(positionsAtRecalculation).toEqual([
      { x: '10.00', y: '20.00' },
      { x: '50.00', y: '20.00' },
      { x: '100.00', y: '20.00' },
      { x: '10.00', y: '30.00' },
      { x: '50.00', y: '30.00' },
      { x: '100.00', y: '30.00' },
      { x: '10.00', y: '40.00' },
      { x: '50.00', y: '40.00' },
      { x: '100.00', y: '40.00' },
    ]);
  });

  describe('dimension panel update', () => {
    test('should update dimension values for plain text rendered interactively', () => {
      const svgcontent = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
      const text = createText();

      svgcontent.id = 'svgcontent';
      svgcontent.appendChild(text);
      document.body.appendChild(svgcontent);

      renderText(text, 'abc', true);

      expect(mockGetBBox).toHaveBeenCalledWith(text);
      expect(mockUpdateDimensionValues).toHaveBeenCalledTimes(1);
      expect(mockUpdateDimensionValues).toHaveBeenCalledWith({ height: 10, width: 30, x: 0, y: 0 });
    });

    test('should not update dimension values for plain text rendered without grips', () => {
      const svgcontent = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
      const text = createText();

      svgcontent.id = 'svgcontent';
      svgcontent.appendChild(text);
      document.body.appendChild(svgcontent);

      renderText(text, 'abc');

      expect(mockUpdateDimensionValues).not.toHaveBeenCalled();
    });

    test('should not update dimension values for a text outside the canvas', () => {
      const text = createText();

      renderText(text, 'abc', true);

      expect(mockUpdateDimensionValues).not.toHaveBeenCalled();
    });

    test('should not update dimension values for text on a path', () => {
      const g = document.createElementNS('http://www.w3.org/2000/svg', 'g');
      const text = document.createElementNS('http://www.w3.org/2000/svg', 'text');
      const textPath = document.createElementNS('http://www.w3.org/2000/svg', 'textPath');

      g.setAttribute('data-textpath-g', '1');
      text.setAttribute('data-textpath', '1');
      text.appendChild(textPath);
      g.appendChild(text);
      document.body.appendChild(g);

      renderText(g, 'abc', true);
      renderText(text, 'abc', true);

      expect(textPath.textContent).toBe('abc');
      expect(mockUpdateDimensionValues).not.toHaveBeenCalled();
    });

    test('keeps combined dimensions when reflowing a text box inside a temporary selection', () => {
      const text = createText();
      const group = document.createElementNS('http://www.w3.org/2000/svg', 'g');

      group.setAttribute('data-tempgroup', 'true');
      document.body.appendChild(group);
      group.appendChild(text);
      text.setAttribute('data-fit-text', '1');
      text.setAttribute('data-fit-text-size', '1000');

      const proto = SVGElement.prototype as unknown as { getComputedTextLength?: () => number };

      proto.getComputedTextLength = () => 30;

      try {
        renderText(text, 'combined');
      } finally {
        delete proto.getComputedTextLength;
      }

      expect(mockUpdateDimensionValues).not.toHaveBeenCalled();
    });

    test('should keep updating dimension values for fit text with or without grips', () => {
      const text = createText();

      text.setAttribute('data-fit-text', 'true');
      text.setAttribute('data-fit-text-size', '1000');

      const proto = SVGElement.prototype as unknown as { getComputedTextLength?: () => number };

      proto.getComputedTextLength = () => 30;

      try {
        renderText(text, 'abc');
        renderText(text, 'abc', true);
      } finally {
        delete proto.getComputedTextLength;
      }

      expect(mockUpdateDimensionValues).toHaveBeenCalledTimes(2);
    });
  });
});

describe('text box wrapping', () => {
  const proto = SVGElement.prototype as unknown as { getComputedTextLength?: () => number };
  let text: SVGTextElement;

  beforeEach(() => {
    text = createText();
    text.setAttribute('data-fit-text', '1');
    text.setAttribute('data-fit-text-size', '5');
    proto.getComputedTextLength = function (this: SVGElement) {
      return (this.textContent?.length ?? 0) * 10;
    };
  });

  afterEach(() => {
    delete proto.getComputedTextLength;
    text.remove();
  });

  it.each(['true', 'false'])('does not split graphemes in vertical=%s mode', (vertical) => {
    text.setAttribute('data-verti', vertical);
    renderText(text, 'A😀e\u0301');
    expect(Array.from(text.children, (span) => span.textContent)).toEqual(['A', '😀', 'e\u0301']);
  });

  it('counts a last oversized character only once before the next manual line', () => {
    renderText(text, 'W\u0085I');
    expect(getPositions(text).map(({ y }) => y)).toEqual(['20.00', '30.00']);
  });

  it('keeps blank lines when reflowing without a new value', () => {
    renderText(text, '\u0085AB');
    text.setAttribute('data-fit-text-size', '100');
    renderText(text);
    expect(Array.from(text.children, (span) => span.textContent)).toEqual(['', 'AB']);
  });
});

it('applies letter spacing only along the writing direction when toggling vertical text', () => {
  const text = createText();

  text.setAttribute('data-verti', 'true');
  text.setAttribute('letter-spacing', '0.5em');
  renderText(text, 'ABC');
  expect(text.firstElementChild?.getAttribute('letter-spacing')).toBe('0');
  expect(text.firstElementChild?.getAttribute('y')).toBe('20.00 35.00 50.00');
  text.setAttribute('data-verti', 'false');
  renderText(text);
  expect(text.firstElementChild?.hasAttribute('letter-spacing')).toBe(false);
  expect(text.getAttribute('letter-spacing')).toBe('0.5em');
  text.remove();
});

it('keeps combining marks on the same vertical baseline without inserting an extra cell', () => {
  const text = createText();

  text.setAttribute('data-verti', 'true');
  renderText(text, 'Ae\u0301B');
  expect(text.firstElementChild?.getAttribute('y')).toBe('20.00 30.00 30.00 40.00');
  renderText(text, 'A😀B');
  expect(text.firstElementChild?.getAttribute('y')).toBe('20.00 30.00 40.00');
  text.remove();
});

test('preserves relative indents through ordinary reflow and movement', () => {
  const text = createText();

  text.innerHTML = '<tspan x="10">Base</tspan><tspan x="35">Lower</tspan>';
  text.setAttribute('letter-spacing', '0.18em');
  renderText(text);
  expect(getPositions(text)[1].x).toBe('35');
  text.removeAttribute('letter-spacing');
  renderText(text);
  expect(getPositions(text)[1].x).toBe('35');
  text.setAttribute('x', '100');
  renderText(text);
  expect(getPositions(text)[1].x).toBe('125');
});

test('editing direct text replaces the old node without duplicating the label', () => {
  const text = createText();

  text.innerHTML = '<title>label</title>Before';
  renderText(text, 'After');
  expect(text.querySelector('title')).toHaveTextContent('label');
  expect(text.querySelector('tspan')).toHaveTextContent('After');
  expect(text.textContent).toBe('labelAfter');
});
