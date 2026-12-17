import React from 'react';

import { fireEvent, render } from '@testing-library/react';

jest.mock('@core/app/widgets/UnitInput', () => jest.requireActual('@core/app/widgets/UnitInput'));
jest.mock('@core/helpers/hooks/useWorkarea', () => () => 'fbm1');
jest.mock('@core/helpers/layer-module/layer-module-helper', () => ({ getDefaultModule: jest.fn() }));
jest.mock('@core/helpers/presets/preset-helper', () => ({
  usePresetList: () => [{ key: 'wood_3mm_cutting', name: 'Wood - 3mm Cutting', power: 60, speed: 6 }],
}));

import TextSettingForm from './TextSettingForm';

describe('test TextSettingForm', () => {
  it('names edited values Custom, translated, instead of showing the raw value', () => {
    const { container } = render(
      <TextSettingForm
        handleChange={jest.fn()}
        isInch={false}
        setting={{ power: 15, select: { label: 'custom', value: 'custom' }, speed: 20 }}
      />,
    );

    expect(container.querySelector('.ant-select-selection-item')).toHaveTextContent(/^Custom$/);
  });

  it('shows a preset by its name', () => {
    const { container } = render(
      <TextSettingForm
        handleChange={jest.fn()}
        isInch={false}
        setting={{ power: 60, select: { label: 'Wood - 3mm Cutting', value: 'wood_3mm_cutting' }, speed: 6 }}
      />,
    );

    expect(container.querySelector('.ant-select-selection-item')).toHaveTextContent('Wood - 3mm Cutting');
  });
});

test('shows preset speed in inches and writes millimetres per second to the label layer', () => {
  const handleChange = jest.fn();
  const { getByTestId } = render(
    <TextSettingForm
      handleChange={handleChange}
      isInch
      setting={{ power: 15, select: { label: 'custom', value: 'custom' }, speed: 20 }}
    />,
  );
  const speed = getByTestId('text-speed');

  expect(speed).toHaveValue('0.7874');
  fireEvent.change(speed, { target: { value: '2' } });
  fireEvent.blur(speed);
  expect(handleChange).toHaveBeenLastCalledWith(expect.objectContaining({ speed: 50.8 }));
});
