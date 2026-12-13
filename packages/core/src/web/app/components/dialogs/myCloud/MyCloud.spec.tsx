import React from 'react';

import { act, fireEvent, render, waitFor } from '@testing-library/react';

import { MyCloudContext } from '@core/app/contexts/MyCloudContext';
import { fluxIDEvents, getCurrentUser } from '@core/helpers/api/flux-id';
import type { IFile } from '@core/interfaces/IMyCloud';
import { useScreenStore } from '@core/app/stores/screenStore';

const mockFiles: IFile[] = [
  {
    created_at: '2024-01-09T04:14:36.801586Z',
    last_modified_at: '2024-01-09T06:42:04.824942Z',
    name: 'File name',
    size: 5788,
    thumbnail_url: 'https://s3/url',
    uuid: 'mock-uuid-1111',
    workarea: 'fhexa1',
  },
  {
    created_at: '2024-01-12T08:46:54.904853Z',
    last_modified_at: '2024-01-16T04:11:44.903500Z',
    name: 'Another file',
    size: 5678,
    thumbnail_url: 'https://s3/url2',
    uuid: 'mock-uuid-2222',
    workarea: 'ado1',
  },
];

jest.mock('@core/helpers/useI18n', () => () => ({
  alert: { retry: 'Retry' },
  flux_id_login: {
    flux_plus: {
      website_url: 'https://website_url',
    },
  },
  my_cloud: {
    free_files_used: '%(used)s of %(total)s free files used',
    load_failed: "Couldn't load your cloud files.",
    loading_file: 'Loading...',
    no_file_subtitle: 'Go to Menu > "File" > "Save to Cloud"',
    no_file_title: 'Save files to My Cloud to get started.',
    title: 'My Cloud',
    upgrade: 'Upgrade',
  },
  topbar: { menu: { close_panel: 'Close panel' } },
}));

const mockUser = {
  email: 'test123@gmail.com',
  info: {
    subscription: {
      is_valid: false,
    },
  },
};

const mockGetCurrentUser = jest.mocked(getCurrentUser);

const open = jest.fn();
const mockRefresh = jest.fn();
let mockContextOverride: Record<string, unknown> = {};

jest.mock('@core/implementations/browser', () => ({
  open: (...args) => open(...args),
}));

jest.mock('@core/app/contexts/MyCloudContext', () => ({
  MyCloudContext: React.createContext({}),
  MyCloudProvider: ({ children, onClose }: any) => (
    <MyCloudContext value={{ files: mockFiles, onClose, refresh: mockRefresh, ...mockContextOverride } as any}>
      {children}
    </MyCloudContext>
  ),
}));

jest.mock('@core/helpers/is-flux-plus-active', () => true);

jest.mock('./GridFile', () => ({ file }: any) => <div>Mock Grid File: {JSON.stringify(file)}</div>);
jest.mock('./Head', () => 'mock-head');

const mockOnClose = jest.fn();

import MyCloud from './MyCloud';

describe('test MyCloud', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockContextOverride = {};
  });

  test('should offer a retry when the list could not be loaded', () => {
    mockGetCurrentUser.mockReturnValue(mockUser);
    mockContextOverride = { files: undefined, isLoadFailed: true };

    const { getByText, queryByText } = render(<MyCloud onClose={mockOnClose} />);

    expect(getByText("Couldn't load your cloud files.")).toBeInTheDocument();
    expect(queryByText('Save files to My Cloud to get started.')).not.toBeInTheDocument();
    fireEvent.click(getByText('Retry'));
    expect(mockRefresh).toHaveBeenCalledTimes(1);
  });

  test('should rendered correctly', () => {
    mockGetCurrentUser.mockReturnValue(mockUser);

    const { baseElement, getByText } = render(<MyCloud onClose={mockOnClose} />);

    expect(baseElement).toMatchSnapshot();
    fireEvent.click(getByText('Upgrade'));
    expect(open).toHaveBeenCalledTimes(1);
    expect(open).toHaveBeenCalledWith('https://website_url');

    const closeButton = baseElement.querySelector('.ant-modal-close');

    fireEvent.click(closeButton);
    expect(mockOnClose).toHaveBeenCalledTimes(1);
  });

  test('should rendered correctly when user is subscribed', () => {
    mockGetCurrentUser.mockReturnValue({
      email: 'test123@gmail.com',
      info: {
        subscription: {
          is_valid: true,
        },
      },
    });

    const { baseElement } = render(<MyCloud onClose={mockOnClose} />);

    expect(baseElement).toMatchSnapshot();
  });

  test('should rendered correctly in mobile', () => {
    mockGetCurrentUser.mockReturnValue(mockUser);
    useScreenStore.setState({ isMobile: true });

    const { container } = render(<MyCloud onClose={mockOnClose} />);

    expect(container).toMatchSnapshot();

    const button = container.querySelector('.close-icon');

    fireEvent.click(button);
    waitFor(() => expect(mockOnClose).toHaveBeenCalledTimes(1));
  });

  test.each([null, { email: 'other@example.com' }])('hides the private list on account change (%p)', (user) => {
    mockGetCurrentUser.mockReturnValue(mockUser);

    const { getByText, queryByText } = render(<MyCloud onClose={mockOnClose} />);

    expect(getByText(/mock-uuid-1111/)).toBeInTheDocument();

    const subscription = jest.mocked(fluxIDEvents.on).mock.calls.find(([event]) => event === 'update-user');

    expect(subscription).toBeDefined();
    mockGetCurrentUser.mockReturnValue(user);
    act(() => subscription![1](user));
    expect(queryByText(/mock-uuid-1111/)).toBeNull();
    expect(mockOnClose).toHaveBeenCalledTimes(1);
  });
});
