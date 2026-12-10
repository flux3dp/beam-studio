import {
  ConfigModalBlock,
  configPanelInputTheme,
  fieldFocusShadow,
  objectPanelInputTheme,
  underlineInputTheme,
} from './antd-config';

describe('antd-config', () => {
  test('focus edge is a 2 px blue inset bottom shadow', () => {
    expect(fieldFocusShadow).toBe('inset 0 -2px 0 var(--focus-edge-color, #0091ff)');
  });

  test.each([
    ['ConfigModalBlock', ConfigModalBlock],
    ['configPanelInputTheme', configPanelInputTheme],
    ['objectPanelInputTheme', objectPanelInputTheme],
    ['underlineInputTheme', underlineInputTheme],
  ])('%s shows the focus edge', (_, theme) => {
    expect(theme.components?.InputNumber?.activeShadow).toBe(fieldFocusShadow);
  });
});
