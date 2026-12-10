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
    const { getAllByRole } = render(<ZoomBlock getZoom={() => 0} resetView={mockResetView} setZoom={mockSetZoom} />);
    const buttons = getAllByRole('button');

    expect(buttons).toHaveLength(3);
    buttons.forEach((button) => expect(button).toHaveAttribute('type', 'button'));

    fireEvent.click(buttons[0]);
    expect(mockSetZoom).toHaveBeenCalledTimes(1);
    fireEvent.click(buttons[2]);
    expect(mockSetZoom).toHaveBeenCalledTimes(2);
  });
});
