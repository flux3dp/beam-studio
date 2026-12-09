import React from 'react';

import { fireEvent, render } from '@testing-library/react';

const mockIsDev = jest.fn();
const mockUseWorkarea = jest.fn();

jest.mock('@core/helpers/is-dev', () => ({ __esModule: true, default: () => mockIsDev() }));
jest.mock('@core/helpers/hooks/useWorkarea', () => () => mockUseWorkarea());

const mockState = { fullcolor: { value: false }, highQuality: { value: false }, module: { value: 1 } };

jest.mock('@core/app/stores/configPanel', () => ({
  useConfigPanelStore: (selector: (state: unknown) => unknown) => selector(mockState),
}));
jest.mock('./sideEffects', () => ({
  hasHighQualitySettings: (workarea: string) => workarea === 'fbm2',
}));
jest.mock('./Backlash', () => () => <div>Backlash</div>);
jest.mock('./BlendKWithCmyBlock', () => () => <div>BlendKWithCmyBlock</div>);
jest.mock('./ColorAdvancedSetting/ColorAdvancedSettingButton', () => () => <div>ColorAdvancedSettingButton</div>);
jest.mock('./LaserDevOptions', () => ({ showOneWay }: { showOneWay: boolean }) => (
  <div>LaserDevOptions: {String(showOneWay)}</div>
));
jest.mock('./MinPadding', () => () => <div>MinPadding</div>);
jest.mock('./NozzleBlock', () => () => <div>NozzleBlock</div>);
jest.mock('./PrintingPaddingBlock', () => () => <div>PrintingPaddingBlock</div>);
jest.mock('./QPulseWidthBlock', () => () => <div>QPulseWidthBlock</div>);
jest.mock('./RefreshThresholdBlock', () => () => <div>RefreshThresholdBlock</div>);
jest.mock('./SCurveBlock', () => () => <div>SCurveBlock</div>);
jest.mock('./WhiteInkCheckbox', () => () => <div>WhiteInkCheckbox</div>);

import DevBlock from './DevBlock';

const open = (container: HTMLElement) => fireEvent.click(container.querySelector('.ant-collapse-header')!);

describe('DevBlock', () => {
  beforeEach(() => {
    mockIsDev.mockReturnValue(true);
    mockUseWorkarea.mockReturnValue('fpm1');
    mockState.highQuality = { value: false };
  });

  test('leaves the settings AdvancedBlock shows for a high quality layer to it', () => {
    mockUseWorkarea.mockReturnValue('fbm2');

    const normal = render(<DevBlock />);

    open(normal.container);
    expect(normal.container.textContent).toContain('MinPadding');
    expect(normal.container.textContent).toContain('LaserDevOptions: true');
    normal.unmount();

    mockState.highQuality = { value: true };

    const highQuality = render(<DevBlock />);

    open(highQuality.container);
    expect(highQuality.container.textContent).not.toContain('MinPadding');
    expect(highQuality.container.textContent).toContain('LaserDevOptions: false');
  });

  test('holds the Q pulse width on Promark', () => {
    const { container, getByText } = render(<DevBlock />);

    open(container);
    expect(getByText('QPulseWidthBlock')).toBeInTheDocument();
  });

  test('has no Q pulse width on other machines', () => {
    mockUseWorkarea.mockReturnValue('fbm1');

    const { container, queryByText } = render(<DevBlock />);

    open(container);
    expect(queryByText('QPulseWidthBlock')).toBeNull();
  });

  test('is not shown outside developer mode', () => {
    mockIsDev.mockReturnValue(false);

    const { container } = render(<DevBlock />);

    expect(container).toBeEmptyDOMElement();
  });
});
