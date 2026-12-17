import React from 'react';

import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { sprintf } from 'sprintf-js';

import lang from '@core/app/lang/en';
import shortcuts from '@core/helpers/shortcuts';

import QueueCanvasPicker from './QueueCanvasPicker';
import { renderQueueThumbnail } from './renderQueueThumbnail';

jest.mock('./renderQueueThumbnail', () => ({ renderQueueThumbnail: jest.fn() }));

const t = lang.production_queue;
const canvases = [
  { eligible: true, id: 'b', name: 'Engraved panel' },
  { eligible: false, id: 'empty', name: 'Unused' },
  { eligible: true, id: 'a', name: 'Outline' },
];
const onClose = jest.fn();
const mount = (items = canvases) =>
  render(<QueueCanvasPicker activeCanvasId="b" canvases={items} machineName="Workshop" onClose={onClose} />);
const thumbnail = jest.mocked(renderQueueThumbnail);
const submit = () => screen.getByRole('button', { name: t.add_to_queue });
const selectAll = () => screen.getByRole('checkbox', { name: t.select_all });

beforeEach(() => {
  jest.resetAllMocks();
  thumbnail.mockResolvedValue(null);
  URL.revokeObjectURL = jest.fn();
});

test('starts with eligible canvases selected, identifies the active canvas and returns document order once', async () => {
  mount();
  await waitFor(() => expect(screen.getByText('Workshop')).toBeVisible());
  expect(selectAll()).toBeChecked();
  expect(screen.getByText(sprintf(t.selected, 2))).toBeVisible();
  expect(screen.getByRole('checkbox', { name: /Unused/ })).toBeDisabled();
  expect(screen.getByText(t.no_content)).toBeVisible();
  expect(screen.getByRole('checkbox', { name: /Engraved panel/ })).toHaveAttribute('aria-current', 'true');
  expect(screen.getByText(t.current)).toBeVisible();
  fireEvent.click(screen.getByText('Engraved panel'));
  expect(selectAll()).toBePartiallyChecked();
  fireEvent.click(screen.getByText('Engraved panel'));
  await waitFor(() => expect(thumbnail.mock.calls).toEqual([['b'], ['a']]));
  fireEvent.click(submit());
  fireEvent.click(submit());
  expect(onClose.mock.calls).toEqual([[['b', 'a']]]);
});

test('clearing all prevents submission and a single tile can be queued', async () => {
  thumbnail.mockRejectedValueOnce(new Error('Preview unavailable'));
  mount();
  fireEvent.click(selectAll());
  expect(submit()).toBeDisabled();
  await waitFor(() => expect(screen.getByText(sprintf(t.selected, 0))).toBeVisible());
  fireEvent.click(screen.getByText('Outline'));
  await waitFor(() => expect(thumbnail).toHaveBeenCalledTimes(2));
  fireEvent.click(submit());
  expect(onClose).toHaveBeenCalledWith(['a']);
});

test('a document with no eligible canvases can only be dismissed', () => {
  mount([canvases[1]]);
  expect(selectAll()).toBeDisabled();
  expect(submit()).toBeDisabled();
  fireEvent.click(screen.getByRole('button', { name: lang.global.cancel }));
  expect(onClose).toHaveBeenCalledWith(null);
  expect(thumbnail).not.toHaveBeenCalled();
});

test('Escape cancels and unmount releases both visible and late thumbnails and the editor shortcut scope', async () => {
  let finish: (url: string) => void = () => {};

  thumbnail.mockResolvedValueOnce('blob:first').mockImplementationOnce(
    () =>
      new Promise((resolve) => {
        finish = resolve;
      }),
  );

  const { unmount } = mount();

  expect(shortcuts.isInBaseScope()).toBe(false);
  await waitFor(() => expect(thumbnail).toHaveBeenCalledTimes(2));
  fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape', keyCode: 27 });
  expect(onClose).toHaveBeenCalledWith(null);
  unmount();
  expect(shortcuts.isInBaseScope()).toBe(true);
  expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:first');
  await act(async () => finish('blob:late'));
  expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:late');
});
