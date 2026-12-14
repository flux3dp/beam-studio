const mockAddCommandToHistory = jest.fn();

class MockBatchCommand {
  subCommands: any[] = [];

  constructor(public text: string) {}

  addSubCommand = (cmd: any) => this.subCommands.push(cmd);

  isEmpty = () => this.subCommands.length === 0;
}

class MockRemoveElementCommand {
  constructor(
    public elem: Element,
    public nextSibling: Node,
    public parent: Node,
  ) {}
}

jest.mock('@core/app/svgedit/history/history', () => ({
  BatchCommand: MockBatchCommand,
  RemoveElementCommand: MockRemoveElementCommand,
}));
jest.mock('@core/app/svgedit/history/undoManager', () => ({
  addCommandToHistory: (...args: any[]) => mockAddCommandToHistory(...args),
}));
jest.mock('@core/app/svgedit/layer/layerManager', () => ({}));
jest.mock('@core/app/svgedit/selection', () => ({}));
jest.mock('@core/app/svgedit/selector', () => ({}));
jest.mock('@core/app/svgedit/stl/sync', () => ({}));
jest.mock('@core/helpers/svg-editor-helper', () => ({
  getSVGAsync: (callback: any) =>
    callback({
      Canvas: {
        getHref: (elem: Element) => elem.getAttribute('xlink:href') || elem.getAttribute('href'),
      },
    }),
}));

import { deleteUseRef } from './delete';

// jsdom's selector engine does not match `[*|href]` against xlink:href (browsers do), so the
// fixtures that must be found by that selector use a plain href
const layout = (contentUses: string, defUses = '') => {
  document.body.innerHTML = `
    <svg id="svgcanvas" xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink">
      <svg id="svg_defs"><defs>
        <symbol id="ref" data-image-symbol="ref_image" data-origin-symbol="ref_origin"><path d="M0 0" /></symbol>
        <symbol id="ref_image"><image /></symbol>
        <symbol id="ref_origin"><path d="M0 0" /></symbol>
        <symbol id="other"><path d="M0 0" /></symbol>
        <symbol id="def-1" data-symbol-def="def-1"><g data-symbol-layer="Cut">${defUses}</g></symbol>
      </defs></svg>
      <svg id="svgcontent"><g class="layer">${contentUses}</g></svg>
    </svg>`;
};

/** a <use> already taken out of the canvas, as deleteElements passes it */
const makeDeletedUse = (href: string) => {
  const use = document.createElementNS('http://www.w3.org/2000/svg', 'use');

  use.id = 'deleted-use';
  use.setAttributeNS('http://www.w3.org/1999/xlink', 'xlink:href', href);

  return use;
};

const removedIds = (cmd: MockBatchCommand) => cmd.subCommands.map(({ elem }) => elem.id);

describe('test deleteUseRef', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  test('removes an unreferenced ref with its image and origin symbols', () => {
    layout('');

    const { cmd } = deleteUseRef(makeDeletedUse('#ref'));

    expect(removedIds(cmd as unknown as MockBatchCommand)).toEqual(['ref', 'ref_image', 'ref_origin']);
    expect(document.getElementById('ref')).toBeNull();
    expect(document.getElementById('ref_image')).toBeNull();
    expect(document.getElementById('ref_origin')).toBeNull();
    expect(document.getElementById('other')).not.toBeNull();
    expect(mockAddCommandToHistory).toHaveBeenCalledWith(cmd);
  });

  test('records where each removed element was, so undo can put it back', () => {
    layout('');

    const defs = document.querySelector('#svg_defs defs');
    const imageNext = document.getElementById('ref_image')!.nextSibling;
    const { cmd } = deleteUseRef(makeDeletedUse('#ref'));
    const [, image] = (cmd as unknown as MockBatchCommand).subCommands;

    expect(image.parent).toBe(defs);
    expect(image.nextSibling).toBe(imageNext);
  });

  test('keeps a ref still used on the canvas', () => {
    layout('<use href="#ref" />');

    const { cmd } = deleteUseRef(makeDeletedUse('#ref'));

    expect(cmd.isEmpty()).toBe(true);
    expect(document.getElementById('ref')).not.toBeNull();
    expect(document.getElementById('ref_image')).not.toBeNull();
    expect(mockAddCommandToHistory).not.toHaveBeenCalled();
  });

  test('keeps a ref still used from inside a symbol definition', () => {
    layout('', '<use href="#ref" />');

    const { cmd } = deleteUseRef(makeDeletedUse('#ref'));

    expect(cmd.isEmpty()).toBe(true);
    expect(document.getElementById('ref')).not.toBeNull();
    expect(document.getElementById('ref_image')).not.toBeNull();
    expect(document.getElementById('ref_origin')).not.toBeNull();
  });

  test('a <use> of another ref inside a definition does not keep this one', () => {
    layout('', '<use href="#other" />');

    const { cmd } = deleteUseRef(makeDeletedUse('#ref'));

    expect(removedIds(cmd as unknown as MockBatchCommand)).toEqual(['ref', 'ref_image', 'ref_origin']);
    expect(document.getElementById('other')).not.toBeNull();
  });

  test('adds the removal to a parent command instead of the history', () => {
    layout('');

    const parentCmd = new MockBatchCommand('parent');
    const { cmd } = deleteUseRef(makeDeletedUse('#ref'), { parentCmd: parentCmd as any });

    expect(parentCmd.subCommands).toEqual([cmd]);
    expect(mockAddCommandToHistory).not.toHaveBeenCalled();
  });

  test('removes only the ref when it has no companion symbols', () => {
    layout('');

    const { cmd } = deleteUseRef(makeDeletedUse('#other'));

    expect(removedIds(cmd as unknown as MockBatchCommand)).toEqual(['other']);
    expect(document.getElementById('ref')).not.toBeNull();
  });
});
