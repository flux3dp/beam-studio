import React, { act } from 'react';

import { render } from '@testing-library/react';
import { ConfigProvider, theme } from 'antd';

import { useAppearanceStore } from '@core/app/stores/appearanceStore';
import { getRoleColor } from '@core/helpers/designTokens';

import { enableStaticAppearanceTheme } from './staticTheme';

const Probe = (): React.JSX.Element => {
  const { token } = theme.useToken();

  return <span data-testid="primary">{token.colorPrimary}</span>;
};

describe('static popup theme', () => {
  afterEach(() => {
    ConfigProvider.config({ holderRender: undefined });
    jest.restoreAllMocks();
  });

  test('wraps antd static methods in the appearance theme, which follows later changes', () => {
    const config = jest.spyOn(ConfigProvider, 'config');

    enableStaticAppearanceTheme();

    const { holderRender } = config.mock.calls[0][0];
    const { getByTestId } = render(<>{holderRender!(<Probe />)}</>);
    const lightPrimary = getByTestId('primary').textContent;

    expect(lightPrimary).not.toBe(getRoleColor('action', 'dark'));

    act(() => useAppearanceStore.setState({ effective: 'dark' }));
    expect(getByTestId('primary').textContent).toBe(getRoleColor('action', 'dark'));

    act(() => useAppearanceStore.setState({ effective: 'light' }));
    expect(getByTestId('primary').textContent).toBe(lightPrimary);
  });
});
