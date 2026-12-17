import React from 'react';

import { fireEvent, render, screen, within } from '@testing-library/react';

import { getActiveLang } from '@core/helpers/i18n';

import Workshop from './Workshop';

jest.mock('@core/helpers/i18n', () => ({ getActiveLang: jest.fn() }));
jest.mock('@core/helpers/browserCopies/signals', () => ({ subscribeDocumentSignals: jest.fn() }));
jest.mock('@core/helpers/shortcuts', () => ({ enterScope: jest.fn() }));
jest.mock('@core/app/actions/message-caller', () => ({}));
jest.mock('@core/app/stores/canvas/canvasStore', () => ({ useCanvasStore: jest.fn() }));
jest.mock('@core/app/svgedit/canvases/canvasManager', () => ({}));
jest.mock('@core/app/svgedit/layer/layerManager', () => ({ getActiveCanvasId: () => 'canvas' }));
jest.mock('@core/app/svgedit/operations/disassembleUse', () => ({}));
jest.mock('@core/app/svgedit/selection', () => ({}));
jest.mock('./output', () => ({}));
jest.mock('./scene', () => ({
  captureScene: () => ({ canvas: 'canvas', cuts: [{}], flat: true, sample: false }),
}));
jest.mock('./Slots', () => () => <div>Slots panel</div>);
jest.mock('./Inspect', () => () => <div>Inspect panel</div>);
jest.mock('./Sample', () => () => <div>Sample panel</div>);

it.each([
  {
    language: 'en',
    message: /Use flat laser mode/,
    tabs: ['Resize slots & tabs', 'Check cutouts', 'Sample artwork'],
  },
  {
    language: 'zh-tw',
    message: /請在平面雷射模式使用局部試片/,
    tabs: ['調整榫槽', '檢查成品', '從作品取樣'],
  },
])('offers only the three supported tools in $language', ({ language, message, tabs }) => {
  jest.mocked(getActiveLang).mockReturnValue(language);

  render(<Workshop hidden={false} initial="inspect" onClose={jest.fn()} onHide={jest.fn()} />);

  const dialog = within(screen.getByRole('dialog'));

  expect(dialog.getAllByRole('radio')).toHaveLength(3);
  expect(dialog.getByRole('radio', { name: tabs[1] })).toBeChecked();
  expect(dialog.getByText('Inspect panel')).toBeInTheDocument();
  fireEvent.click(dialog.getByText(tabs[0]));
  expect(dialog.getByText('Slots panel')).toBeInTheDocument();
  fireEvent.click(dialog.getByText(tabs[2]));
  expect(dialog.getByText(message)).toBeInTheDocument();
  expect(dialog.queryByText('Sample panel')).not.toBeInTheDocument();
});
