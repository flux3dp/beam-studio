import type { ThemeConfig } from 'antd';
import { theme } from 'antd';
import { match } from 'ts-pattern';

import { antdScreenTokens } from '@core/app/stores/screenStore';
import { getCompatColor, getRoleColor } from '@core/helpers/designTokens';
import isWeb from '@core/helpers/is-web';

import type { EffectiveAppearance } from './constants';

type AliasToken = NonNullable<ThemeConfig['token']>;

const webFontFamily = '"Plus Jakarta Sans", "Helvetica Neue", Arial, "PingFang TC", "Microsoft JhengHei", sans-serif';

export const ROOT_FONT_FAMILY =
  '"Helvetica Neue", "HelveticaNeue-Light", "Helvetica Neue Light", "Open Sans", Helvetica, Arial, "Lucida Grande", sans-serif, "Microsoft JhengHei", "微軟正黑體"';

type MappingAlgorithm = typeof theme.darkAlgorithm;

/**
 * Seed colours (colorPrimary, colorSuccess, …) are inputs to antd's palette maths, and the dark algorithm
 * blends them with the dark background, so the colour on screen would drift from the role. This step runs
 * after it and puts the exact role colour back, while the derived tints (backgrounds, borders) stay.
 */
const pinDarkSeedColours: MappingAlgorithm = (seed, map) => ({
  ...(map ?? theme.darkAlgorithm(seed)),
  colorError: getRoleColor('danger', 'dark'),
  colorLink: getRoleColor('link', 'dark'),
  colorPrimary: getRoleColor('action', 'dark'),
  colorSuccess: getRoleColor('success', 'dark'),
  colorWarning: getRoleColor('warning', 'dark'),
});

export const getAppearanceAlgorithm = (effective: EffectiveAppearance): ThemeConfig['algorithm'] =>
  match(effective)
    .with('light', () => theme.defaultAlgorithm)
    .with('dark', () => [theme.darkAlgorithm, pinDarkSeedColours])
    .exhaustive();

/**
 * Colour tokens mapped to resolved role values (PRD §8 "Ant mapping"). Light maps nothing: it keeps Ant
 * Design's own palette, the bright blue (#1677ff) that turns lighter under the pointer, which is the look
 * the app has always had. Concrete colours, because antd derives hover, active and background shades from
 * them in JS.
 */
export const getAppearanceTokens = (effective: EffectiveAppearance): Partial<AliasToken> =>
  match(effective)
    .with('light', () => ({}))
    .with('dark', () => {
      const role = (name: Parameters<typeof getRoleColor>[0]) => getRoleColor(name, 'dark');

      return {
        colorBgContainer: role('surface-raised'),
        colorBgElevated: role('surface-raised'),
        colorBgLayout: role('surface-app'),
        colorBgMask: role('scrim'),
        colorBorder: role('control-border'),
        colorBorderSecondary: role('divider'),
        colorError: role('danger'),
        colorLink: role('link'),
        colorLinkActive: role('link-pressed'),
        colorLinkHover: role('link-hover'),
        colorPrimary: role('action'),
        colorPrimaryActive: role('action-pressed'),
        // antd draws its focus outline in this colour
        colorPrimaryBorder: role('focus'),
        colorPrimaryHover: role('action-hover'),
        colorSplit: role('divider'),
        colorSuccess: role('success'),
        colorText: role('text'),
        colorTextDisabled: role('text-disabled'),
        colorTextLightSolid: role('on-action'),
        colorTextSecondary: role('text-secondary'),
        colorWarning: role('warning'),
      };
    })
    .exhaustive();

/**
 * Light adds two small things to Ant Design's defaults and nothing else: a faint blue wash under a hovered
 * or pressed secondary button. Its text and edge keep the default lighter-on-hover blues.
 */
const lightComponents: ThemeConfig['components'] = {
  Button: {
    defaultActiveBg: getCompatColor('secondary-button-pressed-bg'),
    defaultHoverBg: getCompatColor('secondary-button-hover-bg'),
  },
};

/** Dark draws its own field edges and status rings; light keeps Ant Design's soft focus glow. */
const getDarkFieldComponents = (): ThemeConfig['components'] => {
  const { colorError, colorWarning } = getAppearanceTokens('dark');
  const input = {
    activeBorderColor: getRoleColor('focus', 'dark'),
    activeShadow: 'none',
    errorActiveShadow: `inset 0 0 0 1px ${colorError}`,
    warningActiveShadow: `inset 0 0 0 1px ${colorWarning}`,
  };

  return {
    Input: input,
    InputNumber: input,
    Select: {
      activeBorderColor: input.activeBorderColor,
      activeOutlineColor: 'transparent',
      colorErrorOutline: 'transparent',
      colorWarningOutline: 'transparent',
    },
  };
};

export const getRootAntdTheme = (effective: EffectiveAppearance): ThemeConfig => ({
  algorithm: getAppearanceAlgorithm(effective),
  components: {
    ...(effective === 'light' ? lightComponents : getDarkFieldComponents()),
    Message: {
      // set this value because zIndex of windows custom title bar is 99999
      zIndexPopup: 100000,
    },
    Tooltip: {
      borderRadius: 6,
      ...(effective === 'dark' && {
        colorBgSpotlight: getRoleColor('tooltip-surface', effective),
        colorTextLightSolid: getRoleColor('on-tooltip', effective),
      }),
    },
  },
  token: {
    ...(effective === 'dark' && {
      colorPrimaryBorder: getRoleColor('focus', effective),
      controlOutline: getRoleColor('focus', effective),
    }),
    fontFamily: isWeb() ? webFontFamily : ROOT_FONT_FAMILY,
    lineWidthFocus: 2,
    ...antdScreenTokens,
    ...getAppearanceTokens(effective),
  },
});

/** For static methods (notification.info, …) rendered outside the root provider: colours only */
export const getStaticAntdTheme = (effective: EffectiveAppearance): ThemeConfig => ({
  algorithm: getAppearanceAlgorithm(effective),
  token: { ...getAppearanceTokens(effective), ...(isWeb() && { fontFamily: webFontFamily }) },
});
