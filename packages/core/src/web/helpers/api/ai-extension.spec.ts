const mockImportSvg = jest.fn();

jest.mock('@core/app/svgedit/operations/import/importSvg', () => mockImportSvg);

const mockWebsocket = jest.fn();

jest.mock('@core/helpers/websocket', () => mockWebsocket);

const mockWriteDataLayer = jest.fn();

jest.mock('@core/helpers/layer/layer-config-helper', () => ({
  writeDataLayer: mockWriteDataLayer,
}));

const mockGetLayerByDisplayName = jest.fn();

jest.mock('@core/app/svgedit/layer/layerManager', () => ({
  getLayerByDisplayName: (...args) => mockGetLayerByDisplayName(...args),
}));

const mockInitState = jest.fn();

jest.mock('@core/app/components/beambox/RightPanel/ConfigPanel/initState', () => mockInitState);

import { useCanvasesStore } from '@core/app/stores/canvases/canvasesStore';
import { isCanvasSwitchLocked } from '@core/app/svgedit/canvases/canvasLock';
import { notifyDocumentReplaced } from '@core/helpers/browserCopies/signals';

import aiExtension from './ai-extension';

const mockOnFocused = jest.fn();

jest.mock('@core/app/actions/tabController', () => ({
  isFocused: true,
  onFocused: (...args) => mockOnFocused(...args),
}));

const mockSend = jest.fn();

describe('test ai-extension', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockImportSvg.mockResolvedValue([document.createElementNS('http://www.w3.org/2000/svg', 'use')]);
    mockWebsocket.mockReturnValue({
      send: mockSend,
    });
  });

  test.each(['cancelled', 'empty', 'replaced', 'switched'])(
    'ignores layer settings for a %s import',
    async (outcome) => {
      aiExtension.init();

      const { onMessage } = mockWebsocket.mock.calls[0][0];

      mockGetLayerByDisplayName.mockReturnValue({
        getGroup: () => document.createElementNS('http://www.w3.org/2000/svg', 'g'),
      });
      mockImportSvg.mockImplementationOnce(async () => {
        if (outcome === 'cancelled') return undefined;

        if (outcome === 'empty') return [];

        if (outcome === 'replaced') notifyDocumentReplaced();

        if (outcome === 'switched') useCanvasesStore.setState({ activeCanvasId: 'c-back' });

        return [document.createElementNS('http://www.w3.org/2000/svg', 'use')];
      });

      await onMessage({ layerData: '{"Cut":{"name":"Cut","speed":"10","power":"20"}}', svg: '<svg/>' });
      expect(mockImportSvg).toHaveBeenCalledTimes(1);
      expect(mockGetLayerByDisplayName).not.toHaveBeenCalled();
      expect(mockWriteDataLayer).not.toHaveBeenCalled();
      expect(mockInitState).not.toHaveBeenCalled();
      expect(isCanvasSwitchLocked()).toBe(false);
    },
  );

  test('set_handler', () => {
    aiExtension.init();
    expect(mockWebsocket).toHaveBeenCalledWith({
      method: 'push-studio',
      onError: expect.any(Function),
      onFatal: expect.any(Function),
      onMessage: expect.any(Function),
      onOpen: expect.any(Function),
    });

    const { onOpen } = mockWebsocket.mock.calls[0][0];

    onOpen();
    expect(mockSend).toHaveBeenCalledTimes(1);
    expect(mockSend).toHaveBeenCalledWith('set_handler');

    expect(mockOnFocused).toHaveBeenCalledTimes(1);

    const handler = mockOnFocused.mock.calls[0][0];

    handler();
    expect(mockSend).toHaveBeenCalledTimes(2);
    expect(mockSend).toHaveBeenCalledWith('set_handler');
  });

  test('onMessage', async () => {
    aiExtension.init();
    expect(mockWebsocket).toHaveBeenCalledWith({
      method: 'push-studio',
      onError: expect.any(Function),
      onFatal: expect.any(Function),
      onMessage: expect.any(Function),
      onOpen: expect.any(Function),
    });

    const { onMessage } = mockWebsocket.mock.calls[0][0];
    // the layer showing "layer1" on the canvas being edited, whatever its key there
    const group = document.createElementNS('http://www.w3.org/2000/svg', 'g');

    mockGetLayerByDisplayName.mockImplementation((name) => (name === 'layer1' ? { getGroup: () => group } : null));

    await onMessage({
      layerData:
        '{"layer1": {"name": "layer1", "speed": "10", "power": "20"}, "gone": {"name": "gone", "speed": "1", "power": "2"}}',
      svg: 'svg',
    });
    expect(mockImportSvg).toHaveBeenCalledTimes(1);
    expect(mockImportSvg).toHaveBeenCalledWith(new Blob(['svg'], { type: 'text/plain' }), {
      importType: 'layer',
    });
    expect(mockGetLayerByDisplayName).toHaveBeenCalledWith('layer1');
    // a name with no layer on this canvas writes nothing, not another canvas's layer
    expect(mockWriteDataLayer).toHaveBeenCalledTimes(2);
    expect(mockWriteDataLayer).toHaveBeenNthCalledWith(1, group, 'speed', 10);
    expect(mockWriteDataLayer).toHaveBeenNthCalledWith(2, group, 'power', 20);
    expect(mockInitState).toHaveBeenCalledTimes(1);
  });
});
