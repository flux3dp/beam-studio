import React from 'react';

import { render } from '@testing-library/react';

const mockIsWeb = jest.fn();

jest.mock('@core/helpers/is-web', () => () => mockIsWeb());
jest.mock('@core/app/actions/alert-caller', () => ({ popUp: jest.fn() }));
jest.mock('@core/helpers/device/moduleOffsets', () => ({
  getModuleOffsetsFromStore: () => [0, 0],
  updateModuleOffsetsInStore: jest.fn(),
}));

const mockGetPreference = jest.fn();

jest.mock('../../shared/hooks/useSettingStore', () => ({
  useSettingStore: () => ({ getPreference: mockGetPreference, setPreference: jest.fn() }),
}));
jest.mock(
  '../../shared/components/SettingUnitInput',
  () =>
    ({ 'aria-describedby': describedBy, id, max, precision }: any) => (
      <input aria-describedby={describedBy} data-precision={precision} id={id} max={max} readOnly />
    ),
);

import AdorSettings from './AdorSettings';
import Beamo2Settings from './Beamo2Settings';
import BeamoSettings from './BeamoSettings';

const desktopNote = (model: string) =>
  `Beam Studio saves these offsets on this computer and uses them for every ${model} used here.`;
const webNote = (model: string) => `This browser saves these offsets and uses them for every ${model} used here.`;

describe('Machines & Modules scope notes', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockIsWeb.mockReturnValue(false);
    mockGetPreference.mockImplementation((key: string) => (key === 'model' ? 'fbm1' : 0));
  });

  test('beamo offsets are bounded by the beamo bed even with a larger default model', () => {
    mockGetPreference.mockImplementation((key: string) => (key === 'model' ? 'fbb1b' : 0));

    const { container } = render(<BeamoSettings unitInputProps={{}} />);

    expect(container.querySelector('#set_diode_offset-x')).toHaveAttribute('max', '300');
    expect(container.querySelector('#set_diode_offset-y')).toHaveAttribute('max', '210');
  });

  test('beamo groups the three switches under a new-document caption', () => {
    const { getByRole } = render(<BeamoSettings unitInputProps={{}} />);
    const group = getByRole('group', { name: 'Defaults for new documents' });

    expect(group.querySelectorAll('[role="switch"]')).toHaveLength(3);
    expect(group.querySelector('#default-open-bottom')).not.toBeNull();
    expect(group.querySelector('#default-autofocus')).not.toBeNull();
    expect(group.querySelector('#default-diode')).not.toBeNull();
    expect(group.querySelector('#diode-one-way-engraving')).toBeNull();
  });

  test.each([
    ['desktop', false, desktopNote('beamo')],
    ['web', true, webNote('beamo')],
  ])('beamo shows one offset note (%s) that the offset inputs refer to', (_name, isWeb, text) => {
    mockIsWeb.mockReturnValue(isWeb);

    const { container, getAllByText } = render(<BeamoSettings unitInputProps={{}} />);

    expect(getAllByText(text)).toHaveLength(1);
    ['#set_diode_offset-x', '#set_diode_offset-y', '#autofocus-offset-input'].forEach((selector) =>
      expect(container.querySelector(selector)).toHaveAccessibleDescription(text),
    );
  });

  test.each([
    ['desktop', false, desktopNote('Ador')],
    ['web', true, webNote('Ador')],
  ])('Ador describes the default module and shows one offset note (%s)', (_name, isWeb, text) => {
    mockIsWeb.mockReturnValue(isWeb);

    const { container, getAllByText, getByRole } = render(<AdorSettings unitInputProps={{}} />);

    expect(getByRole('combobox')).toHaveAccessibleDescription(
      'Used when a layer needs a default laser module, including during import.',
    );
    expect(getAllByText(text)).toHaveLength(1);
    ['10w-laser-offset', '20w-laser-offset', 'printer-offset', '2w-ir-laser-offset'].forEach((id) => {
      expect(container.querySelector(`[id="${id}-x"]`)).toHaveAccessibleDescription(text);
      expect(container.querySelector(`[id="${id}-y"]`)).toHaveAccessibleDescription(text);
    });
    expect(container.querySelector('#low-power')).toHaveAttribute('data-precision', '1');
    expect(container.querySelector('#low-power')).not.toHaveAttribute('aria-describedby');
  });

  test('beamo II has no notes', () => {
    const { container } = render(<Beamo2Settings />);

    expect(container).not.toHaveTextContent('offsets');
    expect(container).not.toHaveTextContent('Defaults for new documents');
  });
});
