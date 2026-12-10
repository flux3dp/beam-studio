import React from 'react';

import { fireEvent, render } from '@testing-library/react';

const mockEndPreviewMode = jest.fn();

jest.mock('@core/helpers/device/camera/previewMode', () => ({
  endPreviewMode: (...args: any[]) => mockEndPreviewMode(...args),
  handlePreviewClick: jest.fn(),
}));

jest.mock('@core/app/actions/beambox/constant', () => ({ adorModels: new Set(['ado1']) }));
jest.mock('@core/app/actions/beambox/preview-mode-background-drawer', () => ({ clear: jest.fn() }));
jest.mock('@core/app/actions/beambox/preview-mode-controller', () => ({ switchPreviewMode: jest.fn() }));
jest.mock('@core/app/stores/beambox-store', () => ({ emitShowCropper: jest.fn() }));
jest.mock('@core/app/svgedit/selection', () => ({ clearSelection: jest.fn() }));
jest.mock('@core/helpers/hooks/useWorkarea', () => () => 'fbm1');
jest.mock('@core/helpers/locale-helper', () => ({ isNorthAmerica: false }));

const mockCameraPreviewState = jest.fn();

jest.mock('@core/app/stores/cameraPreview', () => ({
  setCameraPreviewState: jest.fn(),
  useCameraPreviewStore: () => mockCameraPreviewState(),
}));

const mockCanvasState = { mode: 1, mouseMode: 'select' };

jest.mock('@core/app/stores/canvas/canvasStore', () => ({
  useCanvasStore: (selector: (state: any) => any) => selector(mockCanvasState),
}));

import { CanvasMode } from '@core/app/constants/canvasMode';

import { PreviewFloatingBar } from './PreviewFloatingBar';

describe('test PreviewFloatingBar', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockCanvasState.mode = CanvasMode.Draw;
    mockCanvasState.mouseMode = 'select';
    mockCameraPreviewState.mockReturnValue({
      isClean: true,
      isDrawing: false,
      isLiveMode: false,
      isPreviewMode: true,
      isStarting: false,
      pendingPreviewMode: null,
      previewMode: null,
      supportedPreviewModes: [],
    });
  });

  test('End Preview is a named button that keeps its id and ends the preview', () => {
    const { getByRole } = render(<PreviewFloatingBar />);
    const button = getByRole('button', { name: 'End Preview' });

    expect(button).toHaveAttribute('id', 'end-preview-mode');
    fireEvent.click(button);
    expect(mockEndPreviewMode).toHaveBeenCalledTimes(1);
  });
});
