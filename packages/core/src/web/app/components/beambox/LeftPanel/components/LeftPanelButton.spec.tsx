import React from 'react';

import { fireEvent, render } from '@testing-library/react';

import LeftPanelButton from './LeftPanelButton';

const mockOnClick = jest.fn();

describe('test LeftPanelButton', () => {
  beforeEach(() => {
    jest.resetAllMocks();
  });

  it('should render correctly', () => {
    const { container } = render(
      <LeftPanelButton icon={<div>test</div>} id="test" onClick={mockOnClick} title="test" />,
    );

    expect(container).toMatchSnapshot();
  });

  it('should render flux plus icon correctly', () => {
    const { container } = render(
      <LeftPanelButton icon={<div>test</div>} id="test" onClick={mockOnClick} showBadge title="test" />,
    );

    expect(container).toMatchSnapshot();
  });

  it('should call onClick when click', () => {
    const { container } = render(
      <LeftPanelButton icon={<div>test</div>} id="test" onClick={mockOnClick} title="test" />,
    );

    expect(mockOnClick).not.toHaveBeenCalled();
    fireEvent.click(container.querySelector('.container'));
    expect(mockOnClick).toHaveBeenCalledTimes(1);
  });

  it('should expose the active state as aria-pressed only for a toggle', () => {
    const { getByRole, rerender } = render(
      <LeftPanelButton active icon={<svg />} id="test" isToggle onClick={mockOnClick} title="Rectangle" />,
    );

    expect(getByRole('button', { name: 'Rectangle' })).toHaveAttribute('aria-pressed', 'true');
    rerender(<LeftPanelButton icon={<svg />} id="test" isToggle onClick={mockOnClick} title="Rectangle" />);
    expect(getByRole('button', { name: 'Rectangle' })).toHaveAttribute('aria-pressed', 'false');
    rerender(<LeftPanelButton active icon={<svg />} id="test" onClick={mockOnClick} title="Image" />);
    expect(getByRole('button', { name: 'Image' })).not.toHaveAttribute('aria-pressed');
  });

  it('should be a native button that is disabled when disabled', () => {
    const { getByRole } = render(
      <LeftPanelButton disabled icon={<svg />} id="test" onClick={mockOnClick} title="Rectangle" />,
    );
    const button = getByRole('button', { name: 'Rectangle' });

    expect(button).toHaveAttribute('id', 'test');
    expect(button).toBeDisabled();
    fireEvent.click(button);
    expect(mockOnClick).not.toHaveBeenCalled();
  });
});
