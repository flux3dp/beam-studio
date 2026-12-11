jest.mock('@core/app/svgedit/history/undoManager', () => ({ addCommandToHistory: jest.fn() }));
jest.mock('@core/helpers/layer/check-vector', () => () => false);

import layerManager from '@core/app/svgedit/layer/layerManager';

import getNestElements from './getNestElements';

describe('getNestElements', () => {
  test('takes the shown, unlocked objects of the canvas being edited only', () => {
    document.body.innerHTML = `
      <svg id="svgroot"><svg id="svgcontent">
        <g class="layer"><title>Front</title><rect id="front" /></g>
        <g class="layer" data-canvas-id="c-back"><title>Back</title><rect id="back" /><filter id="f" /></g>
        <g class="layer" data-canvas-id="c-back" data-lock="true"><title>Locked</title><rect id="locked" /></g>
        <g class="layer" data-canvas-id="c-back" display="none"><title>Hidden</title><rect id="hidden" /></g>
        <metadata class="beam-canvases">{"version":1,"canvases":[{"id":"c0","name":"Front"},{"id":"c-back","name":"Back"}]}</metadata>
      </svg></svg>`;
    layerManager.reset(document.getElementById('svgcontent') as unknown as SVGSVGElement, true);

    expect(getNestElements().map(({ id }) => id)).toEqual(['front']);

    layerManager.setActiveCanvas('c-back');
    expect(getNestElements().map(({ id }) => id)).toEqual(['back']);
  });
});
