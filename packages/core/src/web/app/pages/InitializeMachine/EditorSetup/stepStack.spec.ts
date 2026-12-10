import { moveToStep, parseSetupHash } from './stepStack';

const at = (hash: string, key: number) => ({ ...parseSetupHash(hash), key });

describe('stepStack', () => {
  test('parses a setup hash into its route and query', () => {
    expect(parseSetupHash('#/initialize/connect/connect-wi-fi?model=fbb2')).toEqual({
      path: '/initialize/connect/connect-wi-fi',
      search: 'model=fbb2',
    });
    expect(parseSetupHash('#/initialize/connect/select-machine-model')).toEqual({
      path: '/initialize/connect/select-machine-model',
      search: '',
    });
  });

  test('a new step goes on top', () => {
    const stack = [at('#/initialize/connect/select-machine-model', 0)];

    expect(moveToStep(stack, parseSetupHash('#/initialize/connect/select-connection-type?model=fbb2'), 1)).toEqual([
      stack[0],
      at('#/initialize/connect/select-connection-type?model=fbb2', 1),
    ]);
  });

  test('a step already taken in this attempt is gone back to, dropping what came after it', () => {
    const stack = [
      at('#/initialize/connect/select-machine-model', 0),
      at('#/initialize/connect/select-connection-type?model=fbb2', 1),
      at('#/initialize/connect/connect-wi-fi?model=fbb2', 2),
      at('#/initialize/connect/connect-machine-ip?model=fbb2&via=wi-fi&wired=0', 3),
    ];

    // "Back" from the test names its guide by route
    expect(moveToStep(stack, parseSetupHash('#/initialize/connect/connect-wi-fi?model=fbb2'), 4)).toEqual([
      stack[0],
      stack[1],
      at('#/initialize/connect/connect-wi-fi?model=fbb2', 4),
    ]);
    // the discovered path goes straight back to the chooser; parameter order does not matter
    expect(moveToStep(stack, parseSetupHash('#/initialize/connect/select-machine-model'), 5)).toEqual([
      at('#/initialize/connect/select-machine-model', 5),
    ]);
    expect(
      moveToStep(stack, parseSetupHash('#/initialize/connect/connect-machine-ip?wired=0&via=wi-fi&model=fbb2'), 6),
    ).toHaveLength(4);
  });
});
