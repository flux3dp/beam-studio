import React from 'react';

import { fireEvent, render } from '@testing-library/react';

import { DOWNLOAD_INVALID_CHARACTERS } from '@core/helpers/file/export/utils/fileStem';

import SaveFileModal from './SaveFileModal';

jest.mock('@core/helpers/useI18n', () => () => ({
  alert: { cancel: 'Cancel' },
  my_cloud: {
    save_file: {
      choose_action: 'Save File',
      input_file_name: 'Input file name:',
      invalid_char: 'Invalid characters:',
      save: 'Save',
      save_new: 'Save as new file',
    },
  },
  topbar: {
    menu: {
      save_to_cloud: 'Save to Cloud',
    },
    untitled: 'Untitled',
  },
}));

const mockGetName = jest.fn();

jest.mock('@core/app/svgedit/currentFileManager', () => ({
  __esModule: true,
  default: {
    getName: () => mockGetName(),
  },
}));

const mockOnClose = jest.fn();

describe('test SaveFileModal', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  test('should rendered correctly', () => {
    const { baseElement, getByText } = render(<SaveFileModal onClose={mockOnClose} />);

    expect(baseElement).toMatchSnapshot();

    const input = baseElement.querySelector('input');

    fireEvent.change(input, { target: { value: 'invalid/text' } });
    expect(input).toHaveClass('ant-input-status-error');
    expect(baseElement).toMatchSnapshot();
    fireEvent.change(input, { target: { value: 'a file name' } });
    fireEvent.click(getByText('OK'));
    expect(mockOnClose).toHaveBeenCalledTimes(1);
    expect(mockOnClose).toHaveBeenCalledWith('a file name');
  });

  test('should save to old file correctly with uuid', () => {
    const { baseElement, getByText } = render(<SaveFileModal onClose={mockOnClose} uuid="mock-uuid" />);

    expect(baseElement).toMatchSnapshot();
    fireEvent.click(getByText('Save'));
    expect(mockOnClose).toHaveBeenCalledTimes(1);
    expect(mockOnClose).toHaveBeenCalledWith(null);
  });

  test('should save to another file correctly with uuid', () => {
    mockGetName.mockReturnValueOnce('/path/old file name');

    const { baseElement, getByText } = render(<SaveFileModal onClose={mockOnClose} uuid="mock-uuid" />);

    fireEvent.click(getByText('Save as new file'));
    expect(baseElement).toMatchSnapshot();

    const input = baseElement.querySelector('input');

    fireEvent.change(input, { target: { value: 'new file name' } });
    fireEvent.click(getByText('OK'));
    expect(mockOnClose).toHaveBeenCalledTimes(1);
    expect(mockOnClose).toHaveBeenCalledWith('new file name');
  });

  test('should behave correctly when cancelled', () => {
    const { baseElement } = render(<SaveFileModal onClose={mockOnClose} />);

    fireEvent.click(baseElement.querySelector('.anticon-close'));
    expect(mockOnClose).toHaveBeenCalledTimes(1);
    expect(mockOnClose).toHaveBeenCalledWith(null, true);
  });
});

describe('SaveFileModal naming a download', () => {
  const renderDownloadName = () =>
    render(
      <SaveFileModal
        fieldLabel="File name"
        hint="Each save downloads a new copy."
        okText="Download"
        onClose={mockOnClose}
        separators={DOWNLOAD_INVALID_CHARACTERS}
        suffix=".beam"
        title="Save"
      />,
    );

  beforeEach(() => {
    jest.clearAllMocks();
    mockGetName.mockReturnValue('杯墊.v2');
  });

  test('shows the title, labelled field, fixed suffix and hint, prefilled with the name', () => {
    const { getByLabelText, getByRole, getByText } = renderDownloadName();
    const input = getByLabelText('File name');

    expect(getByText('Save')).toBeInTheDocument();
    expect(input).toHaveValue('杯墊.v2');
    expect(getByText('.beam')).toBeInTheDocument();
    expect(input.getAttribute('aria-describedby')).toContain(getByText('Each save downloads a new copy.').id);
    expect(getByRole('button', { name: 'Download' })).toBeEnabled();
  });

  test('trims the name and drops a typed .beam suffix', () => {
    const { getByLabelText, getByRole } = renderDownloadName();

    fireEvent.change(getByLabelText('File name'), { target: { value: '  coaster.BEAM ' } });
    fireEvent.click(getByRole('button', { name: 'Download' }));

    expect(mockOnClose).toHaveBeenCalledWith('coaster');
  });

  test.each(['a/b', 'a\\b', '  ', '.beam', '<test>', 'test*#1', 'a:b', 'a|b', 'cut?sheet', '...', '..beam'])(
    'does not accept %j',
    (value) => {
      const { getByLabelText, getByRole } = renderDownloadName();
      const input = getByLabelText('File name');

      fireEvent.change(input, { target: { value } });

      expect(getByRole('button', { name: 'Download' })).toBeDisabled();
      expect(input).toHaveAttribute('aria-invalid', 'true');
      fireEvent.keyDown(input, { code: 'Enter', key: 'Enter', keyCode: 13 });
      expect(mockOnClose).not.toHaveBeenCalled();
    },
  );

  test('lists both separators in the error', () => {
    const { getByLabelText, getByText } = renderDownloadName();

    fireEvent.change(getByLabelText('File name'), { target: { value: 'a/b' } });

    const error = getByText('Invalid characters:', { exact: false });

    expect(error).toHaveTextContent('Invalid characters: / \\');
  });

  test('confirms with Enter, but not while an IME is composing', () => {
    const { getByLabelText } = renderDownloadName();
    const input = getByLabelText('File name');

    fireEvent.keyDown(input, { code: 'Enter', isComposing: true, key: 'Enter', keyCode: 13 });
    fireEvent.keyUp(input, { code: 'Enter', key: 'Enter', keyCode: 13 });
    expect(mockOnClose).not.toHaveBeenCalled();

    fireEvent.keyDown(input, { code: 'Enter', key: 'Enter', keyCode: 13 });
    expect(mockOnClose).toHaveBeenCalledWith('杯墊.v2');
  });

  test('reports a cancel', () => {
    const { getByRole } = renderDownloadName();

    fireEvent.click(getByRole('button', { name: 'Cancel' }));

    expect(mockOnClose).toHaveBeenCalledWith(null, true);
  });
});
