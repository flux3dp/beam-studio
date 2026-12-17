import progressCaller from '@core/app/actions/progress-caller';
import { openMultiFileImport } from '@core/app/components/dialogs/MultiFileImport/open';
import { notifyDocumentReplaced } from '@core/helpers/browserCopies/signals';

import { readArtwork } from './artwork';
import { readBeamDesigns } from './beam';
import { installDesigns, measureSource } from './install';
import { renderPreview } from './renderPreview';
import type { MultiFileOptions } from './types';

import { importMultipleFiles } from '.';

const mockAlert = jest.fn();
const mockChange = jest.fn();
const mockClear = jest.fn();

jest.mock('@core/app/actions/alert-caller', () => ({ popUpError: (args: unknown) => mockAlert(args) }));
jest.mock('@core/app/actions/canvas/canvasEvents', () => ({ addImage: () => mockChange() }));
jest.mock('@core/app/actions/progress-caller', () => ({
  checkIdExist: () => false,
  openSteppingProgress: jest.fn(),
  popById: jest.fn(),
}));
jest.mock('@core/app/components/dialogs/MultiFileImport/open', () => ({ openMultiFileImport: jest.fn() }));
jest.mock('@core/app/svgedit/canvases/canvasManager', () => ({
  canAddCanvas: () => true,
  prepareCanvasChange: () => mockClear(),
  withCanvasLocked: (run: () => Promise<boolean>) => run(),
}));
jest.mock('@core/app/svgedit/layer/layerManager', () => ({
  getCurrentLayerName: () => 'Original',
  getSelectedLayers: () => ['Original'],
  setSelectedLayers: jest.fn(),
}));
jest.mock('@core/app/svgedit/selection', () => ({ getSelectedElements: () => [] }));
jest.mock('@core/app/svgedit/workarea', () => ({ maxY: 2100, width: 3000 }));
jest.mock('@core/helpers/device-error-handler', () => ({ escapeHtml: (value: string) => value }));
jest.mock('@core/helpers/svg-editor-helper', () => ({}));
jest.mock('@core/app/svgedit/utils/getBBox', () => ({}));
jest.mock('./artwork', () => ({ readArtwork: jest.fn() }));
jest.mock('./beam', () => ({ readBeamDesigns: jest.fn() }));
jest.mock('./renderPreview', () => ({ renderPreview: jest.fn() }));
jest.mock('./install', () => ({ installDesigns: jest.fn(), measureSource: jest.fn() }));

const options: MultiFileOptions = {
  gapX: 2,
  gapY: 4,
  height: 60,
  mergeBy: 'name',
  mode: 'auto',
  nesting: false,
  width: 60,
};
const file = (name: string) => new File(['input'], name);
const design = (name: string) => ({ defs: [], layers: [], name });

beforeEach(() => {
  jest.clearAllMocks();
  jest.mocked(openMultiFileImport).mockImplementation(async ({ buildPreview }) => {
    await buildPreview(options, jest.fn(), new AbortController().signal);

    return options;
  });
  jest.mocked(readBeamDesigns).mockImplementation(async ({ name }) => [design(name)]);
  jest.mocked(readArtwork).mockImplementation(async ({ name }) => design(name));
  jest.mocked(measureSource).mockReturnValue({ height: 500, width: 500, x: 25, y: 30 });
});

test('shows one dialog with the current bed limits and publishes all overflow canvases in one operation', async () => {
  const files = ['a.beam', 'b.beam', 'c.png'].map(file);

  await expect(importMultipleFiles(files)).resolves.toBe(true);
  expect(openMultiFileImport).toHaveBeenCalledWith({
    beamCount: 2,
    buildPreview: expect.any(Function),
    files,
    height: 210,
    separateOnly: false,
    width: 300,
  });
  expect(installDesigns).toHaveBeenCalledTimes(1);
  expect(jest.mocked(installDesigns).mock.calls[0][2]).toHaveLength(3);
  expect(mockChange).toHaveBeenCalledTimes(1);
});

test.each(['ai', 'DXF', 'Pdf'])(
  'forces separate canvases even if the dialog requests automatic layout with %s',
  async (ext) => {
    const files = [file('first.' + ext), file('second.beam')];

    await expect(importMultipleFiles(files)).resolves.toBe(true);
    expect(openMultiFileImport).toHaveBeenCalledWith(expect.objectContaining({ separateOnly: true }));
    expect(measureSource).not.toHaveBeenCalled();
    expect(jest.mocked(installDesigns).mock.calls[0][3].mode).toBe('separate');
  },
);

test('asks SVG and DXF first and shares their choices without changing placement order or leaking to the next batch', async () => {
  const files = ['one.pdf', 'two.dxf', 'three.svg', 'four.dxf', 'five.svg'].map(file);

  await importMultipleFiles(files);

  const calls = jest.mocked(readArtwork).mock.calls;
  const choices = calls[0][2];

  expect(calls.map(([, type]) => type)).toEqual(['svg', 'dxf', 'pdf', 'dxf', 'svg']);
  expect(calls.every(([, , batch]) => batch === choices)).toBe(true);
  expect(jest.mocked(installDesigns).mock.calls[0][0].map((item) => item.file)).toEqual(files);
  await importMultipleFiles(files);
  expect(calls[5][2]).not.toBe(choices);
});

test('cancelling the merge dialog or an earlier format prompt discards staged designs', async () => {
  const files = ['art.svg', 'lines.dxf'].map(file);

  jest.mocked(openMultiFileImport).mockResolvedValueOnce(null);
  await expect(importMultipleFiles(files)).resolves.toBe(false);
  expect(openMultiFileImport).toHaveBeenCalledTimes(1);
  expect(readArtwork).toHaveBeenCalledTimes(2);
  jest.mocked(readArtwork).mockResolvedValueOnce(design('art.svg')).mockResolvedValueOnce(null);
  await expect(importMultipleFiles(files)).resolves.toBe(false);
  expect(openMultiFileImport).toHaveBeenCalledTimes(1);
  expect(installDesigns).not.toHaveBeenCalled();
  expect(mockChange).not.toHaveBeenCalled();
  expect(mockAlert).not.toHaveBeenCalled();
});

test('turns away an unsupported member before importing or running anything', async () => {
  await expect(importMultipleFiles(['logo.png', 'script.js'].map(file))).resolves.toBe(false);
  expect(openMultiFileImport).not.toHaveBeenCalled();
  expect(mockClear).not.toHaveBeenCalled();
  expect(mockAlert).toHaveBeenCalledTimes(1);
});

test('does not publish designs into a document that changed during decoding', async () => {
  jest.mocked(readBeamDesigns).mockImplementationOnce(async () => {
    notifyDocumentReplaced();

    return [design('stale.beam')];
  });
  await expect(importMultipleFiles(['stale.beam', 'next.beam'].map(file))).resolves.toBe(false);
  expect(readBeamDesigns).toHaveBeenCalledTimes(1);
  expect(installDesigns).not.toHaveBeenCalled();
  expect(mockChange).not.toHaveBeenCalled();
});

test('previews the actual sheets, reuses measurements and commits the chosen placements without re-reading', async () => {
  const files = ['a.beam', 'b.beam', 'c.png'].map(file);
  const wider = { ...options, width: 110 };
  const signal = new AbortController().signal;

  jest.mocked(openMultiFileImport).mockImplementationOnce(async ({ buildPreview }) => {
    expect(installDesigns).not.toHaveBeenCalled();

    const progress = jest.fn();
    const initial = await buildPreview(options, progress, signal);

    expect(initial.pages.map(({ count }) => count)).toEqual([1, 1, 1]);
    expect(progress).toHaveBeenLastCalledWith(100);

    const updated = await buildPreview(wider, progress, signal);

    expect(updated.pages.map(({ count }) => count)).toEqual([2, 1]);
    updated.renderPage(1);

    return wider;
  });

  await expect(importMultipleFiles(files)).resolves.toBe(true);
  expect(readBeamDesigns).toHaveBeenCalledTimes(2);
  expect(readArtwork).toHaveBeenCalledTimes(1);
  expect(measureSource).toHaveBeenCalledTimes(3);

  const [, geometry, pages, settings] = jest.mocked(installDesigns).mock.calls[0];
  const rendered = jest.mocked(renderPreview).mock.calls[0];

  expect(rendered[1]).toBe(geometry);
  expect(rendered[2]).toBe(pages[1]);
  expect(rendered[3]).toBe(settings);
  expect(jest.mocked(progressCaller.openSteppingProgress).mock.calls.map(([data]) => data.percentage)).toEqual([
    0, 33, 67,
  ]);
});

test('allows recovery from oversized material and keeps the original positions in separate mode', async () => {
  const files = ['wide.beam', 'next.png'].map(file);
  const separate = { ...options, mode: 'separate' as const };
  const signal = new AbortController().signal;

  jest.mocked(openMultiFileImport).mockImplementationOnce(async ({ buildPreview }) => {
    await expect(buildPreview({ ...options, width: 10 }, jest.fn(), signal)).rejects.toThrow('wide.beam');

    const preview = await buildPreview(separate, jest.fn(), signal);

    expect(preview.pages.map(({ name }) => name)).toEqual(['wide.beam', 'next.png']);

    return separate;
  });

  await expect(importMultipleFiles(files)).resolves.toBe(true);
  expect(installDesigns).toHaveBeenCalledTimes(1);
  expect(mockAlert).not.toHaveBeenCalled();
});

test('rejects an aborted preview and never installs settings that have not been previewed', async () => {
  const controller = new AbortController();

  jest.mocked(openMultiFileImport).mockImplementationOnce(async ({ buildPreview }) => {
    controller.abort();
    await expect(buildPreview(options, jest.fn(), controller.signal)).rejects.toMatchObject({ name: 'AbortError' });

    return options;
  });

  await expect(importMultipleFiles(['a.beam', 'b.beam'].map(file))).resolves.toBe(false);
  expect(installDesigns).not.toHaveBeenCalled();
});

test('ignores a confirmation from an obsolete document', async () => {
  jest.mocked(openMultiFileImport).mockImplementationOnce(async ({ buildPreview }) => {
    await buildPreview(options, jest.fn(), new AbortController().signal);
    notifyDocumentReplaced();

    return options;
  });

  await expect(importMultipleFiles(['a.beam', 'b.beam'].map(file))).resolves.toBe(false);
  expect(installDesigns).not.toHaveBeenCalled();
});

test('single BEAM still bypasses the merge dialog', async () => {
  await expect(importMultipleFiles([file('a.beam')])).resolves.toBe(true);
  expect(openMultiFileImport).not.toHaveBeenCalled();
  expect(installDesigns).toHaveBeenCalledTimes(1);
});
