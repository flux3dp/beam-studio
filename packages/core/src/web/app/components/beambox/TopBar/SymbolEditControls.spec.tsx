import React from 'react';

import { act, fireEvent, render, screen } from '@testing-library/react';

import i18n from '@core/helpers/i18n';

const mockApplySymbolEdit = jest.fn();
const mockCancelSymbolEdit = jest.fn();
const mockPopUpError = jest.fn();

jest.mock('@core/app/actions/alert-caller', () => ({ popUpError: (...args: any[]) => mockPopUpError(...args) }));

jest.mock('@core/app/svgedit/symbolDef/editMode/session', () => ({
  applySymbolEdit: (...args: any[]) => mockApplySymbolEdit(...args),
  cancelSymbolEdit: (...args: any[]) => mockCancelSymbolEdit(...args),
}));

import SymbolEditControls from './SymbolEditControls';

const t = i18n.lang.symbol;

const getButton = (text: string) => screen.getByText(text).closest('button')!;

describe('test SymbolEditControls', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  test('Cancel cancels the edit', () => {
    render(<SymbolEditControls />);

    fireEvent.click(getButton(t.cancel_edit));

    expect(mockCancelSymbolEdit).toHaveBeenCalledTimes(1);
    expect(mockApplySymbolEdit).not.toHaveBeenCalled();
  });

  test('Apply applies the edit and disables Cancel until it is done', async () => {
    let finish: (value: boolean) => void = () => {};

    mockApplySymbolEdit.mockReturnValue(new Promise<boolean>((resolve) => (finish = resolve)));
    render(<SymbolEditControls />);

    fireEvent.click(getButton(t.apply));

    expect(mockApplySymbolEdit).toHaveBeenCalledTimes(1);
    expect(getButton(t.cancel_edit)).toBeDisabled();

    await act(async () => finish(true));

    expect(getButton(t.cancel_edit)).not.toBeDisabled();
  });

  test('an unexpected failure of Apply is reported and Cancel becomes available again', async () => {
    mockApplySymbolEdit.mockRejectedValue(new Error('boom'));
    render(<SymbolEditControls />);

    await act(async () => fireEvent.click(getButton(t.apply)));

    expect(mockPopUpError).toHaveBeenCalledTimes(1);
    expect(mockPopUpError.mock.calls[0][0].message).toContain('boom');
    expect(getButton(t.cancel_edit)).not.toBeDisabled();
  });
});
