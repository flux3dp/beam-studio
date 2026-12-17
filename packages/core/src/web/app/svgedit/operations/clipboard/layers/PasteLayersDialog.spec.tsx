import React from 'react';

import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { sprintf } from 'sprintf-js';

import { BatchCommand } from '@core/app/svgedit/history/history';
import { useHistoryStore } from '@core/app/svgedit/history/historyStore';
import undoManager from '@core/app/svgedit/history/undoManager';
import { undo } from '@core/app/svgedit/history/utils';
import i18n from '@core/helpers/i18n';

jest.mock('@core/app/svgedit/history/undoManager', () => ({ getLastCommand: jest.fn() }));
jest.mock('@core/app/svgedit/history/utils', () => ({ undo: jest.fn() }));
jest.mock('@core/helpers/hooks/useNewShortcutsScope', () => jest.fn());

import PasteLayersDialog, { PasteResult } from './PasteLayersDialog';
import type { PastePlan } from './plan';

const plan: PastePlan = {
  destination: 'Back',
  layers: [
    {
      color: '#333333',
      group: document.createElementNS('http://www.w3.org/2000/svg', 'g'),
      items: [
        {
          bounds: { height: 10, width: 10, x: 0, y: 0 },
          element: document.createElementNS('http://www.w3.org/2000/svg', 'rect'),
        },
      ],
      name: 'Frame',
      settings: { dpi: 'high', power: 12.34, repeat: 3, speed: 78.9 },
      target: 'Frame copy',
    },
  ],
  overlap: true,
  source: 'Front',
};

const t = i18n.lang.paste_layers;

beforeEach(() => {
  jest.clearAllMocks();
});

it('explains renaming, shows full precision on demand and accepts only one confirmation', async () => {
  const onConfirm = jest.fn().mockResolvedValue(undefined);
  const onClose = jest.fn();

  render(<PasteLayersDialog onClose={onClose} onConfirm={onConfirm} plan={plan} />);
  await waitFor(() => expect(screen.getByText(t.title)).toHaveFocus());
  expect(screen.getByText('Frame copy')).toBeVisible();
  expect(screen.getByText(t.rename)).toBeVisible();
  fireEvent.keyDown(screen.getByText(t.title), { key: 'Enter' });
  expect(onConfirm).not.toHaveBeenCalled();
  fireEvent.click(screen.getByText(t.settings));
  expect(screen.getByText(/12.34%/)).toBeVisible();
  expect(screen.getByText(/78.9 mm\/s/)).toBeVisible();
  expect(screen.getByText('500 DPI')).toBeVisible();

  const confirm = screen.getByRole('button', { name: sprintf(t.confirm, 1) });

  fireEvent.click(confirm);
  fireEvent.click(confirm);
  expect(onConfirm).toHaveBeenCalledTimes(1);
  expect(confirm).toBeDisabled();
  expect(onClose).not.toHaveBeenCalled();
});

it('uses the native cancel action without confirming', () => {
  const onConfirm = jest.fn();
  const onClose = jest.fn();

  render(<PasteLayersDialog onClose={onClose} onConfirm={onConfirm} plan={plan} />);
  fireEvent.click(screen.getByRole('button', { name: i18n.lang.global.cancel }));
  expect(onClose).toHaveBeenCalledTimes(1);
  expect(onConfirm).not.toHaveBeenCalled();
});

it('removes the undo action immediately after another history step', () => {
  const batch = new BatchCommand();
  const { version } = useHistoryStore.getState();

  jest.mocked(undoManager.getLastCommand).mockReturnValue(batch);
  render(<PasteResult command={batch} plan={plan} version={version} />);
  fireEvent.click(screen.getByRole('button', { name: i18n.lang.global.editing.undo }));
  expect(undo).toHaveBeenCalledWith({ checkFocus: false });
  act(() => useHistoryStore.setState({ version: version + 1 }));
  expect(screen.queryByRole('button')).toBeNull();
});
