import React from 'react';

import { act, fireEvent, render } from '@testing-library/react';

import { objectsColorPresets } from '@core/app/constants/color-constants';
import { layerPaletteColors } from '@core/app/constants/layerColorPalette';
import { queryRequired } from '@mocks/queryRequired';

import ColorPicker from './ColorPicker';

jest.mock('@core/helpers/useI18n', () => () => ({ alert: { cancel: 'cancel', ok: 'ok' } }));

const mockOnChange = jest.fn();

describe('test ColorPicker', () => {
  beforeEach(() => jest.clearAllMocks());

  it('should render correctly', () => {
    const { baseElement } = render(
      <ColorPicker allowClear initColor="#ff0000" onChange={mockOnChange} triggerType="fill" />,
    );

    expect(baseElement).toMatchSnapshot();
    fireEvent.click(queryRequired(baseElement, '.trigger'));
    expect(baseElement).toMatchSnapshot();
  });

  it('should render correctly when initColor is none', () => {
    const { baseElement } = render(
      <ColorPicker allowClear initColor="none" onChange={mockOnChange} triggerType="fill" />,
    );

    expect(baseElement).toMatchSnapshot();
    fireEvent.click(queryRequired(baseElement, '.trigger'));
    expect(baseElement).toMatchSnapshot();
  });

  it('should render correctly when is small', () => {
    const { baseElement } = render(
      <ColorPicker allowClear initColor="#ff0000" onChange={mockOnChange} triggerSize="small" triggerType="fill" />,
    );

    expect(baseElement).toMatchSnapshot();
    fireEvent.click(queryRequired(baseElement, '.trigger'));
    expect(baseElement).toMatchSnapshot();
  });

  it('should render correctly when is for printing colors', () => {
    const { baseElement } = render(
      <ColorPicker allowClear colorPresets="cmykw" initColor="#ff0000" onChange={mockOnChange} triggerType="fill" />,
    );

    expect(baseElement).toMatchSnapshot();
    fireEvent.click(queryRequired(baseElement, '.trigger'));
    expect(baseElement).toMatchSnapshot();
  });

  test('the other preset sets keep their single row', () => {
    const { baseElement } = render(<ColorPicker initColor="#ff0000" onChange={mockOnChange} triggerType="fill" />);

    fireEvent.click(queryRequired(baseElement, '.trigger'));
    expect(baseElement.querySelectorAll('.preset-block')).toHaveLength(objectsColorPresets.length);
    expect(baseElement.querySelector('.preset')).not.toHaveClass('two-rows');
  });

  test('dismissing a draft outside the picker never changes the next session', () => {
    const { baseElement, getByText } = render(
      <ColorPicker colorPresets="layer" initColor="#3168EB" onChange={mockOnChange} triggerType="fill" />,
    );
    const trigger = queryRequired(baseElement, '.trigger');

    fireEvent.click(trigger);
    fireEvent.click(queryRequired(baseElement, '.preset-block.color'));
    fireEvent.mouseDown(document.body);
    expect(mockOnChange).not.toHaveBeenCalled();
    fireEvent.click(trigger);
    fireEvent.click(getByText('ok'));
    expect(mockOnChange).toHaveBeenCalledWith('#3168EB');
  });

  test('preset color and complete should work', () => {
    const { baseElement, container, getByText } = render(
      <ColorPicker allowClear initColor="#ff0000" onChange={mockOnChange} triggerType="fill" />,
    );

    fireEvent.click(queryRequired(baseElement, '.trigger'));
    fireEvent.click(queryRequired(baseElement, '.preset-block.color'));
    act(() => {
      fireEvent.click(getByText('ok'));
    });
    expect(mockOnChange).toHaveBeenCalledTimes(1);
    expect(mockOnChange).toHaveBeenNthCalledWith(1, objectsColorPresets[0]);
    expect(container.querySelector('.trigger')).not.toHaveClass('open');
  });

  test('layer presets are the twenty default layer colours, in the order of the layer colour bar', () => {
    const { baseElement, getByText } = render(
      <ColorPicker colorPresets="layer" initColor="#333333" onChange={mockOnChange} triggerType="fill" />,
    );

    fireEvent.click(queryRequired(baseElement, '.trigger'));

    const blocks = [...baseElement.querySelectorAll<HTMLElement>('.preset-block')];

    expect(blocks).toHaveLength(20);
    // two rows of ten: the row is held to the width of the panel
    expect(baseElement.querySelector('.preset')).toHaveClass('two-rows');
    blocks.forEach((block, index) =>
      expect(block.querySelector('.inner')).toHaveStyle({ backgroundColor: layerPaletteColors[index] }),
    );
    // the colour the layer has is the one marked
    expect(blocks.filter((block) => block.classList.contains('checked'))).toEqual([blocks[0]]);
    // a laser layer still gets the free colour panel
    expect(baseElement.querySelector('.panel')).toBeInTheDocument();

    fireEvent.click(blocks[2]);
    act(() => {
      fireEvent.click(getByText('ok'));
    });
    expect(mockOnChange).toHaveBeenCalledWith('#D71A29');
  });

  test('an old blue marks preset 2 and keeps its paint on OK unless the preset is picked', () => {
    const { baseElement, getByText } = render(
      <ColorPicker colorPresets="layer" initColor="#215cb6" onChange={mockOnChange} />,
    );

    fireEvent.click(queryRequired(baseElement, '.trigger'));

    const blue = queryRequired(baseElement, '.preset-block.checked');

    expect(blue).toHaveClass('checked');
    expect(blue.querySelector('.inner')).toHaveStyle({ backgroundColor: layerPaletteColors[1] });
    fireEvent.click(getByText('ok'));
    expect(mockOnChange).toHaveBeenLastCalledWith('#215cb6');
    fireEvent.click(queryRequired(baseElement, '.trigger'));
    fireEvent.click(blue);
    fireEvent.click(getByText('ok'));
    expect(mockOnChange).toHaveBeenLastCalledWith('#3168EB');
  });

  describe('triggerButton (layer list)', () => {
    const renderButton = (onParentPress = jest.fn()) =>
      render(
        <div onClick={onParentPress} onMouseDown={onParentPress} onTouchStart={onParentPress}>
          <ColorPicker
            initColor="#ff0000"
            onChange={mockOnChange}
            triggerButton={{ ariaLabel: 'Layer color for Layer 1' }}
            triggerSize="small"
          />
        </div>,
      );

    test('is one named native button that opens the picker without reaching the row', () => {
      const onParentPress = jest.fn();
      const { getByRole } = renderButton(onParentPress);
      const button = getByRole('button', { name: 'Layer color for Layer 1' });

      expect(button).toHaveAttribute('type', 'button');
      expect(button).toHaveAttribute('aria-expanded', 'false');
      expect(button.querySelector('.trigger.small')).not.toBeNull();
      fireEvent.mouseDown(button);
      fireEvent.touchStart(button);
      fireEvent.click(button);
      expect(button).toHaveAttribute('aria-expanded', 'true');
      expect(onParentPress).not.toHaveBeenCalled();
    });

    test('after picking a draft colour, deletion stays in the picker and Escape cancels', () => {
      const { baseElement, getByRole } = renderButton();
      const button = getByRole('button', { name: 'Layer color for Layer 1' });
      const onKey = jest.fn();

      fireEvent.click(button);
      fireEvent.click(queryRequired(baseElement, '.preset-block.color'));
      expect(document.activeElement).toHaveClass('preset-block');
      document.addEventListener('keydown', onKey);
      fireEvent.keyDown(document.activeElement!, { key: 'Delete' });
      document.removeEventListener('keydown', onKey);
      expect(onKey).not.toHaveBeenCalled();
      fireEvent.keyDown(document.activeElement!, { key: 'Escape' });
      expect(button).toHaveAttribute('aria-expanded', 'false');
      expect(mockOnChange).not.toHaveBeenCalled();
    });

    test('moves between swatches and accepts a preset with the keyboard', () => {
      const { baseElement, getByRole, getByText } = renderButton();

      fireEvent.click(getByRole('button', { name: 'Layer color for Layer 1' }));

      const choices = baseElement.querySelectorAll<HTMLElement>('.preset-block');
      const first = baseElement.querySelector<HTMLElement>('.preset-block[tabindex="0"]')!;
      const next = choices[([...choices].indexOf(first) + 1) % choices.length];

      fireEvent.keyDown(first, { key: 'ArrowRight' });
      expect(next).toHaveFocus();
      fireEvent.keyDown(next, { key: 'Enter' });
      fireEvent.click(getByText('ok'));
      expect(mockOnChange).toHaveBeenCalledWith(next.getAttribute('aria-label'));
    });

    test('expands short hex input when moving focus to OK', () => {
      const { baseElement, getByRole, getByText } = renderButton();

      fireEvent.click(getByRole('button', { name: 'Layer color for Layer 1' }));

      const field = queryRequired(baseElement, '.ant-color-picker-hex-input input');

      fireEvent.change(field, { target: { value: '00F' } });
      fireEvent.blur(field);
      fireEvent.click(getByText('ok'));
      expect(mockOnChange).toHaveBeenCalledWith('#0000FF');
    });

    test('closing with Cancel or Escape returns focus to the button', () => {
      const { baseElement, getByRole, getByText } = renderButton();
      const button = getByRole('button', { name: 'Layer color for Layer 1' });

      fireEvent.click(button);
      act(() => {
        fireEvent.click(getByText('cancel'));
      });
      expect(button).toHaveAttribute('aria-expanded', 'false');
      expect(button).toHaveFocus();

      fireEvent.click(button);
      getByText('ok').focus();
      act(() => {
        fireEvent.keyDown(queryRequired(baseElement, '.preset'), { key: 'Escape' });
      });
      expect(button).toHaveAttribute('aria-expanded', 'false');
      expect(button).toHaveFocus();
      expect(mockOnChange).not.toHaveBeenCalled();
    });
  });
});
