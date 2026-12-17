import { LayerModule } from '@core/app/constants/layer-module/layer-modules';
import { LaserType } from '@core/app/constants/promark-constants';
import { useDocumentStore } from '@core/app/stores/documentStore';
import { getPromarkInfo, setPromarkInfo } from '@core/helpers/device/promark/promark-info';
import { useCanvasesStore } from '@core/app/stores/canvases/canvasesStore';

jest.unmock('@core/helpers/layer/layer-config-helper');
jest.mock('@core/app/svgedit/layer/layerManager', () => ({}));
jest.mock('@core/helpers/layer/full-color/toggleFullColorLayer', () => jest.fn());
jest.mock('@core/helpers/presets/preset-helper', () => ({}));
jest.mock('@core/helpers/layer-module/layer-module-helper', () => ({}));
jest.mock('@core/app/actions/alert-caller', () => ({}));
jest.mock('@core/helpers/api/alert-config', () => ({}));
jest.mock('@core/app/svgedit/workarea', () => ({ height: 2000, minY: 0, model: 'fbm1', width: 3000 }));

const mockMeasure = jest.fn();

jest.mock('@core/app/svgedit/utils/getBBox', () => ({
  getBBoxFromElements: ([elem]: Element[]) => mockMeasure(elem),
}));

import { countObjectsOutsideWorkarea } from '@core/app/actions/beambox/export/GoButton/checkObjectsOutsideWorkarea';

import { reviewLayers } from './review';

const scene = (markup: string) => {
  document.body.innerHTML = `<svg id="svgcontent">${markup}</svg>`;

  return document.getElementById('svgcontent')!;
};

const read = (root: Element) => {
  const scan = reviewLayers(root, [LayerModule.LASER_UNIVERSAL]);
  let result = scan.next();

  while (!result.done) result = scan.next();

  return result.value;
};

describe('reviewLayers', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockMeasure.mockImplementation((elem: Element) => ({
      height: 10,
      width: 20,
      x: Number(elem.getAttribute('x')),
      y: 10,
    }));
  });

  test('still reports unselected off-bed objects on a partly selected layer', () => {
    const root = scene(`
      <g class="layer"><title>Cut</title><rect x="-15"/></g>
      <g data-tempgroup="true"><rect data-original-layer="Cut"/><rect data-original-layer="Cut"/></g>`);

    expect(read(root)[0]).toMatchObject({ outside: [root.querySelector('g.layer rect')], reasons: ['selection'] });
  });

  test('excludes artwork made fully transparent by fractional SVG opacity notation', () => {
    const root = scene('<g class="layer"><title>Cut</title><g opacity="0.00"><rect x="-5"/></g></g>');

    expect(read(root)[0]).toMatchObject({ reasons: ['empty'], status: 'excluded' });
    expect(mockMeasure).not.toHaveBeenCalled();
  });

  test('uses active-canvas layer order, display names, editor defaults and locked artwork', () => {
    const root = scene(`
      <g class="layer"><title>Cut</title><rect/></g>
      <g class="layer" data-canvas-id="c-back"><title>Cut@@c-back</title><rect x="-1"/></g>
      <g class="layer" data-lock="true" data-strength="42" data-speed="100" data-repeat="3">
        <title>Mark</title><rect x="-10"/>
      </g>`);
    const before = root.outerHTML;

    useCanvasesStore.setState({
      canvases: [
        { id: 'c0', name: 'A' },
        { id: 'c-back', name: 'B' },
      ],
    });
    expect(read(root)).toMatchObject([
      {
        locked: true,
        name: 'Mark',
        outside: [expect.any(Element)],
        power: 42,
        repeat: 3,
        speed: 100,
        status: 'expected',
      },
      { name: 'Cut', outside: [], power: 15, repeat: 1, speed: 20, status: 'expected' },
    ]);
    useCanvasesStore.setState({ activeCanvasId: 'c-back' });
    expect(read(root)).toMatchObject([{ name: 'Cut', outside: [expect.any(Element)], status: 'expected' }]);
    expect(root.outerHTML).toBe(before);
  });

  test.each([
    ['display="none" data-repeat="0"', 'excluded', ['hidden', 'zero_pass']],
    ['data-ref="1"', 'excluded', ['reference']],
    ['data-ref="true"', 'unknown', ['invalid']],
    ['data-strength="0"', 'unknown', ['zero_power']],
    ['data-strength="abc"', 'unknown', ['invalid']],
    ['data-speed="0"', 'unknown', ['invalid']],
    ['data-speed="100000"', 'unknown', ['invalid']],
    ['data-repeat="100000"', 'unknown', ['invalid']],
    ['data-repeat="1.5"', 'unknown', ['invalid']],
    ['data-module="7" data-strength="0"', 'unknown', ['unsupported']],
    ['data-module="4"', 'unknown', ['unsupported']],
    ['data-module="-1"', 'unknown', ['unsupported']],
    ['data-fullcolor="1"', 'unknown', ['unsupported']],
    ['data-module="999"', 'unknown', ['unsupported']],
  ])('does not run geometry checks for %s', (attrs, status, reasons) => {
    const [row] = read(scene(`<g class="layer" ${attrs}><title>Mark</title><rect x="-1"/></g>`));

    expect(row).toMatchObject({ outside: [], reasons, status });
    expect(mockMeasure).not.toHaveBeenCalled();
  });

  test('ignores hidden children and empty nested groups, and uses the actual printing speed', () => {
    const root = scene(`
      <g class="layer"><title>Empty</title><defs><rect/></defs><g><rect display="none"/></g></g>
      <g class="layer" data-module="5" data-strength="0"><title>Print</title><image/></g>`);

    root.lastElementChild!.setAttribute('data-printingSpeed', '30');

    const rows = read(root);

    expect(rows[0].power).toBeUndefined();
    expect(rows).toMatchObject([
      { reasons: ['unsupported'], speed: 30 },
      { reasons: ['empty'], status: 'excluded' },
    ]);
  });

  test('skips a failed measurement and still locates later artwork on the same layer', () => {
    const root = scene('<g class="layer"><title>Cut</title><rect/><rect x="-10"/></g>');

    mockMeasure.mockImplementationOnce(() => {
      throw new Error('measurement failed');
    });

    const [row] = read(root);

    expect(row.partial).toBe(true);
    expect(row.outside).toEqual([root.querySelector('rect:last-child')]);
  });

  test('checks ordinary edges and compensated groups once, in agreement with Go', () => {
    const root = scene(`
      <g class="layer" data-kerf="0.2"><title>Cut</title>
        <g><rect x="0" y="20" width="200" height="100" fill="none"/></g>
      </g>
      <g class="layer"><title>Mark</title><rect x="-0.0000001"/><rect x="-1"/></g>`);
    const rows = read(root);

    expect(rows.map((row) => row.outside.length)).toEqual([1, 1]);
    expect(rows[1].outside[0]).toBe(root.querySelector('g.layer > g'));
    expect(countObjectsOutsideWorkarea()).toBe(2);
  });

  test('uses the existing cut-preset test and clears the warning when a stroke is added', () => {
    const root = scene('<g class="layer"><title>Cut</title><rect fill="black"/></g>');
    const group = root.firstElementChild!;

    group.setAttribute('data-configName', 'my_cutting');
    expect(read(root)[0].missingVectors).toBe(false);
    group.setAttribute('data-configName', 'wood_3mm_cutting');
    expect(read(root)[0].missingVectors).toBe(true);
    group.insertAdjacentHTML('beforeend', '<line stroke="black" x2="50"/>');
    expect(read(root)[0].missingVectors).toBe(false);
  });

  test('restores temporary selection ownership without dismantling a selection', () => {
    const root = scene(`
      <g class="layer"><title>A</title></g><g class="layer"><title>B</title></g>
      <g data-tempgroup="true"><rect data-original-layer="A"/><rect data-original-layer="B"/></g>`);
    const before = root.outerHTML;

    expect(read(root)).toMatchObject([
      { reasons: ['selection'], status: 'expected' },
      { reasons: ['selection'], status: 'expected' },
    ]);
    expect(root.outerHTML).toBe(before);
    expect(mockMeasure).not.toHaveBeenCalled();
    root.querySelector('rect')!.removeAttribute('data-original-layer');
    expect(read(root).map((row) => row.status)).toEqual(['unknown', 'unknown']);
  });

  test('avoids mutating empty text lines and keeps errors local to an unreadable layer', () => {
    const root = scene(`
      <g class="layer"><title>Text</title><text><tspan>Title</tspan><tspan/></text></g>
      <g class="layer"><title>Mark</title><rect x="-10"/></g>
      <g class="layer"><title>Broken</title><rect/></g>`);

    mockMeasure.mockImplementationOnce(() => {
      throw new Error('measurement failed');
    });
    expect(read(root)).toMatchObject([
      { partial: true },
      { outside: [expect.any(Element)], partial: false },
      { partial: true },
    ]);
    expect(mockMeasure).toHaveBeenCalledTimes(2);
  });
});

test('does not report clamped power for out-of-range UV frequencies', () => {
  const previous = getPromarkInfo();
  const { workarea } = useDocumentStore.getState();

  try {
    setPromarkInfo({ laserType: LaserType.UV, watt: 5 });
    useDocumentStore.setState({ workarea: 'fpm1' });

    const root = scene('<g class="layer" data-frequency="27"><title>Cut</title><rect/></g>');

    expect(read(root)[0]).toMatchObject({ reasons: ['invalid'], status: 'unknown' });
    root.firstElementChild!.setAttribute('data-frequency', '40');
    expect(read(root)[0]).toMatchObject({ power: 100, status: 'expected' });
  } finally {
    setPromarkInfo(previous);
    useDocumentStore.setState({ workarea });
  }
});
