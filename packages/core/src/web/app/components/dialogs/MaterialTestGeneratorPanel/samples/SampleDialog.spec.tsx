import React from 'react';

import { fireEvent, render, screen } from '@testing-library/react';

import storage from '@core/implementations/storage';

import type { SampleGrid } from './session';

const mockScope = jest.fn();

jest.mock('@core/helpers/hooks/useNewShortcutsScope', () => () => mockScope());

const mockApply = jest.fn();
const mockTarget = jest.fn();

jest.mock(
  '@core/app/widgets/DraggableModal',
  () =>
    ({ children, footer }: React.PropsWithChildren<{ footer: React.ReactNode }>) => (
      <div role="dialog">
        {children}
        {footer}
      </div>
    ),
);
jest.mock('@core/helpers/layer/layer-config-helper', () => ({ resolvePresetConfig: (values: unknown) => values }));
jest.mock('./apply', () => ({ applySample: (...args: unknown[]) => mockApply(...args) }));
jest.mock('./session', () => ({ targetFor: () => mockTarget() }));
jest.unmock('@core/app/stores/storageStore');
jest.mock('@core/helpers/materials/isMaterialBrowserActive', () => ({ isMaterialBrowserActive: () => false }));

import * as library from './library';
import { isSampleDialogOpen } from './openState';
import SampleDialog from './SampleDialog';

const values = { focus: -2, focusStep: -2, height: -3, minPower: 0, power: 40, repeat: 2, speed: 70, zStep: 0 };
const buildGrid = (): SampleGrid => ({
  canvas: 'c0',
  cells: Array.from({ length: 6 }, (_, index) => ({
    layer: document.createElementNS('http://www.w3.org/2000/svg', 'g'),
    rect: document.createElementNS('http://www.w3.org/2000/svg', 'rect'),
    values: { ...values, speed: 70 + (index % 3) },
  })),
  dpi: 'medium',
  frame: document.createElementNS('http://www.w3.org/2000/svg', 'g'),
  height: 2,
  isCurrent: jest.fn(() => true),
  operation: 'cut',
  target: null,
  width: 3,
  x: 'speed',
  y: 'power',
});

beforeEach(() => {
  jest.clearAllMocks();
  storage.clearAll().set('presets', []);
  mockTarget.mockReturnValue({ name: 'Design', values });
});

afterEach(() => {
  jest.restoreAllMocks();
});

test('arrow keys only move focus, changing cells retires the previous apply action', async () => {
  const grid = buildGrid();
  const mockSave = jest.spyOn(library, 'saveSample');

  render(<SampleDialog grid={grid} onClose={jest.fn()} />);
  expect(screen.getByTestId('save-sample')).toBeDisabled();

  const first = screen.getByTestId('sample-1-1');
  const next = screen.getByTestId('sample-2-1');

  fireEvent.click(first);
  fireEvent.keyDown(first, { key: 'ArrowDown' });
  expect(next).toHaveFocus();
  expect(first).toHaveAttribute('aria-pressed', 'true');
  expect(next).toHaveAttribute('aria-pressed', 'false');
  fireEvent.click(next);
  expect(screen.getByText('Row 2, column 1')).toBeVisible();

  const input = screen.getByTestId('sample-name');

  fireEvent.change(input, { target: { value: ' Maple ' } });
  fireEvent.keyDown(input, { key: 'Enter' });
  expect(mockSave).not.toHaveBeenCalled();
  mockSave.mockResolvedValueOnce({ name: 'beamo · Cut · Maple', values });
  fireEvent.click(screen.getByTestId('save-sample'));
  expect(await screen.findByTestId('apply-sample')).toHaveTextContent('Design');
  expect(mockSave).toHaveBeenCalledWith(expect.anything(), grid, grid.cells[3].values, 'beamo · Cut · Maple');
  fireEvent.click(first);
  expect(screen.queryByTestId('apply-sample')).toBeNull();
  expect(screen.getByTestId('sample-name')).toHaveValue('');
  expect(mockApply).not.toHaveBeenCalled();
});

test('a refused save keeps the draft, and a stale grid stops the next selection', async () => {
  const grid = buildGrid();
  const mockSave = jest.spyOn(library, 'saveSample');

  render(<SampleDialog grid={grid} onClose={jest.fn()} />);
  fireEvent.click(screen.getByTestId('sample-2-3'));
  fireEvent.change(screen.getByTestId('sample-name'), { target: { value: 'Maple' } });
  mockSave.mockResolvedValueOnce('save_failed');
  fireEvent.click(screen.getByTestId('save-sample'));
  expect(await screen.findByText(/Could not save this preset/)).toBeVisible();
  expect(screen.getByTestId('sample-name')).toHaveValue('Maple');
  expect(screen.getByTestId('sample-2-3')).toHaveAttribute('aria-pressed', 'true');
  grid.isCurrent = () => false;
  fireEvent.click(screen.getByTestId('sample-1-1'));
  expect(screen.getByText(/The grid or setup changed/)).toBeVisible();
  expect(screen.queryByTestId('save-sample')).toBeNull();
  expect(mockSave).toHaveBeenCalledTimes(1);
});

test('guards keyboard and desktop menu commands even while viewing the canvas', () => {
  const { unmount } = render(<SampleDialog grid={buildGrid()} onClose={jest.fn()} />);

  expect(mockScope).toHaveBeenCalled();
  expect(isSampleDialogOpen()).toBe(true);
  fireEvent.click(screen.getByRole('button', { name: 'View canvas' }));
  expect(isSampleDialogOpen()).toBe(true);
  unmount();
  expect(isSampleDialogOpen()).toBe(false);
});

test('saves two different samples in one dialog without reporting a concurrent change', async () => {
  render(<SampleDialog grid={buildGrid()} onClose={jest.fn()} />);

  for (const [cell, name] of [
    ['sample-1-1', 'Maple'],
    ['sample-2-3', 'Birch'],
  ]) {
    fireEvent.click(screen.getByTestId(cell));
    fireEvent.change(screen.getByTestId('sample-name'), { target: { value: name } });
    fireEvent.click(screen.getByTestId('save-sample'));
    expect(await screen.findByTestId('apply-sample')).toBeVisible();
  }

  expect(storage.get('presets').map(({ speed }) => speed)).toEqual([70, 72]);
});
