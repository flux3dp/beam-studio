import alertCaller from '@core/app/actions/alert-caller';
import autoSaveHelper from '@core/helpers/auto-save-helper';
import i18n from '@core/helpers/i18n';
import fileSystem from '@core/implementations/fileSystem';

import { showBeamOpenFailure } from './showBeamOpenFailure';

jest.mock('@core/app/actions/alert-caller', () => ({ popUp: jest.fn(), popUpError: jest.fn() }));
jest.mock('@core/helpers/auto-save-helper', () => ({ getConfig: jest.fn() }));
jest.mock('@core/helpers/is-web', () => () => false);
jest.mock('@core/implementations/fileSystem', () => ({ openFolder: jest.fn() }));

describe('desktop project recovery', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    jest.mocked(autoSaveHelper.getConfig).mockReturnValue({
      directory: '/custom/Auto Save',
      enabled: false,
      fileNumber: 3,
      timeInterval: 10,
    });
  });

  it.each(['empty', 'unreadable'] as const)('offers a folder action for an %s project', async (reason) => {
    jest.mocked(fileSystem.openFolder).mockResolvedValue(true);
    showBeamOpenFailure(reason);

    const { buttons, caption, message } = jest.mocked(alertCaller.popUp).mock.calls[0][0];

    expect(alertCaller.popUp).toHaveBeenCalledTimes(1);
    expect(caption).toBe(
      reason === 'empty' ? i18n.lang.support.recover.empty : i18n.lang.project_templates.open_failed,
    );
    expect(message).toEqual(expect.stringContaining('Save As'));
    expect(buttons?.[1]).toMatchObject({ autoFocus: true, isDismiss: true, label: i18n.lang.alert.close });
    expect(buttons?.[1].onClick).toBeUndefined();
    expect(buttons?.[0].label).toBe(i18n.lang.autosave.open_current_folder);
    expect(autoSaveHelper.getConfig).not.toHaveBeenCalled();

    await buttons?.[0].onClick?.();

    expect(fileSystem.openFolder).toHaveBeenCalledWith('/custom/Auto Save');
    expect(alertCaller.popUpError).not.toHaveBeenCalled();
  });

  it('reports an unavailable folder only after an explicit attempt to open it', async () => {
    jest.mocked(fileSystem.openFolder).mockResolvedValue(false);
    showBeamOpenFailure('unreadable');
    expect(alertCaller.popUpError).not.toHaveBeenCalled();

    await jest.mocked(alertCaller.popUp).mock.calls[0][0].buttons?.[0].onClick?.();

    expect(alertCaller.popUpError).toHaveBeenCalledWith({ message: i18n.lang.autosave.cannot_open_folder });
  });
});
