import React from 'react';

import { act, fireEvent, render, screen } from '@testing-library/react';

import { usePreparingJob } from '@core/app/actions/beambox/export/GoButton/preparingJob';
import { CanvasMode } from '@core/app/constants/canvasMode';
import lang from '@core/app/lang/en';
import { useCanvasStore } from '@core/app/stores/canvas/canvasStore';
import { useDocumentStore } from '@core/app/stores/documentStore';
import { useStorageStore } from '@core/app/stores/storageStore';

const mockUseReview = jest.fn();

jest.mock('./useReview', () => ({ useReview: () => mockUseReview() }));
jest.mock('@core/app/svgedit/workarea', () => ({
  getCanvasViewport: () => ({ bottom: 400, left: 0, right: 600, top: 0 }),
}));

import OutputReview from './index';
import OutputReviewButton from './OutputReviewButton';

const t = lang.output_review;

describe('Output summary', () => {
  const close = jest.fn();
  const open = jest.fn();

  beforeEach(() => {
    jest.clearAllMocks();
  });

  afterEach(() => {
    useStorageStore.getState().set('default-units', 'mm');
    useDocumentStore.setState({ rotary_mode: false });
    document.getElementById('workarea-container')?.remove();
  });

  test('closes the review for job preparation and omits the trigger outside ordinary 2D design', () => {
    const { rerender } = render(<OutputReviewButton onClose={close} onOpen={open} open={false} />);

    fireEvent.click(screen.getByRole('button', { name: t.title }));
    expect(open).toHaveBeenCalledTimes(1);
    rerender(<OutputReviewButton onClose={close} onOpen={open} open />);
    act(() => usePreparingJob.setState(true));
    expect(close).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole('button')).toBeNull();
    act(() => {
      usePreparingJob.setState(false);
      useCanvasStore.setState({ mode: CanvasMode.PathPreview });
    });
    expect(screen.queryByRole('button')).toBeNull();
    useDocumentStore.setState({ rotary_mode: true });
    act(() => useCanvasStore.setState({ mode: CanvasMode.Draw }));
    expect(screen.queryByRole('button')).toBeNull();
  });

  test('locating a single target again recentres after the user pans away', () => {
    const area = document.createElement('div');

    area.id = 'workarea-container';
    area.innerHTML = '<div id="workarea"><svg><g><rect/></g></svg></div>';
    document.body.append(area);

    const group = area.querySelector('g')!;
    const target = group.querySelector('rect')!;
    const scroll = document.getElementById('workarea')!;

    mockUseReview.mockReturnValue({
      isCurrent: () => true,
      rows: [{ group, name: 'Cut', outside: [target], reasons: [], status: 'expected' }],
    });
    render(<OutputReview onClose={close} />);
    fireEvent.click(screen.getByRole('button', { name: t.locate }));
    scroll.scrollLeft = 500;
    fireEvent.click(screen.getByRole('button', { name: t.locate }));
    expect(scroll.scrollLeft).toBe(200);
  });

  test('formats units, marks locked targets outside the SVG and rejects stale actions', () => {
    const area = document.createElement('div');

    area.id = 'workarea-container';
    area.innerHTML = '<div id="workarea"><svg><g data-lock="true"><rect/><rect/></g></svg></div>';
    document.body.appendChild(area);
    useStorageStore.getState().set('default-units', 'inches');

    const group = area.querySelector('g')!;
    const before = group.outerHTML;
    const targets = Array.from(group.children);
    const isCurrent = jest.fn(() => true);
    const row = {
      group,
      locked: true,
      name: 'Cut',
      outside: targets,
      power: 30,
      reasons: [],
      repeat: 1,
      speed: 25.4,
      status: 'expected',
    };

    mockUseReview.mockReturnValue({ isCurrent, rows: [row] });

    const { unmount } = render(<OutputReview onClose={close} />);

    expect(screen.getByRole('button', { name: lang.beambox.right_panel.layer_panel.layers.layers })).toHaveFocus();
    expect(screen.getByText('1 in/s')).toBeVisible();
    expect(screen.getByText('30%')).toBeVisible();
    fireEvent.click(screen.getByRole('button', { name: `${t.locate} 1/2` }));
    expect(isCurrent).toHaveBeenCalledWith(row, targets[0]);
    expect(screen.getByTestId('output-review-marker').parentElement).toBe(area);
    fireEvent.click(screen.getByRole('button', { name: `${t.locate} 2/2` }));
    expect(isCurrent).toHaveBeenCalledWith(row, targets[1]);
    expect(group.outerHTML).toBe(before);
    isCurrent.mockReturnValue(false);
    fireEvent.click(screen.getByText('Cut'));
    expect(close).not.toHaveBeenCalled();
    isCurrent.mockReturnValue(true);
    fireEvent.click(screen.getByText('Cut'));
    expect(close).toHaveBeenCalledWith(group);
    fireEvent.keyDown(screen.getByText('Cut'), { key: 'Escape' });
    expect(close).toHaveBeenLastCalledWith();
    unmount();
    expect(screen.queryByTestId('output-review-marker')).toBeNull();
  });
});
