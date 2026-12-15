const mockIsInnerEngravingActive = jest.fn();

jest.mock('@core/helpers/addOn/innerEngraving', () => ({
  isInnerEngravingActive: () => mockIsInnerEngravingActive(),
}));

const mockParseSymbolFile = jest.fn();
const mockSerializeFileSymbol = jest.fn();

jest.mock('./library/symbolFile', () => ({
  parseSymbolFile: (...args: any[]) => mockParseSymbolFile(...args),
  serializeFileSymbol: (...args: any[]) => mockSerializeFileSymbol(...args),
}));

const mockAddSymbolFileToDocument = jest.fn();

jest.mock('./library/addToDocument', () => ({
  addSymbolFileToDocument: (...args: any[]) => mockAddSymbolFileToDocument(...args),
}));

import { addPastedSymbolDefs, serializeSymbolPackages } from './clipboard';
import { useSymbolEditStore } from './editMode/store';

const parse = (markup: string): Element[] => {
  const holder = document.createElementNS('http://www.w3.org/2000/svg', 'svg');

  holder.innerHTML = markup;

  return Array.from(holder.children);
};

describe('symbol clipboard', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockIsInnerEngravingActive.mockReturnValue(false);
    mockParseSymbolFile.mockImplementation((content: string) => ({ parsed: content }));
    document.body.innerHTML = `
      <svg id="svgcanvas">
        <svg id="svg_defs"><defs>
          <symbol data-symbol-def="def-here" data-symbol-name="Here"></symbol>
        </defs></svg>
        <svg id="svgcontent"></svg>
      </svg>`;
  });

  describe('serializeSymbolPackages', () => {
    test('collects the definitions of instances and nested instances, without thumbnails', async () => {
      mockSerializeFileSymbol.mockImplementation(async (defId: string) =>
        defId === 'def-gone' ? null : { content: `file-${defId}` },
      );

      const elems = parse(`
        <g data-symbol-instance="i1" data-symbol-ref="def-a"><rect /></g>
        <g data-symbol-instance="i2" data-symbol-ref="def-a"><rect /></g>
        <g><g data-symbol-instance="i3" data-symbol-ref="def-b" /></g>
        <g data-symbol-instance="i4" data-symbol-ref="def-gone" />
        <rect />
      `);

      await expect(serializeSymbolPackages(elems)).resolves.toEqual({ 'def-a': 'file-def-a', 'def-b': 'file-def-b' });
      expect(mockSerializeFileSymbol).toHaveBeenCalledTimes(3);
      expect(mockSerializeFileSymbol).toHaveBeenCalledWith('def-a', { withThumbnail: false });
      expect(mockSerializeFileSymbol).toHaveBeenCalledWith('def-b', { withThumbnail: false });
      expect(mockSerializeFileSymbol).toHaveBeenCalledWith('def-gone', { withThumbnail: false });
    });

    test('empty without instances', async () => {
      await expect(serializeSymbolPackages(parse('<rect /><g><path /></g>'))).resolves.toEqual({});
      expect(mockSerializeFileSymbol).not.toHaveBeenCalled();
    });
  });

  describe('addPastedSymbolDefs', () => {
    const packages = { 'def-cancel': 'file-cancel', 'def-here': 'file-here', 'def-new': 'file-new' };
    let elems: Element[];

    beforeEach(() => {
      elems = parse(`
        <g id="here" data-symbol-instance="i1" data-symbol-ref="def-here" />
        <g id="new1" data-symbol-instance="i2" data-symbol-ref="def-new" />
        <g><g id="new2" data-symbol-instance="i3" data-symbol-ref="def-new" /></g>
        <g id="cancel" data-symbol-instance="i4" data-symbol-ref="def-cancel" />
        <g id="nopkg" data-symbol-instance="i5" data-symbol-ref="def-nopkg" />
      `);
    });

    const refOf = (id: string) =>
      elems
        .flatMap((elem) => [elem, ...Array.from(elem.querySelectorAll('*'))])
        .find((elem) => elem.id === id)!
        .getAttribute('data-symbol-ref');

    test('adds the missing definitions and points the pasted instances at them', async () => {
      const addedCmd = { id: 'added-cmd' };

      mockAddSymbolFileToDocument.mockImplementation(async ({ parsed }: any) =>
        parsed === 'file-new' ? { cmd: addedCmd, defId: 'def-new-renamed' } : null,
      );

      const batchCmd = { addSubCommand: jest.fn() } as any;

      await addPastedSymbolDefs(elems, packages, batchCmd);

      // the one already in the document and the one without a package are skipped
      expect(mockParseSymbolFile).toHaveBeenCalledTimes(2);
      expect(mockParseSymbolFile).toHaveBeenCalledWith('file-new');
      expect(mockParseSymbolFile).toHaveBeenCalledWith('file-cancel');
      expect(mockAddSymbolFileToDocument).toHaveBeenCalledTimes(2);
      expect(batchCmd.addSubCommand).toHaveBeenCalledTimes(1);
      expect(batchCmd.addSubCommand).toHaveBeenCalledWith(addedCmd);
      expect(refOf('new1')).toBe('def-new-renamed');
      expect(refOf('new2')).toBe('def-new-renamed');
      expect(refOf('here')).toBe('def-here');
      expect(refOf('nopkg')).toBe('def-nopkg');
    });

    describe('pasting the same clipboard symbol again', () => {
      const addDef = (defId: string) => {
        const def = document.createElementNS('http://www.w3.org/2000/svg', 'symbol');

        def.setAttribute('data-symbol-def', defId);
        document.querySelector('#svg_defs defs')!.appendChild(def);
      };
      const paste = async (content = 'file-new') => {
        const pasted = parse('<g id="p" data-symbol-instance="i9" data-symbol-ref="def-new" />');

        await addPastedSymbolDefs(pasted, { 'def-new': content }, { addSubCommand: jest.fn() } as any);

        return pasted[0].getAttribute('data-symbol-ref');
      };

      beforeEach(() => {
        let count = 0;

        mockAddSymbolFileToDocument.mockImplementation(async () => {
          count += 1;
          addDef(`local-${count}`);

          return { cmd: {}, defId: `local-${count}` };
        });
      });

      test('uses the definition the first paste added, and asks nothing', async () => {
        expect(await paste()).toBe('local-1');
        expect(await paste()).toBe('local-1');
        expect(mockAddSymbolFileToDocument).toHaveBeenCalledTimes(1);
      });

      test('adds another definition when the copied symbol is not the same any more', async () => {
        expect(await paste()).toBe('local-1');
        expect(await paste('file-new, edited and copied again')).toBe('local-2');
      });

      test('adds it again after the first one was removed (undo, delete)', async () => {
        expect(await paste()).toBe('local-1');
        document.querySelector('[data-symbol-def="local-1"]')!.remove();
        expect(await paste()).toBe('local-2');
      });

      test('a definition replaced by the paste is not marked as pasted', async () => {
        mockAddSymbolFileToDocument.mockResolvedValue({ cmd: {}, defId: 'def-here' });

        expect(await paste()).toBe('def-here');
        expect(document.querySelector('[data-symbol-def="def-here"]')!.hasAttribute('data-symbol-origin')).toBe(false);
        expect(await paste()).toBe('def-here');
        expect(mockAddSymbolFileToDocument).toHaveBeenCalledTimes(2);
      });
    });

    test('a cancelled definition leaves its instances alone', async () => {
      mockAddSymbolFileToDocument.mockResolvedValue(null);

      const batchCmd = { addSubCommand: jest.fn() } as any;

      await addPastedSymbolDefs(elems, packages, batchCmd);

      expect(batchCmd.addSubCommand).not.toHaveBeenCalled();
      expect(refOf('cancel')).toBe('def-cancel');
      expect(refOf('new1')).toBe('def-new');
    });

    test('an unreadable package is skipped', async () => {
      mockParseSymbolFile.mockReturnValue(null);

      await addPastedSymbolDefs(elems, packages, { addSubCommand: jest.fn() } as any);

      expect(mockAddSymbolFileToDocument).not.toHaveBeenCalled();
    });

    test('does nothing in symbol edit mode', async () => {
      useSymbolEditStore.setState({ info: { defId: 'def-here', library: false, name: 'Here' } });

      await addPastedSymbolDefs(elems, packages, { addSubCommand: jest.fn() } as any);

      expect(mockParseSymbolFile).not.toHaveBeenCalled();
      expect(mockAddSymbolFileToDocument).not.toHaveBeenCalled();
    });

    test('does nothing in inner engraving', async () => {
      mockIsInnerEngravingActive.mockReturnValue(true);

      await addPastedSymbolDefs(elems, packages, { addSubCommand: jest.fn() } as any);

      expect(mockParseSymbolFile).not.toHaveBeenCalled();
      expect(mockAddSymbolFileToDocument).not.toHaveBeenCalled();
    });
  });
});
