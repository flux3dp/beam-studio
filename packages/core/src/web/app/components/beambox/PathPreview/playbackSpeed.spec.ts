import { getSpeedValueText } from './playbackSpeed';

describe('getSpeedValueText', () => {
  it('speaks the actual multiplier', () => {
    expect(getSpeedValueText(1)).toBe('1 times normal speed');
    expect(getSpeedValueText(0.5)).toBe('0.5 times normal speed');
    expect(getSpeedValueText(8)).toBe('8 times normal speed');
  });
});
