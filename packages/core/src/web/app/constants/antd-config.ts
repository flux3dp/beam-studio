import type { ThemeConfig } from 'antd';

import { getCompatColor } from '@core/helpers/designTokens';

// keyboard and pointer focus on a right-panel field: a 2 px blue edge drawn inside the bottom of the control,
// so nothing moves and dense rows do not overlap. UnitInput's underline draws the same edge on its container
// (so it spans the unit text) and drops this shadow there to keep the total at 2 px.
export const fieldFocusColor = getCompatColor('field-focus');
export const fieldFocusShadow = `inset 0 -2px 0 var(--focus-edge-color, ${fieldFocusColor})`;

export const iconButtonTheme: ThemeConfig = {
  components: {
    Button: {
      // icon color
      colorText: '#494949',
      colorTextDisabled: '#CECECE',
      // button size
      controlHeight: 24,
      // icon size
      fontSize: 24,
      lineHeight: 1,
      // border
      lineWidth: 0,
    },
  },
};

export const textButtonTheme: ThemeConfig = {
  components: {
    Button: {
      borderRadius: 6,
      // icon and text color
      colorText: '#333333',
      colorTextDisabled: '#B9B9B9',
      // button size
      controlHeight: 32,
      defaultShadow: 'none',
      // icon size
      fontSize: 24,
      lineHeight: 1,
      // margin between icon and text
      marginXS: 4,
    },
  },
};

const sliderInk = '#494949';

export const neutralSliderTokens = {
  colorPrimary: sliderInk,
  colorPrimaryBorder: '#7c7c7c',
  colorPrimaryBorderHover: sliderInk,
};

export const sliderTheme: ThemeConfig = {
  token: {
    // track background when hovered
    colorFillSecondary: '#E0E0DF',
    // track background
    colorFillTertiary: '#E0E0DF',
  },
};

export const selectTheme: ThemeConfig = {
  components: {
    Select: {
      borderRadius: 0,
      colorBgContainer: 'transparent',
      colorBgContainerDisabled: 'transparent',
      controlHeight: 24,
      // box shadow
      controlOutline: 'transparent',
    },
  },
};

export const underlineInputTheme: ThemeConfig = {
  components: {
    InputNumber: {
      activeShadow: fieldFocusShadow,
      controlWidth: 70,
    },
  },
  token: {
    colorBgContainer: 'transparent',
    colorBgContainerDisabled: 'transparent',
    controlPaddingHorizontal: 6,
    fontSize: 14,
    lineWidth: 0,
  },
};

export const objectPanelInputTheme: ThemeConfig = {
  components: {
    InputNumber: {
      activeShadow: fieldFocusShadow,
      controlWidth: 66,
    },
  },
  token: {
    colorBgContainer: 'transparent',
    colorBgContainerDisabled: 'transparent',
    controlPaddingHorizontal: 6,
    fontSize: 12,
    lineWidth: 0,
  },
};

export const configPanelInputTheme: ThemeConfig = {
  components: {
    InputNumber: {
      activeShadow: fieldFocusShadow,
      controlWidth: 80,
    },
  },
  token: {
    colorBgContainer: 'transparent',
    colorBgContainerDisabled: 'transparent',
    fontSize: 13,
    lineWidth: 0,
  },
};

export const ConfigModalBlock: ThemeConfig = {
  components: {
    InputNumber: {
      activeBorderColor: '#cecece',
      activeShadow: fieldFocusShadow,
      controlWidth: 40,
      hoverBorderColor: '#cecece',
      paddingInlineSM: 0,
    },
    Slider: {
      handleLineWidth: 2,
      handleLineWidthHover: 2,
      handleSize: 10,
      handleSizeHover: 10,
      railSize: 6,
    },
  },
  token: {
    colorBgContainerDisabled: 'transparent',
    lineWidth: 0,
  },
};

export const ColorRatioModalBlock: ThemeConfig = {
  ...ConfigModalBlock,
  components: {
    ...ConfigModalBlock.components,
    Button: {
      colorPrimary: '#494949',
      colorPrimaryActive: '#242424',
      colorPrimaryHover: '#575757',
      primaryColor: '#ffffff',
    },
    Slider: {
      ...ConfigModalBlock.components!.Slider,
      dotActiveBorderColor: sliderInk,
      handleActiveColor: sliderInk,
      handleColor: '#cecece',
      trackBg: 'transparent',
      trackBgDisabled: 'transparent',
      trackHoverBg: 'transparent',
    },
  },
  token: {
    colorBgContainerDisabled: 'transparent',
    colorPrimary: '#494949',
    colorPrimaryBorder: '#cecece',
    colorPrimaryBorderHover: sliderInk,
    lineWidth: 0,
  },
};

export const compactDropdownTheme: ThemeConfig = {
  components: {
    Dropdown: {
      colorTextLightSolid: '#ffffff',
      controlHeight: 28,
      controlPaddingHorizontal: 12,
      fontSize: 13,
      lineHeight: 20 / 13,
    },
  },
};
