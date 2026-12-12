import { clearAssemblies, detachAssemblies, getLayout, maxLayoutLength, setLayout, writeAssemblies } from './fileScene';
import { decode, emptyAssembly, encode } from './project';

const svg = (xml = '<svg/>') => new DOMParser().parseFromString(xml, 'image/svg+xml').documentElement;

it('only persists editable scenes and escapes a user label as text even on an empty document', () => {
  const root = svg();
  const assembly = emptyAssembly('x </metadata><image/> & $& 板');
  const data = encode({ active: assembly.id, assemblies: [assembly] });
  const scene = '<svg><g/></svg>';

  setLayout(root, data);
  for (const opts of [
    {},
    { includeFileNotes: false },
    { expandDashes: true, includeFileNotes: true },
    { canvasId: 'c0', includeFileNotes: true },
  ]) {
    expect(writeAssemblies(scene, root, opts)).toBe(scene);
  }
  for (const xml of [scene, '<svg/>']) {
    const next = svg(writeAssemblies(xml, root, { includeFileNotes: true }));

    expect(next.querySelector('image')).toBeNull();
    expect(next.querySelectorAll('metadata.beam-assemblies')).toHaveLength(1);
    detachAssemblies(next);
    expect(decode(getLayout(next))?.assemblies).toEqual([assembly]);
    expect(next.querySelector('metadata')).toBeNull();
    clearAssemblies(next);
    expect(getLayout(next)).toBe('');
  }
  expect(root.childElementCount).toBe(0);
});

it('does not accept nested drawing metadata or carry a previous assembly into a fresh document', () => {
  const root = svg('<svg><g><metadata class="beam-assemblies">nested</metadata></g></svg>');

  setLayout(root, 'previous');
  detachAssemblies(root);
  expect(getLayout(root)).toBe('');
  expect(root.querySelector('metadata')).toBeNull();
  setLayout(root, 'x'.repeat(maxLayoutLength + 1));
  expect(getLayout(root)).toBe('');
  expect(writeAssemblies('<svg/>', root, { includeFileNotes: true })).toBe('<svg/>');
});
