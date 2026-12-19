import React from 'react';

import { fireEvent, render, waitFor } from '@testing-library/react';

import { useScreenStore } from '@core/app/stores/screenStore';
import i18n from '@core/helpers/i18n';

const mockGetLineSpacing = jest.fn();
const mockSetLineSpacing = jest.fn();

jest.mock('@core/app/svgedit/text/curve/model', () => ({
  matrixToCanvas: () => ({ a: 1, b: 0, c: 0, d: 1 }),
}));

jest.mock('@core/app/svgedit/text/textedit', () => ({
  getLineSpacing: (...args: any[]) => mockGetLineSpacing(...args),
  setLineSpacing: (...args: any[]) => mockSetLineSpacing(...args),
}));

jest.mock('@core/app/icons/option-panel/OptionPanelIcons', () => ({
  LineSpacing: () => <span data-testid="line-spacing-icon" />,
}));

jest.mock('@core/app/components/beambox/RightPanel/ObjectPanelItem', () => ({
  Number: ({ hasMultiValue, id, label, suffix, updateValue, value, valueText }: any) => (
    <div data-testid="mobile-number">
      mock-number id:{id} label:{label} value:{value} multi:{String(hasMultiValue)} suffix:{suffix} spoken:
      {valueText?.(String(value))}
      <input data-testid="mobile-input" onChange={(e) => updateValue(+e.target.value)} />
    </div>
  ),
}));

jest.mock(
  '../../OptionsInput',
  () =>
    ({
      'aria-label': ariaLabel,
      'aria-valuetext': ariaValueText,
      displayMultiValue,
      id,
      onChange,
      unit,
      value,
    }: any) => (
      <div data-testid="desktop-input-wrapper">
        mock-options-input id:{id} value:{value} multi:{String(displayMultiValue)} unit:{unit}
        <input
          aria-label={ariaLabel}
          aria-valuetext={ariaValueText}
          data-testid="desktop-input"
          onChange={(e) => onChange(+e.target.value)}
        />
      </div>
    ),
);

import LineSpacingBlock from './LineSpacingBlock';

describe('LineSpacingBlock', () => {
  const mockTextElement = document.createElementNS('http://www.w3.org/2000/svg', 'text') as unknown as SVGTextElement;

  beforeEach(() => {
    jest.clearAllMocks();
    useScreenStore.setState({ isMobile: false });
    mockGetLineSpacing.mockReturnValue(1);
  });

  const multiline = () => {
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');

    svg.innerHTML = '<text font-size="5"><tspan>one</tspan><tspan>two</tspan></text>';
    document.body.append(svg);

    return svg.querySelector('text')!;
  };

  test('does not offer a physical distance for a non-pixel or overridden font size', () => {
    const text = multiline();

    try {
      for (const [size, style] of [
        ['12pt', ''],
        ['12', 'transform: scaleY(1.5)'],
        ['12', 'font-size: 20px'],
      ]) {
        text.setAttribute('font-size', size);
        text.setAttribute('style', style);

        const { container, unmount } = render(<LineSpacingBlock textElements={[text]} />);

        expect(container.querySelector('#line-spacing-convert')).toBeNull();
        unmount();
      }
    } finally {
      text.ownerSVGElement?.remove();
    }
  });

  test('excludes a CSS scale even when the SVG transform matrix is identity', () => {
    const text = multiline();

    // jsdom does not parse individual CSS transform properties yet.
    Object.defineProperty(text.style, 'scale', { value: '1 1.5' });

    const { container } = render(<LineSpacingBlock textElements={[text]} />);

    expect(container.querySelector('#line-spacing-convert')).toBeNull();
    text.ownerSVGElement?.remove();
  });

  test('only offers the converter while authored baselines match the stored spacing', async () => {
    const text = multiline();
    const [first, second] = Array.from(text.children);

    first.setAttribute('y', '20');
    second.setAttribute('y', '30');

    const { container } = render(<LineSpacingBlock textElements={[text]} />);

    try {
      expect(container.querySelector('#line-spacing-convert')).toBeNull();
      second.setAttribute('y', '25');
      await waitFor(() => expect(container.querySelector('#line-spacing-convert')).toBeInTheDocument());
      second.setAttribute('dy', '1em');
      await waitFor(() => expect(container.querySelector('#line-spacing-convert')).toBeNull());
    } finally {
      text.ownerSVGElement?.remove();
    }
  });

  test('opening the converter and accepting the initial distance does not alter small text', async () => {
    const text = multiline();

    mockGetLineSpacing.mockReturnValue(1.23);

    const { getByRole } = render(<LineSpacingBlock textElements={[text]} />);

    try {
      fireEvent.click(
        getByRole('button', { name: i18n.lang.beambox.right_panel.object_panel.option_panel.line_spacing_convert }),
      );

      const input = document.getElementById('pitch-mm')!;

      expect(input).toHaveValue('0.615');
      fireEvent.keyDown(input, { key: 'Enter', keyCode: 13 });
      expect(mockSetLineSpacing).not.toHaveBeenCalled();
    } finally {
      text.ownerSVGElement?.remove();
    }
  });

  test('withdraws the converter as soon as ordinary text becomes variable', async () => {
    const text = multiline();
    const { container } = render(<LineSpacingBlock textElements={[text]} />);

    try {
      expect(container.querySelector('#line-spacing-convert')).toBeInTheDocument();
      text.setAttribute('data-vt-type', '2');
      await waitFor(() => expect(container.querySelector('#line-spacing-convert')).toBeNull());
      text.removeAttribute('data-vt-type');
      await waitFor(() => expect(container.querySelector('#line-spacing-convert')).toBeInTheDocument());
    } finally {
      text.ownerSVGElement?.remove();
    }
  });

  test('should render desktop OptionsInput with line spacing value', () => {
    const { getByTestId } = render(<LineSpacingBlock textElements={[mockTextElement]} />);
    const wrapper = getByTestId('desktop-input-wrapper');

    expect(wrapper.textContent).toContain('value:1');
    expect(wrapper.textContent).toContain('multi:false');
  });

  test('should name the desktop input after its field', () => {
    const { getByLabelText } = render(<LineSpacingBlock textElements={[mockTextElement]} />);

    expect(getByLabelText(i18n.lang.beambox.right_panel.object_panel.option_panel.line_spacing)).toBe(
      document.querySelector('[data-testid="desktop-input"]'),
    );
  });

  test('should render mobile ObjectPanelItem.Number when isMobile', () => {
    useScreenStore.setState({ isMobile: true });
    mockGetLineSpacing.mockReturnValue(1.5);

    const { getByTestId } = render(<LineSpacingBlock textElements={[mockTextElement]} />);
    const wrapper = getByTestId('mobile-number');

    expect(wrapper.textContent).toContain('value:1.5');
    expect(wrapper.textContent).toContain('multi:false');
  });

  test('should detect multi-value when elements have different line spacing', () => {
    const textElem1 = document.createElementNS('http://www.w3.org/2000/svg', 'text') as unknown as SVGTextElement;
    const textElem2 = document.createElementNS('http://www.w3.org/2000/svg', 'text') as unknown as SVGTextElement;

    mockGetLineSpacing.mockImplementation((el) => (el === textElem1 ? 1.0 : 1.5));

    const { getByTestId } = render(<LineSpacingBlock textElements={[textElem1, textElem2]} />);

    expect(getByTestId('desktop-input-wrapper').textContent).toContain('multi:true');
  });

  test('should call setLineSpacing and onSizeChange on change', () => {
    const mockOnSizeChange = jest.fn();

    const { getByTestId } = render(
      <LineSpacingBlock onSizeChange={mockOnSizeChange} textElements={[mockTextElement]} />,
    );

    fireEvent.change(getByTestId('desktop-input'), { target: { value: '1.5' } });

    expect(mockSetLineSpacing).toHaveBeenCalledWith(1.5, [mockTextElement]);
    expect(mockOnSizeChange).toHaveBeenCalled();
  });

  test('should call setLineSpacing on mobile input change', () => {
    useScreenStore.setState({ isMobile: true });

    const mockOnSizeChange = jest.fn();

    const { getByTestId } = render(
      <LineSpacingBlock onSizeChange={mockOnSizeChange} textElements={[mockTextElement]} />,
    );

    fireEvent.change(getByTestId('mobile-input'), { target: { value: '2' } });

    expect(mockSetLineSpacing).toHaveBeenCalledWith(2, [mockTextElement]);
    expect(mockOnSizeChange).toHaveBeenCalled();
  });

  test('should work without onSizeChange callback', () => {
    const { getByTestId } = render(<LineSpacingBlock textElements={[mockTextElement]} />);

    fireEvent.change(getByTestId('desktop-input'), { target: { value: '1.5' } });

    expect(mockSetLineSpacing).toHaveBeenCalledWith(1.5, [mockTextElement]);
  });

  test('should update state when data-line-spacing attribute mutates', async () => {
    const textEl = document.createElementNS('http://www.w3.org/2000/svg', 'text') as unknown as SVGTextElement;

    mockGetLineSpacing.mockReturnValue(1);

    const { getByTestId } = render(<LineSpacingBlock textElements={[textEl]} />);

    expect(getByTestId('desktop-input-wrapper').textContent).toContain('value:1');

    mockGetLineSpacing.mockReturnValue(2);
    textEl.setAttribute('data-line-spacing', '2');

    await waitFor(() => {
      expect(getByTestId('desktop-input-wrapper').textContent).toContain('value:2');
    });
  });

  test('should disconnect observer on unmount', () => {
    const disconnectSpy = jest.spyOn(MutationObserver.prototype, 'disconnect');

    const { unmount } = render(<LineSpacingBlock textElements={[mockTextElement]} />);

    unmount();

    expect(disconnectSpy).toHaveBeenCalled();
    disconnectSpy.mockRestore();
  });
  describe('unit', () => {
    test('should show the unit and speak it on desktop', () => {
      mockGetLineSpacing.mockReturnValue(0.85);

      const { getByTestId } = render(<LineSpacingBlock textElements={[mockTextElement]} />);

      expect(getByTestId('desktop-input-wrapper').textContent).toContain('unit:×');
      expect(getByTestId('desktop-input')).toHaveAttribute('aria-valuetext', '0.85 times');
    });

    test('should keep the unit for mixed values without a spoken value', () => {
      const textElem1 = document.createElementNS('http://www.w3.org/2000/svg', 'text') as unknown as SVGTextElement;
      const textElem2 = document.createElementNS('http://www.w3.org/2000/svg', 'text') as unknown as SVGTextElement;

      mockGetLineSpacing.mockImplementation((el) => (el === textElem1 ? 1.0 : 1.5));

      const { getByTestId } = render(<LineSpacingBlock textElements={[textElem1, textElem2]} />);

      expect(getByTestId('desktop-input-wrapper').textContent).toContain('multi:true');
      expect(getByTestId('desktop-input-wrapper').textContent).toContain('unit:×');
      expect(getByTestId('desktop-input')).not.toHaveAttribute('aria-valuetext');
    });

    test('should show the unit and speak it on mobile', () => {
      useScreenStore.setState({ isMobile: true });
      mockGetLineSpacing.mockReturnValue(0.85);

      const { getByTestId } = render(<LineSpacingBlock textElements={[mockTextElement]} />);

      expect(getByTestId('mobile-number').textContent).toContain('suffix:×');
      expect(getByTestId('mobile-number').textContent).toContain('spoken:0.85 times');
    });
  });
});
