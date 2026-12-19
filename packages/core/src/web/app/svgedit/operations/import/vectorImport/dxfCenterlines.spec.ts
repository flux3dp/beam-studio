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
