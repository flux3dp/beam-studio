import React from 'react';

import { render } from '@testing-library/react';

import { CanvasContext } from '@core/app/contexts/CanvasContext';

jest.mock('@core/app/actions/beambox/svgeditor-function-wrapper', () => ({ importImage: jest.fn() }));
jest.mock('@core/app/actions/dialog-caller', () => ({ showDocumentSettings: jest.fn() }));
jest.mock('@core/app/components/beambox/RightPanel/contexts/ObjectPanelController', () => ({
  updateActiveKey: jest.fn(),
}));
jest.mock('@core/app/components/beambox/RightPanel/contexts/RightPanelController', () => ({
  setDisplayLayer: jest.fn(),
}));
jest.mock('@core/app/components/pass-through', () => ({ showPassThrough: jest.fn() }));
jest.mock('@core/app/stores/cameraPreview', () => ({
  useCameraPreviewStore: () => ({ isDrawing: false, isStarting: false }),
}));
jest.mock('@core/app/stores/canvas/canvasStore', () => ({
  useCanvasStore: () => ({ mouseMode: 'select', toggleDrawerMode: jest.fn() }),
}));
jest.mock('@core/app/stores/canvas/utils/mouseMode', () => ({ setMouseMode: jest.fn() }));
jest.mock('@core/app/stores/screenStore', () => ({ useIsMobile: () => true }));
jest.mock('@core/app/svgedit/history/utils', () => ({ redo: jest.fn(), undo: jest.fn() }));
jest.mock('@core/app/svgedit/text/createNewText', () => jest.fn());
jest.mock('@core/app/svgedit/workarea', () => ({ zoom: jest.fn() }));
jest.mock('@core/helpers/device/camera/previewMode', () => ({ handlePreviewClick: jest.fn() }));
jest.mock('../settings/modal/SettingsModal', () => ({ showSettingsModal: jest.fn() }));

import CanvasTabBar from './CanvasTabBar';

describe('CanvasTabBar', () => {
  test('hides the Passthrough tab when Passthrough is off for the document', () => {
    const { getByText, queryByText } = render(
      <CanvasContext value={{ hasPassthroughExtension: false } as any}>
        <CanvasTabBar />
      </CanvasContext>,
    );

    expect(getByText('Document')).toBeInTheDocument();
    expect(queryByText('Passthrough')).not.toBeInTheDocument();
  });

  test('shows the Passthrough tab when Passthrough is on', () => {
    const { getByText } = render(
      <CanvasContext value={{ hasPassthroughExtension: true } as any}>
        <CanvasTabBar />
      </CanvasContext>,
    );

    expect(getByText('Passthrough')).toBeInTheDocument();
  });
});
