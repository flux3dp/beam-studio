const mockPopUp = jest.fn();

jest.mock('@core/app/actions/alert-caller', () => ({ popUp: (...args: any[]) => mockPopUp(...args) }));

const mockApply = jest.fn();
const mockCancel = jest.fn();
const mockIsDirty = jest.fn();

jest.mock('./session', () => ({
  applySymbolEdit: () => mockApply(),
  cancelSymbolEdit: () => mockCancel(),
  isSymbolEditDirty: () => mockIsDirty(),
}));

import { confirmLeaveSymbolEdit } from './leave';
import { useSymbolEditStore } from './store';

const answer = (index: number) => {
  mockPopUp.mockImplementationOnce(({ callbacks }) => callbacks[index]());
};

describe('confirmLeaveSymbolEdit', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    useSymbolEditStore.setState({ info: { defId: 'd', library: false, name: 'Badge' } });
    mockIsDirty.mockReturnValue(true);
  });

  test('passes outside the edit mode', async () => {
    useSymbolEditStore.setState({ info: null });

    await expect(confirmLeaveSymbolEdit()).resolves.toBe(true);
    expect(mockPopUp).not.toHaveBeenCalled();
  });

  test('leaves without asking when nothing changed', async () => {
    mockIsDirty.mockReturnValue(false);

    await expect(confirmLeaveSymbolEdit()).resolves.toBe(true);
    expect(mockCancel).toHaveBeenCalledTimes(1);
    expect(mockPopUp).not.toHaveBeenCalled();
  });

  test('apply', async () => {
    mockApply.mockResolvedValue(true);
    answer(0);

    await expect(confirmLeaveSymbolEdit()).resolves.toBe(true);
    expect(mockApply).toHaveBeenCalledTimes(1);
  });

  test('apply that cannot be done keeps the user in the edit mode', async () => {
    mockApply.mockResolvedValue(false);
    answer(0);

    await expect(confirmLeaveSymbolEdit()).resolves.toBe(false);
  });

  test('discard', async () => {
    answer(1);

    await expect(confirmLeaveSymbolEdit()).resolves.toBe(true);
    expect(mockCancel).toHaveBeenCalledTimes(1);
  });

  test('keep editing and Esc stop the caller', async () => {
    answer(2);
    await expect(confirmLeaveSymbolEdit()).resolves.toBe(false);

    mockPopUp.mockImplementationOnce(({ onClose }) => onClose());
    await expect(confirmLeaveSymbolEdit()).resolves.toBe(false);
    expect(mockApply).not.toHaveBeenCalled();
    expect(mockCancel).not.toHaveBeenCalled();
  });
});
