import {
  containsSymbolInstance,
  countInstances,
  getDefLayerNames,
  getGroupsOfInstance,
  getInstanceGroups,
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
