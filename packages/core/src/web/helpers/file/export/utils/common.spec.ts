const mockPopUp = jest.fn();

jest.mock('@core/app/actions/alert-caller', () => ({
  popById: jest.fn(),
  popUp: (...args: unknown[]) => mockPopUp(...args),
}));

const mockGetHasUnsavedChanges = jest.fn();
const mockGetName = jest.fn();

jest.mock('@core/app/svgedit/currentFileManager', () => ({
  getHasUnsavedChanges: () => mockGetHasUnsavedChanges(),
  getName: () => mockGetName(),
}));

const mockSaveFile = jest.fn();

jest.mock('../handlers/save', () => ({ saveFile: () => mockSaveFile() }));
jest.mock('@core/helpers/symbol-helper/symbolMaker', () => ({ switchImageSymbolForAll: jest.fn() }));

import {
  cancelDiscardIntent,
  notifyDocumentReplaced,
  subscribeDocumentSignals,
} from '@core/helpers/browserCopies/signals';

import { toggleUnsavedChangedDialog } from './common';

describe('toggleUnsavedChangedDialog', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockGetHasUnsavedChanges.mockReturnValue(true);
    mockGetName.mockReturnValue('cat-coaster');
    window.location.hash = '#/studio/beambox';
  });

  const answer = async (label: string) => {
    const promise = toggleUnsavedChangedDialog();

    expect(mockPopUp).toHaveBeenCalledTimes(1);
    mockPopUp.mock.calls[0][0].buttons.find((button: { label: string }) => button.label === label).onClick();

    return promise;
  };

  it('names the document in the caption and keeps Save as the only primary button', () => {
    toggleUnsavedChangedDialog();

    const { buttons, caption, footerLayout, message } = mockPopUp.mock.calls[0][0];

    expect(caption).toBe('Save changes to “cat-coaster”?');
    expect(message).toBe('If you continue without saving, your changes will be lost.');
    expect(footerLayout).toBe('stack-below-600');
    expect(buttons.map(({ label }: { label: string }) => label)).toEqual(["Don't Save", 'Save', 'Cancel']);
    expect(buttons[0].isLeft).toBe(true);
    expect(buttons.filter(({ className }: { className?: string }) => className?.includes('primary'))).toEqual([
      buttons[1],
    ]);
    expect(buttons[1].autoFocus).toBe(true);
    expect(buttons[1].isLeft).toBeFalsy();
    expect(buttons[2].isDismiss).toBe(true);
  });

  it('calls an unnamed document Untitled', () => {
    mockGetName.mockReturnValue(null);
    toggleUnsavedChangedDialog();

    expect(mockPopUp.mock.calls[0][0].caption).toBe('Save changes to “Untitled”?');
  });

  it('resolves false on Esc', async () => {
    const promise = toggleUnsavedChangedDialog();

    mockPopUp.mock.calls[0][0].onClose();
    await expect(promise).resolves.toBe(false);
  });

  it('resolves true right away when there is nothing to save', async () => {
    mockGetHasUnsavedChanges.mockReturnValue(false);

    await expect(toggleUnsavedChangedDialog()).resolves.toBe(true);
    expect(mockPopUp).not.toHaveBeenCalled();
  });

  it('resolves true after a successful save', async () => {
    mockSaveFile.mockResolvedValue(true);

    await expect(answer('Save')).resolves.toBe(true);
    expect(mockSaveFile).toHaveBeenCalledTimes(1);
  });

  it('resolves false when the save is cancelled or fails', async () => {
    mockSaveFile.mockResolvedValue(false);

    await expect(answer('Save')).resolves.toBe(false);
  });

  it("resolves true for Don't Save and false for Cancel", async () => {
    await expect(answer("Don't Save")).resolves.toBe(true);
    mockPopUp.mockClear();
    await expect(answer('Cancel')).resolves.toBe(false);
    expect(mockSaveFile).not.toHaveBeenCalled();
  });

  it("lets only Don't Save retire the web draft of the replaced document", async () => {
    const replaced: unknown[] = [];

    // an earlier test's Don't Save
    cancelDiscardIntent();

    const off = subscribeDocumentSignals((signal) => signal.type === 'replaced' && replaced.push(signal));

    await answer('Cancel');
    notifyDocumentReplaced();
    mockPopUp.mockClear();
    await answer("Don't Save");
    notifyDocumentReplaced();
    off();

    expect(replaced).toEqual([
      { discarded: false, type: 'replaced' },
      { discarded: true, type: 'replaced' },
    ]);
  });
});
