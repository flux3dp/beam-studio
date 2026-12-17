import React from 'react';

import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';

import { useCameraPreviewStore } from '@core/app/stores/cameraPreview';
import { useSelectedElementStore } from '@core/app/stores/selectedElementStore';
import workareaManager from '@core/app/svgedit/workarea';
import zoomToSelection, { zoomAroundSelection } from '@core/app/svgedit/zoomToSelection';

import CanvasControl from './CanvasControl';

const mockZoomBlock = jest.fn();

jest.mock('@core/app/components/common/ZoomBlock', () => (props: unknown) => {
  mockZoomBlock(props);

  return <div>MockZoomBlock</div>;
});
jest.mock('@core/app/svgedit/zoomToSelection', () => ({
  __esModule: true,
  default: jest.fn(),
  zoomAroundSelection: jest.fn(),
}));
jest.mock('./OpacitySlider', () => () => <div>MockOpacitySlider</div>);
jest.mock('./PreviewSlider', () => () => <div>MockPreviewSlider</div>);
jest.mock('@core/app/components/beambox/InnerEngraving/CanvasControls', () => ({
  ObjectControls: () => <div>MockObjectControls</div>,
  ViewControls: () => <div>MockViewControls</div>,
}));
jest.mock('@core/app/components/beambox/InnerEngraving/viewStore', () => ({
  DEFAULT_VIEW: {},
  getDefaultZoomLevel: () => 1,
  useViewStore: { getState: () => ({}) },
}));
jest.mock('@core/app/svgedit/workarea', () => ({ resetView: jest.fn(), zoom: jest.fn() }));

const mockUseInnerEngravingActive = jest.fn();

jest.mock('@core/helpers/addOn/innerEngraving', () => ({
  useInnerEngravingActive: () => mockUseInnerEngravingActive(),
}));

describe('test CanvasControl', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockUseInnerEngravingActive.mockReturnValue(false);
    useCameraPreviewStore.setState({ isClean: true, isPreviewMode: false });
  });

  test('only anchors ordinary zoom when the 2D editor has a selection', () => {
    render(<CanvasControl />);

    const zoomProps = () => mockZoomBlock.mock.lastCall[0];

    expect(zoomProps().hasSelection).toBe(false);
    zoomProps().setZoom(4);
    expect(workareaManager.zoom).toHaveBeenCalledWith(0.4);
    expect(zoomAroundSelection).not.toHaveBeenCalled();
    expect(zoomProps().resetView).toBe(workareaManager.resetView);

    const rect = document.createElementNS('http://www.w3.org/2000/svg', 'rect');

    act(() => useSelectedElementStore.setState({ selectedElement: rect }));
    expect(zoomProps().hasSelection).toBe(true);
    expect(zoomProps().onZoomToSelection).toBe(zoomToSelection);
    zoomProps().setZoom(5);
    expect(zoomAroundSelection).toHaveBeenCalledWith(0.5);
    expect(workareaManager.zoom).toHaveBeenCalledTimes(1);
  });

  test('plain 2D keeps Zoom and adds Measure without a mode picker', () => {
    render(<CanvasControl />);
    expect(screen.getByText('MockZoomBlock')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Measure' })).toHaveAttribute('aria-keyshortcuts', 'R');
    expect(screen.queryByRole('button', { name: /Choose canvas control/ })).not.toBeInTheDocument();
  });

  test('camera preview shows the picker with Zoom and Exposure and no Estimate time', async () => {
    useCameraPreviewStore.setState({ isClean: false, isPreviewMode: true });

    const { baseElement } = render(<CanvasControl />);

    expect(screen.getByText('MockPreviewSlider')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Measure' })).not.toBeInTheDocument();

    const trigger = screen.getByRole('button', { name: 'Choose canvas control, Exposure' });

    expect(trigger).toHaveAttribute('aria-haspopup', 'menu');
    expect(trigger).toHaveAttribute('aria-expanded', 'false');

    await act(async () => {
      fireEvent.click(trigger);
    });
    expect(trigger).toHaveAttribute('aria-expanded', 'true');

    const labels = [...baseElement.querySelectorAll('.ant-dropdown-menu-title-content')].map(
      (node) => node.textContent,
    );

    expect(labels).toEqual(['Zoom', 'Exposure']);
    expect(baseElement).not.toHaveTextContent('Estimate time');

    await act(async () => {
      fireEvent.click(screen.getByText('Zoom'));
    });
    expect(screen.getByText('MockZoomBlock')).toBeInTheDocument();
    expect(mockZoomBlock.mock.lastCall[0].onZoomToSelection).toBeUndefined();
  });

  test('leaving preview returns to opacity, and clearing the preview falls back to zoom', () => {
    useCameraPreviewStore.setState({ isClean: false, isPreviewMode: true });
    render(<CanvasControl />);
    act(() => useCameraPreviewStore.setState({ isPreviewMode: false }));
    expect(screen.getByText('MockOpacitySlider')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Choose canvas control, Opacity' })).toBeInTheDocument();

    act(() => useCameraPreviewStore.setState({ isClean: true }));
    expect(screen.getByText('MockZoomBlock')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Choose canvas control/ })).not.toBeInTheDocument();
  });

  test('the mode icon names the active control on hover, and stays out of the way of the open menu', async () => {
    useCameraPreviewStore.setState({ isClean: false, isPreviewMode: true });

    const { baseElement } = render(<CanvasControl />);
    const trigger = screen.getByRole('button', { name: 'Choose canvas control, Exposure' });

    fireEvent.mouseEnter(trigger);
    await waitFor(() => expect(screen.getByRole('tooltip')).toHaveTextContent('Exposure'));

    await act(async () => {
      fireEvent.click(trigger);
    });
    expect(trigger).toHaveAttribute('aria-expanded', 'true');
    await waitFor(() => expect(baseElement.querySelector('.ant-tooltip-hidden')).toHaveTextContent('Exposure'));
  });

  test('inner engraving keeps the picker', () => {
    mockUseInnerEngravingActive.mockReturnValue(true);
    render(<CanvasControl />);
    expect(screen.queryByRole('button', { name: 'Measure' })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Choose canvas control, Zoom' })).toBeInTheDocument();
    expect(mockZoomBlock.mock.lastCall[0].onZoomToSelection).toBeUndefined();
  });
});

// 2026-12-10 09:10 in Asia/Taipei (the test time zone)
const T0 = Date.UTC(2026, 11, 10, 1, 10, 0);

describe('test CanvasControl preview photo time', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockUseInnerEngravingActive.mockReturnValue(false);
    useCameraPreviewStore.setState({ isClean: true, isPreviewMode: false, previewPhotoTime: undefined });
  });

  it('should render no caption without a photo', () => {
    const { container } = render(<CanvasControl />);

    expect(screen.queryByText(/Preview photo/)).not.toBeInTheDocument();
    expect(container.firstChild).not.toHaveClass('with-photo');
    expect(container).toMatchSnapshot();
  });

  it('should render a single time', () => {
    useCameraPreviewStore.setState({ isClean: false, previewPhotoTime: { first: T0, last: T0 + 20_000 } });

    const { container } = render(<CanvasControl />);

    expect(screen.getByText('Preview photo · Dec 10 9:10 AM')).toBeInTheDocument();
    expect(container).toMatchSnapshot();
  });

  it('should show the time beside a camera icon, the full caption for screen readers and on hover', async () => {
    useCameraPreviewStore.setState({ isClean: false, previewPhotoTime: { first: T0, last: T0 } });

    const { container } = render(<CanvasControl />);
    const chip = container.querySelector('.photo')!;

    expect(container.firstChild).toHaveClass('surface', 'with-photo');
    // the chip comes before the control row, which keeps its own element for the DPI readout to centre on
    expect(chip.nextElementSibling).toHaveAttribute('data-canvas-control-row');
    expect(chip.querySelector('.photo-icon')).toHaveAttribute('aria-hidden', 'true');
    expect(chip.querySelector('.photo-time')).toHaveTextContent('Dec 10 9:10 AM');
    expect(chip.querySelector('.photo-time')).toHaveAttribute('aria-hidden', 'true');
    expect(chip.querySelector('.visually-hidden')).toHaveTextContent('Preview photo · Dec 10 9:10 AM');

    fireEvent.mouseEnter(chip);
    await waitFor(() => expect(screen.getByRole('tooltip')).toHaveTextContent('Preview photo · Dec 10 9:10 AM'));
  });

  it('should render a same-day range', () => {
    useCameraPreviewStore.setState({ isClean: false, previewPhotoTime: { first: T0, last: T0 + 14 * 60_000 } });
    render(<CanvasControl />);

    expect(screen.getByText('Preview photos · Dec 10 9:10 AM–9:24 AM')).toBeInTheDocument();
  });

  it('should render unknown time', () => {
    useCameraPreviewStore.setState({ isClean: false, previewPhotoTime: 'unknown' });

    const { container } = render(<CanvasControl />);

    expect(screen.getByText('Preview photo · Time unavailable')).toBeInTheDocument();
    expect(container.querySelector('.photo-time')).toHaveTextContent('Time unavailable');
  });

  it('should show the caption on the inner-engraving canvas too', () => {
    mockUseInnerEngravingActive.mockReturnValue(true);
    useCameraPreviewStore.setState({ isClean: false, previewPhotoTime: { first: T0, last: T0 } });
    render(<CanvasControl />);

    expect(screen.getByText('Preview photo · Dec 10 9:10 AM')).toBeInTheDocument();
  });
});
