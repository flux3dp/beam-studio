import React from 'react';

import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';

import en from '@core/app/lang/en';
import { clearEvents, recentEvents, saveEvent } from '@core/helpers/error/recentErrors';
import { captureEvent, supportText } from '@core/helpers/error/supportEvent';

jest.mock('./Help', () => ({ Help: ({ code }: { code: number }) => <span data-testid="help">{code}</span> }));

import RecentErrors from './index';

const { recent_errors: labels } = en;
const event = captureEvent({ message: en.support.receipt.start_unknown, technicalDetail: 'TIMEOUT' }, en)!;
const writeText = jest.fn();
const clipboard = Object.getOwnPropertyDescriptor(navigator, 'clipboard');

describe('Recent Errors', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText } });
    saveEvent(event);
  });

  afterEach(() => {
    cleanup();
    clearEvents();

    if (clipboard) Object.defineProperty(navigator, 'clipboard', clipboard);
    else Reflect.deleteProperty(navigator, 'clipboard');
  });

  test('searches by code, outcome or model and avoids numeric matches in other fields', () => {
    saveEvent({ captured: 1, issues: [{ code: 844 }], model: 'fbb2', time: event.time + 1, total: 830 });
    render(<RecentErrors onClose={jest.fn()} />);

    const input = screen.getByRole('textbox', { name: en.noun_project_panel.search });
    const search = (value: string) => fireEvent.change(input, { target: { value } });

    expect(screen.getAllByRole('article')).toHaveLength(2);
    for (const query of ['830', ' #830 ', labels.start_unknown.toUpperCase()]) {
      search(query);
      expect(screen.getByRole('article')).toHaveAccessibleName(/^#830/);
    }
    search('beambox');
    expect(screen.getByRole('article')).toHaveAccessibleName(/^#844/);
    search('#920');
    expect(screen.getByText(labels.empty)).toBeInTheDocument();
    expect(recentEvents()).toHaveLength(2);
  });

  test('copies the selected support report and both preview fields independently', async () => {
    render(<RecentErrors onClose={jest.fn()} />);

    const { body, subject } = supportText(event);

    fireEvent.click(screen.getByRole('button', { name: labels.copy }));
    expect(await screen.findByText(en.beamy.copied)).toBeInTheDocument();
    fireEvent.click(screen.getByText(labels.preview));
    for (const label of [labels.subject, labels.message]) {
      fireEvent.click(screen.getByRole('button', { name: en.topbar.menu.copy + ' · ' + label }));
    }
    await waitFor(() => expect(screen.getAllByText(en.beamy.copied)).toHaveLength(3));
    expect(writeText.mock.calls).toEqual([[body], [subject], [body]]);
  });

  test('offers selectable text when clipboard access is denied', async () => {
    writeText.mockRejectedValueOnce(new Error('denied'));
    render(<RecentErrors onClose={jest.fn()} />);
    await waitFor(() => expect(screen.getByRole('dialog')).toContainElement(document.activeElement as HTMLElement));
    fireEvent.click(screen.getByRole('button', { name: labels.copy }));

    const field = await screen.findByRole<HTMLTextAreaElement>('textbox', { name: labels.copy });

    expect(field).toHaveValue(supportText(event).body);
    expect(field).toHaveAttribute('readonly');
    await waitFor(() => expect(field).toHaveFocus());
    expect(field.selectionStart).toBe(0);
    expect(field.selectionEnd).toBe(field.value.length);
    expect(screen.queryByText(en.beamy.copied)).toBeNull();
  });

  test('cancel preserves history, confirmation removes it on reopen', async () => {
    const { unmount } = render(<RecentErrors onClose={jest.fn()} />);
    const clear = screen.getByRole('button', { name: labels.clear });

    fireEvent.click(clear);
    fireEvent.click(await screen.findByRole('button', { name: en.alert.cancel }));
    expect(recentEvents()).toHaveLength(1);
    fireEvent.click(clear);

    // The test build of rc-dialog gives every modal the same aria-labelledby id.
    const confirmation = (await screen.findByText(labels.confirm)).closest<HTMLElement>('[role="dialog"]')!;

    fireEvent.click(within(confirmation).getByRole('button', { name: labels.clear }));
    await waitFor(() => expect(clear).toBeDisabled());
    unmount();
    render(<RecentErrors onClose={jest.fn()} />);
    expect(screen.queryByRole('article')).toBeNull();
    expect(recentEvents()).toEqual([]);
  });
});
