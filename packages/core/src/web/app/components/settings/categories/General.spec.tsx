import React from 'react';

import { fireEvent, render, waitFor } from '@testing-library/react';

import { queryRequired } from '@mocks/queryRequired';
import { create } from 'zustand';

jest.mock('@core/helpers/svg-preprocessing/revision', () => ({ revision: 'test-revision', wasmVersion: '2.1.2' }));

const mockGetConfig = jest.fn();
const mockGetPreference = jest.fn();
const mockSetConfig = jest.fn();
const mockSetPreference = jest.fn();

const useSettingStore = create(() => ({
  getConfig: mockGetConfig,
  getPreference: mockGetPreference,
  setConfig: mockSetConfig,
  setPreference: mockSetPreference,
}));

jest.mock('@core/app/components/settings/shared/hooks/useSettingStore', () => ({
  useSettingStore,
}));

jest.mock('../shared/components/SettingSelect');
jest.mock('../shared/components/SettingSwitch');

const mockRetentionSetting = jest.fn(() => null);

jest.mock('@core/app/components/JobHistory/RetentionSetting', () => () => mockRetentionSetting());

const mockIsWeb = jest.fn();

jest.mock('@core/helpers/is-web', () => mockIsWeb);

const mockOpenMessage = jest.fn();

jest.mock('@core/app/actions/message-caller', () => ({
  __esModule: true,
  default: { openMessage: (...args: unknown[]) => mockOpenMessage(...args) },
  MessageLevel: { WARNING: 'WARNING' },
}));

jest.mock('@core/helpers/system-helper', () => ({
  getArchDisplayName: () => 'Apple Silicon',
}));

jest.mock('./AppearanceSetting', () => () => <div id="appearance-row">mock-appearance-setting</div>);

import General from './General';

const mockRequestPermission = jest.fn();
const originalNotification = window.Notification;

const supportedLangs = {
  de: 'Deutsche',
  en: 'English',
  es: 'Español',
  ja: '日本語',
  'zh-cn': '简体中文',
  'zh-tw': '繁體中文',
};

describe('should render correctly', () => {
  beforeAll(() => {
    window.FLUX = { version: '2.5.0' } as typeof window.FLUX;
  });

  beforeEach(() => {
    jest.clearAllMocks();
    mockRequestPermission.mockResolvedValue('granted');
    window.Notification = { requestPermission: mockRequestPermission } as unknown as typeof Notification;
  });

  afterAll(() => {
    window.Notification = originalNotification;
  });

  test('desktop version', async () => {
    mockIsWeb.mockReturnValue(false);

    const changeActiveLang = jest.fn();
    const { container } = render(
      <General
        changeActiveLang={changeActiveLang}
        supportedLangs={{
          de: 'Deutsche',
          en: 'English',
          es: 'Español',
          ja: '日本語',
          'zh-cn': '简体中文',
          'zh-tw': '繁體中文',
        }}
      />,
    );

    expect(container).toMatchSnapshot();
    // the job history limit sits in General, on desktop and web alike
    expect(mockRetentionSetting).toHaveBeenCalled();

    const selectControl = queryRequired<HTMLInputElement>(container, '#select-lang');

    fireEvent.change(selectControl, { target: { value: 'de' } });
    expect(changeActiveLang).toHaveBeenCalledTimes(1);

    fireEvent.click(queryRequired<HTMLInputElement>(container, '#set-auto-update'));
    expect(mockSetConfig).toHaveBeenCalledTimes(1);
    expect(mockSetConfig).toHaveBeenNthCalledWith(1, 'auto_check_update', true);

    fireEvent.click(queryRequired<HTMLInputElement>(container, '#set-notifications'));
    await waitFor(() => expect(mockSetConfig).toHaveBeenCalledTimes(2));
    expect(mockRequestPermission).toHaveBeenCalledTimes(1);
    expect(mockSetConfig).toHaveBeenNthCalledWith(2, 'notification', true);

    fireEvent.click(queryRequired<HTMLInputElement>(container, '#set-show-banners'));
    expect(mockSetPreference).toHaveBeenCalledTimes(1);
    expect(mockSetPreference).toHaveBeenNthCalledWith(1, 'show_banners', true);
  });

  test('web version', () => {
    mockIsWeb.mockReturnValue(true);

    const changeActiveLang = jest.fn();
    const { container } = render(
      <General
        changeActiveLang={changeActiveLang}
        supportedLangs={{
          de: 'Deutsche',
          en: 'English',
          es: 'Español',
          ja: '日本語',
          'zh-cn': '简体中文',
          'zh-tw': '繁體中文',
        }}
      />,
    );

    expect(container).toMatchSnapshot();
  });

  test('web version shows the notification switch', () => {
    mockIsWeb.mockReturnValue(true);

    const { container } = render(<General changeActiveLang={jest.fn()} supportedLangs={supportedLangs} />);

    expect(container.querySelector('#set-notifications')).toBeInTheDocument();
    expect(container.querySelector('#set-auto-update')).not.toBeInTheDocument();
  });

  test('turning notifications on stores true only when permission is granted', async () => {
    mockIsWeb.mockReturnValue(true);
    mockRequestPermission.mockResolvedValue('denied');

    const { container } = render(<General changeActiveLang={jest.fn()} supportedLangs={supportedLangs} />);

    fireEvent.click(queryRequired<HTMLInputElement>(container, '#set-notifications'));
    await waitFor(() => expect(mockRequestPermission).toHaveBeenCalledTimes(1));
    // a blocked permission leaves the switch off and says why
    await waitFor(() => expect(mockOpenMessage).toHaveBeenCalledTimes(1));
    expect(mockOpenMessage).toHaveBeenCalledWith(
      expect.objectContaining({ content: expect.stringContaining('blocked'), level: 'WARNING' }),
    );
    expect(mockSetConfig).not.toHaveBeenCalledWith('notification', true);

    mockRequestPermission.mockResolvedValue('granted');
    fireEvent.click(queryRequired<HTMLInputElement>(container, '#set-notifications'));
    await waitFor(() => expect(mockSetConfig).toHaveBeenCalledWith('notification', true));
    expect(mockRequestPermission).toHaveBeenCalledTimes(2);
    expect(mockOpenMessage).toHaveBeenCalledTimes(1);
  });

  test('turning notifications off stores false without asking', () => {
    mockIsWeb.mockReturnValue(true);
    mockGetConfig.mockImplementation((key: string) => key === 'notification');

    const { container } = render(<General changeActiveLang={jest.fn()} supportedLangs={supportedLangs} />);

    fireEvent.click(queryRequired<HTMLInputElement>(container, '#set-notifications'));
    expect(mockSetConfig).toHaveBeenCalledWith('notification', false);
    expect(mockRequestPermission).not.toHaveBeenCalled();
    mockGetConfig.mockReset();
  });

  test('hides the notification switch when the browser has no notifications', () => {
    mockIsWeb.mockReturnValue(true);
    delete (window as any).Notification;

    const { container } = render(<General changeActiveLang={jest.fn()} supportedLangs={supportedLangs} />);

    expect(container.querySelector('#set-notifications')).not.toBeInTheDocument();
  });

  test('the language select is named and lists languages in the fixed display order', () => {
    mockIsWeb.mockReturnValue(true);

    const { getByLabelText } = render(
      <General changeActiveLang={jest.fn()} supportedLangs={jest.requireActual('@core/app/lang').supportedLangs} />,
    );

    const select = getByLabelText('Language');

    expect(select).toHaveAttribute('id', 'select-lang');

    const optionsText = select.parentElement!.textContent!;
    const labels = (JSON.parse(optionsText.slice(optionsText.indexOf('options:') + 8)) as Array<{ label: string }>).map(
      ({ label }) => label,
    );

    expect(labels[0]).toBe('Bahasa Indonesia');
    expect(labels.indexOf('Suomi') + 1).toBe(labels.indexOf('Svenska'));
    expect(labels.slice(-2)).toEqual(['简体中文', '繁體中文']);
    expect(labels).toHaveLength(23);
  });

  // design-tokens-and-dark-mode PRD: the Appearance row is not public yet (D1: no Appearance setting appears)
  describe('Appearance row', () => {
    afterEach(() => window.localStorage.removeItem('appearance-dev'));

    test('is not shown without the development setting', () => {
      mockIsWeb.mockReturnValue(true);

      const { container } = render(<General changeActiveLang={jest.fn()} supportedLangs={supportedLangs} />);

      expect(container.querySelector('#appearance-row')).not.toBeInTheDocument();
    });

    test('sits right below Language with the development setting on', () => {
      mockIsWeb.mockReturnValue(true);
      window.localStorage.setItem('appearance-dev', 'true');

      const { container } = render(<General changeActiveLang={jest.fn()} supportedLangs={supportedLangs} />);
      const row = queryRequired(container, '#appearance-row');

      expect(row).toBeInTheDocument();
      expect(row.previousElementSibling).toContainElement(queryRequired<HTMLInputElement>(container, '#select-lang'));
    });
  });
});
