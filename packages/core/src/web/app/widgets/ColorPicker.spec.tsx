import React from 'react';

import { act, fireEvent, render } from '@testing-library/react';

import { objectsColorPresets } from '@core/app/constants/color-constants';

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
    fireEvent.click(baseElement.querySelector('.trigger'));
    expect(baseElement).toMatchSnapshot();
  });

  it('should render correctly when initColor is none', () => {
    const { baseElement } = render(
      <ColorPicker allowClear initColor="none" onChange={mockOnChange} triggerType="fill" />,
    );

    expect(baseElement).toMatchSnapshot();
    fireEvent.click(baseElement.querySelector('.trigger'));
    expect(baseElement).toMatchSnapshot();
  });

  it('should render correctly when is small', () => {
    const { baseElement } = render(
      <ColorPicker allowClear initColor="#ff0000" onChange={mockOnChange} triggerSize="small" triggerType="fill" />,
    );

    expect(baseElement).toMatchSnapshot();
    fireEvent.click(baseElement.querySelector('.trigger'));
    expect(baseElement).toMatchSnapshot();
  });

  it('should render correctly when is for printing colors', () => {
    const { baseElement } = render(
      <ColorPicker allowClear colorPresets="cmykw" initColor="#ff0000" onChange={mockOnChange} triggerType="fill" />,
    );

    expect(baseElement).toMatchSnapshot();
    fireEvent.click(baseElement.querySelector('.trigger'));
    expect(baseElement).toMatchSnapshot();
  });

  test('preset color and complete should work', () => {
    const { baseElement, container, getByText } = render(
      <ColorPicker allowClear initColor="#ff0000" onChange={mockOnChange} triggerType="fill" />,
    );

    fireEvent.click(baseElement.querySelector('.trigger'));
    fireEvent.click(baseElement.querySelectorAll('.preset-block')[1]);
    act(() => {
      fireEvent.click(getByText('ok'));
    });
    expect(mockOnChange).toHaveBeenCalledTimes(1);
    expect(mockOnChange).toHaveBeenNthCalledWith(1, objectsColorPresets[0]);
    expect(container.querySelector('.trigger')).not.toHaveClass('open');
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
      (getByText('ok') as HTMLElement).focus();
      act(() => {
        fireEvent.keyDown(baseElement.querySelector('.preset')!, { key: 'Escape' });
      });
      expect(button).toHaveAttribute('aria-expanded', 'false');
      expect(button).toHaveFocus();
      expect(mockOnChange).not.toHaveBeenCalled();
    });
  });
});
