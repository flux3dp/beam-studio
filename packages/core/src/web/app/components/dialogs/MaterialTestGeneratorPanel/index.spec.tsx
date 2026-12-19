import React from 'react';

import { fireEvent, render, screen } from '@testing-library/react';

jest.mock('@core/app/widgets/DraggableModal', () => ({ children, footer, onCancel, width, xRef, yRef }: any) => (
  <div data-testid="modal" data-width={width} data-x-ref={xRef} data-y-ref={yRef}>
    <div role="dialog">{children}</div>
    {footer && <div data-testid="footer">{footer}</div>}
    <button onClick={onCancel} type="button">
      close-x
    </button>
  </div>
));
jest.mock('./WorkAreaInfo', () => () => null);
jest.mock('./TableSettingForm', () => ({ handleChange, tableSetting }: any) => (
  <button
    onClick={() => handleChange({ ...tableSetting, strength: { ...tableSetting.strength, maxValue: 16 } })}
    type="button"
  >
    narrow-range
  </button>
));
jest.mock('./TextSettingForm', () => () => null);
jest.mock('./BlockSettingForm', () => ({ blockSetting, handleChange }: any) => (
  <>
    <button
      onClick={() =>
        handleChange({ ...blockSetting, row: { ...blockSetting.row, size: { ...blockSetting.row.size, value: 30 } } })
      }
      type="button"
    >
      widen
    </button>
    <button
      onClick={() =>
        handleChange({ ...blockSetting, row: { ...blockSetting.row, count: { ...blockSetting.row.count, value: 3 } } })
      }
      type="button"
    >
      {`row-count-${blockSetting.row.count.value}`}
    </button>
  </>
));

jest.mock('@core/app/actions/beambox/svg-editor', () => ({ updateContextPanel: jest.fn() }));
jest.mock('@core/helpers/device/promark/promark-info', () => ({ getPromarkInfo: () => ({}) }));
jest.mock('@core/helpers/layer/layer-config-helper', () => ({
  getPromarkLimit: () => ({ frequency: { max: 60, min: 27 } }),
  writeDataLayer: jest.fn(),
}));
jest.mock('@core/helpers/layer/layer-helper', () => ({
  createLayer: (name: string) => ({ layer: document.createElementNS('http://www.w3.org/2000/svg', 'g'), name }),
}));
jest.mock('@core/helpers/color/updateElementColor', () => jest.fn());

const mockLabels: SVGTextElement[] = [];

jest.mock('@core/app/svgedit/text/createNewText', () => () => {
  const node = document.createElementNS('http://www.w3.org/2000/svg', 'text');

  node.getBBox = () => ({ height: 200, width: 2000, x: 0, y: 0 }) as DOMRect;
  mockLabels.push(node);

  return node;
});
jest.mock('@core/app/svgedit/transform/rotation', () => ({ setRotationAngle: jest.fn() }));
jest.mock('@core/helpers/svg-editor-helper', () => ({
  getSVGAsync: (callback: (globalSVG: unknown) => void) =>
    callback({
      Canvas: {
        addSvgElementFromJson: () => document.createElementNS('http://www.w3.org/2000/svg', 'rect'),
        getNextId: () => 'svg_1',
      },
    }),
}));

const mockAddCommandToHistory = jest.fn();

jest.mock('@core/app/svgedit/history/undoManager', () => ({
  addCommandToHistory: (...args: unknown[]) => mockAddCommandToHistory(...args),
}));

const mockUnapply = jest.fn();

jest.mock('@core/app/svgedit/history/history', () => ({
  BatchCommand: class {
    unapply = () => mockUnapply();
  },
}));

const mockSetSelectedLayers = jest.fn();
const mockLayer = document.createElementNS('http://www.w3.org/2000/svg', 'g');

jest.mock('@core/app/svgedit/layer/layerManager', () => ({
  getActiveCanvasId: () => 'canvas',
  getCanvasLayers: () => [{ getGroup: () => mockLayer, isVisible: () => true }],
  getCurrentLayerName: () => 'Layer 2',
  getLayerByName: (name: string) => (['Layer 1', 'Layer 2'].includes(name) ? {} : null),
  getSelectedLayers: () => ['Layer 2'],
  identifyLayers: jest.fn(),
  resync: jest.fn(),
  setSelectedLayers: (...args: unknown[]) => mockSetSelectedLayers(...args),
}));

const mockSelected: Element[] = [];
const mockSelectOnly = jest.fn();
const mockClearSelection = jest.fn();

jest.mock('@core/app/svgedit/selection', () => ({
  clearSelection: () => mockClearSelection(),
  getSelectedElements: () => mockSelected,
  selectOnly: (...args: unknown[]) => mockSelectOnly(...args),
}));

const mockResetView = jest.fn();
const mockZoom = jest.fn();

jest.mock('@core/app/svgedit/workarea', () => ({
  resetView: () => mockResetView(),
  zoom: (...args: unknown[]) => mockZoom(...args),
  zoomRatio: 0.5,
}));

import { useDocumentStore } from '@core/app/stores/documentStore';

import MaterialTestGeneratorPanel from './index';

describe('test MaterialTestGeneratorPanel', () => {
  let workarea: HTMLDivElement;
  let selectedElem: SVGRectElement;

  beforeEach(() => {
    jest.clearAllMocks();
    mockLabels.length = 0;
    useDocumentStore.setState({ workarea: 'fbm1' });
    document.body.innerHTML = '';
    workarea = document.createElement('div');
    workarea.id = 'workarea';
    document.body.appendChild(workarea);
    workarea.scrollLeft = 120;
    workarea.scrollTop = 80;
    selectedElem = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
    mockLayer.replaceChildren(selectedElem);
    document.body.appendChild(mockLayer);
    mockSelected.splice(0, mockSelected.length, selectedElem);
  });

  it.each(['fbm1', 'fbm2', 'fbb1b', 'fbb1p', 'fbb2', 'fhexa1', 'fhx2rf', 'ado1', 'fpm1', 'flv1'] as const)(
    'offers actual-size artwork coupons on %s',
    (model) => {
      useDocumentStore.setState({ workarea: model });
      render(<MaterialTestGeneratorPanel onClose={jest.fn()} />);
      expect(document.getElementById('craft-sample')).toBeVisible();
      expect(document.getElementById('craft-sample')).toBeEnabled();
      expect(screen.queryByText('Please add objects first')).not.toBeInTheDocument();
    },
  );

  it('keeps grid edits when the preview is the only artwork', () => {
    const close = jest.fn();

    mockLayer.replaceChildren();
    render(<MaterialTestGeneratorPanel onClose={close} />);
    mockLayer.append(selectedElem);
    fireEvent.click(screen.getByText('widen'));

    const button = document.getElementById('craft-sample')!;

    expect(button).toBeDisabled();
    expect(screen.getByText('Please add objects first')).toBeVisible();
    fireEvent.click(button);
    expect(close).not.toHaveBeenCalled();
  });

  it('counts the frame and spacing when checking the work area and recovers on resize', () => {
    render(<MaterialTestGeneratorPanel onClose={jest.fn()} />);

    const button = screen.getByText('Import to Canvas').closest('button');

    expect(screen.getByRole('status')).toHaveTextContent('195 × 195 mm');
    expect(screen.getByRole('status')).toHaveTextContent('Count 100');
    fireEvent.click(screen.getByText('widen'));
    expect(screen.getByRole('status')).toHaveTextContent('395 × 195 mm');
    expect(button).toBeDisabled();
    expect(screen.getByRole('alert')).toHaveTextContent(/outside the work area/);
    fireEvent.click(screen.getByText('row-count-10'));
    expect(button).toBeEnabled();
    expect(screen.getByRole('status')).toHaveTextContent('150 × 195 mm');
    expect(screen.getByRole('status')).toHaveTextContent('Count 30');
  });

  it('warns about repeated integer test values without blocking import', () => {
    render(<MaterialTestGeneratorPanel onClose={jest.fn()} />);
    expect(screen.queryByRole('alert')).toBeNull();
    fireEvent.click(screen.getByText('narrow-range'));
    expect(screen.getByRole('alert')).toHaveTextContent(/test values repeat/);
    expect(screen.getByText('Import to Canvas').closest('button')).toBeEnabled();
  });

  it('fits long axis titles and cell labels within the available space', () => {
    render(<MaterialTestGeneratorPanel onClose={jest.fn()} />);

    expect(mockLabels).toHaveLength(22);
    expect(mockLabels[0].getAttribute('transform')).toContain('scale(0.8)');
    expect(mockLabels[2].getAttribute('transform')).toContain('rotate(0) scale(0.06375)');
  });

  it('opens at the top right and fits the view once, not on every change', () => {
    render(<MaterialTestGeneratorPanel onClose={jest.fn()} />);

    expect(screen.getByTestId('modal')).toHaveAttribute('data-x-ref', 'right');
    expect(screen.getByTestId('modal')).toHaveAttribute('data-y-ref', 'top');
    expect(mockResetView).toHaveBeenCalledTimes(1);
    expect(mockUnapply).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByText('row-count-10'));

    expect(screen.getByText('row-count-3')).toBeInTheDocument();
    expect(mockUnapply).toHaveBeenCalledTimes(2);
    expect(mockResetView).toHaveBeenCalledTimes(1);
  });

  it('leaves the history, selection, layers and view as they were on Cancel', () => {
    const onClose = jest.fn();

    render(<MaterialTestGeneratorPanel onClose={onClose} />);
    // the view moves while the dialog is open
    workarea.scrollLeft = 0;
    workarea.scrollTop = 0;
    fireEvent.click(screen.getByText('Cancel'));

    expect(mockAddCommandToHistory).not.toHaveBeenCalled();
    expect(mockUnapply).toHaveBeenCalledTimes(2);
    expect(mockSelectOnly).toHaveBeenCalledWith([selectedElem]);
    expect(mockSetSelectedLayers).toHaveBeenCalledWith(['Layer 2'], 'Layer 2');
    expect(mockZoom).toHaveBeenCalledWith(0.5);
    expect(workarea.scrollLeft).toBe(120);
    expect(workarea.scrollTop).toBe(80);
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('cancels the same way from the close button and keeps the view on Import', () => {
    const { unmount } = render(<MaterialTestGeneratorPanel onClose={jest.fn()} />);

    fireEvent.click(screen.getByText('close-x'));
    expect(mockZoom).toHaveBeenCalledTimes(1);
    unmount();
    jest.clearAllMocks();

    render(<MaterialTestGeneratorPanel onClose={jest.fn()} />);
    fireEvent.click(screen.getByText('Import to Canvas'));
    expect(mockAddCommandToHistory).toHaveBeenCalledTimes(1);
    expect(mockZoom).not.toHaveBeenCalled();
    expect(mockSelectOnly).not.toHaveBeenCalled();
  });

  it('reduces the dialog to View canvas and back without losing the settings', () => {
    render(<MaterialTestGeneratorPanel onClose={jest.fn()} />);

    expect(screen.getByText(/The test grid is previewed on the canvas/)).toBeVisible();
    expect(screen.getByRole('dialog')).toHaveAttribute(
      'aria-describedby',
      screen.getByText(/The test grid is previewed on the canvas/).id,
    );
    fireEvent.click(screen.getByText('row-count-10'));

    const toggle = screen.getByRole('button', { name: 'View canvas' });

    expect(toggle).toHaveAttribute('aria-expanded', 'true');
    toggle.focus();
    fireEvent.click(toggle);
    expect(toggle).toHaveFocus();

    expect(screen.queryByTestId('footer')).not.toBeInTheDocument();
    expect(screen.getByTestId('modal')).toHaveAttribute('data-width', '0');
    expect(screen.getByText('row-count-3')).not.toBeVisible();
    expect(screen.getByText(/The test grid is previewed on the canvas/)).not.toBeVisible();
    expect(toggle).toHaveTextContent('Back to settings');
    expect(toggle).toHaveAttribute('aria-expanded', 'false');

    fireEvent.click(toggle);
    expect(toggle).toHaveFocus();
    expect(screen.getByTestId('footer')).toBeInTheDocument();
    expect(screen.getByText('row-count-3')).toBeVisible();
    expect(screen.getByTestId('modal')).toHaveAttribute('data-width', '520');
  });
});
