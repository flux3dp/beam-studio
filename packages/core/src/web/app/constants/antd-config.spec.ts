import {
  ConfigModalBlock,
  configPanelInputTheme,
  fieldFocusShadow,
  objectPanelInputTheme,
  underlineInputTheme,
} from './antd-config';

describe('antd-config', () => {
  test('focus edge is a 2 px blue inset bottom shadow', () => {
    expect(fieldFocusShadow).toBe('inset 0 -2px 0 #0091ff');
  });

  test.each([
    ['configPanelInputTheme', configPanelInputTheme],
    ['objectPanelInputTheme', objectPanelInputTheme],
    ['underlineInputTheme', underlineInputTheme],
  ])('%s shows the focus edge', (_, theme) => {
    expect(theme.components?.InputNumber?.activeShadow).toBe(fieldFocusShadow);
  });

  test('modal block theme keeps its own focus look', () => {
    expect(ConfigModalBlock.components?.InputNumber?.activeShadow).toBe('none');
  });
});
