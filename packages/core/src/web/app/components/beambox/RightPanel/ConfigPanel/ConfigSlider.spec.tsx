// for mock components props
import React from 'react';

import { fireEvent, render } from '@testing-library/react';

import ConfigSlider from './ConfigSlider';

const MOCK_CHANGE_VALUE = 88;
const MOCK_AFTER_CHANGE_VALUE = 87;

jest.mock('antd', () => ({
  ConfigProvider: ({ children, theme }: any) => (
    <div>
      Mock Antd ConfigProvider<p>theme: {JSON.stringify(theme)}</p>
      {children}
    </div>
  ),
  Slider: ({ max, min, onChange, onChangeComplete, step, tabIndex, tooltip, value }: any) => (
    <div data-tabindex={tabIndex} data-tooltip-open={String(tooltip?.open)}>
      Mock Antd Slider
      <p>min: {min}</p>
      <p>max: {max}</p>
      <p>step: {step}</p>
      <p>value: {value}</p>
      <button onClick={() => onChangeComplete(Math.min(MOCK_AFTER_CHANGE_VALUE, max))} type="button">
        onChangeComplete
      </button>
      <button onClick={() => onChange(Math.min(MOCK_CHANGE_VALUE, max))} type="button">
        onChange
      </button>
    </div>
  ),
}));

const mockPropOnChange = jest.fn();

describe('test ConfigSlider', () => {
  beforeEach(() => {
    jest.resetAllMocks();
  });

  it('should work', () => {
    const { container, getByText, rerender } = render(
      <ConfigSlider id="mock-id" max={100} min={0} onChange={mockPropOnChange} step={1} value={10} />,
    );

    expect(container).toMatchSnapshot();
    rerender(
      <ConfigSlider
        id="mock-id"
        max={100}
        min={0}
        onChange={mockPropOnChange}
        step={1}
        value={7}
        warningPercent={50}
      />,
    );
    expect(container).toMatchSnapshot();
    expect(getByText('value: 7')).toBeInTheDocument();
    fireEvent.click(getByText('onChange'));
    expect(container).toMatchSnapshot();
    expect(getByText(`value: ${MOCK_CHANGE_VALUE}`)).toBeInTheDocument();
    expect(mockPropOnChange).not.toHaveBeenCalled();
    fireEvent.click(getByText('onChangeComplete'));
    expect(mockPropOnChange).toHaveBeenCalledTimes(1);
    expect(mockPropOnChange).toHaveBeenLastCalledWith(MOCK_AFTER_CHANGE_VALUE);
  });

  test.each(['Delete', 'Backspace'])('ignores %s before the single handle tries to remove itself', (key) => {
    const { getByText } = render(<ConfigSlider max={100} min={0} onChange={mockPropOnChange} value={10} />);

    expect(fireEvent.keyDown(getByText('onChange'), { key })).toBe(false);
    expect(mockPropOnChange).not.toHaveBeenCalled();
  });

  test('commits the last keyboard preview even when keyup reports the previous value', () => {
    const { getByText } = render(
      <ConfigSlider max={100} min={0} onChange={mockPropOnChange} value={MOCK_AFTER_CHANGE_VALUE} />,
    );

    fireEvent.keyDown(getByText('onChange'), { key: 'ArrowRight' });
    fireEvent.click(getByText('onChange'));
    fireEvent.click(getByText('onChangeComplete'));
    expect(mockPropOnChange).toHaveBeenCalledTimes(1);
    expect(mockPropOnChange).toHaveBeenCalledWith(MOCK_CHANGE_VALUE);
  });

  it('should render correctly when isGradient is true', () => {
    const { container } = render(
      <ConfigSlider id="mock-id" isGradient max={100} min={0} onChange={mockPropOnChange} step={1} value={10} />,
    );

    expect(container).toMatchSnapshot();
  });
  test('reports the dragged value as a preview and commits once on release', () => {
    const mockOnPreview = jest.fn();
    const { getByText } = render(
      <ConfigSlider
        id="mock-id"
        max={100}
        min={0}
        onChange={mockPropOnChange}
        onPreview={mockOnPreview}
        step={1}
        value={10}
      />,
    );

    mockOnPreview.mockClear();
    fireEvent.click(getByText('onChange'));
    expect(mockOnPreview).toHaveBeenLastCalledWith(MOCK_CHANGE_VALUE);
    expect(mockPropOnChange).not.toHaveBeenCalled();
    fireEvent.click(getByText('onChangeComplete'));
    expect(mockOnPreview).toHaveBeenLastCalledWith(null);
    expect(mockPropOnChange).toHaveBeenCalledTimes(1);
    expect(mockPropOnChange).toHaveBeenLastCalledWith(MOCK_AFTER_CHANGE_VALUE);
  });

  test('a panel-item option slider keeps its tooltip preview', () => {
    const mockOnPreview = jest.fn();
    const { getByText } = render(
      <ConfigSlider
        id="mock-id"
        onChange={mockPropOnChange}
        onPreview={mockOnPreview}
        options={[
          { label: 'a', value: 1 },
          { label: 'b', value: 2 },
        ]}
        type="panel-item"
        value={1}
      />,
    );

    fireEvent.click(getByText('onChange'));
    expect(mockOnPreview).not.toHaveBeenCalled();
  });
  test('previews and commits the option value instead of its slider index', () => {
    const onPreview = jest.fn();
    const { getByText } = render(
      <ConfigSlider
        onChange={mockPropOnChange}
        onPreview={onPreview}
        options={[
          { label: 'Low', value: 10 },
          { label: 'High', value: 30 },
        ]}
        type="modal"
        value={10}
      />,
    );

    fireEvent.click(getByText('onChange'));
    expect(onPreview).toHaveBeenLastCalledWith(30);
    expect(mockPropOnChange).not.toHaveBeenCalled();
    fireEvent.click(getByText('onChangeComplete'));
    expect(onPreview).toHaveBeenLastCalledWith(null);
    expect(mockPropOnChange).toHaveBeenCalledTimes(1);
    expect(mockPropOnChange).toHaveBeenLastCalledWith(30);
  });

  describe('hasMultiValue', () => {
    const renderMixed = () =>
      render(
        <ConfigSlider hasMultiValue id="mock-id" max={100} min={0} onChange={mockPropOnChange} step={1} value={15} />,
      );

    test('shows an empty rail kept out of the tab order and the accessibility tree', () => {
      const { container, getByText } = renderMixed();
      const root = container.querySelector('#mock-id');

      expect(root).toHaveAttribute('aria-hidden', 'true');
      expect(root).toHaveClass('mixed');
      expect(getByText('Mock Antd Slider')).toHaveAttribute('data-tabindex', '-1');
      expect(getByText('Mock Antd Slider')).toHaveAttribute('data-tooltip-open', 'false');
      expect(mockPropOnChange).not.toHaveBeenCalled();
    });

    test('a press shows the handle and the release commits once', () => {
      const { container, getByText } = renderMixed();
      const root = container.querySelector('#mock-id');

      fireEvent.pointerDown(getByText('onChange'));
      fireEvent.click(getByText('onChange'));
      expect(root).not.toHaveAttribute('aria-hidden');
      expect(root).not.toHaveClass('mixed');
      expect(mockPropOnChange).not.toHaveBeenCalled();
      fireEvent.click(getByText('onChangeComplete'));
      expect(mockPropOnChange).toHaveBeenCalledTimes(1);
      expect(mockPropOnChange).toHaveBeenLastCalledWith(MOCK_AFTER_CHANGE_VALUE);
    });

    test('Escape during the press discards it', () => {
      const mockOnPreview = jest.fn();
      const { container, getByText } = render(
        <ConfigSlider
          hasMultiValue
          id="mock-id"
          max={100}
          min={0}
          onChange={mockPropOnChange}
          onPreview={mockOnPreview}
          step={1}
          value={15}
        />,
      );

      fireEvent.pointerDown(getByText('onChange'));
      fireEvent.click(getByText('onChange'));
      expect(mockOnPreview).toHaveBeenLastCalledWith(MOCK_CHANGE_VALUE);
      fireEvent.keyDown(window, { key: 'Escape' });
      expect(mockOnPreview).toHaveBeenLastCalledWith(null);
      expect(container.querySelector('#mock-id')).toHaveClass('mixed');
      fireEvent.click(getByText('onChangeComplete'));
      expect(mockPropOnChange).not.toHaveBeenCalled();
    });
  });

  test('the knob keeps one size on hover, focus or drag and antd draws no ring on it, with and without the gradient', () => {
    const { getByText, rerender } = render(<ConfigSlider max={100} min={0} onChange={mockPropOnChange} value={10} />);
    const getTheme = () => JSON.parse(getByText(/^theme: /).textContent.replace(/^theme: /, ''));
    const knob = { handleLineWidth: 0, handleLineWidthHover: 0, handleSize: 18, handleSizeHover: 18, railSize: 6 };

    expect(getTheme()).toMatchObject({ components: { Slider: { ...knob, trackBg: '#1677ff' } } });
    rerender(<ConfigSlider isGradient max={100} min={0} onChange={mockPropOnChange} value={10} />);
    expect(getTheme()).toMatchObject({ components: { Slider: { ...knob, trackBg: 'transparent' } } });
  });
});
