import React from 'react';

import { fireEvent, render, waitFor } from '@testing-library/react';

import { useScreenStore } from '@core/app/stores/screenStore';
import i18n from '@core/helpers/i18n';

const mockGetLetterSpacing = jest.fn();
const mockSetLetterSpacing = jest.fn();

jest.mock('@core/app/svgedit/text/textedit', () => ({
  getLetterSpacing: (...args: any[]) => mockGetLetterSpacing(...args),
  setLetterSpacing: (...args: any[]) => mockSetLetterSpacing(...args),
}));

jest.mock('@core/app/icons/option-panel/OptionPanelIcons', () => ({
  LetterSpacing: () => <span data-testid="letter-spacing-icon" />,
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
      outOfRange,
      unit,
      value,
    }: any) => (
      <div data-testid="desktop-input-wrapper">
        mock-options-input id:{id} value:{value} multi:{String(displayMultiValue)} unit:{unit}
        <input
          aria-label={ariaLabel}
          aria-valuetext={ariaValueText}
          data-range={outOfRange}
          data-testid="desktop-input"
          onChange={(e) => onChange(+e.target.value)}
        />
      </div>
    ),
);

import LetterSpacingBlock from './LetterSpacingBlock';

describe('LetterSpacingBlock', () => {
  const mockTextElement = document.createElementNS('http://www.w3.org/2000/svg', 'text') as unknown as SVGTextElement;

  beforeEach(() => {
    jest.clearAllMocks();
    useScreenStore.setState({ isMobile: false });
    mockGetLetterSpacing.mockReturnValue(0);
  });

  test('should render desktop OptionsInput with letter spacing value', () => {
    mockGetLetterSpacing.mockReturnValue(0.1);

    const { getByTestId } = render(<LetterSpacingBlock textElements={[mockTextElement]} />);
    const wrapper = getByTestId('desktop-input-wrapper');

    expect(wrapper.textContent).toContain('value:0.1');
    expect(wrapper.textContent).toContain('multi:false');
  });

  test('opts into edit-only commits so tabbing through the default spacing cannot create an undo entry', () => {
    const { getByTestId } = render(<LetterSpacingBlock textElements={[mockTextElement]} />);

    expect(getByTestId('desktop-input').getAttribute('data-range')).toBe('clamp');
  });

  test('should name the desktop input after its field', () => {
    const { getByLabelText } = render(<LetterSpacingBlock textElements={[mockTextElement]} />);

    expect(getByLabelText(i18n.lang.beambox.right_panel.object_panel.option_panel.letter_spacing)).toBe(
      document.querySelector('[data-testid="desktop-input"]'),
    );
  });

  test('should render mobile ObjectPanelItem.Number when isMobile', () => {
    useScreenStore.setState({ isMobile: true });
    mockGetLetterSpacing.mockReturnValue(0.2);

    const { getByTestId } = render(<LetterSpacingBlock textElements={[mockTextElement]} />);
    const wrapper = getByTestId('mobile-number');

    expect(wrapper.textContent).toContain('value:0.2');
    expect(wrapper.textContent).toContain('multi:false');
  });

  test('should detect multi-value when elements have different letter spacing', () => {
    const textElem1 = document.createElementNS('http://www.w3.org/2000/svg', 'text') as unknown as SVGTextElement;
    const textElem2 = document.createElementNS('http://www.w3.org/2000/svg', 'text') as unknown as SVGTextElement;

    mockGetLetterSpacing.mockImplementation((el) => (el === textElem1 ? 0.1 : 0.3));

    const { getByTestId } = render(<LetterSpacingBlock textElements={[textElem1, textElem2]} />);

    expect(getByTestId('desktop-input-wrapper').textContent).toContain('multi:true');
  });

  test('should call setLetterSpacing and onSizeChange on change', () => {
    const mockOnSizeChange = jest.fn();

    const { getByTestId } = render(
      <LetterSpacingBlock onSizeChange={mockOnSizeChange} textElements={[mockTextElement]} />,
    );

    fireEvent.change(getByTestId('desktop-input'), { target: { value: '0.5' } });

    expect(mockSetLetterSpacing).toHaveBeenCalledWith(0.5, [mockTextElement]);
    expect(mockOnSizeChange).toHaveBeenCalled();
  });

  test('should call setLetterSpacing on mobile input change', () => {
    useScreenStore.setState({ isMobile: true });

    const mockOnSizeChange = jest.fn();

    const { getByTestId } = render(
      <LetterSpacingBlock onSizeChange={mockOnSizeChange} textElements={[mockTextElement]} />,
    );

    fireEvent.change(getByTestId('mobile-input'), { target: { value: '0.3' } });

    expect(mockSetLetterSpacing).toHaveBeenCalledWith(0.3, [mockTextElement]);
    expect(mockOnSizeChange).toHaveBeenCalled();
  });

  test('should work without onSizeChange callback', () => {
    const { getByTestId } = render(<LetterSpacingBlock textElements={[mockTextElement]} />);

    fireEvent.change(getByTestId('desktop-input'), { target: { value: '0.5' } });

    expect(mockSetLetterSpacing).toHaveBeenCalledWith(0.5, [mockTextElement]);
  });

  test('should update state when letter-spacing attribute mutates', async () => {
    const textEl = document.createElementNS('http://www.w3.org/2000/svg', 'text') as unknown as SVGTextElement;

    mockGetLetterSpacing.mockReturnValue(0);

    const { getByTestId } = render(<LetterSpacingBlock textElements={[textEl]} />);

    expect(getByTestId('desktop-input-wrapper').textContent).toContain('value:0');

    mockGetLetterSpacing.mockReturnValue(0.5);
    textEl.setAttribute('letter-spacing', '0.5em');

    await waitFor(() => {
      expect(getByTestId('desktop-input-wrapper').textContent).toContain('value:0.5');
    });
  });

  test('should disconnect observer on unmount', () => {
    const disconnectSpy = jest.spyOn(MutationObserver.prototype, 'disconnect');

    const { unmount } = render(<LetterSpacingBlock textElements={[mockTextElement]} />);

    unmount();

    expect(disconnectSpy).toHaveBeenCalled();
    disconnectSpy.mockRestore();
  });
  describe('unit', () => {
    test('should show the unit and speak it on desktop', () => {
      mockGetLetterSpacing.mockReturnValue(-0.05);

      const { getByTestId } = render(<LetterSpacingBlock textElements={[mockTextElement]} />);

      expect(getByTestId('desktop-input-wrapper').textContent).toContain('unit:em');
      expect(getByTestId('desktop-input')).toHaveAttribute('aria-valuetext', '-0.05 em');
    });

    test('should keep the unit for mixed values without a spoken value', () => {
      const textElem1 = document.createElementNS('http://www.w3.org/2000/svg', 'text') as unknown as SVGTextElement;
      const textElem2 = document.createElementNS('http://www.w3.org/2000/svg', 'text') as unknown as SVGTextElement;

      mockGetLetterSpacing.mockImplementation((el) => (el === textElem1 ? 0 : 0.1));

      const { getByTestId } = render(<LetterSpacingBlock textElements={[textElem1, textElem2]} />);

      expect(getByTestId('desktop-input-wrapper').textContent).toContain('multi:true');
      expect(getByTestId('desktop-input-wrapper').textContent).toContain('unit:em');
      expect(getByTestId('desktop-input')).not.toHaveAttribute('aria-valuetext');
    });

    test('should show the unit and speak it on mobile', () => {
      useScreenStore.setState({ isMobile: true });
      mockGetLetterSpacing.mockReturnValue(-0.05);

      const { getByTestId } = render(<LetterSpacingBlock textElements={[mockTextElement]} />);

      expect(getByTestId('mobile-number').textContent).toContain('suffix:em');
      expect(getByTestId('mobile-number').textContent).toContain('spoken:-0.05 em');
    });
  });
});
