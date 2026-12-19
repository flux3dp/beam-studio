import { withoutOutlyingCenterlines } from './dxfCenterlines';

it('retains already excluded centerlines with their existing warning, ignoring case', () => {
  const line = { end: { x: 11, y: 5 }, lineTypeName: 'CENTER', start: { x: -1, y: 5 }, type: 'LINE' };
  const frozen = { ...line, layer: 'FROZEN' };
  const hidden = { ...line, layer: 'off' };
  const drawing = {
    entities: [frozen, hidden, { type: 'TEXT' }],
    header: { extMax: { x: 10, y: 10 }, extMin: { x: 0, y: 0 } },
    tables: {
      layers: { frozen: { colorNumber: 7, flags: 1, name: 'Frozen' }, off: { colorNumber: -7, flags: 0, name: 'Off' } },
    },
  };

  expect(withoutOutlyingCenterlines(drawing)).toBeNull();
  expect(withoutOutlyingCenterlines({ ...drawing, entities: [...drawing.entities, line] })?.entities).toEqual(
    drawing.entities,
  );
});

it('inherits a visible CENTER linetype unless an explicit entity linetype overrides it', () => {
  const inherited = { end: { x: 11, y: 5 }, layer: 'guide', start: { x: -1, y: 5 }, type: 'LINE' };
  const continuous = { ...inherited, lineTypeName: 'CONTINUOUS' };
  const byBlock = { ...inherited, lineTypeName: 'BYBLOCK' };
  const hidden = { ...inherited, layer: 'frozen' };
  const guide = { colorNumber: 7, flags: 0, lineTypeName: 'CenterX2', name: 'Guide' };
  const drawing = {
    entities: [inherited, { ...inherited, lineTypeName: 'bylayer' }, continuous, byBlock, hidden],
    header: { extMax: { x: 10, y: 10 }, extMin: { x: 0, y: 0 } },
    tables: { layers: { frozen: { ...guide, flags: 1, name: 'Frozen' }, guide } },
  };

  expect(withoutOutlyingCenterlines(drawing)?.entities).toEqual([continuous, byBlock, hidden]);
});
