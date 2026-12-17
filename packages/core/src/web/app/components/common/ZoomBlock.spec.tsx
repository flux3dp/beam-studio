import React from 'react';

import { fireEvent, render, screen } from '@testing-library/react';

import i18n from '@core/helpers/i18n';
import { getScreenDpmm } from '@core/helpers/screenDpmm';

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

  it('offers selection focus from the button and percentage menu, enabled together', async () => {
    const onZoomToSelection = jest.fn();
    const props = {
      compact: true,
      getZoom: getScreenDpmm,
      onZoomToSelection,
      resetView: mockResetView,
      setZoom: mockSetZoom,
    };
    const { rerender } = render(<ZoomBlock {...props} hasSelection={false} />);
    const name = i18n.lang.topbar.menu.zoom_to_selection;
    const button = screen.getByRole('button', { name });

    expect(button).toBeDisabled();
    fireEvent.click(screen.getByRole('button', { name: '100%' }));
    expect(await screen.findByRole('menuitem', { name })).toHaveAttribute('aria-disabled', 'true');

    rerender(<ZoomBlock {...props} hasSelection />);
    fireEvent.click(screen.getByRole('menuitem', { name }));
    expect(onZoomToSelection).toHaveBeenCalledTimes(1);
    fireEvent.click(button);
    expect(onZoomToSelection).toHaveBeenCalledTimes(2);
    expect(mockSetZoom).not.toHaveBeenCalled();
    expect(mockResetView).not.toHaveBeenCalled();
  });

  it('keeps independent canvases on their own zoom and fit commands', async () => {
    render(<ZoomBlock getZoom={getScreenDpmm} resetView={mockResetView} setZoom={mockSetZoom} />);

    const percentage = screen.getByRole('button', { name: '100%' });

    fireEvent.click(percentage);

    const preset = await screen.findByRole('menuitem', { name: '200%' });

    expect(screen.queryByText(i18n.lang.topbar.menu.zoom_to_selection)).not.toBeInTheDocument();
    fireEvent.click(preset);
    expect(mockSetZoom).toHaveBeenCalledWith(2 * getScreenDpmm());
    fireEvent.click(percentage);
    fireEvent.click(await screen.findByRole('menuitem', { name: i18n.lang.beambox.zoom_block.fit_to_window }));
    expect(mockResetView).toHaveBeenCalledTimes(1);
  });
});
