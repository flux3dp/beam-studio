import React from 'react';

import { act, fireEvent, render, waitFor } from '@testing-library/react';

import AlertConstants from '@core/app/constants/alert-constants';
import { MonitorContext } from '@core/app/contexts/MonitorContext';

import MonitorFilelist from './MonitorFilelist';

jest.mock('@core/app/contexts/MonitorContext', () => ({
  MonitorContext: React.createContext(null),
}));

jest.mock('./widgets/Breadcrumbs', () => () => <div>Dummy Breadcrumbs</div>);
jest.mock('./widgets/SelectedItemRow', () => () => <div>Dummy SelectedItemRow</div>);
jest.mock('./widgets/DirectoryItem', () => ({ name }: { name: string }) => <div className="dir">{name}</div>);
jest.mock('./widgets/FileItem', () => ({ fileName, path }: { fileName: string; path: string }) => (
  <div className="file">
    {path}/{fileName}
  </div>
));

const mockPopUp = jest.fn();
const mockPopUpError = jest.fn();

jest.mock('@core/app/actions/alert-caller', () => ({
  popUp: (...args) => mockPopUp(...args),
  popUpError: (...args) => mockPopUpError(...args),
}));

const mockLs = jest.fn();

jest.mock('@core/helpers/device-master', () => ({
  ls: (...args) => mockLs(...args),
}));

const fileListRef = React.createRef<HTMLDivElement>();
const mockSetShouldUpdateFileList = jest.fn();
const mockUploadFile = jest.fn();
const mockSetListedFiles = jest.fn();

describe('test MonitorFilelist', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('should render correctly', async () => {
    mockLs.mockResolvedValueOnce({
      directories: ['da', 'db', 'dc'],
      files: ['fa', 'fb', 'fc'],
    });

    const { container, getByText } = render(
      <MonitorContext value={{ fileListRef, setListedFiles: mockSetListedFiles, shouldUpdateFileList: false } as any}>
        <MonitorFilelist path="path" />
      </MonitorContext>,
    );

    await waitFor(() => {
      expect(mockLs).toHaveBeenCalledTimes(1);
      expect(mockLs).toHaveBeenLastCalledWith('path');
    });
    expect(mockSetListedFiles).toHaveBeenLastCalledWith(['fa', 'fb', 'fc']);
    expect(getByText('Dummy SelectedItemRow')).toBeInTheDocument();

    // Wait for the directories and files to be rendered
    await waitFor(() => {
      expect(getByText('da')).toBeInTheDocument();
      expect(getByText('db')).toBeInTheDocument();
      expect(getByText('dc')).toBeInTheDocument();
    });

    expect(container).toMatchSnapshot();
  });

  test('should remove usb folder when path is empty and unable to list USB', async () => {
    mockLs
      .mockResolvedValueOnce({
        directories: ['USB', 'da', 'db', 'dc'],
        files: ['fa', 'fb', 'fc'],
      })
      .mockRejectedValueOnce('error');

    const { container, queryByText } = render(
      <MonitorContext value={{ fileListRef, setListedFiles: mockSetListedFiles, shouldUpdateFileList: false } as any}>
        <MonitorFilelist path="" />
      </MonitorContext>,
    );

    await waitFor(() => {
      expect(mockLs).toHaveBeenCalledTimes(2);
      expect(mockLs).toHaveBeenNthCalledWith(1, '');
      expect(mockLs).toHaveBeenNthCalledWith(2, 'USB');
    });
    expect(container).toMatchSnapshot();
    expect(queryByText('USB')).not.toBeInTheDocument();
  });

  test('getContent due to context or path change', async () => {
    mockLs.mockResolvedValueOnce({
      directories: ['da', 'db', 'dc'],
      files: ['fa', 'fb', 'fc'],
    });

    const { getByText, rerender } = render(
      <MonitorContext value={{ fileListRef, setListedFiles: mockSetListedFiles, shouldUpdateFileList: false } as any}>
        <MonitorFilelist path="path" />
      </MonitorContext>,
    );

    await waitFor(() => {
      expect(mockLs).toHaveBeenCalledTimes(1);
      expect(mockLs).toHaveBeenLastCalledWith('path');
    });

    mockLs.mockResolvedValueOnce({
      directories: ['de', 'df', 'dg'],
      files: ['fd', 'fe', 'ff'],
    });
    rerender(
      <MonitorContext value={{ fileListRef, setListedFiles: mockSetListedFiles, shouldUpdateFileList: false } as any}>
        <MonitorFilelist path="path/fa" />
      </MonitorContext>,
    );
    await waitFor(() => {
      expect(mockLs).toHaveBeenCalledTimes(2);
      expect(mockLs).toHaveBeenLastCalledWith('path/fa');
    });
    expect(getByText('de')).toBeInTheDocument();
    expect(getByText('path/fa/fd')).toBeInTheDocument();

    const existingTile = getByText('path/fa/fd');
    let finishRefresh: (result: { directories: string[]; files: string[] }) => void;

    mockLs.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          finishRefresh = resolve;
        }),
    );
    rerender(
      <MonitorContext
        value={
          {
            fileListRef,
            setListedFiles: mockSetListedFiles,
            setShouldUpdateFileList: mockSetShouldUpdateFileList,
            shouldUpdateFileList: true,
          } as any
        }
      >
        <MonitorFilelist path="path/fa" />
      </MonitorContext>,
    );
    await waitFor(() => {
      expect(mockLs).toHaveBeenCalledTimes(3);
      expect(mockLs).toHaveBeenLastCalledWith('path/fa');
    });
    expect(getByText('path/fa/fd')).toBe(existingTile);
    await act(async () => finishRefresh({ directories: ['dh', 'di', 'dj'], files: ['fh', 'fi', 'fj'] }));
    expect(getByText('dh')).toBeInTheDocument();
    expect(getByText('path/fa/fh')).toBeInTheDocument();
  });

  it('should popUpError when ls get error', async () => {
    mockLs.mockResolvedValueOnce({ error: 'error' });

    const { container } = render(
      <MonitorContext value={{ fileListRef, setListedFiles: mockSetListedFiles, shouldUpdateFileList: false } as any}>
        <MonitorFilelist path="path" />
      </MonitorContext>,
    );

    await waitFor(() => {
      expect(mockLs).toHaveBeenCalledTimes(1);
      expect(mockLs).toHaveBeenLastCalledWith('path');
      expect(mockPopUpError).toHaveBeenCalledTimes(1);
      expect(mockPopUpError).toHaveBeenLastCalledWith({ id: 'ls error', message: 'error' });
    });
    expect(container).toMatchSnapshot();
  });

  test('reads the code of a rejected ls response: NOT_EXIST stays quiet, others show their text', async () => {
    const fileList = (path: string) => (
      <MonitorContext value={{ fileListRef, setListedFiles: mockSetListedFiles } as any}>
        <MonitorFilelist path={path} />
      </MonitorContext>
    );

    mockLs.mockRejectedValueOnce({ error: ['NOT_EXIST'], status: 'error' });

    const { rerender } = render(fileList('USB'));

    await act(async () => {});
    expect(mockPopUpError).not.toHaveBeenCalled();

    mockLs.mockRejectedValueOnce({ error: 'TIMEOUT', status: 'error', text: 'TIMEOUT' });
    rerender(fileList('SD'));
    await waitFor(() => expect(mockPopUpError).toHaveBeenLastCalledWith({ id: 'ls error', message: 'TIMEOUT' }));
  });

  test('an empty message belongs only to the latest successful directory request', async () => {
    const context = { fileListRef, setListedFiles: mockSetListedFiles };
    const fileList = (path: string) => (
      <MonitorContext value={context as any}>
        <MonitorFilelist path={path} />
      </MonitorContext>
    );
    let finishOld: (result: { directories: string[]; files: string[] }) => void;

    mockLs.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          finishOld = resolve;
        }),
    );

    const { getByRole, queryByText, rerender } = render(fileList('SD/slow'));
    const empty = () => queryByText('This folder is empty.');

    expect(empty()).not.toBeInTheDocument();
    mockLs.mockResolvedValueOnce({ directories: [], files: ['new.fc'] });
    rerender(fileList('SD/new'));
    await waitFor(() => expect(mockSetListedFiles).toHaveBeenLastCalledWith(['new.fc']));
    await act(async () => finishOld({ directories: [], files: [] }));
    expect(empty()).not.toBeInTheDocument();
    expect(mockSetListedFiles).toHaveBeenLastCalledWith(['new.fc']);

    mockLs.mockResolvedValueOnce({ error: 'NOT_EXIST' });
    rerender(fileList('SD/removed'));
    await act(async () => {});
    expect(empty()).not.toBeInTheDocument();
    expect(mockPopUpError).not.toHaveBeenCalled();

    mockLs.mockResolvedValueOnce({ directories: [], files: [] });
    rerender(fileList('SD/empty'));
    await waitFor(() => expect(empty()).toBeInTheDocument());
    expect(getByRole('listbox')).toHaveFocus();
  });

  test('drop event should work', async () => {
    mockLs.mockResolvedValueOnce({
      directories: ['da', 'db', 'dc'],
      files: ['fa', 'fb', 'fc'],
    });

    const { container } = render(
      <MonitorContext
        value={
          {
            fileListRef,
            setListedFiles: mockSetListedFiles,
            shouldUpdateFileList: false,
            uploadFile: mockUploadFile,
          } as any
        }
      >
        <MonitorFilelist path="path" />
      </MonitorContext>,
    );

    await waitFor(() => {
      expect(mockLs).toHaveBeenCalledTimes(1);
      expect(mockLs).toHaveBeenLastCalledWith('path');
    });

    const mockFile1 = new File(['mock-file-1'], 'mock-file.beam');
    const mockFile2 = new File(['mock-file-2'], 'mock-file.fc');
    const divContainer = container.querySelector('.container');

    fireEvent.drop(divContainer, { dataTransfer: { files: [mockFile1] } });
    expect(mockUploadFile).not.toHaveBeenCalled();
    expect(mockPopUp).toHaveBeenCalledTimes(1);
    expect(mockPopUp).toHaveBeenLastCalledWith({
      message: 'This file format is not supported',
      type: AlertConstants.SHOW_POPUP_INFO,
    });

    fireEvent.drop(divContainer, { dataTransfer: { files: [mockFile2] } });
    expect(mockUploadFile).toHaveBeenCalledTimes(1);
    expect(mockUploadFile).toHaveBeenLastCalledWith(mockFile2);
    expect(mockPopUp).toHaveBeenCalledTimes(1);

    fireEvent.drop(divContainer, { dataTransfer: { files: [] } });
    expect(mockUploadFile).toHaveBeenCalledTimes(1);
    expect(mockPopUp).toHaveBeenCalledTimes(1);
  });
});
