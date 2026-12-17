jest.mock('@core/app/svgedit/transform/rotation', () => ({}));
jest.mock('@core/app/actions/progress-caller', () => ({}));
jest.mock('@core/app/svgedit/currentFileManager', () => ({}));
jest.mock('@core/app/svgedit/history/undoManager', () => ({}));
jest.mock('@core/helpers/layer/layer-helper', () => ({}));
jest.mock('@core/helpers/layer/layer-config-helper', () => ({}));
jest.mock('@core/helpers/color/updateElementColor', () => jest.fn());
jest.mock('@core/app/actions/alert-caller', () => ({ popUp: jest.fn() }));
jest.mock('@core/app/svgedit/selection', () => ({ selectOnly: jest.fn(), tempGroupSelectedElements: jest.fn() }));
jest.mock('@core/app/svgedit/layer/layerManager', () => ({ setSelectedLayers: jest.fn() }));
jest.mock('@core/app/svgedit/group/ungroup', () => jest.fn());
jest.mock('@core/app/svgedit/transform/recalculate', () => ({}));
jest.mock('@core/helpers/symbol-helper/symbolMaker', () => ({ switchImageSymbol: jest.fn() }));
jest.mock('@core/helpers/svg-editor-helper', () => ({ getSVGAsync: jest.fn() }));
jest.mock('@core/helpers/variableText', () => ({ getVariableTextType: () => 0 }));

import alertCaller from '@core/app/actions/alert-caller';
import symbolMaker from '@core/helpers/symbol-helper/symbolMaker';
import { disassembleUse } from './disassembleUse';

test('a clipped image proxy is rejected before switching the symbol or recording a command', async () => {
  const div = document.createElement('div');

  div.innerHTML =
    '<svg><symbol id="art"><defs><clipPath id="mask"><rect/></clipPath></defs><g clip-path="url(#mask)"/></symbol><symbol id="art_image" data-origin-symbol="art"/><use href="#art_image"/></svg>';
  document.body.append(div);
  try {
    const command = await disassembleUse([div.querySelector('use')!], { showProgress: false, skipConfirm: true });

    expect(alertCaller.popUp).toHaveBeenCalledTimes(1);
    expect(symbolMaker.switchImageSymbol).not.toHaveBeenCalled();
    expect(command?.isEmpty()).toBe(true);
  } finally {
    div.remove();
  }
});
