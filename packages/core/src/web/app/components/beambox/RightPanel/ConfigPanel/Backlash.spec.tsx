import React from 'react';

import { render } from '@testing-library/react';

import { LayerModule } from '@core/app/constants/layer-module/layer-modules';
import MockNumberBlock from '@mocks/@core/app/components/beambox/RightPanel/ConfigPanel/NumberBlock';

jest.mock('./NumberBlock', () => MockNumberBlock);

const mockState = {
  module: { hasMultiValue: false, value: LayerModule.LASER_UNIVERSAL },
  speed: { hasMultiValue: false, value: 150 },
};

jest.mock('@core/app/stores/configPanel', () => ({
  useConfigPanelStore: (selector: (state: typeof mockState) => unknown) => selector(mockState),
}));

const mockGetHighQualityBacklash = jest.fn();

jest.mock('./sideEffects', () => ({
  getHighQualityBacklash: (...args: unknown[]) => mockGetHighQualityBacklash(...args),
}));

jest.mock('@core/helpers/hooks/useWorkarea', () => () => 'fbm2');

import Backlash from './Backlash';

describe('test Backlash', () => {
  beforeEach(() => {
    mockState.speed = { hasMultiValue: false, value: 150 };
    mockGetHighQualityBacklash.mockReturnValue(0.16);
  });

  it('should render correctly', () => {
    const { container } = render(<Backlash />);

    expect(container).toMatchSnapshot();
  });

  it('shows the recommended value when asked', () => {
    const { container } = render(<Backlash showRecommended />);

    expect(container.querySelector('.caption')?.textContent).toContain('0.16');
    expect(mockGetHighQualityBacklash).toHaveBeenLastCalledWith('fbm2', 150, LayerModule.LASER_UNIVERSAL);
  });

  it('hides the recommended value when the model has none', () => {
    mockGetHighQualityBacklash.mockReturnValue(null);

    const { container } = render(<Backlash showRecommended />);

    expect(container.querySelector('.caption')).toBeNull();
  });

  it('hides the recommended value for mixed speeds and in the mobile panel', () => {
    const { container: mobile } = render(<Backlash showRecommended type="panel-item" />);

    expect(mobile.querySelector('.caption')).toBeNull();

    mockState.speed = { hasMultiValue: true, value: 150 };

    const { container } = render(<Backlash showRecommended />);

    expect(container.querySelector('.caption')).toBeNull();
  });
});
