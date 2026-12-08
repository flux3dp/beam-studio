import React from 'react';

import { render } from '@testing-library/react';

import { LayerModule } from '@core/app/constants/layer-module/layer-modules';

const mockOverrideBlock = jest.fn();

jest.mock('./OverrideBlock', () => (props: { auto: null | number; children: React.ReactNode }) => {
  mockOverrideBlock(props);

  return <div>{props.children}</div>;
});
jest.mock('./NumberBlock', () => ({ configKey }: { configKey: string }) => <div>Mock NumberBlock: {configKey}</div>);

const mockState = {
  highQuality: { hasMultiValue: false, value: true },
  module: { hasMultiValue: false, value: LayerModule.LASER_UNIVERSAL },
  speed: { hasMultiValue: false, value: 150 },
};

jest.mock('@core/app/stores/configPanel', () => ({
  useConfigPanelStore: (selector: (state: typeof mockState) => unknown) => selector(mockState),
}));

const mockGetHighQualityBacklash = jest.fn();

jest.mock('./sideEffects', () => ({
  applyBacklashOverride: 'applyBacklashOverride',
  getBacklashOverrideChanges: 'getBacklashOverrideChanges',
  getHighQualityBacklash: (...args: unknown[]) => mockGetHighQualityBacklash(...args),
}));
jest.mock('@core/helpers/hooks/useWorkarea', () => () => 'fbm2');

const mockDocumentState = { 'enable-4c': false, 'enable-1064': true };

jest.mock('@core/app/stores/documentStore', () => ({
  useDocumentStore: (selector: (state: typeof mockDocumentState) => unknown) => selector(mockDocumentState),
}));

import Backlash from './Backlash';

const lastAuto = () => mockOverrideBlock.mock.calls.at(-1)[0].auto;

describe('test Backlash', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockState.highQuality = { hasMultiValue: false, value: true };
    mockState.speed = { hasMultiValue: false, value: 150 };
    mockGetHighQualityBacklash.mockReturnValue(0.16);
  });

  it('wires the backlash override around the backlash input', () => {
    const { container } = render(<Backlash type="modal" />);

    expect(container.textContent).toBe('Mock NumberBlock: backlash');
    expect(mockOverrideBlock).toHaveBeenCalledWith(
      expect.objectContaining({
        apply: 'applyBacklashOverride',
        auto: 0.16,
        configKey: 'backlashOverride',
        getChanges: 'getBacklashOverrideChanges',
        type: 'modal',
      }),
    );
    expect(mockGetHighQualityBacklash).toHaveBeenCalledWith('fbm2', 150, LayerModule.LASER_UNIVERSAL, {
      'enable-4c': false,
      'enable-1064': true,
    });
  });

  it('has no automatic value to show without high quality', () => {
    mockState.highQuality = { hasMultiValue: false, value: false };
    render(<Backlash />);
    expect(lastAuto()).toBeNull();
  });

  it('has no automatic value to show for a selection with different speeds', () => {
    mockState.speed = { hasMultiValue: true, value: 150 };
    render(<Backlash />);
    expect(lastAuto()).toBeNull();
  });
});
