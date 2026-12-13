import React, { act } from 'react';

import { fireEvent, render } from '@testing-library/react';

import { CanvasMode } from '@core/app/constants/canvasMode';
import { getCurrentUser } from '@core/helpers/api/flux-id';
import type { Tab } from '@core/interfaces/Tab';

const mockIsMac = jest.fn();

jest.mock('@core/helpers/system-helper', () => ({
  isMac: mockIsMac,
}));

import Tabs from './Tabs';

jest.mock('@core/app/contexts/CanvasContext', () => ({
  CanvasContext: React.createContext({}),
}));

const mockAddNewTab = jest.fn();
const mockCloseTab = jest.fn();
const mockFocusTab = jest.fn();
const mockGetAllTabs = jest.fn();
const mockGetCurrentId = jest.fn();
const mockMoveTab = jest.fn();
const mockOnFocused = jest.fn();
const mockOnTabsUpdated = jest.fn();
const mockOffFocused = jest.fn();
const mockOffTabsUpdated = jest.fn();

jest.mock('@core/app/actions/tabController', () => ({
  addNewTab: (...args) => mockAddNewTab(...args),
  closeTab: (...args) => mockCloseTab(...args),
  focusTab: (...args) => mockFocusTab(...args),
  getAllTabs: (...args) => mockGetAllTabs(...args),
  getCurrentId: (...args) => mockGetCurrentId(...args),
  moveTab: (...args) => mockMoveTab(...args),
  offFocused: (...args) => mockOffFocused(...args),
  offTabsUpdated: (...args) => mockOffTabsUpdated(...args),
  onFocused: (...args) => mockOnFocused(...args),
  onTabsUpdated: (...args) => mockOnTabsUpdated(...args),
}));

const mockOnTitleChange = jest.fn();
const mockOffTitleChange = jest.fn();

jest.mock('../contexts/TopBarController', () => ({
  offTitleChange: (...args) => mockOffTitleChange(...args),
  onTitleChange: (...args) => mockOnTitleChange(...args),
}));

const mockRenameFile = jest.fn();

jest.mock('@core/helpers/api/cloudFile', () => ({
  renameFile: (...args) => mockRenameFile(...args),
}));

const mockGetName = jest.fn();
const mockGetPath = jest.fn();
const mockGetRevision = jest.fn();
const mockIsCloudFile = jest.fn();
const mockSetCloudUUID = jest.fn();
const mockSetFileName = jest.fn();

jest.mock('@core/app/svgedit/currentFileManager', () => ({
  getName: (...args) => mockGetName(...args),
  getPath: (...args) => mockGetPath(...args),
  getRevision: () => mockGetRevision(),
  get isCloudFile() {
    return mockIsCloudFile();
  },
  setCloudUUID: (...args) => mockSetCloudUUID(...args),
  setFileName: (...args) => mockSetFileName(...args),
}));

const mockGetPromptValue = jest.fn();

jest.mock('@core/app/actions/dialog-caller', () => ({
  getPromptValue: (...args) => mockGetPromptValue(...args),
}));

const mockTabs: Tab[] = [
  {
    id: 0,
    isCloud: false,
    isLoading: false,
    isPreviewMode: false,
    isWelcomeTab: true,
    mode: CanvasMode.Draw,
    title: 'Untitled',
  },
  {
    id: 1,
    isCloud: false,
    isLoading: false,
    isPreviewMode: false,
    isWelcomeTab: false,
    mode: CanvasMode.Draw,
    title: 'Untitled',
  },
  {
    id: 2,
    isCloud: false,
    isLoading: false,
    isPreviewMode: true,
    isWelcomeTab: false,
    mode: CanvasMode.Draw,
    title: 'preview',
  },
  {
    id: 3,
    isCloud: false,
    isLoading: true,
    isPreviewMode: true,
    isWelcomeTab: false,
    mode: CanvasMode.Draw,
    title: 'Loading',
  },
  {
    id: 4,
    isCloud: true,
    isLoading: false,
    isPreviewMode: false,
    isWelcomeTab: false,
    mode: CanvasMode.Draw,
    title: 'Cloud File',
  },
  {
    id: 5,
    isCloud: false,
    isLoading: false,
    isPreviewMode: false,
    isWelcomeTab: false,
    mode: CanvasMode.CurveEngraving,
    title: 'Curve Engraving',
  },
];

describe('test Tabs', () => {
  beforeEach(() => {
    jest.resetAllMocks();
    mockGetRevision.mockReturnValue(1);
    jest.mocked(getCurrentUser).mockReturnValue({ email: 'owner@example.com' });
  });

  it('should render correctly', () => {
    mockGetAllTabs.mockReturnValue(mockTabs);
    mockGetCurrentId.mockReturnValue(1);

    const { container } = render(<Tabs />);

    expect(container).toMatchSnapshot();
  });

  test('focus and close tab should work correctly', () => {
    mockGetAllTabs.mockReturnValue(mockTabs);
    mockGetCurrentId.mockReturnValue(1);

    const { container } = render(<Tabs />);
    const tab2 = container.querySelectorAll('.tab')[2];

    expect(mockFocusTab).not.toHaveBeenCalled();
    fireEvent.click(tab2);
    expect(mockFocusTab).toHaveBeenCalledTimes(1);

    const closeBtn = tab2.querySelector('.close')!;

    expect(mockCloseTab).not.toHaveBeenCalled();
    fireEvent.click(closeBtn);
    expect(mockCloseTab).toHaveBeenCalledTimes(1);
  });

  test('tab controller events should be registered and unregistered correctly', () => {
    mockGetAllTabs.mockReturnValue(mockTabs);
    mockGetCurrentId.mockReturnValue(1);

    const { container, unmount } = render(<Tabs />);

    expect(mockOnFocused).toHaveBeenCalledTimes(1);
    expect(mockOnTabsUpdated).toHaveBeenCalledTimes(1);
    mockGetAllTabs.mockReturnValue([
      { id: 1, isCloud: false, isLoading: false, mode: CanvasMode.Draw, title: 'new tab1' },
      { id: 2, isCloud: false, isLoading: false, mode: CanvasMode.Draw, title: 'new tab2' },
    ]);
    act(() => mockOnTabsUpdated.mock.calls[0][0]());
    expect(container).toMatchSnapshot();
    unmount();
    expect(mockOffFocused).toHaveBeenCalledTimes(1);
    expect(mockOffTabsUpdated).toHaveBeenCalledTimes(1);
  });

  test('current tab title should be updated correctly', () => {
    mockGetAllTabs.mockReturnValue([
      { id: 1, isCloud: false, isLoading: false, mode: CanvasMode.Draw, title: 'untitled' },
    ]);
    mockGetCurrentId.mockReturnValue(1);

    const { container } = render(<Tabs />);

    expect(mockOnTitleChange).toHaveBeenCalledTimes(1);
    act(() => mockOnTitleChange.mock.calls[0][0]('new title', false));
    expect(container.querySelector('.name')!.textContent).toBe('new title');

    mockGetAllTabs.mockReturnValue([
      {
        hasUnsavedChanges: true,
        id: 1,
        isCloud: false,
        isLoading: false,
        mode: CanvasMode.Draw,
        title: 'new title',
      },
    ]);

    act(() => {
      mockOnTabsUpdated.mock.calls[0][0]();
    });

    expect(container.querySelector('.name')).toHaveTextContent(/^new title$/);
    expect(container.querySelector('.name + .asterisk')).toHaveTextContent('*');
  });

  test('rename local tab', async () => {
    mockGetAllTabs.mockReturnValue(mockTabs);
    mockGetCurrentId.mockReturnValue(1);

    const { container } = render(<Tabs />);
    const tab1 = container.querySelectorAll('.tab')[1];

    mockGetName.mockReturnValue('Untitled');
    mockGetPromptValue.mockReturnValue('new name');
    await act(() => fireEvent.dblClick(tab1));
    expect(mockGetPromptValue).toHaveBeenCalledTimes(1);
    expect(mockSetFileName).toHaveBeenCalledTimes(1);
    expect(mockSetFileName).toHaveBeenCalledWith('new name', { clearPath: true });
  });

  test('rename cloud tab', async () => {
    mockGetAllTabs.mockReturnValue(mockTabs);
    mockGetCurrentId.mockReturnValue(1);

    const { container } = render(<Tabs />);

    expect(mockOnTitleChange).toHaveBeenCalledTimes(1);
    act(() => mockOnTitleChange.mock.calls[0][0]('title', true));

    const tab1 = container.querySelectorAll('.tab')[1];

    mockGetName.mockReturnValue('title');
    mockIsCloudFile.mockReturnValue(true);
    mockGetPath.mockReturnValue('cloud-path');
    mockGetPromptValue.mockReturnValue('new name');
    mockRenameFile.mockResolvedValue({ res: true });
    await act(() => fireEvent.dblClick(tab1));
    expect(mockGetPromptValue).toHaveBeenCalledTimes(1);
    expect(mockRenameFile).toHaveBeenCalledTimes(1);
    expect(mockRenameFile).toHaveBeenCalledWith('cloud-path', 'new name');
  });

  test.each(['local', 'cloud'])('drops a %s rename prompt when the original document changes', async (type) => {
    mockGetAllTabs.mockReturnValue(mockTabs);
    mockGetCurrentId.mockReturnValue(1);
    mockGetName.mockReturnValue('Original');
    mockIsCloudFile.mockReturnValue(type === 'cloud');
    mockGetPath.mockReturnValue('original-path');
    mockRenameFile.mockResolvedValue({ res: true });
    mockGetPromptValue.mockImplementation(async () => {
      mockGetPath.mockReturnValue('replacement-path');
      mockGetRevision.mockReturnValue(2);

      return 'new name';
    });

    const { getByTitle } = render(<Tabs />);

    act(() => mockOnTitleChange.mock.calls[0][0]('Original', type === 'cloud'));
    await act(() => fireEvent.dblClick(getByTitle('Original')));
    expect(mockRenameFile).not.toHaveBeenCalled();
    expect(mockSetFileName).not.toHaveBeenCalled();
  });

  test.each([false, true])('a rename 404 only unlinks the original project (replaced: %s)', async (replaced) => {
    mockGetAllTabs.mockReturnValue(mockTabs);
    mockGetCurrentId.mockReturnValue(1);
    mockGetPath.mockReturnValue('original-path');
    mockIsCloudFile.mockReturnValue(true);
    mockGetPromptValue.mockResolvedValue('new name');
    mockRenameFile.mockImplementation(async () => {
      if (replaced) {
        mockGetPath.mockReturnValue('replacement-path');
        mockGetRevision.mockReturnValue(2);
      }

      return { res: false, status: 404 };
    });

    const { getByTitle } = render(<Tabs />);

    act(() => mockOnTitleChange.mock.calls[0][0]('Original', true));
    await act(() => fireEvent.dblClick(getByTitle('Original')));
    expect(mockRenameFile).toHaveBeenCalledWith('original-path', 'new name');

    if (replaced) expect(mockSetCloudUUID).not.toHaveBeenCalled();
    else expect(mockSetCloudUUID).toHaveBeenCalledWith(null);
  });

  test('ignores a cloud tab rename confirmed under another account', async () => {
    mockGetAllTabs.mockReturnValue(mockTabs);
    mockGetCurrentId.mockReturnValue(1);
    mockGetPath.mockReturnValue('cloud-path');
    mockIsCloudFile.mockReturnValue(true);
    mockGetPromptValue.mockImplementation(async () => {
      jest.mocked(getCurrentUser).mockReturnValue({ email: 'other@example.com' });

      return 'new name';
    });

    const { getByTitle } = render(<Tabs />);

    act(() => mockOnTitleChange.mock.calls[0][0]('Original', true));
    await act(() => fireEvent.dblClick(getByTitle('Original')));
    expect(mockRenameFile).not.toHaveBeenCalled();
    expect(mockSetCloudUUID).not.toHaveBeenCalled();
  });

  describe('keyboard and names', () => {
    beforeEach(() => {
      mockGetAllTabs.mockReturnValue(mockTabs);
      mockGetCurrentId.mockReturnValue(1);
    });

    test('new tab button', () => {
      const { getByRole } = render(<Tabs />);

      fireEvent.click(getByRole('button', { name: 'New Tab' }));
      expect(mockAddNewTab).toHaveBeenCalledTimes(1);
    });

    test('close tab buttons close their own tab only', () => {
      const { getAllByRole } = render(<Tabs />);
      const closeButtons = getAllByRole('button', { name: 'Close Tab' });

      expect(closeButtons).toHaveLength(5);
      fireEvent.click(closeButtons[1]);
      expect(mockCloseTab).toHaveBeenCalledWith(2);
      expect(mockFocusTab).not.toHaveBeenCalled();
    });

    test('welcome tab button', () => {
      const { getByRole } = render(<Tabs />);
      const welcome = getByRole('button', { name: 'Welcome page' });

      expect(welcome).not.toHaveAttribute('aria-current');
      fireEvent.click(welcome);
      expect(mockFocusTab).toHaveBeenCalledWith(0);
    });

    test('Enter on a document tab focuses it; Enter on its close button does not', () => {
      const { container } = render(<Tabs />);
      const tabs = container.querySelectorAll('.tab');

      expect(tabs[1]).toHaveAttribute('aria-current', 'page');
      expect(tabs[2]).not.toHaveAttribute('aria-current');
      fireEvent.keyDown(tabs[2], { key: 'Enter' });
      expect(mockFocusTab).toHaveBeenCalledWith(2);
      fireEvent.keyDown(tabs[2].querySelector('.close')!, { key: 'Enter' });
      expect(mockFocusTab).toHaveBeenCalledTimes(1);
    });
  });

  test('machines use a localized title and cannot be renamed, while modified projects keep their indicator', () => {
    mockGetAllTabs.mockReturnValue([
      mockTabs[0],
      { ...mockTabs[1], machines: { selected: null } },
      { ...mockTabs[4], hasUnsavedChanges: true },
    ]);
    mockGetCurrentId.mockReturnValue(1);

    const { getByRole, getByText } = render(<Tabs />);
    const title = getByText('Machines');

    expect(title.closest('.tab')).toHaveAttribute('aria-current', 'page');
    fireEvent.doubleClick(title);
    expect(mockGetPromptValue).not.toHaveBeenCalled();
    expect(getByRole('img', { name: 'Not saved' }).closest('.tab')).toHaveTextContent('Cloud File');
  });

  test.each([
    { left: 88, scroll: 12, width: 180 },
    { left: 4, scroll: -4, width: 180 },
    { left: 4, scroll: 0, width: 100 },
  ])('reveals the tab corners when space permits ($left in $width px)', ({ left, scroll, width }) => {
    mockGetAllTabs.mockReturnValue(mockTabs);
    mockGetCurrentId.mockReturnValue(1);

    const { container } = render(<Tabs />);
    const rect = (x: number, w: number) => ({ left: x, right: x + w, width: w }) as DOMRect;
    const active = container.querySelector<HTMLElement>('[aria-current="page"]')!;
    const strip = active.parentElement!;

    strip.style.paddingLeft = '8px';
    strip.scrollLeft = 20;
    jest.spyOn(strip, 'getBoundingClientRect').mockReturnValue(rect(0, width));
    jest.spyOn(active, 'getBoundingClientRect').mockReturnValue(rect(left, 96));
    mockGetAllTabs.mockReturnValue([...mockTabs]);
    act(() => mockOnTabsUpdated.mock.calls[0][0]());
    expect(strip.scrollLeft).toBe(20 + scroll);
  });
});
