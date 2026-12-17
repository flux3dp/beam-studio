import React from 'react';

import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';

import QueuePanel from './QueuePanel';

const device = { model: 'fbm2', name: 'Workshop', serial: 'abc', uuid: 'uuid', version: '5.0.0' };
const machine = { key: device.serial, name: device.name };
const first = { completed: false, fileName: 'Badge 1.fc' };
const second = { completed: false, fileName: 'Badge 2.fc' };
const done = { completed: true, fileName: 'Box.fc' };
const mockQueue = {
  complete: jest.fn(),
  details: jest.fn(),
  list: jest.fn(),
  remove: jest.fn(),
  start: jest.fn(),
};
const mockSelect = jest.fn();

jest.mock('@core/helpers/production-queue', () => ({ createProductionQueue: () => mockQueue }));
jest.mock('@core/helpers/device-master', () => ({ select: (...args: unknown[]) => mockSelect(...args) }));
jest.mock('@core/helpers/hooks/useDeviceList', () => ({ useDeviceList: () => [device] }));
jest.mock('./open', () => ({ getOpenDashboardMachine: () => null }));

const onStarted = jest.fn();
const mount = () => render(<QueuePanel initialMachine={machine} onBusy={jest.fn()} onStarted={onStarted} />);

beforeEach(() => {
  jest.resetAllMocks();
  mockSelect.mockResolvedValue({ success: true });
  mockQueue.list.mockResolvedValue([first, second, done]);
  mockQueue.details.mockResolvedValue({ duration: 120, thumbnail: new Blob(['image']) });
  URL.createObjectURL = jest.fn(() => 'blob:preview');
  URL.revokeObjectURL = jest.fn();
});

test('loads only the visible machine files and starts one after explicit confirmation', async () => {
  mount();

  const previews = await screen.findAllByRole('img', { name: 'Job' });

  expect(previews[0]).toHaveAttribute('src', 'blob:preview');
  expect(mockSelect).toHaveBeenCalledWith(device);
  expect(mockQueue.details.mock.calls).toEqual([[first], [second]]);
  fireEvent.click(screen.getAllByRole('button', { name: /Start/ })[0]);

  const dialog = await screen.findByRole('dialog');

  expect(mockQueue.start).not.toHaveBeenCalled();
  expect(dialog).toHaveTextContent(first.fileName);
  expect(dialog).toHaveTextContent(device.name);
  fireEvent.click(within(dialog).getByRole('button', { name: 'Start' }));
  await waitFor(() => expect(onStarted).toHaveBeenCalledWith(device));
  expect(mockQueue.start.mock.calls).toEqual([[first]]);
});

test('reports failed files in a mixed batch and refreshes from storage', async () => {
  mockQueue.complete.mockRejectedValueOnce(new Error('error'));
  mount();
  fireEvent.click(await screen.findByRole('checkbox', { name: 'Select all' }));
  mockQueue.list.mockResolvedValue([first]);
  fireEvent.click(screen.getAllByRole('button', { name: /Mark complete/ })[0]);
  await waitFor(() => expect(mockQueue.list).toHaveBeenCalledTimes(2));
  expect(mockQueue.complete.mock.calls).toEqual([[first], [second]]);
  expect(await screen.findByRole('alert')).toHaveTextContent(first.fileName);
  expect(screen.queryByText(second.fileName)).toBeNull();
});

test('bulk deletion can be cancelled and never includes the completed folder', async () => {
  mount();
  fireEvent.click(await screen.findByRole('checkbox', { name: first.fileName }));
  fireEvent.click(screen.getByRole('checkbox', { name: second.fileName }));

  const remove = screen.getAllByRole('button', { name: /Delete/ })[0];

  fireEvent.click(remove);
  fireEvent.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Cancel' }));
  expect(mockQueue.remove).not.toHaveBeenCalled();
  fireEvent.click(remove);
  fireEvent.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Delete' }));
  await waitFor(() => expect(mockQueue.remove.mock.calls).toEqual([[first], [second]]));
  fireEvent.click(await screen.findByText(/Completed · 1/));
  expect(await screen.findByText(done.fileName)).toBeInTheDocument();
  expect(screen.queryByRole('button', { name: /Start/ })).toBeNull();
});

test('failed reads allow retry without pretending the queue is empty', async () => {
  mockQueue.list.mockRejectedValueOnce(new Error('offline'));
  mount();
  expect(await screen.findByRole('alert')).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: /Refresh/ }));
  expect(await screen.findByText(first.fileName)).toBeInTheDocument();
});

test('keeps a selection across pages and marks only those files complete', async () => {
  const jobs = Array.from({ length: 16 }, (_, index) => ({ completed: false, fileName: `Badge_${index + 1}.fc` }));

  mockQueue.list.mockResolvedValueOnce(jobs);
  mount();
  fireEvent.click(await screen.findByRole('checkbox', { name: jobs[0].fileName }));
  expect(screen.queryByText(jobs[12].fileName)).toBeNull();
  expect(mockQueue.details).toHaveBeenCalledTimes(12);
  fireEvent.click(screen.getByText('2'));
  fireEvent.click(await screen.findByRole('checkbox', { name: jobs[12].fileName }));
  expect(screen.getByText('2 selected')).toBeVisible();
  expect(mockQueue.details).toHaveBeenCalledTimes(16);
  fireEvent.click(screen.getByRole('button', { name: /Mark complete/ }));
  await waitFor(() => expect(mockQueue.list).toHaveBeenCalledTimes(2));
  expect(mockQueue.complete.mock.calls).toEqual([[jobs[0]], [jobs[12]]]);
  expect(screen.queryByText('2 selected')).toBeNull();
});

test('shows a long filename on demand without starting or selecting the job', async () => {
  const job = { ...first, fileName: 'December workshop_coffee counter sign and drink menu.fc' };

  mockQueue.list.mockResolvedValueOnce([job]);
  mount();
  fireEvent.click(await screen.findByRole('button', { name: job.fileName }));
  expect(await screen.findByRole('tooltip')).toHaveTextContent(job.fileName);
  expect(screen.getByRole('checkbox', { name: job.fileName })).not.toBeChecked();
  expect(mockQueue.start).not.toHaveBeenCalled();
});
