import React from 'react';
import { create } from 'zustand';
import { fireEvent, render } from '@testing-library/react';

const mockGetPreference = jest.fn();
const mockSetPreference = jest.fn();

const useSettingStore = create(() => ({ getPreference: mockGetPreference, setPreference: mockSetPreference }));

jest.mock('@core/app/components/settings/shared/hooks/useSettingStore', () => ({ useSettingStore }));
jest.mock('../shared/components/SettingSelect');
jest.mock('../shared/components/SettingFormItem');
jest.mock('../shared/components/SettingSwitch');

// AI contour detection switch is desktop-with-Swiftray only
jest.mock('@core/helpers/api/swiftray-client', () => ({ hasSwiftray: true }));
jest.mock('@core/helpers/is-web', () => () => false);

import Camera from './Camera';

describe('test Camera settings', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  test('should render correctly', () => {
    const { container } = render(<Camera />);

    expect(container).toMatchSnapshot();
  });

  test('says when auto full-area preview acts on its own and on which model the head moves', () => {
    const { container } = render(<Camera />);
    const row = container.querySelector('#set-auto-full-area-preview')?.parentElement;

    expect(row).toHaveTextContent(
      'description:Takes a photo of the whole work area each time you open and close the door of the selected ' +
        'beamo II, Beambox II or HEXA RF while it is idle. On beamo II, the laser head moves to take the photo.',
    );
  });

  test('change preview speed level', () => {
    const { container } = render(<Camera />);

    const selectControl = container.querySelector('.select-control');

    fireEvent.change(selectControl, { target: { value: '2' } });
    expect(mockSetPreference).toHaveBeenCalledTimes(1);
    expect(mockSetPreference).toHaveBeenCalledWith('preview_movement_speed_level', 2);
  });

  test('toggle switch controls', () => {
    const { container } = render(<Camera />);

    const switchControls = container.querySelectorAll('.switch-control');

    fireEvent.click(switchControls[0]);
    expect(mockSetPreference).toHaveBeenCalledTimes(1);
    expect(mockSetPreference).toHaveBeenNthCalledWith(1, 'enable-custom-preview-height', true);

    fireEvent.click(switchControls[1]);
    expect(mockSetPreference).toHaveBeenCalledTimes(2);
    expect(mockSetPreference).toHaveBeenNthCalledWith(2, 'keep-preview-result', true);

    fireEvent.click(switchControls[2]);
    expect(mockSetPreference).toHaveBeenCalledTimes(3);
    expect(mockSetPreference).toHaveBeenNthCalledWith(3, 'auto-full-area-preview', true);
  });
});
