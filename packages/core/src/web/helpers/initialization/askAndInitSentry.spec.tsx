import React, { useEffect } from 'react';

import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';

import Dialog from '@core/app/components/dialogs/Dialog';
import { DialogContextProvider } from '@core/app/contexts/DialogContext';
import i18n from '@core/helpers/i18n';
import storage from '@core/implementations/storage';

import sentryHelper from '../sentry-helper';

import { askAndInitSentry } from './askAndInitSentry';

jest.mock('../sentry-helper', () => ({ initSentry: jest.fn() }));

const t = i18n.lang.beambox.popup.sentry;
const onReady = jest.fn();

const EditorEntry = () => {
  useEffect(() => {
    void askAndInitSentry().then(onReady);
  }, []);

  return null;
};

const enterEditor = () =>
  render(
    <DialogContextProvider>
      <Dialog />
      <EditorEntry />
    </DialogContextProvider>,
  );

describe('askAndInitSentry', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    storage.set('enable-sentry', null);
  });

  it.each([true, false])('respects a stored %s without opening the card', async (enabled) => {
    storage.set('enable-sentry', enabled);
    enterEditor();
    await waitFor(() => expect(onReady).toHaveBeenCalledTimes(1));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(storage.get('enable-sentry')).toBe(enabled);
    expect(sentryHelper.initSentry).not.toHaveBeenCalled();
  });

  it.each([
    { enabled: true, label: t.send_reports },
    { enabled: false, label: t.dont_send },
  ])('waits for an explicit "$label" before continuing startup', async ({ enabled, label }) => {
    enterEditor();

    const dialog = await screen.findByRole('dialog', { name: t.title });
    const controls = within(dialog);
    const wrap = dialog.closest('.ant-modal-wrap')!;

    await waitFor(() => expect(dialog).toBeVisible());
    expect(controls.getAllByRole('button')).toHaveLength(2);
    expect(controls.getByRole('button', { name: t.dont_send })).not.toHaveFocus();
    expect(controls.getByRole('button', { name: t.send_reports })).not.toHaveFocus();
    fireEvent.keyDown(dialog, { key: 'Escape', keyCode: 27 });
    fireEvent.mouseDown(wrap);
    fireEvent.mouseUp(wrap);
    fireEvent.click(wrap);
    expect(dialog).toBeVisible();
    expect(storage.get('enable-sentry')).toBeNull();
    expect(onReady).not.toHaveBeenCalled();
    expect(sentryHelper.initSentry).not.toHaveBeenCalled();

    fireEvent.click(controls.getByRole('button', { name: label }));
    await waitFor(() => expect(onReady).toHaveBeenCalledTimes(1));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(storage.get('enable-sentry')).toBe(enabled);
    expect(sentryHelper.initSentry).toHaveBeenCalledTimes(enabled ? 1 : 0);
  });

  it('leaves an unanswered question for the next editor entry', async () => {
    const view = enterEditor();

    await screen.findByRole('dialog', { name: t.title });
    view.unmount();
    expect(storage.get('enable-sentry')).toBeNull();
    expect(onReady).not.toHaveBeenCalled();
    enterEditor();

    const reopened = await screen.findByRole('dialog', { name: t.title });

    await waitFor(() => expect(reopened).toBeVisible());
  });
});
