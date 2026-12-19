import React from 'react';

import { fireEvent, render, waitFor } from '@testing-library/react';

import MessageCaller from '@core/app/actions/message-caller';
import { useScreenStore } from '@core/app/stores/screenStore';
import { useStorageStore } from '@core/app/stores/storageStore';
import i18n from '@core/helpers/i18n';
import { queryRequired } from '@mocks/queryRequired';

const mockGetFontSize = jest.fn();
const mockSetFontSize = jest.fn();

jest.mock('@core/app/svgedit/text/textedit', () => ({
  getFontSize: (...args: any[]) => mockGetFontSize(...args),
  setFontSize: (...args: any[]) => mockSetFontSize(...args),
}));

jest.mock('@core/app/components/beambox/RightPanel/ObjectPanelItem', () => ({
  Number: ({ decimal, hasMultiValue, hint, id, label, min, step, suffix, unit, updateValue, value }: any) => (
    <div data-testid="mobile-number">
      mock-number id:{id} label:{label} value:{value} multi:{String(hasMultiValue)} unit:{unit} suffix:{suffix} step:
      {step} decimal:{decimal} min:{min} hint:{hint}
      <input data-testid="mobile-input" onChange={(e) => updateValue(+e.target.value)} />
    </div>
  ),
}));

// Use the real input so formatting, parsing, focus and blur behave as in the app
jest.unmock('@core/app/widgets/UnitInput');

jest.mock('../../OptionsInput', () => {
  const { default: ActualOptionsInput } = jest.requireActual('../../OptionsInput');

  return (props: any) => (
    <div data-testid="desktop-input-wrapper">
      <span>
        mock-options-input id:{props.id} value:{props.value} multi:{String(props.displayMultiValue)}
      </span>
      <ActualOptionsInput {...props} />
    </div>
  );
});

import FontSizeBlock from './FontSizeBlock';

// The storage store mock is not reactive: set the unit before rendering
const setIsInch = (isInch: boolean) => (useStorageStore as any).getState().update({ isInch });

const tOptionPanel = i18n.lang.beambox.right_panel.object_panel.option_panel;

const getInput = (container: HTMLElement) => queryRequired<HTMLInputElement>(container, 'input#font_size');

const typeAndBlur = (input: HTMLInputElement, value: string) => {
  fireEvent.focus(input);
  fireEvent.change(input, { target: { value } });
  fireEvent.blur(input);
};

describe('FontSizeBlock', () => {
  const mockTextElement = document.createElementNS('http://www.w3.org/2000/svg', 'text') as unknown as SVGTextElement;

  beforeEach(() => {
    jest.clearAllMocks();
    useScreenStore.setState({ isMobile: false });
    setIsInch(false);
    mockGetFontSize.mockReturnValue(200);
  });

  test('checks just the ends of a text path after committing a font size', () => {
    const warn = jest.spyOn(MessageCaller, 'openMessage').mockResolvedValue(undefined);
    const text = document.createElementNS('http://www.w3.org/2000/svg', 'text');

    text.setAttribute('data-textpath', '1');
    text.getNumberOfChars = () => 200;
    text.getExtentOfChar = jest.fn((i: number) => ({ height: 0, width: i === 199 ? 0 : 20 }) as DOMRect);

    const { container } = render(<FontSizeBlock textElements={[text]} />);

    expect(text.getExtentOfChar).not.toHaveBeenCalled();
    typeAndBlur(getInput(container), '32');
    expect(text.getExtentOfChar).toHaveBeenCalledTimes(2);
    expect(warn).toHaveBeenCalledWith(
      expect.objectContaining({ content: i18n.lang.beambox.right_panel.object_panel.text_curve.short }),
    );
    warn.mockRestore();
  });

  test('should show the stored size in mm with its unit', () => {
    const { container, getByTestId } = render(<FontSizeBlock textElements={[mockTextElement]} />);

    expect(getByTestId('desktop-input-wrapper').textContent).toContain('value:20');
    expect(getByTestId('desktop-input-wrapper').textContent).toContain('multi:false');
    expect(getInput(container).value).toBe('20');
    expect(container.querySelector('.unit')).toHaveTextContent('mm');
  });

  test('should show the stored size in inches when the unit preference is inch', () => {
    setIsInch(true);

    const { container } = render(<FontSizeBlock textElements={[mockTextElement]} />);

    expect(getInput(container).value).toBe('0.787');
    expect(container.querySelector('.unit')).toHaveTextContent('in');
  });

  test('should name the input and describe it with the hint', () => {
    const { container, getByLabelText } = render(<FontSizeBlock textElements={[mockTextElement]} />);
    const input = getByLabelText(tOptionPanel.font_size);

    expect(input).toBe(getInput(container));

    expect(input).toHaveAttribute('aria-describedby');
    expect(input).toHaveAccessibleDescription(tOptionPanel.font_size_hint);
  });

  test('should write back an inch entry in canvas units', () => {
    setIsInch(true);

    const mockOnSizeChange = jest.fn();
    const { container } = render(<FontSizeBlock onSizeChange={mockOnSizeChange} textElements={[mockTextElement]} />);

    typeAndBlur(getInput(container), '0.5');

    expect(mockSetFontSize).toHaveBeenCalledTimes(1);
    expect(mockSetFontSize).toHaveBeenCalledWith(127, [mockTextElement]);
    expect(mockOnSizeChange).toHaveBeenCalled();
  });

  test('should write back a mm entry to every selected text', () => {
    const textElem1 = document.createElementNS('http://www.w3.org/2000/svg', 'text') as unknown as SVGTextElement;
    const textElem2 = document.createElementNS('http://www.w3.org/2000/svg', 'text') as unknown as SVGTextElement;
    const { container } = render(<FontSizeBlock textElements={[textElem1, textElem2]} />);

    typeAndBlur(getInput(container), '5');

    expect(mockSetFontSize).toHaveBeenCalledTimes(1);
    expect(mockSetFontSize).toHaveBeenCalledWith(50, [textElem1, textElem2]);
  });

  test('should clamp an entry below the minimum to one canvas unit', () => {
    const { container } = render(<FontSizeBlock textElements={[mockTextElement]} />);

    typeAndBlur(getInput(container), '0.01');

    expect(mockSetFontSize).toHaveBeenCalledWith(1, [mockTextElement]);
  });

  test('should not rewrite the stored size on focus and blur without an edit', () => {
    mockGetFontSize.mockReturnValue(203.7);

    const { container } = render(<FontSizeBlock textElements={[mockTextElement]} />);
    const input = getInput(container);

    expect(input.value).toBe('20.4');
    fireEvent.focus(input);
    fireEvent.blur(input);
    typeAndBlur(input, '20.4');

    expect(mockSetFontSize).not.toHaveBeenCalled();
  });

  test('should keep the stored size and restore the field after an empty or invalid entry', () => {
    const { container } = render(<FontSizeBlock textElements={[mockTextElement]} />);

    typeAndBlur(getInput(container), '');
    expect(getInput(container).value).toBe('20');
    typeAndBlur(getInput(container), 'abc');
    expect(getInput(container).value).toBe('20');
    expect(mockSetFontSize).not.toHaveBeenCalled();
  });

  test('should not rewrite the stored size when the unit preference changes', () => {
    const { container, rerender } = render(<FontSizeBlock textElements={[mockTextElement]} />);

    setIsInch(true);
    rerender(<FontSizeBlock textElements={[mockTextElement]} />);
    expect(getInput(container).value).toBe('0.787');
    fireEvent.focus(getInput(container));
    fireEvent.blur(getInput(container));
    setIsInch(false);
    rerender(<FontSizeBlock textElements={[mockTextElement]} />);
    fireEvent.focus(getInput(container));
    fireEvent.blur(getInput(container));

    expect(getInput(container).value).toBe('20');
    expect(mockSetFontSize).not.toHaveBeenCalled();
  });

  test('should show a dash with the unit for mixed sizes', () => {
    const textElem1 = document.createElementNS('http://www.w3.org/2000/svg', 'text') as unknown as SVGTextElement;
    const textElem2 = document.createElementNS('http://www.w3.org/2000/svg', 'text') as unknown as SVGTextElement;

    mockGetFontSize.mockImplementation((el) => (el === textElem1 ? 200 : 300));

    const { container, getByTestId } = render(<FontSizeBlock textElements={[textElem1, textElem2]} />);

    expect(getByTestId('desktop-input-wrapper').textContent).toContain('multi:true');
    expect(getInput(container).value).toBe('-');
    expect(container.querySelector('.unit')).toHaveTextContent('mm');

    fireEvent.focus(getInput(container));
    fireEvent.blur(getInput(container));
    expect(mockSetFontSize).not.toHaveBeenCalled();
  });

  test('should pass mm, unit, step and hint to the mobile number item', () => {
    useScreenStore.setState({ isMobile: true });

    const { getByTestId } = render(<FontSizeBlock textElements={[mockTextElement]} />);
    const wrapper = getByTestId('mobile-number');

    expect(wrapper.textContent).toContain('value:20 ');
    expect(wrapper.textContent).toContain('unit:mm');
    expect(wrapper.textContent).toContain('suffix:mm');
    expect(wrapper.textContent).toContain('step:0.1');
    expect(wrapper.textContent).toContain('decimal:1');
    expect(wrapper.textContent).toContain('min:0.1');
    expect(wrapper.textContent).toContain(`hint:${tOptionPanel.font_size_hint}`);
    expect(wrapper.textContent).toContain(`label:${tOptionPanel.font_size}`);
  });

  test('should show inch unit and step on mobile while still passing mm', () => {
    useScreenStore.setState({ isMobile: true });
    setIsInch(true);

    const { getByTestId } = render(<FontSizeBlock textElements={[mockTextElement]} />);
    const wrapper = getByTestId('mobile-number');

    // ObjectPanelItem.Number converts mm to inch itself, so the value stays in mm
    expect(wrapper.textContent).toContain('value:20 ');
    expect(wrapper.textContent).toContain('unit:mm');
    expect(wrapper.textContent).toContain('suffix:in');
    expect(wrapper.textContent).toContain('step:0.01');
    expect(wrapper.textContent).toContain('decimal:3');
  });

  test('should call setFontSize in canvas units on mobile input change', () => {
    useScreenStore.setState({ isMobile: true });

    const mockOnSizeChange = jest.fn();
    const { getByTestId } = render(<FontSizeBlock onSizeChange={mockOnSizeChange} textElements={[mockTextElement]} />);

    fireEvent.change(getByTestId('mobile-input'), { target: { value: '36' } });

    expect(mockSetFontSize).toHaveBeenCalledWith(360, [mockTextElement]);
    expect(mockOnSizeChange).toHaveBeenCalled();
  });

  test('should update state when font-size attribute mutates', async () => {
    const textEl = document.createElementNS('http://www.w3.org/2000/svg', 'text') as unknown as SVGTextElement;

    mockGetFontSize.mockReturnValue(200);

    const { getByTestId } = render(<FontSizeBlock textElements={[textEl]} />);

    expect(getByTestId('desktop-input-wrapper').textContent).toContain('value:20 ');

    // Simulate external mutation (e.g. fitText resize)
    mockGetFontSize.mockReturnValue(420);
    textEl.setAttribute('font-size', '420');

    await waitFor(() => {
      expect(getByTestId('desktop-input-wrapper').textContent).toContain('value:42 ');
    });
  });

  test('should disconnect observer on unmount', () => {
    const disconnectSpy = jest.spyOn(MutationObserver.prototype, 'disconnect');

    const { unmount } = render(<FontSizeBlock textElements={[mockTextElement]} />);

    unmount();

    expect(disconnectSpy).toHaveBeenCalled();
    disconnectSpy.mockRestore();
  });
});
