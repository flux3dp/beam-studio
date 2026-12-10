import React from 'react';

import { fireEvent, render } from '@testing-library/react';

jest.mock('@core/app/svgedit/workarea', () => ({
  zoomRatio: 1,
}));

import ZoomBlock from './ZoomBlock';

const mockResetView = jest.fn();
const mockSetZoom = jest.fn();

describe('test ZoomBlock', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('should render the zoom controls as buttons', () => {
    const { getAllByRole, getByRole } = render(
      <ZoomBlock getZoom={() => 0} resetView={mockResetView} setZoom={mockSetZoom} />,
    );
    const buttons = getAllByRole('button');

    expect(buttons).toHaveLength(3);
    buttons.forEach((button) => expect(button).toHaveAttribute('type', 'button'));

    fireEvent.click(getByRole('button', { name: 'Zoom Out' }));
    expect(mockSetZoom).toHaveBeenCalledTimes(1);
    fireEvent.click(getByRole('button', { name: 'Zoom In' }));
    expect(mockSetZoom).toHaveBeenCalledTimes(2);
  });

  it('marks the compact strip so touch targets fit it, and nothing else', () => {
    const { container, rerender } = render(
      <ZoomBlock getZoom={() => 0} resetView={mockResetView} setZoom={mockSetZoom} />,
    );

    expect(container.firstChild).not.toHaveClass('compact');
    rerender(<ZoomBlock compact getZoom={() => 0} resetView={mockResetView} setZoom={mockSetZoom} />);
    expect(container.firstChild).toHaveClass('compact');
  });
});
