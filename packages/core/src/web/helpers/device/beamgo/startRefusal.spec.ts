import { getBeamGoStartRefusal } from './startRefusal';

const beamGo = { model: 'fbg1' } as const;
const refusal = (code: string) => Object.assign(new Error(code), { error: code.split(',') });

describe('getBeamGoStartRefusal', () => {
  test.each([
    ['FIELD_MISMATCH', /field size other than 90 mm/],
    ['HARDWARE_ERROR,DOOR_OPENED', /#901/],
    ['HARDWARE_ERROR,TILT', /tilted/],
  ])('explains %s', (code, message) => {
    expect(getBeamGoStartRefusal(beamGo, refusal(code))).toMatch(message);
  });

  test('leaves other failures to the bug report path', () => {
    expect(getBeamGoStartRefusal(beamGo, refusal('START_FAILED'))).toBeNull();
    expect(getBeamGoStartRefusal(beamGo, new Error('timeout'))).toBeNull();
    expect(getBeamGoStartRefusal({ model: 'fpm1' }, refusal('FIELD_MISMATCH'))).toBeNull();
  });
});
