import React from 'react';

import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';

import type { Geometry } from '../types';

import { StockPanel } from './index';
import { sensorStock, type Stock } from './model';
import { loadStock } from './workerClient';

jest.mock('@core/implementations/browser', () => ({ open: jest.fn() }));
jest.mock('./workerClient', () => ({ loadStock: jest.fn() }));

it('aborts stale template loads and ignores a late worker response after the board changes', async () => {
  let finish!: (value: Stock) => void;
  const load = jest.mocked(loadStock);

  load.mockImplementationOnce(
    () =>
      new Promise((resolve) => {
        finish = resolve;
      }),
  );

  const face = {} as Geometry;
  const props = { faces: { bottom: face, top: face }, holes: [], onChange: jest.fn(), zh: false };
  const { container, rerender } = render(<StockPanel {...props} />);
  const input = container.querySelector('input[type="file"]')!;

  fireEvent.change(input, { target: { files: [new File([], 'blank.zip')] } });
  await waitFor(() => expect(load).toHaveBeenCalledTimes(1));
  rerender(<StockPanel {...props} faces={{ ...props.faces }} />);
  expect(load.mock.calls[0][2].aborted).toBe(true);
  await act(async () => finish(sensorStock));
  expect(props.onChange).not.toHaveBeenCalled();

  load.mockResolvedValueOnce(sensorStock);
  fireEvent.change(input, { target: { files: [new File([], 'next.zip')] } });
  await waitFor(() => expect(props.onChange).toHaveBeenCalledWith(sensorStock));
});

it('shows the active stock and keeps template actions available in both modes', () => {
  const face = {} as Geometry;
  const props = { faces: { bottom: face, top: face }, holes: [], onChange: jest.fn(), zh: false };
  const { rerender } = render(<StockPanel {...props} />);

  expect(screen.getByRole('heading', { name: 'Plain stock' })).toBeVisible();
  expect(screen.getByRole('button', { name: 'Import template' })).toBeEnabled();
  fireEvent.click(screen.getByRole('button', { name: 'Sensor example' }));
  expect(props.onChange).toHaveBeenCalledWith(sensorStock);

  rerender(
    <StockPanel
      {...props}
      report={{ existing: [0, 1, 2, 3, 4, 5, 6, 7], issues: [], protect: [], unused: [] }}
      stock={sensorStock}
    />,
  );
  expect(screen.getByRole('heading', { name: 'Pre-plated stock' })).toBeVisible();
  expect(screen.getByText(/8 matched/)).toBeVisible();
  expect(screen.getByRole('button', { name: 'Import template' })).toBeEnabled();
  fireEvent.click(screen.getByRole('button', { name: 'Switch to plain stock' }));
  expect(props.onChange).toHaveBeenLastCalledWith(undefined);
});
