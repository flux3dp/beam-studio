jest.mock('@core/helpers/rsa-key', () => ({}));
jest.mock('@core/helpers/websocket', () => ({}));

import Control from '@core/helpers/api/control';

describe('FLUXGhost cover report', () => {
  it('reads the framed player response without entering raw mode', async () => {
    const socket = new Control('optical-test');
    const response = jest.spyOn(socket, 'useWaitOKResponse');

    response.mockResolvedValueOnce({ data: [], response: { status: 'ok', value: 'ok {"d0":0,"d1":0,"d2":1}' } });
    expect(await socket.getSensorReport()).toBe('{"d0":0,"d1":0,"d2":1}');
    expect(response).toHaveBeenCalledWith('play get get_i2c_sensor_report', 3000);
    expect(socket.getMode()).toBe('');
    response.mockResolvedValueOnce({ data: [], response: { status: 'ok', value: 'error' } });
    await expect(socket.getSensorReport()).rejects.toThrow('Invalid sensor response');
  });
});
