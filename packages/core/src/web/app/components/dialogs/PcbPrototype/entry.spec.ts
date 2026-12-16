import JSZip from 'jszip';

import { openPcbSet } from './entry';
import { showPcb } from './show';

jest.mock('./show', () => ({ showPcb: jest.fn() }));

async function archive(name: string) {
  const zip = new JSZip();

  zip.file(name, 'Example contents');

  const buf = await zip.generateAsync({ type: 'arraybuffer' });

  return {
    name: 'sample.zip',
    size: buf.byteLength,
    slice: () => ({ arrayBuffer: async () => buf }),
  } as unknown as File;
}

it('lets ordinary artwork and report ZIPs continue through existing importers', async () => {
  expect(await openPcbSet([new File([], 'icon.svg')])).toBe(false);
  expect(await openPcbSet([await archive('info.json')])).toBe(false);
  expect(showPcb).not.toHaveBeenCalled();
});

it('opens a Gerber archive, an engineering handoff or a loose file set as a single project', async () => {
  for (const files of [
    [await archive('nested/top.gtl')],
    [await archive('project.beampcb')],
    [new File([], 'layer.gbr'), new File([], 'vias.drl')],
  ]) {
    expect(await openPcbSet(files)).toBe(true);
    expect(showPcb).toHaveBeenLastCalledWith(files);
  }
});
