jest.mock('@core/helpers/is-web', () => () => true);
jest.mock('@core/helpers/is-dev', () => () => false);
jest.mock('@core/helpers/device-master', () => ({}));
jest.mock('@core/helpers/logger', () => () => ({ append: jest.fn() }));
jest.mock('@core/helpers/layer/layer-config-helper', () => ({}));
jest.mock('@core/helpers/version-checker', () => () => ({ meetRequirement: () => true }));
jest.mock('@core/app/actions/alert-caller', () => ({}));
jest.mock('@core/app/actions/message-caller', () => ({}));
jest.mock('@core/app/components/beambox/TopBar/contexts/TopBarController', () => ({}));
jest.mock('@core/app/svgedit/workarea', () => ({}));
jest.mock('@core/app/constants/workarea-constants', () => ({ getWorkarea: () => ({ height: 210, width: 300 }) }));

import { swiftrayClient } from './swiftray-client';

const options = { isPromark: false, model: 'fbm1' } as const;
const listeners = { onError: jest.fn(), onFinished: jest.fn(), onProgressing: jest.fn() };

beforeEach(() => {
  jest.clearAllMocks();
  jest.spyOn(swiftrayClient, 'action').mockResolvedValue({ success: true, timeCost: 12 });
});

afterEach(() => {
  jest.restoreAllMocks();
});

it.each(['gcode', 'fcode'] as const)('rejects a successful reply with missing %s data', async (type) => {
  await expect(swiftrayClient.convert(type, listeners, options)).resolves.toMatchObject({ success: false });
  expect(listeners.onError).toHaveBeenCalledTimes(1);
  expect(listeners.onFinished).not.toHaveBeenCalled();
});

it('accepts a timing-only preview without constructing a blob containing undefined', async () => {
  await expect(swiftrayClient.convert('preview', listeners, options)).resolves.toMatchObject({ success: true });
  expect(listeners.onFinished).toHaveBeenCalledWith(expect.objectContaining({ size: 0 }), 12, {});
  expect(listeners.onError).not.toHaveBeenCalled();
});
