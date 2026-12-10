import React from 'react';

import { act, fireEvent, render, waitFor } from '@testing-library/react';

import LeftPanelButton from './LeftPanelButton';

const mockOnClick = jest.fn();

const findTooltip = () =>
  waitFor(() => {
    const tooltip = document.querySelector('.ant-tooltip:not(.ant-tooltip-hidden) [role="tooltip"]');

    expect(tooltip).not.toBeNull();

    return tooltip as HTMLElement;
  });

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

  it('should expose an open drawer as aria-expanded and the open class, never aria-pressed', () => {
    const { getByRole, rerender } = render(
      <LeftPanelButton expanded icon={<svg />} id="test" onClick={mockOnClick} title="Elements" />,
    );
    const button = getByRole('button', { name: 'Elements' });

    expect(button).toHaveAttribute('aria-expanded', 'true');
    expect(button).toHaveClass('open');
    expect(button).not.toHaveAttribute('aria-pressed');

    rerender(<LeftPanelButton expanded={false} icon={<svg />} id="test" onClick={mockOnClick} title="Elements" />);
    expect(button).toHaveAttribute('aria-expanded', 'false');
    expect(button).not.toHaveClass('open');

    rerender(<LeftPanelButton active icon={<svg />} id="test" isToggle onClick={mockOnClick} title="Elements" />);
    expect(button).not.toHaveAttribute('aria-expanded');
    expect(button).toHaveClass('active');
  });

  it('names the button with aria-label and shows the name in a tooltip on keyboard focus instead of a native title', async () => {
    const { getByRole, queryByRole } = render(
      <LeftPanelButton icon={<svg />} id="test" onClick={mockOnClick} title="Rectangle (M)" />,
    );
    const button = getByRole('button', { name: 'Rectangle (M)' });

    expect(button).not.toHaveAttribute('title');
    expect(queryByRole('tooltip')).not.toBeInTheDocument();

    act(() => button.focus());
    expect(await findTooltip()).toHaveTextContent('Rectangle (M)');

    fireEvent.click(button);
    expect(mockOnClick).toHaveBeenCalledTimes(1);
    await waitFor(() => expect(document.querySelector('.ant-tooltip-hidden, .ant-tooltip')).toBeNull());
  });

  it('closes the tooltip on Escape and on blur', async () => {
    const { getByRole } = render(<LeftPanelButton icon={<svg />} id="test" onClick={mockOnClick} title="Pen (P)" />);
    const button = getByRole('button', { name: 'Pen (P)' });

    act(() => button.focus());
    await findTooltip();
    fireEvent.keyDown(button, { key: 'Escape' });
    await waitFor(() => expect(document.querySelector('.ant-tooltip')).toBeNull());
    expect(mockOnClick).not.toHaveBeenCalled();

    // a fresh focus opens it again; leaving closes it
    act(() => button.blur());
    act(() => button.focus());
    await findTooltip();
    act(() => button.blur());
    await waitFor(() => expect(document.querySelector('.ant-tooltip')).toBeNull());
  });

  it('wraps a disabled button so hovering still names it', () => {
    const { getByRole } = render(
      <LeftPanelButton disabled icon={<svg />} id="test" onClick={mockOnClick} title="Camera Preview" />,
    );

    expect(getByRole('button', { name: 'Camera Preview' }).parentElement).toHaveClass('disabledWrapper');
  });

  it('opts in to the touch-tablet target size only when asked', () => {
    const { getByRole, rerender } = render(
      <LeftPanelButton icon={<svg />} id="test" onClick={mockOnClick} title="Pen" touchTarget />,
    );

    expect(getByRole('button', { name: 'Pen' })).toHaveClass('touchTarget');
    rerender(<LeftPanelButton icon={<svg />} id="test" onClick={mockOnClick} title="Pen" />);
    expect(getByRole('button', { name: 'Pen' })).not.toHaveClass('touchTarget');
  });
});
