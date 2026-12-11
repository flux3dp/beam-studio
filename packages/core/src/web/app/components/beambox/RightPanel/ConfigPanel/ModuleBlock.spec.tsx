import React from 'react';

import { fireEvent, render } from '@testing-library/react';

import { LayerModule } from '@core/app/constants/layer-module/layer-modules';
import { useLayerStore } from '@core/app/stores/layer/layerStore';

const mockUseConfigPanelStore = jest.fn();

jest.mock('@core/app/stores/configPanel', () => ({
  useConfigPanelStore: mockUseConfigPanelStore,
}));

const mockUseSupportedModules = jest.fn();

jest.mock('@core/helpers/hooks/useSupportedModules', () => ({
  useSupportedModules: mockUseSupportedModules,
}));

const mockUseWorkarea = jest.fn();

jest.mock('@core/helpers/hooks/useWorkarea', () => mockUseWorkarea);

const mockGetLayerElementByName = jest.fn();

jest.mock('@core/app/svgedit/layer/layerManager', () => ({
  getLayerElementByName: mockGetLayerElementByName,
}));

const mockChangeLayersModule = jest.fn();

jest.mock('@core/helpers/layer-module/change-module', () => ({
  changeLayersModule: mockChangeLayersModule,
}));

jest.mock('@core/app/icons/layer-panel/LayerPanelIcons', () => {
  const icon = (name: string) => (props: React.SVGProps<SVGSVGElement>) => <svg data-icon={name} {...props} />;

  return {
    __esModule: true,
    default: {
      Infrared: icon('infrared'),
      Laser: icon('laser'),
      Print: icon('print'),
      Ref: icon('ref'),
      UvPrint: icon('uvPrint'),
      UvVarnish: icon('uvVarnish'),
      UvWhiteInk: icon('uvWhiteInk'),
    },
  };
});

import ModuleBlock from './ModuleBlock';

describe('test ModuleBlock', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    useLayerStore.setState({ selectedLayers: ['layer1', 'layer2'] });
    mockUseWorkarea.mockReturnValue('ado1');
    mockUseConfigPanelStore.mockReturnValue({
      module: { hasMultiValue: false, value: LayerModule.LASER_10W_DIODE },
    });
    mockUseSupportedModules.mockReturnValue([LayerModule.LASER_10W_DIODE, LayerModule.LASER_20W_DIODE]);
  });

  it('should render correctly', () => {
    const { container } = render(<ModuleBlock />);

    expect(container).toMatchSnapshot();
    expect(mockUseWorkarea).toHaveBeenCalledTimes(1);
    expect(mockGetLayerElementByName).toHaveBeenCalledTimes(2);
  });

  it('should not render when workarea does not support module', () => {
    mockUseWorkarea.mockReturnValue('fpm1');
    mockUseSupportedModules.mockReturnValue([LayerModule.LASER_UNIVERSAL]);

    const { container } = render(<ModuleBlock />);

    expect(container).toBeEmptyDOMElement();
  });

  test('change to 20w should work', () => {
    const mockLayerElem = {};

    mockGetLayerElementByName.mockReturnValue(mockLayerElem);
    useLayerStore.setState({ selectedLayers: ['layer1'] });

    const { baseElement, getByText } = render(<ModuleBlock />);

    fireEvent.mouseDown(baseElement.querySelector('.ant-select-selector'));
    fireEvent.click(getByText('20W Diode Laser'));
    expect(mockChangeLayersModule).toHaveBeenCalledTimes(1);
    expect(mockChangeLayersModule).toHaveBeenCalledWith(
      [mockLayerElem],
      LayerModule.LASER_10W_DIODE,
      LayerModule.LASER_20W_DIODE,
      { addToHistory: true },
    );
    expect(baseElement).toMatchSnapshot();
  });

  test('leads each beamo II module and the chosen one with the layer list icon', () => {
    mockUseWorkarea.mockReturnValue('fbm2');
    mockUseConfigPanelStore.mockReturnValue({
      module: { hasMultiValue: false, value: LayerModule.PRINTER_4C },
    });
    mockUseSupportedModules.mockReturnValue([
      LayerModule.LASER_UNIVERSAL,
      LayerModule.PRINTER_4C,
      LayerModule.UV_WHITE_INK,
      LayerModule.UV_VARNISH,
      LayerModule.LASER_1064,
    ]);

    const { baseElement } = render(<ModuleBlock />);

    expect(baseElement.querySelector('.ant-select-selection-item svg')).toHaveAttribute('data-icon', 'print');
    fireEvent.mouseDown(baseElement.querySelector('.ant-select-selector'));

    const optionIcons = Array.from(baseElement.querySelectorAll('.ant-select-item-option svg'));

    expect(optionIcons.map((icon) => icon.getAttribute('data-icon'))).toEqual([
      'laser',
      'print',
      'uvWhiteInk',
      'uvVarnish',
      'infrared',
    ]);
    optionIcons.forEach((icon) => expect(icon).toHaveAttribute('aria-hidden', 'true'));
    expect(baseElement.querySelector('.ant-select-item-option[title="2W Infrared Laser"]')).toBeInTheDocument();
  });
});
