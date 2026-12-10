const mockOpenMessage = jest.fn();

jest.mock('@core/app/actions/message-caller', () => ({
  __esModule: true,
  default: { openMessage: (...args: unknown[]) => mockOpenMessage(...args) },
  MessageLevel: { INFO: 3 },
}));

import notifyTextMovedToPathLayers, { formatLayerNames } from './notifyTextMovedToPathLayers';

describe('formatLayerNames', () => {
  test('quotes and joins names for the language', () => {
    expect(formatLayerNames(['Cut'], 'en')).toBe('“Cut”');
    expect(formatLayerNames(['Cut', 'Engrave'], 'en')).toBe('“Cut” and “Engrave”');
    expect(formatLayerNames(['切割'], 'zh-tw')).toBe('「切割」');
    expect(formatLayerNames(['切割', '雕刻'], 'zh-tw')).toBe('「切割」和「雕刻」');
  });

  test('layer names are kept literally', () => {
    expect(formatLayerNames(['<b>100%</b>'], 'en')).toBe('“<b>100%</b>”');
  });
});

describe('notifyTextMovedToPathLayers', () => {
  beforeEach(() => jest.resetAllMocks());

  test('nothing moved: no message', () => {
    notifyTextMovedToPathLayers([]);
    expect(mockOpenMessage).not.toHaveBeenCalled();
  });

  test('a layer name with a percent sign is not treated as a placeholder', () => {
    notifyTextMovedToPathLayers(['50% power']);
    expect(mockOpenMessage).toHaveBeenCalledWith({
      content: 'Text moved to “50% power” and now uses the destination layer settings.',
      duration: 6,
      key: 'text-moved-to-path-layers',
      level: 3,
    });
  });
});
