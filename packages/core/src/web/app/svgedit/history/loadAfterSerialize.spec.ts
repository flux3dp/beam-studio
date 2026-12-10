/**
 * An opened file (and a restored browser draft) is one Load command whose Import step swaps the
 * canvas defs. Serializing the scene afterwards (a Save, a draft checkpoint) moves the defs into the
 * content and back out: the same element has to come back, or undoing the Load throws.
 */
import history from '@core/app/svgedit/history/history';

const SVG_NS = 'http://www.w3.org/2000/svg';

const make = (tag: string, attrs: Record<string, string> = {}) => {
  const elem = document.createElementNS(SVG_NS, tag);

  Object.entries(attrs).forEach(([key, value]) => elem.setAttribute(key, value));

  return elem;
};

describe('svgutils defs while serializing', () => {
  let content: Element;
  let utilities: any;

  beforeAll(() => {
    // the legacy library registers itself on window.svgedit
    require('../../../../../public/js/lib/svgeditor/svgutils.js');
    utilities = window.svgedit.utilities;
    window.svgedit.transformlist ??= { removeElementFromListMap: () => {} };
  });

  beforeEach(() => {
    document.body.innerHTML = '';

    const canvas = make('svg', { id: 'svgcanvas' });
    const root = make('svg', { id: 'svgroot' });
    const holder = make('svg', { id: 'svg_defs' });

    content = make('svg', { id: 'svgcontent' });
    holder.appendChild(make('defs', { id: 'previous-defs' }));
    root.appendChild(content);
    canvas.append(root, holder);
    document.body.appendChild(canvas);
    utilities.init({
      getDOMContainer: () => canvas,
      getDOMDocument: () => document,
      getSVGContent: () => content,
      getSVGRoot: () => root,
    });
  });

  const loadScene = () => {
    // what importBvgString does with the defs of the file it loads
    const batch = new history.BatchCommand('Load Beam File');
    const previous = utilities.findDefs();
    const { nextSibling, parentNode } = previous;
    const fileDefs = make('defs');

    fileDefs.appendChild(make('linearGradient', { id: 'from-file' }));
    content.prepend(fileDefs);
    previous.remove();
    batch.addSubCommand(new history.RemoveElementCommand(previous, nextSibling, parentNode));
    utilities.moveDefsOutfromSvgContent();
    batch.addSubCommand(new history.InsertElementCommand(utilities.findDefs()));

    return { batch, previous };
  };

  it('keeps the loaded defs element in the page, so the Load can be undone and redone', () => {
    const { batch, previous } = loadScene();
    const loadedDefs = utilities.findDefs();

    // a draft checkpoint serializes the scene right after a restore
    utilities.moveDefsIntoSvgContent();
    expect(content.firstChild).toBe(loadedDefs);
    utilities.moveDefsOutfromSvgContent();

    expect(utilities.findDefs()).toBe(loadedDefs);
    expect(loadedDefs.isConnected).toBe(true);
    expect(loadedDefs.querySelector('#from-file')).not.toBeNull();
    expect(content.querySelector('defs')).toBeNull();

    expect(() => batch.unapply()).not.toThrow();
    expect(utilities.findDefs()).toBe(previous);
    expect(() => batch.apply()).not.toThrow();
    expect(utilities.findDefs()).toBe(loadedDefs);
  });

  it('still merges content defs into the canvas defs when the canvas already has some', () => {
    const existing = utilities.findDefs();
    const stray = make('defs');

    stray.appendChild(make('pattern', { id: 'stray' }));
    content.prepend(stray);
    utilities.moveDefsOutfromSvgContent();

    expect(utilities.findDefs()).toBe(existing);
    expect(existing.querySelector('#stray')).not.toBeNull();
    expect(stray.isConnected).toBe(false);
  });
});
