const mockOpenMessage = jest.fn();

jest.mock('@core/app/actions/message-caller', () => ({
  __esModule: true,
  default: { openMessage: (...args: unknown[]) => mockOpenMessage(...args) },
  MessageLevel: { INFO: 'info' },
}));
jest.mock('@core/app/actions/alert-caller', () => ({ popUp: jest.fn() }));

const mockSwitchCanvas = jest.fn();

jest.mock('@core/app/svgedit/canvases/canvasManager', () => ({
  switchCanvas: (...args: unknown[]) => mockSwitchCanvas(...args),
}));
jest.mock('@core/app/svgedit/layer/layerManager', () => ({}));

import { acquireCanvasLock } from '@core/app/svgedit/canvases/canvasLock';

import { switchCanvasWithFeedback } from './utils';

describe('switchCanvasWithFeedback', () => {
  beforeEach(() => jest.clearAllMocks());

  test('says why while an import or an output holds the canvas being edited', () => {
    const release = acquireCanvasLock();

    mockSwitchCanvas.mockReturnValue(false);
    expect(switchCanvasWithFeedback('c-back')).toBe(false);
    expect(mockOpenMessage).toHaveBeenCalledWith(
      expect.objectContaining({ content: 'Finish what is running on this canvas before showing another one.' }),
    );
    release();
  });

  test('stays quiet when the switch happens, or is refused for another reason', () => {
    mockSwitchCanvas.mockReturnValue(true);
    expect(switchCanvasWithFeedback('c-back')).toBe(true);

    mockSwitchCanvas.mockReturnValue(false);
    expect(switchCanvasWithFeedback('c-back')).toBe(false);
    expect(mockOpenMessage).not.toHaveBeenCalled();
  });
});
