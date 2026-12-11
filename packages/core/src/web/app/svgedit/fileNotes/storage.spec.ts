import path from 'node:path';

import NS from '@core/app/constants/namespaces';

import {
  detachFileNotes,
  emptyNotes,
  getFileNotes,
  imageBytes,
  MAX_IMAGE_BYTES,
  serializeFileScene,
  setFileNotes,
} from './storage';

const scene = `<svg xmlns="${NS.SVG}" id="svgcontent"><g class="layer"><title>Cut</title></g></svg>`;
const png =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/ff8AAAAASUVORK5CYII=';
const notes = { images: { img: png }, markdown: '## 樺木\n\n<STYLE> & </metadata>\n\n![Photo](notes:img)' };
const parse = (xml: string) => new DOMParser().parseFromString(xml, 'image/svg+xml').documentElement;

describe('file notes in the editable scene', () => {
  const edit = {
    browser: { isGecko: () => false },
    getReverseNS: () => Object.fromEntries(Object.entries(NS).map(([key, value]) => [value, key])),
    NS,
    sanitize: {} as { sanitizeSvg: (node: Element) => void },
    utilities: { getHref: (node: Element) => node.getAttributeNS(NS.XLINK, 'href') },
  };

  beforeAll(() => {
    const lib = path.resolve(__dirname, '../../../../../public/js/lib');

    Object.assign(globalThis, { $: require(path.join(lib, 'jquery-1.11.0.min.js')), svgedit: edit });
    require(path.join(lib, 'svgeditor/sanitize.js'));
  });
  afterAll(() => {
    Reflect.deleteProperty(globalThis, '$');
    Reflect.deleteProperty(globalThis, 'svgedit');
  });

  it('round-trips notes through XML and the shipping SVG sanitizer without putting them into artwork', () => {
    const root = parse(scene);

    setFileNotes(root, notes);

    const saved = serializeFileScene(scene, root, { includeFileNotes: true });

    expect(saved).toContain('beam-notes');
    expect(serializeFileScene(scene, root, {})).toBe(scene);
    expect(serializeFileScene(scene, root, { canvasId: 'c0' })).toBe(scene);
    expect(serializeFileScene(scene, root, { canvasId: 'c-back', includeFileNotes: true })).toBe(scene);

    const opened = parse(saved);

    edit.sanitize.sanitizeSvg(opened);
    expect(opened.querySelector('metadata')?.children).toHaveLength(0);
    detachFileNotes(opened);
    expect(getFileNotes(opened)).toEqual(notes);
    expect(opened.outerHTML).toBe(scene);

    const artwork = opened.cloneNode(true) as Element;

    expect(getFileNotes(artwork)).toEqual(emptyNotes());
    expect(serializeFileScene(artwork.outerHTML, artwork, {})).toBe(scene);
    expect(serializeFileScene(scene, opened, { includeFileNotes: true })).toBe(saved);
  });

  it('lets a reader without notes support discard the private payload using its ordinary unknown-element rule', () => {
    const root = parse(scene);

    setFileNotes(root, notes);

    const project = parse(serializeFileScene(scene, root, { includeFileNotes: true }));
    const payload = project.getElementsByTagNameNS('urn:flux:beam:notes', 'file-notes')[0];

    expect(payload.textContent).toContain(png);
    edit.sanitize.sanitizeSvg(payload);
    expect(project.querySelector('metadata')?.textContent).toBe('');
    expect(project.querySelector('g.layer title')?.textContent).toBe('Cut');
  });

  it('leaves no trace in an untouched or cleared file and isolates independently opened roots', () => {
    const root = parse(scene);

    expect(serializeFileScene(scene, root, { includeFileNotes: true })).toBe(scene);
    setFileNotes(root, notes);
    expect(getFileNotes(parse(scene))).toEqual(emptyNotes());
    setFileNotes(root, emptyNotes());
    expect(serializeFileScene(scene, root, { includeFileNotes: true })).toBe(scene);
  });

  it('neutralizes element children and discards invalid, foreign and oversized attachments', () => {
    const root = parse(scene);
    const meta = root.ownerDocument.createElementNS(NS.SVG, 'metadata');

    meta.setAttribute('class', 'beam-notes');
    meta.setAttribute('onclick', 'noop()');
    meta.append(root.ownerDocument.createElementNS(NS.SVG, 'image'));
    meta.append(
      JSON.stringify({
        ...notes,
        images: {
          good: png,
          large: png + 'A'.repeat(MAX_IMAGE_BYTES * 2),
          remote: 'https://example.com/i',
          vector: 'data:image/svg+xml;base64,AA==',
        },
        version: 1,
      }),
    );
    root.append(meta);
    edit.sanitize.sanitizeSvg(root);
    expect(meta.children).toHaveLength(0);
    expect(meta.hasAttribute('onclick')).toBe(false);
    detachFileNotes(root);
    expect(getFileNotes(root)).toEqual({ images: { good: png }, markdown: notes.markdown });
    expect(imageBytes(png)).toBe(atob(png.split(',')[1]).length);
  });

  it.each(['{', 'null', '{"version":2,"markdown":"future","images":{}}'])(
    'opens artwork with unreadable notes',
    (payload) => {
      const root = parse(scene.replace('</svg>', `<metadata class="beam-notes">${payload}</metadata></svg>`));

      detachFileNotes(root);
      expect(getFileNotes(root)).toEqual(emptyNotes());
      expect(root.outerHTML).toBe(scene);
    },
  );
});
