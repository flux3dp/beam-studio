import React from 'react';

import { act, fireEvent, render } from '@testing-library/react';

jest.mock('@core/helpers/svg-preprocessing/revision', () => ({ revision: 'test-revision', wasmVersion: '2.1.2' }));

const mockIsWeb = jest.fn();

jest.mock('@core/helpers/is-web', () => () => mockIsWeb());

const mockGetWebBuildDate = jest.fn();

jest.mock('@core/helpers/getWebBuildDate', () => ({
  getWebBuildDate: () => mockGetWebBuildDate(),
}));

const mockGetBrowserName = jest.fn();

jest.mock('@core/helpers/getBrowserName', () => ({
  getBrowserName: () => mockGetBrowserName(),
}));

const mockGetOS = jest.fn();

jest.mock('@core/helpers/getOS', () => ({
  getOS: () => mockGetOS(),
}));

const mockGetArchDisplayName = jest.fn();

jest.mock('@core/helpers/system-helper', () => ({
  getArchDisplayName: () => mockGetArchDisplayName(),
  isIOS: () => false,
}));

import AboutBeamStudio from './AboutBeamStudio';

window.FLUX = {
  version: '1.2.3',
} as any;

describe('test AboutBeamStudio', () => {
  const mockWriteText = jest.fn();

  beforeAll(() => {
    jest.spyOn(Date.prototype, 'getFullYear').mockReturnValue(1976);
  });

  beforeEach(() => {
    jest.clearAllMocks();
    mockIsWeb.mockReturnValue(false);
    mockGetWebBuildDate.mockReturnValue(undefined);
    mockGetBrowserName.mockReturnValue('Chrome');
    mockGetArchDisplayName.mockReturnValue('Apple Silicon');
    mockGetOS.mockReturnValue('MacOS');
    mockWriteText.mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: mockWriteText } });
  });

  it('should render correctly', () => {
    const onClose = jest.fn();
    const { baseElement, getByText } = render(<AboutBeamStudio onClose={onClose} />);

    expect(baseElement).toMatchSnapshot();
    expect(getByText('Version')).toHaveTextContent('Version 1.2.3');
    expect(getByText('Swiftray WASM 2.1.2')).toHaveAttribute('title', 'test-revision');
    expect(onClose).not.toHaveBeenCalled();
    fireEvent.click(getByText('OK'));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('should show the web build date on web', () => {
    mockIsWeb.mockReturnValue(true);
    mockGetWebBuildDate.mockReturnValue('2026-12-10');

    const { getByText, queryByText } = render(<AboutBeamStudio onClose={jest.fn()} />);

    expect(getByText('Web build')).toHaveTextContent('Web build 2026-12-10');
    expect(getByText('Swiftray WASM 2.1.2')).toBeInTheDocument();
    expect(queryByText(/Version/)).not.toBeInTheDocument();
  });

  it('should show the web edition on web without a build date', () => {
    mockIsWeb.mockReturnValue(true);

    const { getByText } = render(<AboutBeamStudio onClose={jest.fn()} />);

    expect(getByText('Web edition')).toBeInTheDocument();
  });

  it('should copy the desktop system info and show the copied status', async () => {
    jest.useFakeTimers();

    const { getByRole } = render(<AboutBeamStudio onClose={jest.fn()} />);

    await act(async () => {
      fireEvent.click(getByRole('button', { name: 'Copy system info' }));
    });

    expect(mockWriteText).toHaveBeenCalledWith(
      [
        'Beam Studio',
        'Version 1.2.3',
        'Swiftray WASM 2.1.2 (test-revision)',
        'Operating system: macOS (Apple Silicon)',
        'Language: en',
      ].join('\n'),
    );
    expect(getByRole('status')).toHaveTextContent('System info copied.');

    act(() => jest.advanceTimersByTime(3000));
    expect(getByRole('status')).toHaveTextContent('');
    jest.useRealTimers();
  });

  it('should copy the browser on web', async () => {
    mockIsWeb.mockReturnValue(true);
    mockGetWebBuildDate.mockReturnValue('2026-12-10');
    mockGetOS.mockReturnValue('Windows');
    mockGetBrowserName.mockReturnValue(null);

    const { getByRole } = render(<AboutBeamStudio onClose={jest.fn()} />);

    await act(async () => {
      fireEvent.click(getByRole('button', { name: 'Copy system info' }));
    });

    expect(mockWriteText).toHaveBeenCalledWith(
      [
        'Beam Studio',
        'Web build 2026-12-10',
        'Swiftray WASM 2.1.2 (test-revision)',
        'Operating system: Windows',
        'Browser: Unavailable',
        'Language: en',
      ].join('\n'),
    );
    expect(mockGetArchDisplayName).not.toHaveBeenCalled();
  });

  it('should show the system info for manual copy when the clipboard fails', async () => {
    mockWriteText.mockRejectedValue(new Error('denied'));

    const { getByLabelText, getByRole, getByText } = render(<AboutBeamStudio onClose={jest.fn()} />);

    await act(async () => {
      fireEvent.click(getByRole('button', { name: 'Copy system info' }));
    });

    const textArea = getByLabelText('System info') as HTMLTextAreaElement;

    expect(getByText('Copy the system info below manually.')).toBeInTheDocument();
    expect(textArea).toHaveAttribute('readonly');
    expect(textArea.value).toBe(
      [
        'Beam Studio',
        'Version 1.2.3',
        'Swiftray WASM 2.1.2 (test-revision)',
        'Operating system: macOS (Apple Silicon)',
        'Language: en',
      ].join('\n'),
    );
    expect(textArea).toHaveFocus();
    expect(getByRole('status')).toHaveTextContent('');
  });

  afterAll(() => {
    jest.resetAllMocks();
  });
});
