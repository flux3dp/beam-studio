import React from 'react';

import { render } from '@testing-library/react';
import { ConfigProvider, theme } from 'antd';

import { antdScreenTokens } from '@core/app/stores/screenStore';
import { getRoleColor } from '@core/helpers/designTokens';

import { getAppearanceTokens, getRootAntdTheme, getStaticAntdTheme } from './antdTheme';

describe('Ant Design theme for the appearance', () => {
  test('web UI and static dialogs share the locally packaged font in both appearances', () => {
    const version = window.FLUX.version;

    window.FLUX.version = 'web';
    try {
      for (const appearance of ['light', 'dark'] as const) {
        const stack = getRootAntdTheme(appearance).token?.fontFamily;

        expect(stack).toMatch(/^"Plus Jakarta Sans"/);
        expect(getStaticAntdTheme(appearance).token?.fontFamily).toBe(stack);
      }
    } finally {
      window.FLUX.version = version;
    }
  });

  test("light is Ant Design's own palette plus a hover wash on secondary buttons and a rounder tooltip", () => {
    expect(getRootAntdTheme('light')).toEqual({
      algorithm: theme.defaultAlgorithm,
      components: {
        Button: { defaultActiveBg: '#e6f4ff', defaultHoverBg: '#f0f7ff' },
        Message: { zIndexPopup: 100000 },
        Tooltip: { borderRadius: 6 },
      },
      token: {
        fontFamily:
          '"Helvetica Neue", "HelveticaNeue-Light", "Helvetica Neue Light", "Open Sans", Helvetica, Arial, "Lucida Grande", sans-serif, "Microsoft JhengHei", "微軟正黑體"',
        lineWidthFocus: 2,
        ...antdScreenTokens,
      },
    });
    // the bright primary blue, lighter under the pointer, comes from Ant Design itself
    expect(getAppearanceTokens('light')).toEqual({});
  });

  test('dark switches the algorithm and maps colours to dark roles, keeping every non-colour token', () => {
    const dark = getRootAntdTheme('dark');
    const light = getRootAntdTheme('light');

    expect(dark.algorithm).toEqual([theme.darkAlgorithm, expect.any(Function)]);
    expect(dark.components?.Message).toEqual(light.components?.Message);
    expect(dark.components?.Button).toBeUndefined();
    expect(dark.token).toEqual(
      expect.objectContaining({ ...antdScreenTokens, fontFamily: light.token?.fontFamily, lineWidthFocus: 2 }),
    );
    expect(dark.token).toEqual(
      expect.objectContaining({
        colorBgContainer: getRoleColor('surface-raised', 'dark'),
        colorBgElevated: getRoleColor('surface-raised', 'dark'),
        colorBgLayout: getRoleColor('surface-app', 'dark'),
        colorBorder: getRoleColor('control-border', 'dark'),
        colorError: getRoleColor('danger', 'dark'),
        colorLink: getRoleColor('link', 'dark'),
        colorPrimary: getRoleColor('action', 'dark'),
        colorPrimaryActive: getRoleColor('action-pressed', 'dark'),
        colorPrimaryBorder: getRoleColor('focus', 'dark'),
        colorPrimaryHover: getRoleColor('action-hover', 'dark'),
        colorSuccess: getRoleColor('success', 'dark'),
        colorText: getRoleColor('text', 'dark'),
        colorTextDisabled: getRoleColor('text-disabled', 'dark'),
        colorTextLightSolid: getRoleColor('on-action', 'dark'),
        colorTextSecondary: getRoleColor('text-secondary', 'dark'),
        colorWarning: getRoleColor('warning', 'dark'),
      }),
    );
  });

  test('static popups get the algorithm and colours only', () => {
    expect(getStaticAntdTheme('light')).toEqual({
      algorithm: theme.defaultAlgorithm,
      token: getAppearanceTokens('light'),
    });
    expect(getStaticAntdTheme('dark')).toEqual({
      algorithm: [theme.darkAlgorithm, expect.any(Function)],
      token: getAppearanceTokens('dark'),
    });
  });

  test('dark puts the exact role colours on screen, not the tones the dark algorithm blends from them', () => {
    const Probe = (): React.JSX.Element => {
      const { token } = theme.useToken();

      return (
        <span data-testid="tokens">
          {JSON.stringify([
            token.colorPrimary,
            token.colorPrimaryHover,
            token.colorSuccess,
            token.colorWarning,
            token.colorError,
            token.colorLink,
            token.colorText,
            token.colorTextSecondary,
            token.colorBgElevated,
            token.colorBorder,
          ])}
        </span>
      );
    };
    const { getByTestId } = render(
      <ConfigProvider theme={getRootAntdTheme('dark')}>
        <Probe />
      </ConfigProvider>,
    );

    expect(JSON.parse(getByTestId('tokens').textContent!)).toEqual(
      (
        [
          'action',
          'action-hover',
          'success',
          'warning',
          'danger',
          'link',
          'text',
          'text-secondary',
          'surface-raised',
          'control-border',
        ] as const
      ).map((role) => getRoleColor(role, 'dark')),
    );
  });
});
