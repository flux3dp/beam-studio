import { __setMockOS } from '@mocks/@core/helpers/getOS';

import os from '@core/implementations/os';

import { getScreenDpmm, measureScreenDpmm } from './screenDpmm';

jest.mock('@core/implementations/os', () => ({ process: { exec: jest.fn() } }));

describe('screen density for zoom commands', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    __setMockOS('Windows');
  });

  afterEach(() => {
    jest.restoreAllMocks();
    __setMockOS('others');
  });

  it('uses CSS density until measurement, then shares the measured value across canvases and commands', async () => {
    jest.spyOn(window.screen, 'width', 'get').mockReturnValue(2000);
    jest.mocked(os.process.exec).mockResolvedValue({ stderr: '', stdout: 'MaxHorizontalImageSize: 40' });

    expect(getScreenDpmm()).toBeCloseTo(96 / 25.4);
    expect(await measureScreenDpmm()).toBe(5);
    expect(getScreenDpmm()).toBe(5);
    expect(await measureScreenDpmm()).toBe(5);
    expect(os.process.exec).toHaveBeenCalledTimes(1);
  });
});
