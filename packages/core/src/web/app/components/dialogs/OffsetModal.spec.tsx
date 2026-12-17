import React from 'react';

import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';

import type { InwardLoss } from '@core/helpers/clipper/offset';

import OffsetModal from './OffsetModal';

const mockHistory = jest.fn();
const mockDirty = jest.fn();
const mockClose = jest.fn();
const mockUndo = jest.fn();
const mockWrite = jest.fn();
let mockLoss: InwardLoss | null;
let mockDelay: Promise<void> | undefined;

jest.mock('@core/app/actions/dialog-controller', () => ({}));
jest.mock('@core/app/stores/screenStore', () => ({ useIsMobile: () => false }));
jest.mock('@core/app/stores/canvas/utils/mouseMode', () => ({ setMouseMode: jest.fn() }));
jest.mock('@core/app/svgedit/selection', () => ({
  getSelectedElements: () => [],
  multiSelect: jest.fn(),
  selectOnly: jest.fn(),
}));
jest.mock('@core/app/svgedit/history/history', () => ({ InsertElementCommand: { type: () => 'insert' } }));
jest.mock('@core/app/svgedit/history/undoManager', () => ({
  addCommandToHistory: () => mockHistory(),
}));
jest.mock('@core/app/svgedit/currentFileManager', () => ({
  setHasUnsavedChanges: () => mockDirty(),
}));
jest.mock('@core/helpers/hooks/useNewShortcutsScope', () => jest.fn());
jest.mock('@core/app/widgets/DraggableModal', () => ({ children, footer }: any) => (
  <div>
    {children}
    {footer}
  </div>
));
jest.mock('@core/app/widgets/AntdSelect', () => () => null);
jest.mock('@core/helpers/clipper/offset', () => async (...args: any[]) => {
  const loss = mockLoss;

  await mockDelay;

  if (!args[4].acceptResult(loss)) return null;

  mockWrite();

  return { elements: () => [], isEmpty: () => false, unapply: mockUndo };
});

const toggle = () => fireEvent.click(screen.getByRole('checkbox'));
const confirm = () => screen.getByRole('button', { name: /Create/ }) as HTMLButtonElement;

beforeEach(() => {
  jest.clearAllMocks();
  mockLoss = { contours: 3, missing: ['#2 small'], missingIndices: [1], total: 2 };
  mockDelay = undefined;
});

it('reports source counts separately from contour counts and commits the visible preview once', async () => {
  render(<OffsetModal onClose={mockClose} />);
  await screen.findByText('No inner outline for 1 of 2');
  expect(screen.getByText('#2 small')).toBeTruthy();
  expect(confirm().textContent).toContain('(3)');
  fireEvent.click(confirm());
  await waitFor(() => expect(mockClose).toHaveBeenCalledTimes(1));
  expect(mockWrite).toHaveBeenCalledTimes(1);
  expect(mockHistory).toHaveBeenCalledTimes(1);
  expect(mockDirty).toHaveBeenCalledTimes(1);
});

it('requires a new explicit confirmation without live preview, including after a distance edit', async () => {
  render(<OffsetModal onClose={mockClose} />);
  await screen.findByText('#2 small');
  toggle();
  expect(mockUndo).toHaveBeenCalledTimes(1);
  fireEvent.click(confirm());
  await screen.findByText('#2 small');
  expect(mockHistory).not.toHaveBeenCalled();
  expect(mockWrite).toHaveBeenCalledTimes(1);
  fireEvent.change(screen.getByTestId('offset-distance'), { target: { value: '1' } });
  expect(screen.queryByText('#2 small')).toBeNull();
  fireEvent.click(confirm());
  await screen.findByText('#2 small');
  expect(mockWrite).toHaveBeenCalledTimes(1);
  fireEvent.click(confirm());
  await waitFor(() => expect(mockHistory).toHaveBeenCalledTimes(1));
  expect(mockWrite).toHaveBeenCalledTimes(2);
});

it('prevents an empty commit and clears the warning after reducing the distance', async () => {
  mockLoss = { contours: 0, missing: ['#1', '#2'], missingIndices: [0, 1], total: 2 };
  render(<OffsetModal onClose={mockClose} />);

  if (!(screen.getByRole('checkbox') as HTMLInputElement).checked) toggle();

  await screen.findByText('No inner outline for 2 of 2');
  expect(confirm().disabled).toBe(true);
  expect(mockWrite).not.toHaveBeenCalled();
  mockLoss = null;
  fireEvent.change(screen.getByTestId('offset-distance'), { target: { value: '0.5' } });
  await waitFor(() => expect(confirm().disabled).toBe(false));
  expect(screen.queryByRole('status')).toBeNull();
  fireEvent.click(screen.getByText('Cancel'));
  expect(mockUndo).toHaveBeenCalledTimes(1);
  expect(mockDirty).not.toHaveBeenCalled();
});

it('discards a result after cancellation', async () => {
  let finish!: () => void;

  mockDelay = new Promise<void>((resolve) => {
    finish = resolve;
  });
  render(<OffsetModal onClose={mockClose} />);
  fireEvent.click(screen.getByText('Cancel'));
  await act(async () => {
    finish();
  });
  expect(mockWrite).not.toHaveBeenCalled();
  expect(mockHistory).not.toHaveBeenCalled();
});

it('rejects zero distance and recovers when a positive distance is entered', async () => {
  mockLoss = null;
  render(<OffsetModal onClose={mockClose} />);

  const field = screen.getByTestId('offset-distance');

  fireEvent.change(field, { target: { value: '0' } });
  expect(await screen.findByRole('alert')).toHaveTextContent('Enter a size greater than zero.');
  expect(confirm()).toBeDisabled();
  fireEvent.change(field, { target: { value: '2' } });
  await waitFor(() => expect(confirm()).toBeEnabled());
  expect(screen.queryByRole('alert')).not.toBeInTheDocument();
});

it('does not commit the previous preview when the distance field is cleared', async () => {
  mockLoss = null;
  render(<OffsetModal onClose={mockClose} />);

  const input = screen.getByTestId('offset-distance');

  fireEvent.change(input, { target: { value: '' } });
  expect(await screen.findByRole('alert')).toBeVisible();
  expect(confirm()).toBeDisabled();
  fireEvent.click(confirm());
  expect(mockHistory).not.toHaveBeenCalled();
  fireEvent.change(input, { target: { value: '2' } });
  await waitFor(() => expect(confirm()).toBeEnabled());
});
