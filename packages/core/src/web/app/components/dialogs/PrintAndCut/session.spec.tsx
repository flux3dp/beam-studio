import React from 'react';

import { act, render } from '@testing-library/react';

import { addDialogComponent } from '@core/app/actions/dialog-controller';
import { useCanvasesStore } from '@core/app/stores/canvases/canvasesStore';
import { checkOpenCvSupport } from '@core/helpers/api/open-cv';
import { notifyDocumentReplaced } from '@core/helpers/browserCopies/signals';

import { showPrintAndCut } from './index';
import StepSetup from './steps/StepSetup';
import { usePrintAndCutStore } from './store';
import { computeContourPathD } from './utils/computeContourPathD';

const mockClearSelection = jest.fn();
const mockPrune = jest.fn();

jest.mock('@core/app/actions/alert-caller', () => ({ popUp: jest.fn(), popUpError: jest.fn() }));
jest.mock('@core/app/actions/dialog-controller', () => ({ addDialogComponent: jest.fn(), isIdExist: () => false }));
jest.mock('@core/app/svgedit/autoAlign/imageContourDetection', () => ({ setPaused: jest.fn() }));
jest.mock('@core/app/svgedit/layer/layerManager', () => ({ getAllLayers: () => [] }));
jest.mock('@core/app/svgedit/selection', () => ({ clearSelection: () => mockClearSelection() }));
jest.mock('@core/app/widgets/AntdSelect', () => () => null);
jest.mock('@core/helpers/api/open-cv', () => ({ checkOpenCvSupport: jest.fn() }));
jest.mock('@core/helpers/is-web', () => () => true);
jest.mock('@core/helpers/svg-editor-helper', () => ({
  getSVGAsync: (cb: (global: unknown) => void) => cb({ Canvas: { removeUnusedDefs: () => mockPrune() } }),
}));
jest.mock('./PrintAndCut', () => () => null);
jest.mock('./resumeConfigStore', () => ({ useResumeConfigStore: { getState: () => ({ config: null }) } }));
jest.mock('./utils/computeContourPathD', () => ({ computeContourPathD: jest.fn() }));
jest.mock('./utils/contourElements', () => ({ getContourLayerBBox: () => null }));
jest.mock('./utils/measure', () => ({ getPathBBox: () => null }));
jest.mock('./utils/printingContentsSnapshot', () => ({ matchPrintingContents: jest.fn() }));
jest.mock('./utils/startFreshRun', () => ({ startFreshRun: () => true }));

beforeEach(() => {
  jest.clearAllMocks();
});

it.each(['replacement', 'second canvas'])('rechecks the document after the capability probe on %s', async (change) => {
  jest.mocked(checkOpenCvSupport).mockImplementationOnce(async () => {
    if (change === 'replacement') {
      notifyDocumentReplaced();
    } else {
      useCanvasesStore.setState({
        canvases: [
          { id: 'c0', name: 'Front' },
          { id: 'c1', name: 'Back' },
        ],
      });
    }

    return true;
  });

  await showPrintAndCut();

  expect(mockClearSelection).not.toHaveBeenCalled();
  expect(mockPrune).not.toHaveBeenCalled();
  expect(addDialogComponent).not.toHaveBeenCalled();
});

it('still opens an unchanged single-canvas document once', async () => {
  jest.mocked(checkOpenCvSupport).mockResolvedValueOnce(true);
  await showPrintAndCut();

  expect(mockPrune).toHaveBeenCalledTimes(1);
  expect(addDialogComponent).toHaveBeenCalledTimes(1);
});

it('discards an outline that finishes after setup has closed and another sheet uses the same offset', async () => {
  let finish = (_value: string) => {};

  jest.mocked(computeContourPathD).mockReturnValueOnce(
    new Promise<string>((resolve) => {
      finish = resolve;
    }),
  );

  const init = () =>
    usePrintAndCutStore.getState().init({
      elements: [],
      printingContentsBBox: { height: 40, width: 20, x: 4, y: 5 },
      printingContentsElements: [],
    });

  init();

  const { unmount } = render(<StepSetup />);

  expect(computeContourPathD).toHaveBeenCalledTimes(1);
  unmount();
  init();
  await act(async () => finish('M0 0h10v10Z'));

  expect(usePrintAndCutStore.getState().contourPathD).toBeNull();
});
