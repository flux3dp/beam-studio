import type { ThemeConfig } from 'antd';
import { theme } from 'antd';
import { match } from 'ts-pattern';

import { antdScreenTokens } from '@core/app/stores/screenStore';
import { getCompatColor, getRoleColor } from '@core/helpers/designTokens';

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

const lightRole = (name: Parameters<typeof getRoleColor>[0]) => getRoleColor(name, 'light');

export const getAppearanceTokens = (effective: EffectiveAppearance): Partial<AliasToken> =>
  match(effective)
    .with('light', () => ({
      colorBgSpotlight: lightRole('tooltip-surface'),
      colorError: getCompatColor('status-critical'),
      colorInfo: getCompatColor('status-info'),
      colorLink: lightRole('link'),
      colorLinkActive: lightRole('link-pressed'),
      colorLinkHover: lightRole('link-hover'),
      colorPrimary: getCompatColor('selection-accent'),
      colorSuccess: getCompatColor('status-normal'),
      colorWarning: getCompatColor('status-warning'),
    }))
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

const lightField = {
  activeBorderColor: lightRole('focus'),
  colorBorder: lightRole('control-border-raised'),
  hoverBorderColor: getCompatColor('selection-accent'),
};

const lightComponents: ThemeConfig['components'] = {
  Button: {
    colorError: getCompatColor('danger-action'),
    colorErrorActive: getCompatColor('danger-action-pressed'),
    colorErrorBorderHover: getCompatColor('danger-action-hover'),
    colorErrorHover: getCompatColor('danger-action-hover'),
    colorPrimary: lightRole('action'),
    colorPrimaryActive: lightRole('action-pressed'),
    colorPrimaryHover: lightRole('action-hover'),
    dangerColor: lightRole('on-action'),
    defaultActiveBg: getCompatColor('secondary-button-pressed-bg'),
    defaultActiveBorderColor: lightRole('action-hover'),
    defaultActiveColor: lightRole('action-hover'),
    defaultBg: lightRole('surface-raised'),
    defaultBorderColor: getCompatColor('secondary-button-border'),
    defaultColor: '#1f1f1f',
    defaultHoverBg: getCompatColor('secondary-button-hover-bg'),
    defaultHoverBorderColor: lightRole('action'),
    defaultHoverColor: lightRole('action'),
    primaryColor: lightRole('on-action'),
  },
  Checkbox: { colorBorder: lightField.colorBorder },
  Form: { colorError: lightRole('danger'), colorSuccess: lightRole('success'), colorWarning: lightRole('warning') },
  Segmented: {
    itemActiveBg: getCompatColor('segmented-interaction-bg'),
    itemColor: getCompatColor('segmented-label'),
    itemHoverBg: getCompatColor('segmented-interaction-bg'),
    itemHoverColor: lightRole('link'),
    itemSelectedBg: lightRole('surface-raised'),
    itemSelectedColor: lightRole('link'),
  },
  Switch: {
    colorPrimary: getCompatColor('selection-accent'),
    colorPrimaryHover: lightRole('action'),
    colorTextQuaternary: getCompatColor('switch-off'),
    colorTextTertiary: getCompatColor('switch-off-hover'),
    handleBg: lightRole('surface-raised'),
  },
};

const getFieldComponents = (effective: EffectiveAppearance): ThemeConfig['components'] => {
  const fields = effective === 'light' ? lightField : { activeBorderColor: getRoleColor('focus', effective) };
  const { colorError, colorWarning } = getAppearanceTokens(effective);
  const input = {
    ...fields,
    activeShadow: 'none',
    errorActiveShadow: `inset 0 0 0 1px ${colorError}`,
    warningActiveShadow: `inset 0 0 0 1px ${colorWarning}`,
  };

  return {
    Input: input,
    InputNumber: input,
    Select: {
      ...fields,
      ...(effective === 'light' && { colorTextQuaternary: getCompatColor('field-glyph') }),
      activeOutlineColor: 'transparent',
      colorErrorOutline: 'transparent',
      colorWarningOutline: 'transparent',
    },
  };
};

export const getRootAntdTheme = (effective: EffectiveAppearance): ThemeConfig => ({
  algorithm: getAppearanceAlgorithm(effective),
  components: {
    ...(effective === 'light' && lightComponents),
    ...getFieldComponents(effective),
    Message: {
      // set this value because zIndex of windows custom title bar is 99999
      zIndexPopup: 100000,
    },
    Tooltip: {
      borderRadius: 6,
      colorBgSpotlight: getRoleColor('tooltip-surface', effective),
      colorTextLightSolid: getRoleColor('on-tooltip', effective),
    },
  },
  token: {
    colorPrimaryBorder: getRoleColor('focus', effective),
    controlOutline: getRoleColor('focus', effective),
    fontFamily: ROOT_FONT_FAMILY,
    lineWidthFocus: 2,
    ...antdScreenTokens,
    ...getAppearanceTokens(effective),
  },
});

/** For static methods (notification.info, …) rendered outside the root provider: colours only */
export const getStaticAntdTheme = (effective: EffectiveAppearance): ThemeConfig => ({
  algorithm: getAppearanceAlgorithm(effective),
  token: getAppearanceTokens(effective),
});
