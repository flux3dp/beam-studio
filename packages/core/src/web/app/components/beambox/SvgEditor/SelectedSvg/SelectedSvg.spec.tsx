import React from 'react';

import { fireEvent, render, screen, waitFor } from '@testing-library/react';

import i18n from '@core/helpers/i18n';
import type ISVGCanvas from '@core/interfaces/ISVGCanvas';

const mockWrite = jest.fn();
const mockMessage = jest.fn();
const mockScope = jest.fn();
const mockSelection = jest.fn();
const mockOnClose = jest.fn();

jest.mock('@core/app/actions/message-caller', () => ({
  __esModule: true,
  default: { openMessage: (data: unknown) => mockMessage(data) },
  MessageLevel: { INFO: 3 },
}));
jest.mock('@core/app/svgedit/layer/layerManager', () => ({
  getAllLayers: () => [{ getGroup: () => document.querySelector('g.layer') }],
}));
jest.mock('@core/app/svgedit/selection', () => ({
  getSelectedElements: () => mockSelection(),
  isTempGroup: () => false,
}));
jest.mock('@core/app/stores/selectedElementStore', () => ({ useSelectedElementStore: { subscribe: () => jest.fn() } }));
jest.mock('@core/app/svgedit/warp/draft', () => ({ useWarpDraft: { getState: () => ({ draft: null }) } }));
jest.mock('@core/app/svgedit/workarea', () => ({ boundary: { maxX: 3000, maxY: 2100, minX: 0, minY: 0 } }));
jest.mock('@core/helpers/addOn/innerEngraving', () => ({ isInnerEngravingActive: () => false }));
jest.mock('@core/helpers/hooks/useNewShortcutsScope', () => () => mockScope());

const mockIsWeb = jest.fn(() => true);

jest.mock('@core/helpers/is-web', () => () => mockIsWeb());
jest.mock('@core/implementations/dialog', () => ({ writeFileDialog: (...args: unknown[]) => mockWrite(...args) }));

import SelectedSvg from './SelectedSvg';

const t = i18n.lang.export_selected_svg;

function open(mode = 'select') {
  document.body.innerHTML = '<svg id="svgcontent"><g class="layer"><rect width="100" height="50"/></g></svg>';

  const canvas = { getMode: () => mode, getStarted: () => false } as unknown as ISVGCanvas;
  const target = document.querySelector<SVGElement>('g.layer > rect')!;

  mockSelection.mockReturnValue([target]);
  render(<SelectedSvg canvas={canvas} onClose={mockOnClose} target={target} />);

  return { button: screen.getByRole('button', { name: t.download }), target };
}

beforeEach(() => {
  jest.clearAllMocks();
});

test('waits for a loaded preview and sends its exact bytes once', async () => {
  const { button } = open();
  const image = screen.getByRole('img', { name: 'selection.svg' }) as HTMLImageElement;

  expect(mockScope).toHaveBeenCalled();
  expect(button).toBeDisabled();
  fireEvent.load(image);
  fireEvent.click(button);
  fireEvent.click(button);
  await waitFor(() => expect(mockOnClose).toHaveBeenCalledTimes(1));
  expect(mockWrite).toHaveBeenCalledTimes(1);

  const [read, , file, filters] = mockWrite.mock.calls[0];

  expect(file).toBe('selection.svg');
  expect(filters[0].extensions).toEqual(['svg']);
  expect(read()).toBe(decodeURIComponent(image.src.slice(image.src.indexOf(',') + 1)));
  expect(mockMessage).toHaveBeenCalledTimes(1);
});

test('checks selection again when the save picker reads the content', async () => {
  mockWrite.mockImplementationOnce((read) => {
    mockSelection.mockReturnValue([]);

    return read();
  });

  const { button } = open();

  fireEvent.load(screen.getByRole('img', { name: 'selection.svg' }));
  fireEvent.click(button);
  await screen.findByText(t.changed);
  expect(button).toBeDisabled();
  expect(mockMessage).not.toHaveBeenCalled();
  expect(mockOnClose).not.toHaveBeenCalled();
});

test('permits a retry after a rejected write', async () => {
  mockWrite.mockRejectedValueOnce(new Error('Cannot save'));

  const { button } = open();

  fireEvent.load(screen.getByRole('img', { name: 'selection.svg' }));
  fireEvent.click(button);
  await screen.findByText(t.failed);
  expect(mockMessage).not.toHaveBeenCalled();
  fireEvent.click(button);
  await waitFor(() => expect(mockOnClose).toHaveBeenCalledTimes(1));
  expect(mockWrite).toHaveBeenCalledTimes(2);
});

test('does not finish node editing or allow an export in this mode', () => {
  const { button } = open('pathedit');

  expect(button).toBeDisabled();
  expect(screen.getByText(t.unsupported)).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: i18n.lang.alert.cancel }));
  expect(mockOnClose).toHaveBeenCalled();
  expect(mockWrite).not.toHaveBeenCalled();
});

test('cancelling the desktop file picker leaves a ready preview available for retry', async () => {
  const { button } = open();

  mockIsWeb.mockReturnValueOnce(false);
  mockWrite.mockResolvedValueOnce(null);
  fireEvent.load(screen.getByRole('img', { name: 'selection.svg' }));
  fireEvent.click(button);
  await waitFor(() => expect(button).not.toHaveClass('ant-btn-loading'));
  expect(mockOnClose).not.toHaveBeenCalled();
  expect(mockMessage).not.toHaveBeenCalled();
  fireEvent.click(button);
  await waitFor(() => expect(mockWrite).toHaveBeenCalledTimes(2));
});
