import fs from 'fs';
import path from 'path';

import { findOpaqueBounds, fitSize, prepareExampleSvg, renderExampleThumbnail } from './renderExampleThumbnail';

const svg = (body: string, attributes = 'width="3000" height="2000"') =>
  `<svg id="svgcontent" ${attributes} xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink">${body}</svg>`;

describe('prepareExampleSvg', () => {
  test('takes the work area from width and height when the file has no viewBox', () => {
    expect(prepareExampleSvg(svg(''))?.viewBox).toEqual({ height: 2000, width: 3000, x: 0, y: 0 });
    expect(prepareExampleSvg(svg('', 'viewBox="0 -100 400 300" width="4000"'))?.viewBox).toEqual({
      height: 300,
      width: 400,
      x: 0,
      y: -100,
    });
  });

  test('refuses what is not an svg drawing with a size', () => {
    expect(prepareExampleSvg('PK\u0003\u0004 binary')).toBeNull();
    expect(prepareExampleSvg('<html xmlns="http://www.w3.org/1999/xhtml"></html>')).toBeNull();
    expect(prepareExampleSvg('<svg xmlns="http://www.w3.org/2000/svg"></svg>')).toBeNull();
    expect(prepareExampleSvg(svg('<g><rect></g>'))).toBeNull();
    expect(prepareExampleSvg(svg('', 'width="0" height="10"'))).toBeNull();
  });

  test('points image previews back at their symbols and drops what lives only in the editor', () => {
    const prepared = prepareExampleSvg(
      svg(`
        <defs>
          <symbol id="svg_1"><path d="M0 0L10 10" stroke="#000"/></symbol>
          <symbol id="svg_1_image" data-origin-symbol="svg_1"><image href="blob:gone"/></symbol>
          <symbol id="svg_2_image" data-origin-symbol="svg_2"><image href="blob:gone"/></symbol>
          <filter id="kept"/>
        </defs>
        <script>alert(1)</script>
        <foreignObject><div xmlns="http://www.w3.org/1999/xhtml">x</div></foreignObject>
        <g class="layer" clip-path="url(#scene_mask)">
          <use id="a" xlink:href="#svg_1_image"/>
          <use id="b" xlink:href="#svg_2_image"/>
          <image id="c" filter="url(#filter#333333)" mask="url('#nowhere')"/>
          <image id="d" filter="url(#kept)"/>
          <text id="e" font-postscript="Arial-BoldMT">hello</text>
          <text id="f" font-family="Noto Sans" font-postscript="NotoSans-Regular">hi</text>
        </g>`),
    )!;
    const { doc } = prepared;
    const byId = (id: string) => doc.querySelector(`[id="${id}"]`)!;

    expect(doc.querySelector('script')).toBeNull();
    expect(doc.querySelector('foreignObject')).toBeNull();
    expect(byId('a').getAttribute('xlink:href')).toBe('#svg_1');
    // no vector symbol to go back to: left as it is
    expect(byId('b').getAttribute('xlink:href')).toBe('#svg_2_image');
    expect(doc.querySelector('.layer')!.hasAttribute('clip-path')).toBe(false);
    expect(byId('c').hasAttribute('filter')).toBe(false);
    expect(byId('c').hasAttribute('mask')).toBe(false);
    expect(byId('d').getAttribute('filter')).toBe('url(#kept)');
    expect(byId('e').getAttribute('font-family')).toBe("'Arial', sans-serif");
    expect(byId('f').getAttribute('font-family')).toBe('Noto Sans');
    expect(doc.documentElement.firstElementChild!.localName).toBe('style');
    expect(doc.documentElement.firstElementChild!.textContent).toContain('non-scaling-stroke');
  });

  test('every starter example that ships prepares into a drawing the image can render alone', () => {
    const dir = path.resolve(__dirname, '../../../../../../apps/app/public/examples');
    // the files `getStarterExampleKey` offers, one per model
    const files = [
      'ador_example_laser.bvg',
      'badge.bvg',
      'beambox_2_example.bvg',
      'beamo_2_example_laser.bvg',
      'hello-beambox.bvg',
      'hexa_example.bvg',
      'hexa_rf_example.bvg',
      'promark_example.bvg',
    ];

    files.forEach((file) => {
      const prepared = prepareExampleSvg(fs.readFileSync(path.join(dir, file), 'utf-8'));

      expect(prepared).not.toBeNull();

      const { doc, viewBox } = prepared!;
      const ids = new Set(Array.from(doc.querySelectorAll('[id]'), (elem) => elem.getAttribute('id')));

      expect(viewBox.width).toBeGreaterThan(0);
      expect(viewBox.height).toBeGreaterThan(0);
      doc.querySelectorAll('[clip-path], [filter], [mask]').forEach((elem) => {
        ['clip-path', 'filter', 'mask'].forEach((attribute) => {
          const id = /#([^'")]+)/.exec(elem.getAttribute(attribute) ?? '')?.[1];

          if (id) expect(ids).toContain(id);
        });
      });
      doc.querySelectorAll('use').forEach((use) => {
        const href = use.getAttribute('xlink:href') ?? use.getAttribute('href');

        expect(ids).toContain(href!.slice(1));
        expect(href).not.toMatch(/_image$/);
      });
    });
  });
});

describe('findOpaqueBounds', () => {
  test('finds the box around every visible pixel, and nothing in a blank picture', () => {
    const image = new ImageData(10, 8);

    expect(findOpaqueBounds(image)).toBeNull();

    image.data[(2 * 10 + 3) * 4 + 3] = 255;
    image.data[(5 * 10 + 7) * 4 + 3] = 1;

    expect(findOpaqueBounds(image)).toEqual({ height: 4, width: 5, x: 3, y: 2 });
  });
});

describe('fitSize', () => {
  test('scales the longest side to the size, keeping at least a pixel on the other', () => {
    expect(fitSize({ height: 2000, width: 3000 }, 1024)).toEqual([1024, 683]);
    expect(fitSize({ height: 400, width: 100 }, 112)).toEqual([28, 112]);
    expect(fitSize({ height: 1, width: 5000 }, 112)).toEqual([112, 1]);
  });
});

describe('renderExampleThumbnail', () => {
  const sources: string[] = [];
  const descriptor = Object.getOwnPropertyDescriptor(HTMLImageElement.prototype, 'src')!;
  let getImageData: jest.SpyInstance;

  beforeAll(() => {
    // jsdom draws nothing: images load at once, and the scan sees a design at pixels 100–199 × 50–99
    Object.defineProperty(HTMLImageElement.prototype, 'src', {
      configurable: true,
      get() {
        return this.getAttribute('src');
      },
      set(value: string) {
        sources.push(decodeURIComponent(value));
        this.setAttribute('src', value);
        setTimeout(() => this.onload?.());
      },
    });
    getImageData = jest
      .spyOn(CanvasRenderingContext2D.prototype, 'getImageData')
      .mockImplementation((_x: number, _y: number, width: number, height: number) => {
        const image = new ImageData(width, height);

        for (let y = 50; y < 100; y += 1) {
          for (let x = 100; x < 200; x += 1) image.data[(y * width + x) * 4 + 3] = 255;
        }

        return image;
      });
  });

  afterAll(() => {
    Object.defineProperty(HTMLImageElement.prototype, 'src', descriptor);
    getImageData.mockRestore();
  });

  beforeEach(() => {
    sources.length = 0;
  });

  test('scans the whole work area, then draws only the design with a margin at both sizes', async () => {
    const images = await renderExampleThumbnail(
      svg('<rect x="0" y="0" width="10" height="10"/>', 'width="2048" height="1024"'),
    );

    expect(images.card).toBeInstanceOf(Blob);
    expect(images.detail).toBeInstanceOf(Blob);
    expect(sources).toHaveLength(3);

    const frames = sources.map((source) => {
      const root = new DOMParser().parseFromString(source.replace(/^data:[^,]*,/, ''), 'image/svg+xml').documentElement;

      return ['viewBox', 'width', 'height'].map((name) => root.getAttribute(name)).join(' / ');
    });

    // scan: 1024 × 512 pixels over the 2048 × 1024 work area, so a pixel is 2 units
    expect(frames[0]).toBe('0 0 2048 1024 / 1024 / 512');
    // design 200–399 × 100–199 units, margin 6% of 200 plus one scan pixel = 14 units
    expect(frames[1]).toBe('186 86 228 128 / 112 / 63');
    expect(frames[2]).toBe('186 86 228 128 / 640 / 359');
  });

  test('a scene that draws nothing has no thumbnail', async () => {
    getImageData.mockImplementationOnce(
      (_x: number, _y: number, width: number, height: number) => new ImageData(width, height),
    );

    await expect(renderExampleThumbnail(svg(''))).rejects.toThrow('The example draws nothing');
    await expect(renderExampleThumbnail('not svg')).rejects.toThrow('Not an svg drawing');
  });
});
