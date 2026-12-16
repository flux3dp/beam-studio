import { csvLimit, withMeasurements } from './csv';
import { defaultAlignment } from './registration';

const alignment = { ...defaultAlignment(), nominal: true };
const good = 'F3,+10,-1.25\nF1,12,0\nF2,0,.5';

describe('Measured PCB fiducial CSV', () => {
  it.each([good, 'id,x,y\n' + good, '\uFEFFid, x_mm, y_mm\r\n' + good.replaceAll('\n', '\r\n') + '\r\n'])(
    'loads in ID order in one update',
    (text) => {
      const loaded = withMeasurements(alignment, text);

      expect(loaded).toEqual({
        ...alignment,
        measured: [
          { x: 12, y: 0 },
          { x: 0, y: 0.5 },
          { x: 10, y: -1.25 },
        ],
        nominal: false,
      });
      expect(alignment.nominal).toBe(true);
      expect(alignment.measured).toEqual(defaultAlignment().measured);
    },
  );

  it.each([
    '',
    'id,x_in,y_in\n' + good,
    good.replace('F1', 'F3'),
    good.replace('F1', 'F4'),
    good.replace('12', ''),
    good.replace('12', 'Infinity'),
    good.replace('12', '0x10'),
    good.replace('12', '=2*6'),
    good.replace('12', '1e1'),
    good.replace('12', '100001'),
    good.replace('12', '12,3'),
    good.replace('12', '12mm'),
    good.split('\n').slice(1).join('\n'),
    good + '\nF1,12,0',
    good + ' '.repeat(csvLimit),
  ])('rejects incomplete or ambiguous files (%#)', (text) => {
    expect(withMeasurements(alignment, text)).toBeNull();
  });
});
