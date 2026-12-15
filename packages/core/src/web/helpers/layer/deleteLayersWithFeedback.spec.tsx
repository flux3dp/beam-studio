import { act, fireEvent, render } from '@testing-library/react';

import { useHistoryStore } from '@core/app/svgedit/history/historyStore';

const mockDeleteLayers = jest.fn();

jest.mock('./deleteLayer', () => ({
  deleteLayers: (...args: any[]) => mockDeleteLayers(...args),
}));

const mockTogglePresprayArea = jest.fn();

jest.mock('@core/app/actions/canvas/prespray-area', () => ({
  togglePresprayArea: () => mockTogglePresprayArea(),
}));

const mockOpenMessage = jest.fn();
const mockCloseMessage = jest.fn();

jest.mock('@core/app/actions/message-caller', () => ({
  __esModule: true,
  default: {
    closeMessage: (...args: any[]) => mockCloseMessage(...args),
    openMessage: (...args: any[]) => mockOpenMessage(...args),
  },
  MessageLevel: { INFO: 3 },
}));

const mockGetNextUndoCommand = jest.fn();

jest.mock('@core/app/svgedit/history/undoManager', () => ({
  getNextUndoCommand: () => mockGetNextUndoCommand(),
}));

const mockUndo = jest.fn();

jest.mock('@core/app/svgedit/history/utils', () => ({
  undo: (...args: any[]) => mockUndo(...args),
}));

jest.mock('@core/app/svgedit/layer/layerManager', () => ({
  getCurrentLayerName: () => 'Layer 2',
}));

import {
  DELETE_LAYER_MESSAGE_DURATION,
  DELETE_LAYER_MESSAGE_KEY,
  deleteLayersWithFeedback,
} from './deleteLayersWithFeedback';

const bumpHistory = () => act(() => useHistoryStore.setState((state) => ({ version: state.version + 1 })));

describe('deleteLayersWithFeedback', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    jest.useFakeTimers();
  });

  afterEach(() => {
    // close any message left open so module state does not leak between tests
    jest.runOnlyPendingTimers();
    jest.useRealTimers();
  });

  test('one layer: shows the layer name, keeps the message for 8 seconds, then closes it', async () => {
    const cmd = { id: 'cmd' };

    mockDeleteLayers.mockReturnValue({ cmd, deletedNames: ['Layer 1'] });
    await deleteLayersWithFeedback(['Layer 1']);

    expect(mockDeleteLayers).toHaveBeenCalledWith(['Layer 1']);
    expect(mockTogglePresprayArea).toHaveBeenCalledTimes(1);
    expect(mockOpenMessage).toHaveBeenCalledTimes(1);

    const args = mockOpenMessage.mock.calls[0][0];

    expect(args).toMatchObject({ duration: 0, key: DELETE_LAYER_MESSAGE_KEY, level: 3 });

    const { getByRole, getByText } = render(args.content);

    expect(getByText('Deleted layer “Layer 1”')).toBeInTheDocument();
    expect(getByRole('button', { name: 'Undo' })).toBeInTheDocument();

    jest.advanceTimersByTime(DELETE_LAYER_MESSAGE_DURATION - 1);
    expect(mockCloseMessage).not.toHaveBeenCalled();
    jest.advanceTimersByTime(1);
    expect(mockCloseMessage).toHaveBeenCalledWith(DELETE_LAYER_MESSAGE_KEY);
  });

  test('several layers: shows the count', async () => {
    mockDeleteLayers.mockReturnValue({ cmd: {}, deletedNames: ['A', 'B', 'C'] });
    await deleteLayersWithFeedback(['A', 'B', 'C']);

    const { getByText } = render(mockOpenMessage.mock.calls[0][0].content);

    expect(getByText('Deleted 3 layers')).toBeInTheDocument();
  });

  test('nothing deleted: no message', async () => {
    mockDeleteLayers.mockReturnValue({ cmd: null, deletedNames: [] });
    await deleteLayersWithFeedback(['Missing']);

    expect(mockTogglePresprayArea).toHaveBeenCalledTimes(1);
    expect(mockOpenMessage).not.toHaveBeenCalled();
  });

  test('Undo reverts the deletion when it is still the latest step', async () => {
    const cmd = { id: 'cmd' };

    mockDeleteLayers.mockReturnValue({ cmd, deletedNames: ['Layer 1'] });
    mockGetNextUndoCommand.mockReturnValue(cmd);
    await deleteLayersWithFeedback(['Layer 1']);

    const { getByRole } = render(mockOpenMessage.mock.calls[0][0].content);

    fireEvent.click(getByRole('button', { name: 'Undo' }));
    expect(mockUndo).toHaveBeenCalledTimes(1);
    expect(mockUndo).toHaveBeenCalledWith({ checkFocus: false, checkShortCutsScope: false });
    expect(mockCloseMessage).toHaveBeenCalledWith(DELETE_LAYER_MESSAGE_KEY);
  });

  test('Undo does nothing but close when another step is on top', async () => {
    mockDeleteLayers.mockReturnValue({ cmd: { id: 'cmd' }, deletedNames: ['Layer 1'] });
    mockGetNextUndoCommand.mockReturnValue({ id: 'other' });
    await deleteLayersWithFeedback(['Layer 1']);

    const { getByRole } = render(mockOpenMessage.mock.calls[0][0].content);

    fireEvent.click(getByRole('button', { name: 'Undo' }));
    expect(mockUndo).not.toHaveBeenCalled();
    expect(mockCloseMessage).toHaveBeenCalledWith(DELETE_LAYER_MESSAGE_KEY);
  });

  test('any later history change closes the message at once', async () => {
    mockDeleteLayers.mockReturnValue({ cmd: {}, deletedNames: ['Layer 1'] });
    await deleteLayersWithFeedback(['Layer 1']);
    expect(mockCloseMessage).not.toHaveBeenCalled();

    bumpHistory();
    expect(mockCloseMessage).toHaveBeenCalledTimes(1);

    // unsubscribed: further changes and the old timer do nothing more
    bumpHistory();
    jest.advanceTimersByTime(DELETE_LAYER_MESSAGE_DURATION);
    expect(mockCloseMessage).toHaveBeenCalledTimes(1);
  });

  test('a second deletion replaces the message and restarts the full 8 seconds', async () => {
    mockDeleteLayers.mockReturnValue({ cmd: {}, deletedNames: ['Layer 1'] });
    await deleteLayersWithFeedback(['Layer 1']);
    jest.advanceTimersByTime(5000);

    mockDeleteLayers.mockReturnValue({ cmd: {}, deletedNames: ['Layer 2'] });
    await deleteLayersWithFeedback(['Layer 2']);
    expect(mockOpenMessage).toHaveBeenCalledTimes(2);
    expect(mockOpenMessage.mock.calls[1][0].key).toBe(DELETE_LAYER_MESSAGE_KEY);

    jest.advanceTimersByTime(5000);
    expect(mockCloseMessage).not.toHaveBeenCalled();
    jest.advanceTimersByTime(DELETE_LAYER_MESSAGE_DURATION - 5000);
    expect(mockCloseMessage).toHaveBeenCalledTimes(1);
  });

  test('focus on Undo moves to the current layer menu button when the message closes', async () => {
    document.body.innerHTML =
      '<div id="layerlist"><div class="layer-item" data-layer="Layer 2">' +
      '<button aria-haspopup="menu" id="menu-btn" type="button"></button></div></div>';
    mockDeleteLayers.mockReturnValue({ cmd: {}, deletedNames: ['Layer 1'] });
    await deleteLayersWithFeedback(['Layer 1']);

    const { getByRole } = render(mockOpenMessage.mock.calls[0][0].content);

    getByRole('button', { name: 'Undo' }).focus();
    jest.advanceTimersByTime(DELETE_LAYER_MESSAGE_DURATION);
    expect(document.getElementById('menu-btn')).toHaveFocus();
  });
});
