import React from 'react';

import { fireEvent, render, waitFor } from '@testing-library/react';
import { SVGPathData } from 'svg-pathdata';

import { DEFAULT_CONTROLLER_MM } from '@core/app/constants/boxgen-constants';
import type * as Layout from '@core/helpers/boxgen/Layout';

const mockData = { ...DEFAULT_CONTROLLER_MM, depth: 150, height: 120, width: 180 };

const mockExportOptions = { compRadius: 0.1, joinOutput: false, textLabel: false };
const mockSetExportOptions = jest.fn();

jest.mock('@core/app/stores/boxgenStore', () => ({
  useBoxgenStore: jest.fn((selector) =>
    selector({ boxData: mockData, exportOptions: mockExportOptions, setExportOptions: mockSetExportOptions }),
  ),
}));

jest.mock('./useBoxgenWorkarea', () => () => ({
  lengthUnit: { decimal: 2, unit: 'mm', unitRatio: 1 },
  workarea: { canvasHeight: 210, canvasWidth: 300, label: 'beamo', value: 'fbm1' },
}));

const mockGetLayouts = jest.fn();

jest.mock('@core/helpers/boxgen/Layout', () => ({
  getLayouts: (...args: unknown[]) => mockGetLayouts(...args),
}));

const mockWrapSVG = jest.fn().mockReturnValue('mock-svg');

jest.mock(
  '@core/helpers/boxgen/wrapSVG',
  () =>
    (...args: unknown[]) =>
      mockWrapSVG(...args),
);

const mockImportSvgString = jest.fn().mockResolvedValue(['mock-svg-object']);

jest.mock(
  '@core/app/svgedit/operations/import/importSvgString',
  () =>
    (...args: unknown[]) =>
      mockImportSvgString(...args),
);

const mockGetAllLayers = jest.fn();
const mockGetLayerByName = jest.fn();

const mockResync = jest.fn();

jest.mock('@core/app/svgedit/layer/layerManager', () => ({
  // the display names of the canvas being edited
  getCanvasDisplayNames: () => mockGetAllLayers().map((layer: { getName: () => string }) => layer.getName()),
  getLayerByDisplayName: () => null,
  getLayerByName: (...args: unknown[]) => mockGetLayerByName(...args),
  resync: () => mockResync(),
}));

const mockPlaceNewContent = jest.fn();

jest.mock('@core/app/svgedit/operations/placeNewContent', () => ({
  __esModule: true,
  default: (...args: unknown[]) => mockPlaceNewContent(...args),
}));

const mockDisassembleUse = jest.fn();

jest.mock(
  '@core/app/svgedit/operations/disassembleUse',
  () =>
    (...args: unknown[]) =>
      mockDisassembleUse(...args),
);

const mockAddCommandToHistory = jest.fn();

jest.mock('@core/app/svgedit/history/undoManager', () => ({
  addCommandToHistory: (...args: unknown[]) => mockAddCommandToHistory(...args),
}));

const mockBatchCommand = { addSubCommand: jest.fn() };
const mockCreateBatchCommand = jest.fn().mockImplementation(() => mockBatchCommand);

jest.mock('@core/app/svgedit/history/HistoryCommandFactory', () => ({
  createBatchCommand: (...args: unknown[]) => mockCreateBatchCommand(...args),
}));

const mockGetObjectLayer = jest.fn();

jest.mock('@core/helpers/layer/layer-helper', () => ({
  getObjectLayer: (...args: unknown[]) => mockGetObjectLayer(...args),
}));

const mockShowCutSettingsNotice = jest.fn();

jest.mock('@core/app/components/Generators/cutSettingsNotice', () => ({
  getCutLayers: (names: string[]) => names.map((name) => ({ name })),
  showCutSettingsNotice: (...args: unknown[]) => mockShowCutSettingsNotice(...args),
}));

const mockOnClose = jest.fn();

// Mock layer objects that will be returned by getLayerByName
const mockNewLayer1 = { setVisible: jest.fn() };
const mockNewLayer1Label = { setVisible: jest.fn() };
const mockNewLayer2 = { setVisible: jest.fn() };
const mockNewLayer2Label = { setVisible: jest.fn() };

import ExportButton from './ExportButton';
import { match } from 'ts-pattern';

describe('test ExportButton', () => {
  beforeEach(() => {
    jest.clearAllMocks();

    // Mock the existing layers
    const mockLayer1 = {
      getName: jest.fn().mockReturnValue('Box 1'),
      setVisible: jest.fn(),
    };
    const mockLayer2 = {
      getName: jest.fn().mockReturnValue('Box 2-1'),
      setVisible: jest.fn(),
    };

    // Reset mock return values that were cleared
    mockWrapSVG.mockReturnValue('mock-svg');
    mockImportSvgString.mockResolvedValue('mock-svg-object');
    mockCreateBatchCommand.mockImplementation(() => mockBatchCommand);
    mockGetAllLayers.mockReturnValue([mockLayer1, mockLayer2]);
    mockGetObjectLayer.mockImplementation((obj: string) => {
      return match(obj)
        .with('mock-svg-object-1', () => ({ title: 'layer1' }))
        .with('mock-svg-object-1-label', () => ({ title: 'layer1-label' }))
        .with('mock-svg-object-2', () => ({ title: 'layer2' }))
        .with('mock-svg-object-2-label', () => ({ title: 'layer2-label' }))
        .otherwise(() => null);
    });
    mockGetLayerByName.mockImplementation((name: string) => {
      return match(name)
        .with('layer1', () => mockNewLayer1)
        .with('layer1-label', () => mockNewLayer1Label)
        .with('layer2', () => mockNewLayer2)
        .with('layer2-label', () => mockNewLayer2Label)
        .otherwise(() => null);
    });
  });

  test('should render correctly', () => {
    const { container } = render(<ExportButton onClose={mockOnClose} />);

    expect(container).toMatchSnapshot();
  });

  test('should behave correctly', async () => {
    const { baseElement, container } = render(<ExportButton onClose={mockOnClose} />);

    mockGetLayouts
      .mockReturnValueOnce({
        pages: [
          { label: [], shape: ['layer1-1', 'layer1-2'] },
          { label: [], shape: ['layer2'] },
        ],
      })
      .mockReturnValue({
        pages: [
          { label: ['layer1-1 label', 'layer1-2 label'], shape: ['layer1-1', 'layer1-2'] },
          { label: ['layer2 label'], shape: ['layer2'] },
        ],
      });

    const button = container.querySelector('button');

    fireEvent.click(button!);

    const modal = baseElement.querySelector('.ant-modal-root');

    await waitFor(() => expect(modal).toBeInTheDocument());
    expect(baseElement).toMatchSnapshot();
    expect(modal!.querySelector('.ant-btn-primary')).toHaveTextContent('Import to Canvas');
    expect(mockGetLayouts).toHaveBeenCalledTimes(1);
    expect(mockGetLayouts).toHaveBeenCalledWith(300, 210, mockData, {
      compRadius: 0.1,
      joinOutput: false,
      textLabel: false,
    });

    const paginationButtons = modal!.querySelectorAll('.ant-pagination-item');

    expect(paginationButtons[0]).toHaveClass('ant-pagination-item-active');
    expect(paginationButtons[1]).not.toHaveClass('ant-pagination-item-active');
    fireEvent.click(modal!.querySelector('.ant-pagination-item-2')!);
    expect(modal!.querySelector('.ant-modal-body svg')).toHaveTextContent('layer2');
    expect(paginationButtons[0]).not.toHaveClass('ant-pagination-item-active');
    expect(paginationButtons[1]).toHaveClass('ant-pagination-item-active');

    const optionButtons = modal!.querySelectorAll('button.ant-switch');

    fireEvent.click(optionButtons[0]);
    expect(mockGetLayouts).toHaveBeenCalledTimes(3);
    expect(mockGetLayouts).toHaveBeenLastCalledWith(300, 210, mockData, {
      compRadius: 0.1,
      joinOutput: true,
      textLabel: false,
    });
    expect(optionButtons[0].getAttribute('aria-checked')).toBe('true');
    expect(paginationButtons[0]).toHaveClass('ant-pagination-item-active');
    expect(paginationButtons[1]).not.toHaveClass('ant-pagination-item-active');
    fireEvent.click(optionButtons[1]);
    expect(mockGetLayouts).toHaveBeenCalledTimes(4);
    expect(mockGetLayouts).toHaveBeenLastCalledWith(300, 210, mockData, {
      compRadius: 0.1,
      joinOutput: true,
      textLabel: true,
    });
    mockImportSvgString
      .mockResolvedValueOnce('mock-svg-object-2')
      .mockResolvedValueOnce('mock-svg-object-2-label')
      .mockResolvedValueOnce('mock-svg-object-1')
      .mockResolvedValueOnce('mock-svg-object-1-label');

    fireEvent.click(modal!.querySelector('.ant-btn-primary')!);
    await waitFor(() => expect(mockOnClose).toHaveBeenCalledTimes(1));
    expect(mockCreateBatchCommand).toHaveBeenCalledTimes(1);
    expect(mockWrapSVG).toHaveBeenCalledTimes(4);
    expect(mockWrapSVG).toHaveBeenNthCalledWith(1, 300, 210, ['layer2']);
    expect(mockWrapSVG).toHaveBeenNthCalledWith(2, 300, 210, ['layer2 label']);
    expect(mockWrapSVG).toHaveBeenNthCalledWith(3, 300, 210, ['layer1-1', 'layer1-2']);
    expect(mockWrapSVG).toHaveBeenNthCalledWith(4, 300, 210, ['layer1-1 label', 'layer1-2 label']);
    expect(mockImportSvgString).toHaveBeenCalledTimes(4);
    expect(mockImportSvgString).toHaveBeenNthCalledWith(1, 'mock-svg', {
      layerName: 'Box 3-2',
      parentCmd: mockBatchCommand,
      type: 'layer',
    });
    expect(mockImportSvgString).toHaveBeenNthCalledWith(2, 'mock-svg', {
      layerName: 'Box 3-2 Label',
      parentCmd: mockBatchCommand,
      type: 'layer',
    });
    expect(mockImportSvgString).toHaveBeenNthCalledWith(3, 'mock-svg', {
      layerName: 'Box 3-1',
      parentCmd: mockBatchCommand,
      type: 'layer',
    });
    expect(mockImportSvgString).toHaveBeenNthCalledWith(4, 'mock-svg', {
      layerName: 'Box 3-1 Label',
      parentCmd: mockBatchCommand,
      type: 'layer',
    });
    // all pages and labels are placed in view by one offset, before they are disassembled and hidden
    expect(mockPlaceNewContent).toHaveBeenCalledTimes(1);
    expect(mockPlaceNewContent).toHaveBeenCalledWith(
      ['mock-svg-object-2', 'mock-svg-object-2-label', 'mock-svg-object-1', 'mock-svg-object-1-label'],
      mockBatchCommand,
    );
    expect(mockPlaceNewContent.mock.invocationCallOrder[0]).toBeLessThan(
      mockDisassembleUse.mock.invocationCallOrder[0],
    );
    expect(mockNewLayer2.setVisible.mock.invocationCallOrder[0]).toBeGreaterThan(
      mockPlaceNewContent.mock.invocationCallOrder[0],
    );
    expect(mockPlaceNewContent.mock.invocationCallOrder[0]).toBeLessThan(
      mockAddCommandToHistory.mock.invocationCallOrder[0],
    );
    expect(mockDisassembleUse).toHaveBeenCalledTimes(1);
    expect(mockDisassembleUse).toHaveBeenNthCalledWith(
      1,
      ['mock-svg-object-2', 'mock-svg-object-2-label', 'mock-svg-object-1', 'mock-svg-object-1-label'],
      {
        parentCmd: mockBatchCommand,
        showProgress: false,
        skipConfirm: true,
      },
    );
    expect(mockGetObjectLayer).toHaveBeenCalledTimes(4);
    expect(mockGetObjectLayer).toHaveBeenNthCalledWith(1, 'mock-svg-object-2');
    expect(mockGetObjectLayer).toHaveBeenNthCalledWith(2, 'mock-svg-object-2-label');
    expect(mockGetObjectLayer).toHaveBeenNthCalledWith(3, 'mock-svg-object-1');
    expect(mockGetObjectLayer).toHaveBeenNthCalledWith(4, 'mock-svg-object-1-label');
    expect(mockNewLayer1.setVisible).not.toHaveBeenCalled();
    expect(mockNewLayer1Label.setVisible).not.toHaveBeenCalled();
    expect(mockNewLayer2.setVisible).toHaveBeenCalledTimes(1);
    expect(mockNewLayer2.setVisible).toHaveBeenCalledWith(false, { addToHistory: false });
    expect(mockNewLayer2Label.setVisible).toHaveBeenCalledTimes(1);
    expect(mockNewLayer2Label.setVisible).toHaveBeenCalledWith(false, { addToHistory: false });
    expect(mockAddCommandToHistory).toHaveBeenCalledTimes(1);
    // the layout choices are remembered for the next import
    expect(mockSetExportOptions).toHaveBeenCalledWith({ compRadius: 0.1, joinOutput: true, textLabel: true });
    // the shape layers of every page, in page order, without the label layers
    expect(mockShowCutSettingsNotice).toHaveBeenCalledTimes(1);
    expect(mockShowCutSettingsNotice).toHaveBeenCalledWith([{ name: 'Box 3-1' }, { name: 'Box 3-2' }]);
  });

  test.each([false, true])('marks only completed cut pages with labels enabled (missing page: %s)', async (missing) => {
    const { getLayouts } = jest.requireActual<typeof Layout>('@core/helpers/boxgen/Layout');
    const layout = getLayouts(300, 210, mockData, { ...mockExportOptions, textLabel: true });
    const svg = (tag: 'g' | 'path') => document.createElementNS('http://www.w3.org/2000/svg', tag);
    const sheets = layout.pages.map(() => ({ cut: svg('g'), label: svg('g') }));

    expect(sheets.length).toBeGreaterThan(1);
    mockGetLayouts.mockReturnValue(layout);
    for (const [index, { cut, label }] of Array.from(sheets.entries()).reverse()) {
      if (missing && index === 0) {
        mockImportSvgString.mockRejectedValueOnce(new Error('Failed import'));
      } else {
        mockImportSvgString.mockResolvedValueOnce(['cut']);
        mockGetObjectLayer.mockReturnValueOnce({ elem: cut, title: `Box 3-${index + 1}` });
      }

      mockImportSvgString.mockResolvedValueOnce(['label']);
      mockGetObjectLayer.mockReturnValueOnce({ elem: label, title: `Box 3-${index + 1} Label` });
    }
    mockDisassembleUse.mockImplementationOnce(() => {
      layout.pages.forEach(({ shape }, index) => {
        for (const { props } of shape) {
          const path = svg('path');

          path.setAttribute('d', new SVGPathData(props.d).scale(10).encode());
          sheets[index].cut.append(path);
        }
      });
    });

    const { baseElement, container } = render(<ExportButton onClose={mockOnClose} />);

    fireEvent.click(container.querySelector('button')!);
    fireEvent.click(baseElement.querySelector('button#textLabel')!);
    fireEvent.click(baseElement.querySelector('.ant-modal-footer .ant-btn-primary')!);
    await waitFor(() => expect(mockOnClose).toHaveBeenCalledTimes(1));

    sheets.forEach(({ cut, label }, index) => {
      expect(label.hasAttribute('data-box-kit')).toBe(false);

      if (missing) {
        expect(cut.hasAttribute('data-box-kit')).toBe(false);
      } else {
        expect(JSON.parse(cut.getAttribute('data-box-kit')!)).toMatchObject({
          page: index,
          pages: sheets.length,
          radius: 0.1,
          roles: layout.pages[index].roles,
        });
      }
    });
    expect(mockAddCommandToHistory).toHaveBeenCalledTimes(1);
  });

  test('shows no cut settings notice when the import is cancelled', async () => {
    const { baseElement, container } = render(<ExportButton onClose={mockOnClose} />);

    mockGetLayouts.mockReturnValue({ pages: [{ label: [], shape: ['layer1'] }] });
    fireEvent.click(container.querySelector('button')!);
    await waitFor(() => expect(baseElement.querySelector('.ant-modal-root')).toBeInTheDocument());
    fireEvent.click(baseElement.querySelector('.ant-modal-footer .ant-btn-default')!);

    expect(mockImportSvgString).not.toHaveBeenCalled();
    expect(mockPlaceNewContent).not.toHaveBeenCalled();
    expect(mockSetExportOptions).not.toHaveBeenCalled();
    expect(mockShowCutSettingsNotice).not.toHaveBeenCalled();
  });

  test('reopens with the layout choices of the last import, on page 1', async () => {
    Object.assign(mockExportOptions, { compRadius: 0.2, textLabel: true });
    mockGetLayouts.mockReturnValue({
      pages: [
        { label: [], shape: ['layer1'] },
        { label: [], shape: ['layer2'] },
      ],
    });

    try {
      const { baseElement, container } = render(<ExportButton onClose={mockOnClose} />);

      fireEvent.click(container.querySelector('button')!);
      await waitFor(() => expect(baseElement.querySelector('.ant-modal-root')).toBeInTheDocument());
      expect(mockGetLayouts).toHaveBeenLastCalledWith(300, 210, mockData, {
        compRadius: 0.2,
        joinOutput: false,
        textLabel: true,
      });
      expect(baseElement.querySelector('.ant-pagination-item-1')).toHaveClass('ant-pagination-item-active');
    } finally {
      Object.assign(mockExportOptions, { compRadius: 0.1, textLabel: false });
    }
  });
});
