import React from 'react';

import { render, screen } from '@testing-library/react';

import { useCameraPreviewStore } from '@core/app/stores/cameraPreview';

import CanvasControl from './CanvasControl';

jest.mock('./OpacitySlider', () => () => <div>MockOpacitySlider</div>);
jest.mock('./PreviewSlider', () => () => <div>MockPreviewSlider</div>);
jest.mock('./TimeEstimationButton', () => () => <div>MockTimeEstimationButton</div>);
jest.mock('@core/app/components/common/ZoomBlock', () => () => <div>MockZoomBlock</div>);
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

// 2026-12-10 09:10 in Asia/Taipei (the test time zone)
const T0 = Date.UTC(2026, 11, 10, 1, 10, 0);

describe('test CanvasControl preview photo time', () => {
  beforeEach(() => {
    mockUseInnerEngravingActive.mockReturnValue(false);
    useCameraPreviewStore.setState({ isClean: true, isPreviewMode: false, previewPhotoTime: undefined });
  });

  it('should render no caption without a photo', () => {
    const { container } = render(<CanvasControl />);

    expect(screen.queryByText(/Preview photo/)).not.toBeInTheDocument();
    expect(container).toMatchSnapshot();
  });

  it('should render a single time', () => {
    useCameraPreviewStore.setState({ isClean: false, previewPhotoTime: { first: T0, last: T0 + 20_000 } });

    const { container } = render(<CanvasControl />);

    expect(screen.getByText('Preview photo · Dec 10 9:10 AM')).toBeInTheDocument();
    expect(container).toMatchSnapshot();
  });

  it('should render a same-day range', () => {
    useCameraPreviewStore.setState({ isClean: false, previewPhotoTime: { first: T0, last: T0 + 14 * 60_000 } });
    render(<CanvasControl />);

    expect(screen.getByText('Preview photos · Dec 10 9:10 AM–9:24 AM')).toBeInTheDocument();
  });

  it('should render unknown time', () => {
    useCameraPreviewStore.setState({ isClean: false, previewPhotoTime: 'unknown' });
    render(<CanvasControl />);

    expect(screen.getByText('Preview photo · Time unavailable')).toBeInTheDocument();
  });

  it('should show the caption on the inner-engraving canvas too', () => {
    mockUseInnerEngravingActive.mockReturnValue(true);
    useCameraPreviewStore.setState({ isClean: false, previewPhotoTime: { first: T0, last: T0 } });
    render(<CanvasControl />);

    expect(screen.getByText('Preview photo · Dec 10 9:10 AM')).toBeInTheDocument();
  });
});
