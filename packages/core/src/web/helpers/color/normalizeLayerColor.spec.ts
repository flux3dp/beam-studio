import normalizeLayerColor from './normalizeLayerColor';

describe('normalizeLayerColor', () => {
  it.each([
    [' #abC ', '#AABBCC'],
    ['#CcdD09', '#CCDD09'],
    ['rgb(204, 51, 0)', '#CC3300'],
    [' ( 0 , 15, 255 ) ', '#000FFF'],
  ])('normalizes %s', (input, expected) => {
    expect(normalizeLayerColor(input)).toBe(expected);
  });

  it.each(['#ABCDE', 'abc#ffe', '#1234567', '#abc!', 'rgb(256,0,0)', '(1,2,-3)', 'rgb(0%,0%,100%)', null, {}])(
    'rejects %j',
    (input) => expect(normalizeLayerColor(input)).toBeNull(),
  );
});
