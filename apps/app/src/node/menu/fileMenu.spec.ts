jest.mock('electron', () => ({ ipcMain: { on: jest.fn() }, Menu: {}, MenuItem: jest.fn() }));
jest.mock('electron-store', () => jest.fn());
jest.mock('../helpers/i18n', () => ({
  lang: {
    beambox: { left_panel: { label: { my_cloud: 'My Cloud' } } },
    job_history: { work_manager_menu: 'Work Manager…' },
    symbol: { export_symbols: 'Export Symbols', import_symbols: 'Import Symbols' },
  },
}));
jest.mock('../helpers/tabHelper', () => ({ getFocusedView: jest.fn(), getTabManager: jest.fn() }));

import type { ILang } from '@core/interfaces/ILang';

import { buildFileMenu } from './fileMenu';

const r = { import: 'Import', open: 'Open', recent: 'Open Recent' } as unknown as ILang['topbar']['menu'];

describe('buildFileMenu', () => {
  it('dispatches the canvas checklist separately from single PNG export', () => {
    const callback = jest.fn();
    const { submenu } = buildFileMenu('Cmd', { ...r, export_canvases: 'Canvases' }, callback);
    const entries = submenu.find((item) => item.id === 'EXPORT_TO')!.submenu;

    expect(entries).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ click: callback, id: 'EXPORT_PNG' }),
        expect.objectContaining({ click: callback, id: 'EXPORT_CANVASES', label: 'Canvases' }),
      ]),
    );
  });

  it('puts Import with its accelerator right after Open, before Open Recent', () => {
    const callback = jest.fn();
    const { submenu } = buildFileMenu('Cmd', r, callback);
    const openIndex = submenu.findIndex((item) => item.id === 'OPEN');

    expect(submenu[openIndex - 1]).toEqual({ click: callback, id: 'PCB_PROTOTYPE', label: 'New PCB Prototype…' });
    expect(submenu[openIndex]).toMatchObject({ accelerator: 'Cmd+O' });
    expect(submenu[openIndex + 1]).toMatchObject({
      accelerator: 'Cmd+I',
      click: callback,
      enabled: false,
      id: 'IMPORT',
      label: 'Import',
    });
    expect(submenu[openIndex + 2]).toMatchObject({ id: 'RECENT' });
  });

  it('offers Work Manager… enabled from the start, after Export to', () => {
    const callback = jest.fn();
    const { submenu } = buildFileMenu('Cmd', r, callback);
    const exportIndex = submenu.findIndex((item) => item.id === 'EXPORT_TO');
    const item = submenu.find((entry) => entry.id === 'WORK_MANAGER');

    // local history needs no document, machine or account: never disabled like the document items
    expect(item).toEqual({ click: callback, id: 'WORK_MANAGER', label: 'Work Manager…' });
    expect(submenu.indexOf(item!)).toBeGreaterThan(exportIndex);
  });

  it('keeps import and export of symbols disabled until a document opens', () => {
    const callback = jest.fn();
    const { submenu } = buildFileMenu('Cmd', r, callback);

    expect(submenu.find((item) => item.id === 'IMPORT_SYMBOLS')).toMatchObject({
      click: callback,
      enabled: false,
      label: 'Import Symbols',
    });
    expect(submenu.find((item) => item.id === 'EXPORT_SYMBOLS')).toMatchObject({
      click: callback,
      enabled: false,
      label: 'Export Symbols',
    });
  });

  it('uses Ctrl on Windows and Linux', () => {
    const { submenu } = buildFileMenu('Ctrl', r, jest.fn());

    expect(submenu.find((item) => item.id === 'IMPORT')).toMatchObject({ accelerator: 'Ctrl+I' });
  });
});
