const mockPopUp = jest.fn();

jest.mock('@core/app/actions/alert-caller', () => ({ popUp: (...args: unknown[]) => mockPopUp(...args) }));

const mockAddDialogComponent = jest.fn();

jest.mock('@core/app/actions/dialog-controller', () => ({
  addDialogComponent: (...args: unknown[]) => mockAddDialogComponent(...args),
  isIdExist: () => false,
  popDialogById: jest.fn(),
}));
jest.mock('./PassThrough', () => () => null);
jest.mock('./PassThroughContext', () => ({ PassThroughProvider: ({ children }: any) => children }));

import { useCanvasesStore } from '@core/app/stores/canvases/canvasesStore';

import { showPassThrough } from '.';

describe('showPassThrough', () => {
  beforeEach(() => jest.clearAllMocks());

  test('opens for a single-canvas document', () => {
    showPassThrough();

    expect(mockAddDialogComponent).toHaveBeenCalledTimes(1);
    expect(mockPopUp).not.toHaveBeenCalled();
  });

  test('says it needs one canvas, and opens nothing, for a multi-canvas document', async () => {
    const onClose = jest.fn();

    useCanvasesStore.setState({
      canvases: [
        { id: 'c0', name: 'Front' },
        { id: 'c-back', name: 'Back' },
      ],
    });
    await showPassThrough(onClose);

    expect(mockAddDialogComponent).not.toHaveBeenCalled();
    expect(mockPopUp).toHaveBeenCalledWith({
      message:
        'Passthrough works only in a document with one canvas. To use Passthrough on this design, copy it into a new document.',
    });
    expect(onClose).toHaveBeenCalled();
  });
});
