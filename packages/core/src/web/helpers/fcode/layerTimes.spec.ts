import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { createTaskWorker } from '@core/app/components/beambox/PathPreview/createTaskWorker';
import { parseFcode } from '@core/app/components/beambox/PathPreview/parseFcode';

import { getLayerTimes } from './getLayerTimes';
import { createLegacyTimer, estimateLayerTimes, readLayerTimes } from './layerTimes';
import { snapshotLegacyLayers } from './snapshotLegacyLayers';

jest.mock('@core/app/components/beambox/PathPreview/createTaskWorker', () => ({ createTaskWorker: jest.fn() }));

const text = (s: string) => [...new TextEncoder().encode(s)];
const lengthBytes = (n: number) => [...new Uint8Array(new Uint32Array([n]).buffer)];
const float = (n: number) => [...new Uint8Array(new Float32Array([n]).buffer)];
const chunk = (tag: string, data: number[]) => [...text(tag), ...lengthBytes(data.length), ...data];
const task = (info: object) => [
  ...text('TASK'),
  ...chunk('MAIN', text('INFO')),
  ...chunk('INFO', text(JSON.stringify(info))),
];
const v2 = (entries: number[]) =>
  Uint8Array.from([
    ...text('FCx0004\n'),
    ...chunk('FILE', text('{}')),
    ...lengthBytes(0),
    ...chunk('PREV', text('CONT')),
    ...chunk('CONT', entries),
    ...lengthBytes(0),
  ]).buffer;

describe('layer times', () => {
  it('keeps fractional and zero estimates in task order, decoding Swiftray names and canvas suffixes', () => {
    const buffer = v2([
      ...task({ display_color: '#FcAB33', name: '\\u96d5\\u523b@@c-1', time_cost: 0.375 }),
      ...task({ display_color: 'invalid', name: '雕刻', time_cost: 0 }),
    ]);

    expect(readLayerTimes(buffer)).toEqual([
      { color: '#FcAB33', name: '雕刻', seconds: 0.375 },
      { name: '雕刻', seconds: 0 },
    ]);
  });

  it('reads a real printer job without parsing pixels', async () => {
    const bytes = readFileSync(join(__dirname, '../../assets/fcode/ador-printer.fc'));

    await expect(getLayerTimes(new Blob([Uint8Array.from(bytes)]))).resolves.toEqual([
      { color: '#1D1D1B', name: '預設圖層', seconds: 24.68 },
    ]);
  });

  it.each(
    [text('TASK'), task({ name: 'Cut' }), task({ name: 'Cut', time_cost: -1 }), chunk('INFO', text('{'))].map(
      (invalid) => [invalid],
    ),
  )('drops incomplete breakdowns', (invalid) => {
    const buffer = v2([...task({ name: 'Good', time_cost: 12 }), ...invalid]);

    expect(readLayerTimes(buffer)).toBeUndefined();
  });

  it('ignores truncated content, plain GCode and unreadable blobs', async () => {
    expect(readLayerTimes(v2(task({ name: 'Good', time_cost: 12 })).slice(0, -6))).toBeUndefined();
    expect(readLayerTimes(Uint8Array.from(text('G1 X30 Y12')).buffer)).toBeUndefined();

    const blob = Object.assign(new Blob(['unreadable']), {
      arrayBuffer: jest.fn().mockRejectedValue(new Error('Read failed')),
    });

    await expect(getLayerTimes(blob)).resolves.toBeUndefined();
  });

  it('captures visible layers top first without zero repeats', () => {
    const scene = document.createElement('div');

    scene.innerHTML = `<svg id="svgcontent">
      <g class="layer"><title>Cut</title><path/></g>
      <g class="layer" data-ref="1"><title>Guide</title><path/></g>
      <g class="layer"><title>Unused</title><defs><path/></defs></g>
      <g class="layer" data-strength="20" data-repeat="0"><title>Empty</title><rect/></g>
      <g class="layer" data-strength="15" display="none"><title>Hidden</title><rect/></g>
      <g class="layer" data-strength="40" data-color="#112233"><title>Mark</title><g><text>Label</text></g></g>
    </svg>`;
    document.body.append(scene);
    try {
      expect(snapshotLegacyLayers()).toEqual([
        { color: '#112233', name: 'Mark', power: 40 },
        { name: 'Cut', power: 15 },
      ]);
    } finally {
      scene.remove();
    }
  });

  it('keeps cross-layer selections in the estimate without changing the editor', () => {
    const root = document.createElement('div');

    root.innerHTML = `<svg id="svgcontent">
      <g class="layer"><title>Cut</title></g>
      <g class="layer"><title>Mark</title></g>
      <g data-tempgroup="true">
        <path data-original-layer="Cut"/>
        <rect data-original-layer="Mark"/>
      </g>
    </svg>`;
    document.body.append(root);

    const before = root.innerHTML;

    try {
      expect(snapshotLegacyLayers().map(({ name }) => name)).toEqual(['Mark', 'Cut']);
      expect(root.innerHTML).toBe(before);
    } finally {
      root.remove();
    }
  });

  const legacy = {
    layers: [
      { name: 'Mark', power: 40 },
      { name: 'Cut', power: 30 },
    ],
    seconds: 12,
  };
  const script = [
    1,
    32,
    ...float(-0.4),
    224,
    ...float(600),
    ...float(20),
    32,
    ...float(0),
    32,
    ...float(-0.3),
    224,
    ...float(300),
    ...float(40),
  ];
  const buffer = Uint8Array.from([...chunk('FCx0001\n', script), ...lengthBytes(0), ...lengthBytes(0)]).buffer;

  it('uses matching PWM starts and motion times in both paths without changing the preview', () => {
    const timer = createLegacyTimer(buffer, legacy);

    expect(parseFcode(buffer, timer).parsedGcode.chunks).toEqual(parseFcode(buffer).parsedGcode.chunks);
    expect(timer?.result()).toEqual([
      { name: 'Mark', seconds: 4 },
      { name: 'Cut', seconds: 8 },
    ]);
    expect(estimateLayerTimes(buffer, legacy)).toEqual(timer?.result());
  });

  it('reads the camera calibration job from the original Beam series', () => {
    const bytes = readFileSync(join(__dirname, '../../assets/fcode/beam-series-camera.fc'));
    const input = { layers: [{ name: 'Camera', power: 18 }], seconds: 21.57 };

    expect(estimateLayerTimes(Uint8Array.from(bytes).buffer, input)).toEqual([{ name: 'Camera', seconds: 21.57 }]);
  });

  it('requires a complete v1 layer and power match', () => {
    expect(estimateLayerTimes(buffer)).toBeUndefined();
    expect(estimateLayerTimes(buffer, { ...legacy, layers: legacy.layers.slice(1) })).toBeUndefined();
    expect(estimateLayerTimes(buffer, { ...legacy, layers: [...legacy.layers].reverse() })).toBeUndefined();
  });
});

describe('large jobs', () => {
  const blob = new Blob([new Uint8Array(1024 * 1024 + 1)]);
  const worker = { onerror: jest.fn(), onmessage: jest.fn(), postMessage: jest.fn(), terminate: jest.fn() };

  beforeEach(() => {
    jest.clearAllMocks();
    jest.mocked(createTaskWorker).mockReturnValue(worker as unknown as Worker);
  });

  it('passes the immutable blob to the worker and releases it after receiving just the times', async () => {
    const layerTimes = [{ name: 'Logo', seconds: 12 }];

    worker.postMessage.mockImplementationOnce(() => worker.onmessage({ data: { layerTimes } }));
    await expect(getLayerTimes(blob)).resolves.toEqual(layerTimes);
    expect(worker.postMessage).toHaveBeenCalledWith({ blob, kind: 'timing', legacy: undefined });
    expect(worker.terminate).toHaveBeenCalledTimes(1);
  });

  it('leaves the total available when the worker cannot start', async () => {
    worker.postMessage.mockImplementationOnce(() => worker.onerror(new ErrorEvent('error')));
    await expect(getLayerTimes(blob)).resolves.toBeUndefined();
    expect(worker.terminate).toHaveBeenCalledTimes(1);
  });
});
