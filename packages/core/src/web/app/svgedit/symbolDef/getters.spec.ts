import {
  containsSymbolInstance,
  countInstances,
  getDefLayerNames,
  getGroupsOfInstance,
  getInstanceGroups,
  getSelectedInstanceParts,
  getSymbolDef,
  getSymbolDefs,
  getSymbolName,
  isSymbolDef,
  isSymbolInstance,
} from './getters';

const setupDocument = () => {
  document.body.innerHTML = `
    <svg id="svgcanvas">
      <svg id="svg_defs"><defs>
        <symbol id="s1" data-symbol-def="def-a" data-symbol-name="Badge">
          <g data-symbol-layer="Cut"><rect /></g>
        </symbol>
        <symbol id="s2" data-symbol-def="def-b" data-symbol-name="Star">
          <g data-symbol-layer="Engrave"><path /></g>
          <g data-symbol-layer="Cut"><path /></g>
        </symbol>
        <symbol id="imported" />
      </defs></svg>
      <svg id="svgcontent">
        <g class="layer"><title>Cut</title>
          <g id="i1" data-symbol-instance="inst-1" data-symbol-ref="def-a"><rect /></g>
          <g id="i2" data-symbol-instance="inst-2" data-symbol-ref="def-a"><rect /></g>
          <g id="plain"><g id="nested" data-symbol-instance="inst-3" data-symbol-ref="def-b"><path /></g></g>
        </g>
        <g class="layer"><title>Engrave</title>
          <g id="i3" data-symbol-instance="inst-3" data-symbol-ref="def-b"><path /></g>
        </g>
      </svg>
    </svg>
  `;
};

describe('symbol getters', () => {
  beforeEach(setupDocument);

  test('isSymbolInstance and isSymbolDef', () => {
    expect(isSymbolInstance(document.getElementById('i1'))).toBe(true);
    expect(isSymbolInstance(document.getElementById('plain'))).toBe(false);
    expect(isSymbolInstance(null)).toBe(false);
    expect(isSymbolDef(document.getElementById('s1'))).toBe(true);
    expect(isSymbolDef(document.getElementById('imported'))).toBe(false);
  });

  test('getSymbolDefs skips symbols that are not definitions', () => {
    expect(getSymbolDefs().map((def) => def.id)).toEqual(['s1', 's2']);
  });

  test('getSymbolDef finds by definition id', () => {
    expect(getSymbolDef('def-b')?.id).toBe('s2');
    expect(getSymbolDef('missing')).toBeNull();
    expect(getSymbolDef(null)).toBeNull();
    expect(getSymbolName(getSymbolDef('def-a')!)).toBe('Badge');
  });

  test('getDefLayerNames lists the layer groups in order', () => {
    expect(getDefLayerNames(getSymbolDef('def-b')!)).toEqual(['Engrave', 'Cut']);
  });

  test('getInstanceGroups filters by definition', () => {
    expect(getInstanceGroups().map((g) => g.id)).toEqual(['i1', 'i2', 'nested', 'i3']);
    expect(getInstanceGroups('def-a').map((g) => g.id)).toEqual(['i1', 'i2']);
  });

  test('countInstances counts instance ids, not groups', () => {
    expect(countInstances('def-a')).toBe(2);
    expect(countInstances('def-b')).toBe(1);
    expect(countInstances('missing')).toBe(0);
  });

  test('getGroupsOfInstance returns the groups across layers', () => {
    expect(getGroupsOfInstance('inst-3').map((g) => g.id)).toEqual(['nested', 'i3']);
  });

  test('containsSymbolInstance', () => {
    expect(containsSymbolInstance(document.getElementById('plain')!)).toBe(true);
    expect(containsSymbolInstance(document.getElementById('i1')!)).toBe(true);
    expect(containsSymbolInstance(document.querySelector('#i1 rect')!)).toBe(false);
  });
});

describe('getSelectedInstanceParts', () => {
  beforeEach(setupDocument);

  const tempGroupOf = (...ids: string[]): SVGGElement => {
    const tempGroup = document.createElementNS('http://www.w3.org/2000/svg', 'g') as SVGGElement;

    tempGroup.setAttribute('data-tempgroup', 'true');
    // the selection moves the real elements into the temp group
    ids.forEach((id) => tempGroup.appendChild(document.getElementById(id)!));
    document.getElementById('svgcontent')!.appendChild(tempGroup);

    return tempGroup;
  };

  test('an instance group is its own only part', () => {
    const group = document.getElementById('i1')!;

    expect(getSelectedInstanceParts(group)).toEqual([group]);
  });

  test('a temp group holding exactly all parts of one instance, image borders ignored', () => {
    const nested = document.getElementById('nested')!;
    const i3 = document.getElementById('i3')!;
    const tempGroup = tempGroupOf('nested', 'i3');
    const border = document.createElementNS('http://www.w3.org/2000/svg', 'rect');

    border.setAttribute('data-imageborder', 'true');
    tempGroup.appendChild(border);

    expect(getSelectedInstanceParts(tempGroup)).toEqual([nested, i3]);
  });

  test('null for parts of two instances', () => {
    expect(getSelectedInstanceParts(tempGroupOf('i1', 'i2'))).toBeNull();
  });

  test('null for a subset of the parts of one instance', () => {
    expect(getSelectedInstanceParts(tempGroupOf('i3'))).toBeNull();
  });

  test('null for a non-instance', () => {
    expect(getSelectedInstanceParts(document.getElementById('plain'))).toBeNull();
    expect(getSelectedInstanceParts(null)).toBeNull();
  });

  test('null for a temp group of a non-instance and an instance', () => {
    expect(getSelectedInstanceParts(tempGroupOf('plain', 'i1'))).toBeNull();
  });
});
