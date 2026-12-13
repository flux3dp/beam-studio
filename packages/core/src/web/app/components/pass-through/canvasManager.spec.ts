import svgStringToCanvas from '@core/helpers/image/svgStringToCanvas';

import { PassThroughCanvasManager } from './canvasManager';

jest.mock('@core/app/widgets/FullWindowPanel/EmbeddedCanvasManager', () => class {});
jest.mock('@core/app/svgedit/utils/findDef', () => () => document.getElementById('svg_defs'));
jest.mock('@core/helpers/image/svgStringToCanvas', () => jest.fn());

class TestManager extends PassThroughCanvasManager {
  constructor() {
    super();
    this.width = 600;
    this.height = 1600;
    this.svgcontent = document.querySelector<SVGSVGElement>('#svgcontent')!;
    this.setPassThroughHeight(1200);
  }
}

describe('pass-through reference image', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    document.body.innerHTML = `<svg xmlns:xlink="http://www.w3.org/1999/xlink">
      <defs id="svg_defs">
        <symbol id="6.copy" data-bitmap="1"><image xlink:href="blob:https://editor.test/pixels"/></symbol>
        <symbol id="unused"><image href="blob:https://editor.test/unused"/></symbol>
      </defs>
      <svg id="svgcontent">
        <use href="#6.copy"/><use xlink:href="#6.copy"/>
        <image href="blob:https://editor.test/pixels"/>
      </svg></svg>`;
    jest.mocked(svgStringToCanvas).mockResolvedValue(document.createElement('canvas'));
  });

  afterEach(() => jest.restoreAllMocks());

  it('embeds a shared local source once, including numeric IDs, without editing the preview or live definitions', async () => {
    const fetch = jest.spyOn(global, 'fetch').mockResolvedValue({
      blob: async () => new Blob(['pixels'], { type: 'image/png' }),
      ok: true,
    } as Response);
    const manager = new TestManager();
    const before = document.body.innerHTML;

    const images = await manager.generateRefImage(200);

    expect(images).toEqual([null, expect.stringMatching(/^data:image\/png/)]);
    expect(fetch).toHaveBeenCalledTimes(1);
    expect(fetch).toHaveBeenCalledWith('blob:https://editor.test/pixels');

    const [svg, width, height] = jest.mocked(svgStringToCanvas).mock.calls[0];

    expect([width, height]).toEqual([120, 320]);
    expect(svg).not.toContain('blob:https://editor.test/pixels');
    expect(svg.match(/data:image\/png;base64,/g)).toHaveLength(2);
    expect(document.body.innerHTML).toBe(before);
  });

  it('rejects an expired reference instead of returning a blank image or waiting forever', async () => {
    jest.spyOn(global, 'fetch').mockRejectedValue(new Error('expired'));
    await expect(new TestManager().generateRefImage(200)).rejects.toThrow('expired');
    expect(svgStringToCanvas).not.toHaveBeenCalled();
  });

  it('never creates an invalid slice for a panel with no top padding', async () => {
    await expect(new TestManager().generateRefImage(0)).resolves.toEqual([]);
    expect(svgStringToCanvas).not.toHaveBeenCalled();
  });
});
