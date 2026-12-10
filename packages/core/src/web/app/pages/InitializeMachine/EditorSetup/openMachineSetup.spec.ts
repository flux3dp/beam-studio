const mockShowEditorMachineSetup = jest.fn();

jest.mock(
  './loadEditorMachineSetup',
  () => () => Promise.resolve({ showEditorMachineSetup: (...args: unknown[]) => mockShowEditorMachineSetup(...args) }),
);

const mockToggleUnsavedChangedDialog = jest.fn();

jest.mock('@core/helpers/file/export', () => ({
  toggleUnsavedChangedDialog: (...args: unknown[]) => mockToggleUnsavedChangedDialog(...args),
}));

import { openMachineSetup, openRoutedSetup } from './openMachineSetup';

describe('openMachineSetup', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  test('in the editor: opens over the drawing, with no save question and no change of page', async () => {
    window.location.hash = '#/studio/beambox';
    await openMachineSetup();

    expect(mockShowEditorMachineSetup).toHaveBeenCalledTimes(1);
    expect(mockToggleUnsavedChangedDialog).not.toHaveBeenCalled();
    expect(window.location.hash).toBe('#/studio/beambox');
  });

  test.each([
    [true, '#/initialize/connect/select-machine-model'],
    [false, '#/studio/welcome'],
  ])('elsewhere: the full-page setup as before, after the unsaved-changes check (%p)', async (passes, hash) => {
    window.location.hash = '#/studio/welcome';
    mockToggleUnsavedChangedDialog.mockResolvedValue(passes);
    await openMachineSetup();

    expect(mockShowEditorMachineSetup).not.toHaveBeenCalled();
    expect(mockToggleUnsavedChangedDialog).toHaveBeenCalledTimes(1);
    expect(window.location.hash).toBe(hash);
  });

  test('the full-page setup can start on a given page (a Promark chosen in the editor)', async () => {
    window.location.hash = '#/studio/beambox';
    mockToggleUnsavedChangedDialog.mockResolvedValue(true);
    await openRoutedSetup('#/initialize/connect/connect-usb?model=fpm1');

    expect(window.location.hash).toBe('#/initialize/connect/connect-usb?model=fpm1');
  });
});
