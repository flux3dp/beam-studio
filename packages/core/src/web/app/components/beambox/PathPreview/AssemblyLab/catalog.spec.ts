import { catalogFor } from './catalog';
import { partsWorker } from './partsWorker';
import { collectSources } from './sources';
import type { Part, Source } from './types';

jest.mock('./partsWorker', () => ({ partsWorker: jest.fn() }));
jest.mock('./sources', () => ({ collectSources: jest.fn() }));

const scan = jest.mocked(collectSources);
const worker = jest.mocked(partsWorker);
const root = () => document.createElementNS('http://www.w3.org/2000/svg', 'svg');
const signal = new AbortController().signal;

beforeEach(() => {
  jest.resetAllMocks();
});

it('caches ineligible documents and invalidates on changes before observer delivery', async () => {
  const svg = root();

  scan.mockResolvedValue([]);
  expect(await catalogFor(svg, ['a'], signal)).toEqual([]);
  expect(await catalogFor(svg, ['a'], signal)).toEqual([]);
  expect(scan).toHaveBeenCalledTimes(1);
  svg.append(document.createElementNS(svg.namespaceURI, 'path'));
  await catalogFor(svg, ['a'], signal);
  await catalogFor(svg, ['a', 'b'], signal);
  await catalogFor(root(), ['a', 'b'], signal);
  expect(scan).toHaveBeenCalledTimes(4);
  expect(worker).not.toHaveBeenCalled();
});

it('reuses worker results until a layer or referenced symbol changes', async () => {
  const svg = root();
  const defs = root();

  defs.id = 'svg_defs';
  defs.innerHTML = '<defs><g/></defs>';
  document.body.append(defs);

  const parts = [{ id: 'solid' }] as Part[];
  const finish = jest.fn();

  scan.mockResolvedValue([{} as Source]);
  worker.mockImplementation(() => {
    const simulatedWorker = {
      onmessage: (_event: { data: Part[] }) => {},
      postMessage() {
        simulatedWorker.onmessage({ data: parts });
      },
      terminate: finish,
    };

    return simulatedWorker as unknown as Worker;
  });
  try {
    expect(await catalogFor(svg, ['a'], signal)).toBe(parts);
    expect(await catalogFor(svg, ['a'], signal)).toBe(parts);
    expect(worker).toHaveBeenCalledTimes(1);
    defs.querySelector('g')!.setAttribute('transform', 'scale(2)');
    await Promise.resolve();
    await catalogFor(svg, ['a'], signal);
    svg.setAttribute('display', 'none');
    await catalogFor(svg, ['a'], signal);
    expect(finish).toHaveBeenCalledTimes(3);
  } finally {
    defs.remove();
  }
});

it('terminates a cancelled worker and allows a new scan', async () => {
  const svg = root();
  const aborter = new AbortController();
  const terminate = jest.fn();

  scan.mockResolvedValueOnce([{} as Source]).mockResolvedValueOnce([]);
  worker.mockReturnValue({ postMessage: () => aborter.abort(), terminate } as unknown as Worker);
  await expect(catalogFor(svg, ['a'], aborter.signal)).rejects.toMatchObject({ name: 'AbortError' });
  expect(terminate).toHaveBeenCalledTimes(1);
  expect(await catalogFor(svg, ['a'], signal)).toEqual([]);
  expect(scan).toHaveBeenCalledTimes(2);
});
