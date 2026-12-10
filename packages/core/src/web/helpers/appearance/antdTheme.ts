import type { ThemeConfig } from 'antd';
import { theme } from 'antd';
import { match } from 'ts-pattern';

import { antdScreenTokens } from '@core/app/stores/screenStore';
import { getRoleColor } from '@core/helpers/designTokens';

import type { EffectiveAppearance } from './constants';

type AliasToken = NonNullable<ThemeConfig['token']>;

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
 * Colour tokens mapped to resolved role values (PRD §8 "Ant mapping"). Light maps nothing yet: it keeps
 * today's Ant defaults until the reviewed light-roles step (rollout step 2) adopts the roles. Concrete
 * colours, because antd derives hover, active and background shades from them in JS.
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
        colorLinkActive: role('action-pressed'),
        colorLinkHover: role('action-hover'),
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
 * The theme of the root ConfigProvider in app/router.tsx. Light is exactly the theme the app had before the
 * appearance machinery (parity.spec.ts); only the algorithm and colours change with the appearance.
 */
export const getRootAntdTheme = (effective: EffectiveAppearance): ThemeConfig => ({
  algorithm: getAppearanceAlgorithm(effective),
  components: {
    Message: {
      // set this value because zIndex of windows custom title bar is 99999
      zIndexPopup: 100000,
    },
  },
  token: {
    fontFamily: ROOT_FONT_FAMILY,
    ...antdScreenTokens,
    ...getAppearanceTokens(effective),
  },
});

/** For static methods (notification.info, …) rendered outside the root provider: colours only */
export const getStaticAntdTheme = (effective: EffectiveAppearance): ThemeConfig => ({
  algorithm: getAppearanceAlgorithm(effective),
  token: getAppearanceTokens(effective),
});
