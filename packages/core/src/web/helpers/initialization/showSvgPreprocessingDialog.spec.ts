import alertCaller from '@core/app/actions/alert-caller';
import tabController from '@core/app/actions/tabController';
import { langs } from '@core/app/lang';
import isWeb from '@core/helpers/is-web';
import type { IAlert } from '@core/interfaces/IAlert';

import showSvgPreprocessingDialog from './showSvgPreprocessingDialog';

const mockSet = jest.fn();
const mockGet = jest.fn();

jest.mock('@core/app/actions/alert-caller', () => ({ popUp: jest.fn() }));
jest.mock('@core/app/actions/tabController', () => ({ getIsFirstTab: jest.fn() }));
jest.mock('@core/app/stores/globalPreferenceStore', () => ({
  useGlobalPreferenceStore: { getState: () => ({ set: mockSet }) },
}));
jest.mock('@core/helpers/is-web', () => jest.fn());
jest.mock('@core/implementations/storage', () => ({ get: () => mockGet() }));

const popUp = jest.mocked(alertCaller.popUp);
const firstTab = jest.mocked(tabController.getIsFirstTab);
const web = jest.mocked(isWeb);
const originalLock = Object.getOwnPropertyDescriptor(navigator, 'locks');
let preference: Record<string, unknown>;

beforeEach(() => {
  jest.clearAllMocks();
  preference = {};
  mockGet.mockImplementation(() => preference);
  mockSet.mockImplementation((key: string, value: boolean) => {
    preference[key] = value;
  });
  firstTab.mockReturnValue(true);
  web.mockReturnValue(true);
  Object.defineProperty(navigator, 'locks', { configurable: true, value: undefined });
});

afterEach(() => {
  if (originalLock) Object.defineProperty(navigator, 'locks', originalLock);
  else Reflect.deleteProperty(navigator, 'locks');

  jest.restoreAllMocks();
});

test('the invitation explains the SVG changes and enables only on explicit confirmation', async () => {
  const result = showSvgPreprocessingDialog();
  const alert: IAlert = popUp.mock.calls[0][0];

  expect(alert.caption).toBe('Preprocessing Engine 2.0');
  expect(alert.message).toContain('Some SVG files may look slightly different after import.');
  expect(alert.message).toContain('Preferences → Editor → Performance');
  expect(alert.buttons![0]).toMatchObject({ autoFocus: true, isDismiss: true, label: 'Keep Current' });
  expect(preference['svg-preprocessing']).toBe(false);

  // A second startup is settled before this dialog has an answer.
  await showSvgPreprocessingDialog();
  expect(popUp).toHaveBeenCalledTimes(1);
  alert.buttons!.find(({ label }) => label === 'Enable')!.onClick!();
  await result;
  expect(preference['svg-preprocessing']).toBe(true);
  await showSvgPreprocessingDialog();
  expect(popUp).toHaveBeenCalledTimes(1);
});

test.each(['escape', 'keep'])('%s completes startup, stays off and never asks again', async (action) => {
  const result = showSvgPreprocessingDialog();
  const alert: IAlert = popUp.mock.calls[0][0];

  if (action === 'escape') alert.onClose!();
  else alert.buttons!.find(({ isDismiss }) => isDismiss)!.onClick!();

  await result;
  await showSvgPreprocessingDialog();
  expect(preference['svg-preprocessing']).toBe(false);
  expect(mockSet).toHaveBeenCalledTimes(1);
  expect(popUp).toHaveBeenCalledTimes(1);
});

test('secondary desktop tabs cannot claim the invitation, but the first editor can', async () => {
  web.mockReturnValue(false);
  firstTab.mockReturnValue(false);
  await showSvgPreprocessingDialog();
  expect(mockSet).not.toHaveBeenCalled();
  firstTab.mockReturnValue(true);

  const result = showSvgPreprocessingDialog();

  expect(popUp).toHaveBeenCalledTimes(1);
  popUp.mock.calls[0][0].onClose!();
  await result;
});

test('web contenders recheck storage inside the lock and release it before asking', async () => {
  const request = jest.fn(async (_name: string, claim: () => boolean) => claim());

  Object.defineProperty(navigator, 'locks', { configurable: true, value: { request } });

  const first = showSvgPreprocessingDialog();

  await showSvgPreprocessingDialog();
  expect(request).toHaveBeenCalledTimes(2);
  expect(firstTab).not.toHaveBeenCalled();
  expect(mockSet).toHaveBeenCalledTimes(1);
  expect(popUp).toHaveBeenCalledTimes(1);
  popUp.mock.calls[0][0].onClose!();
  await first;
});

test.each([false, true])('respects an already saved choice of %p without rewriting it', async (value) => {
  preference['svg-preprocessing'] = value;
  await showSvgPreprocessingDialog();
  expect(mockSet).not.toHaveBeenCalled();
  expect(popUp).not.toHaveBeenCalled();
});

test('cannot claim the invitation if a write fails, even silently', async () => {
  jest.spyOn(console, 'warn').mockImplementation(() => {});
  mockSet
    .mockImplementationOnce(() => {})
    .mockImplementationOnce(() => {
      throw new Error('read only');
    });

  await showSvgPreprocessingDialog();
  await showSvgPreprocessingDialog();
  expect(popUp).not.toHaveBeenCalled();
  expect(preference['svg-preprocessing']).toBeUndefined();
});

test.each(Object.keys(langs))('%s localizes the switch, warning and route', (code) => {
  const { settings } = langs[code];

  expect(settings.svg_preprocessing).toContain('2.0');
  expect(settings.svg_preprocessing_description).toContain('SVG');
  expect(settings.svg_preprocessing_invite).toContain('%s');
});
