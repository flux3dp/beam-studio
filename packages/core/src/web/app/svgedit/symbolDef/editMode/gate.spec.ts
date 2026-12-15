const mockOpenMessage = jest.fn();

jest.mock('@core/app/actions/message-caller', () => ({
  MessageLevel: { INFO: 3 },
  openMessage: (...args: any[]) => mockOpenMessage(...args),
}));

import { blockedBySymbolEdit, checkMenuActionInSymbolEdit } from './gate';
import { useSymbolEditStore } from './store';

describe('symbol edit gate', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  test('lets everything through outside the edit mode', () => {
    expect(checkMenuActionInSymbolEdit('SAVE_SCENE')).toBe(true);
    expect(blockedBySymbolEdit()).toBe(false);
    expect(mockOpenMessage).not.toHaveBeenCalled();
  });

  test('allows only listed menu actions while editing', () => {
    useSymbolEditStore.setState({ info: { defId: 'd', library: false, name: 'Badge' } });

    expect(checkMenuActionInSymbolEdit('UNDO')).toBe(true);
    expect(checkMenuActionInSymbolEdit('PASTE')).toBe(true);
    expect(mockOpenMessage).not.toHaveBeenCalled();

    ['SAVE_SCENE', 'OPEN', 'EXPORT_SVG', 'DOCUMENT_SETTING', 'SYMBOLS_IN_FILE', 'UNKNOWN_ITEM'].forEach((id) => {
      expect(checkMenuActionInSymbolEdit(id)).toBe(false);
    });
    expect(mockOpenMessage).toHaveBeenCalledTimes(6);
    expect(blockedBySymbolEdit()).toBe(true);
  });
});
