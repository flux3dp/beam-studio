import React from 'react';

import { render } from '@testing-library/react';

const mockGetConfig = jest.fn();
const mockGetPreference = jest.fn();

jest.mock('@core/app/components/settings/shared/hooks/useSettingStore', () => ({
  useSettingStore: () => ({
    getConfig: mockGetConfig,
    getPreference: mockGetPreference,
    setConfig: jest.fn(),
    setPreference: jest.fn(),
  }),
}));

jest.mock('@core/app/components/settings/shared/components/SettingFormItem');
jest.mock('@core/app/components/settings/shared/components/SettingSwitch');

import Path from './Path';

describe('settings/Path', () => {
  beforeEach(() => {
    mockGetConfig.mockReturnValue(0);
    mockGetPreference.mockReturnValue(false);
  });

  test('explains the speed limit and the closed-path overcut under their labels', () => {
    const { container } = render(<Path unitInputProps={{}} />);

    expect(container).toHaveTextContent(
      'description:Limits cutting along vector paths to the speed allowed for the current machine and setup.',
    );
    expect(container).toHaveTextContent('label:Closed-Path Overcut');
    expect(container).toHaveTextContent(
      'description:Continues the cut past the start point of a closed path. Set to 0 to turn off.',
    );
  });
});
