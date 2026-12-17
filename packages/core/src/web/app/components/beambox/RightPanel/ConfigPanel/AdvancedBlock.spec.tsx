import React from 'react';

import { fireEvent, render } from '@testing-library/react';

import { LayerModule } from '@core/app/constants/layer-module/layer-modules';

import AdvancedBlock from './AdvancedBlock';
import { useDocumentStore } from '@mocks/@core/app/stores/documentStore';

const mockUseWorkarea = jest.fn();

jest.mock('@core/helpers/hooks/useWorkarea', () => () => mockUseWorkarea());

const mockGetAddOnInfo = jest.fn();

jest.mock('@core/app/constants/addOn', () => ({
  ...jest.requireActual<object>('@core/app/constants/addOn'),
  getAddOnInfo: (...args) => mockGetAddOnInfo(...args),
}));

const mockCurveEngravingState = { hasData: false, maxAngle: 0 };

jest.mock('@core/app/stores/curveEngravingStore', () => ({
  useCurveEngravingStore: (selector: (state: { hasData: boolean; maxAngle: number }) => unknown) =>
    selector(mockCurveEngravingState),
}));

jest.mock('./AmDensityBlock', () => () => <div>Mock AmDensityBlock</div>);
jest.mock('./AutoFocus', () => () => <div>Mock AutoFocus</div>);
jest.mock('./Backlash', () => () => <div>Mock Backlash</div>);
jest.mock('./HighQualityBlock', () => () => <div>Mock HighQualityBlock</div>);
jest.mock('./CommonLineBlock', () => ({ type }: { type: string }) => <div data-common-line={type} />);
jest.mock('./ScoreOnlyBlock', () => ({ type }: { type: string }) => <div data-score={type} />);
jest.mock('./MinPadding', () => () => <div>Mock MinPadding</div>);

const mockNumberBlock = jest.fn((_props: unknown) => null);

jest.mock('./NumberBlock', () => (props: unknown) => mockNumberBlock(props));
jest.mock('./sideEffects', () => ({
  hasHighQualitySettings: (workarea: string) => workarea === 'fbm2',
}));
jest.mock('@core/helpers/is-dev', () => () => false);
jest.mock('./LaserDevOptions/OneWayEngraving', () => ({ showReverse }: { showReverse?: boolean }) => (
  <div>Mock OneWayEngraving: {String(showReverse)}</div>
));
jest.mock('./CurveEngravingZHighSpeed', () => () => <div>Mock CurveEngravingZHighSpeed</div>);
jest.mock('./Diode', () => () => <div>Mock Diode</div>);
jest.mock('./LaserFrequencyBlock', () => () => <div>Mock LaserFrequencyBlock</div>);
jest.mock('./FocusBlock', () => ({ type }: { type: string }) => <div>Mock FocusBlock: {type}</div>);
jest.mock('./SingleColorBlock', () => () => <div>Mock SingleColorBlock</div>);
jest.mock('./TextureBlock', () => () => <div>Mock TextureBlock</div>);
jest.mock('./RefreshIntervalBlock', () => () => <div>Mock RefreshIntervalBlock</div>);

const mockUseConfigPanelStore = jest.fn();

jest.mock('@core/app/stores/configPanel', () => ({
  useConfigPanelStore: (...args) => mockUseConfigPanelStore(...args),
}));

describe('test AdvancedBlock', () => {
  beforeEach(() => {
    mockNumberBlock.mockClear();
    useDocumentStore.setState({ 'enable-autofocus': true, 'enable-diode': true, workarea: 'fbm1' });
    mockGetAddOnInfo.mockReturnValue({ autoFocus: false, hybridLaser: false, lowerFocus: false });
    mockCurveEngravingState.hasData = false;
    mockUseWorkarea.mockReturnValue('fbb1');
    mockUseConfigPanelStore.mockReturnValue({
      highQuality: { value: false },
      module: { value: LayerModule.LASER_UNIVERSAL },
    });
  });

  it.each(['default', 'modal', 'panel-item'] as const)('offers full kerf width in mm in %s', (type) => {
    const { container } = render(<AdvancedBlock type={type} />);
    const header = container.querySelector('.ant-collapse-header');

    if (header) fireEvent.click(header);

    expect(container.querySelector('[data-common-line]')).toHaveAttribute('data-common-line', type);
    expect(container.querySelector('[data-score]')).toHaveAttribute('data-score', type);

    expect(mockNumberBlock).toHaveBeenCalledWith(
      expect.objectContaining({
        configKey: 'kerf',
        forceUsePropsUnit: true,
        min: 0,
        precision: 3,
        step: 0.01,
        type,
        unit: 'mm',
      }),
    );
  });

  it.each([
    ['fpm1', LayerModule.LASER_UNIVERSAL, false],
    ['fuv1', LayerModule.LASER_UNIVERSAL, false],
    ['ado1', LayerModule.PRINTER, false],
    ['ado1', LayerModule.LASER_10W_DIODE, true],
  ])('hides kerf for model %s, module %d, mixed selection %s', (model, value, hasMultiValue) => {
    mockUseWorkarea.mockReturnValue(model);
    mockUseConfigPanelStore.mockReturnValue({ highQuality: { value: false }, module: { hasMultiValue, value } });

    const { container } = render(<AdvancedBlock />);
    const header = container.querySelector('.ant-collapse-header');

    if (header) fireEvent.click(header);

    expect(mockNumberBlock).not.toHaveBeenCalled();
    expect(container.querySelector('[data-common-line]')).toBeNull();
    expect(container.querySelector('[data-score]')).toBeNull();
  });

  it('starts with detailed engraving and its settings for a high quality fbm2 laser layer', () => {
    mockUseWorkarea.mockReturnValue('fbm2');

    const { container, rerender } = render(<AdvancedBlock />);

    fireEvent.click(container.querySelector('.ant-collapse-header')!);
    expect(container.textContent).toContain('Mock HighQualityBlock');
    expect(container.textContent).not.toContain('Mock Backlash');

    mockUseConfigPanelStore.mockReturnValue({
      highQuality: { value: true },
      module: { value: LayerModule.LASER_UNIVERSAL },
    });
    rerender(<AdvancedBlock type="modal" />);
    expect(container.textContent).toContain(
      'Mock HighQualityBlockMock OneWayEngraving: falseMock BacklashMock MinPadding',
    );

    // a selection mixing high quality and normal layers merges to true with hasMultiValue
    mockUseConfigPanelStore.mockReturnValue({
      highQuality: { hasMultiValue: true, value: true },
      module: { value: LayerModule.LASER_UNIVERSAL },
    });
    rerender(<AdvancedBlock />);
    expect(container.textContent).toContain('Mock HighQualityBlock');
    expect(container.textContent).not.toContain('Mock Backlash');
    expect(container.textContent).not.toContain('Mock OneWayEngraving');
    expect(container.textContent).not.toContain('Mock MinPadding');
  });

  it('shows only the detailed engraving switch on fhx2rf, and nothing of it elsewhere', () => {
    mockUseConfigPanelStore.mockReturnValue({
      highQuality: { value: true },
      module: { value: LayerModule.LASER_UNIVERSAL },
    });
    mockUseWorkarea.mockReturnValue('fhx2rf');

    const { container, unmount } = render(<AdvancedBlock />);

    fireEvent.click(container.querySelector('.ant-collapse-header')!);
    expect(container.textContent).toContain('Mock HighQualityBlock');
    expect(container.textContent).not.toContain('Mock Backlash');
    unmount();

    mockUseWorkarea.mockReturnValue('fbb2');

    const other = render(<AdvancedBlock />);

    fireEvent.click(other.container.querySelector('.ant-collapse-header')!);
    expect(other.container.textContent).not.toContain('Mock HighQualityBlock');
  });

  it('should render correctly for non-printer, no addon', () => {
    useDocumentStore.setState({ 'enable-autofocus': false, 'enable-diode': false });

    const { container } = render(<AdvancedBlock />);

    expect(container).toMatchSnapshot();
  });

  it('should render correctly for autofocus, diode', () => {
    mockGetAddOnInfo.mockReturnValue({ autoFocus: true, hybridLaser: true, lowerFocus: false });

    const { container } = render(<AdvancedBlock />);
    const collapseHeader = container.querySelector('.ant-collapse-header');

    fireEvent.click(collapseHeader);
    expect(container).toMatchSnapshot();
  });

  it('should render correctly for lower focus, diode', () => {
    mockGetAddOnInfo.mockReturnValue({ autoFocus: true, hybridLaser: true, lowerFocus: true });

    const { container } = render(<AdvancedBlock />);
    const collapseHeader = container.querySelector('.ant-collapse-header');

    fireEvent.click(collapseHeader);
    expect(container).toMatchSnapshot();
  });

  it('should render correctly for printer', () => {
    mockGetAddOnInfo.mockReturnValue({ autoFocus: true, hybridLaser: true, lowerFocus: true });
    mockUseConfigPanelStore.mockReturnValue({ module: { value: LayerModule.PRINTER } });

    const { container } = render(<AdvancedBlock />);
    const collapseHeader = container.querySelector('.ant-collapse-header');

    fireEvent.click(collapseHeader);
    expect(container).toMatchSnapshot();
  });

  it('should render correctly for printer 4c', () => {
    mockGetAddOnInfo.mockReturnValue({ autoFocus: true, hybridLaser: true, lowerFocus: true });
    mockUseConfigPanelStore.mockReturnValue({ module: { value: LayerModule.PRINTER_4C } });

    const { container } = render(<AdvancedBlock />);
    const collapseHeader = container.querySelector('.ant-collapse-header');

    fireEvent.click(collapseHeader);
    expect(container).toMatchSnapshot();
  });

  it('should render nothing for promark', () => {
    mockGetAddOnInfo.mockReturnValue({ autoFocus: false, hybridLaser: false, lowerFocus: true });
    mockUseWorkarea.mockReturnValue('fpm1');

    const { container } = render(<AdvancedBlock />);

    expect(container).toBeEmptyDOMElement();
  });

  it('should render correctly with curve engraving', () => {
    mockCurveEngravingState.hasData = true;
    mockGetAddOnInfo.mockReturnValue({ autoFocus: true, hybridLaser: false, lowerFocus: true });
    mockUseWorkarea.mockReturnValue('fbb2');

    const { container } = render(<AdvancedBlock />);
    const collapseHeader = container.querySelector('.ant-collapse-header');

    fireEvent.click(collapseHeader);
    expect(container).toMatchSnapshot();
  });

  it.each([
    ['fbm2', LayerModule.LASER_UNIVERSAL, true],
    ['fbm2', LayerModule.LASER_1064, false],
    ['ado1', LayerModule.LASER_UNIVERSAL, false],
  ])('should render laser frequency for %s module %s: %s', (workarea, module, expected) => {
    mockGetAddOnInfo.mockReturnValue({ autoFocus: false, hybridLaser: false, lowerFocus: false });
    mockUseWorkarea.mockReturnValue(workarea);
    mockUseConfigPanelStore.mockReturnValue({ highQuality: { value: false }, module: { value: module } });

    const { container } = render(<AdvancedBlock />);

    fireEvent.click(container.querySelector('.ant-collapse-header')!);
    expect(container.textContent?.includes('Mock LaserFrequencyBlock')).toBe(expected);
  });
});
