import { describeError } from './describeError';

describe('parameter test error text', () => {
  test('errors and strings read as they are', () => {
    expect(describeError(new Error('龍門沒有到達'))).toBe('龍門沒有到達');
    expect(describeError('timeout')).toBe('timeout');
  });

  test('what the machine connection rejects with never reads as [object Object]', () => {
    expect(describeError({ error: ['HARDWARE_ERROR', 'DOOR_OPENED'], status: 'error' })).toBe('HARDWARE_ERROR DOOR_OPENED / error');
    expect(describeError({ error: 'TASK_QUEUE_OVERFLOW' })).toBe('TASK_QUEUE_OVERFLOW');
    expect(describeError({ cmd: 'raw home', info: 'not supported', status: 'error' })).toBe('not supported / raw home / error');
    expect(describeError({ foo: { bar: 1 } })).toBe('{"foo":{"bar":1}}');
    expect(describeError({ error: { message: 'inner' } })).toBe('inner');

    for (const value of [{}, null, undefined, [], new (class Odd {})(), { message: {} }]) {
      expect(describeError(value)).not.toContain('[object');
      expect(describeError(value)).not.toBe('');
    }
  });
});
