import React from 'react';

import { act, fireEvent, render } from '@testing-library/react';

import { captureAutoFitTarget } from '@core/app/svgedit/operations/autoFit/target';
import type { AutoFitContour } from '@core/interfaces/IAutoFit';

import { showAlignModal } from '../AlignModal';
import apply from '../apply';

import AutoFitPanel from './index';

jest.mock('@core/app/svgedit/operations/autoFit', () => ({ getRegionPreviewSizePx: () => null }));
jest.mock('@core/app/svgedit/operations/autoFit/target', () => ({ captureAutoFitTarget: jest.fn() }));
jest.mock('@core/app/icons/action-panel/ActionPanelIcons', () => ({ AutoFit: () => null }));
jest.mock('@core/app/widgets/FullWindowPanel/BackButton', () => () => null);
jest.mock(
  '@core/app/widgets/FullWindowPanel/FullWindowPanel',
  () =>
    ({ renderContents }: { renderContents: () => React.ReactNode }) =>
      renderContents(),
);
jest.mock('@core/app/widgets/FullWindowPanel/Header', () => () => null);
jest.mock('@core/app/widgets/FullWindowPanel/Sider', () => () => null);
jest.mock('@core/helpers/hooks/useNewShortcutsScope', () => jest.fn());
jest.mock('../AlignModal', () => ({ showAlignModal: jest.fn() }));
jest.mock('../apply', () => jest.fn());
jest.mock('./Canvas', () => () => null);
jest.mock('./Info', () => () => null);
jest.mock('./ShapeSelector', () => ({ onNext }: { onNext: () => void }) => <button onClick={onNext}>Next</button>);

beforeEach(() => jest.clearAllMocks());

it('uses the numeric median angle and waits for placement before closing the panel', async () => {
  const element = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
  const group: AutoFitContour[] = [-2, -1, 0].map((angle) => ({
    angle,
    bbox: [0, 0, 1, 1],
    center: [0, 0],
    contour: [[0, 0]],
  }));
  const onClose = jest.fn();
  const isCurrent = () => true;
  const dimension = { height: 10, rotation: 0, width: 10, x: 0, y: 0 };
  const pending = Promise.withResolvers<void>();

  jest.mocked(captureAutoFitTarget).mockReturnValue(isCurrent);
  jest.mocked(apply).mockReturnValue(pending.promise);

  const { getByRole } = render(
    <AutoFitPanel data={[group]} element={element} imageUrl="photo" isSplicingImg={false} onClose={onClose} />,
  );

  fireEvent.click(getByRole('button'));
  expect(showAlignModal).toHaveBeenCalledWith(element, group[1], 'photo', expect.any(Function));

  const onApply = jest.mocked(showAlignModal).mock.calls[0][3];
  const result = onApply(dimension, dimension);

  expect(apply).toHaveBeenCalledWith(element, group, 1, dimension, dimension, isCurrent);
  expect(onClose).not.toHaveBeenCalled();
  await act(async () => {
    pending.resolve();
    await result;
  });
  expect(onClose).toHaveBeenCalledTimes(1);
});
