import * as React from 'react';

import { fireEvent, render } from '@testing-library/react';

import InputLightbox from './InputLightbox';

const mockOnSubmit = jest.fn();
const mockOnClose = jest.fn();
const mockOnCancel = jest.fn();

describe('test InputLightbox', () => {
  beforeEach(() => {
    jest.resetAllMocks();
  });

  it('should trigger onSubmit when file is selected and input events are triggered', () => {
    const { baseElement, getByText } = render(
      <InputLightbox
        caption="Firmware upload (*.bin / *.fxfw)"
        confirmText="UPLOAD"
        defaultValue=""
        inputHeader="header"
        maxLength={100}
        onCancel={mockOnCancel}
        onClose={mockOnClose}
        onSubmit={mockOnSubmit}
        type="file"
      />,
    );

    expect(baseElement).toMatchSnapshot();

    // Select the input element
    const input = baseElement.querySelector('input') as HTMLInputElement;

    // Mock the files getter
    const filesGetter = jest.spyOn(input, 'files', 'get');
    const mockFile = new File(['mock-file'], 'mock-file');

    filesGetter.mockReturnValue([mockFile] as any);

    // Fire a keyup event to simulate user interaction
    fireEvent.keyUp(input, { code: 'Enter', key: 'Enter' });

    // Ensure that the "UPLOAD" button is enabled after input interaction
    const uploadButton = getByText('UPLOAD').closest('button');

    expect(uploadButton).not.toBeDisabled();

    // Fire the click event on the enabled button
    fireEvent.click(uploadButton);

    // Ensure onSubmit is called
    expect(mockOnSubmit).toHaveBeenCalledTimes(1);
    expect(mockOnClose).toHaveBeenCalledTimes(1);
    expect(mockOnCancel).not.toHaveBeenCalled();
  });

  it('should render correctly when type is password', () => {
    const { baseElement, getByText } = render(
      <InputLightbox
        caption="ABCDE requires a password"
        confirmText="CONNECT"
        defaultValue=""
        inputHeader="Password"
        maxLength={100}
        onClose={mockOnClose}
        onSubmit={mockOnSubmit}
        type="password"
      />,
    );

    expect(baseElement).toMatchSnapshot();
    fireEvent.change(baseElement.querySelector('input'), { target: { value: 'pAssw0rd' } });
    expect(mockOnSubmit).not.toHaveBeenCalled();
    fireEvent.click(getByText('CONNECT'));
    expect(mockOnSubmit).toHaveBeenCalledTimes(1);
    expect(mockOnSubmit).toHaveBeenLastCalledWith('pAssw0rd');
    expect(mockOnClose).toHaveBeenCalledTimes(1);
    expect(mockOnCancel).not.toHaveBeenCalled();
  });

  describe('accept', () => {
    const renderFileInput = (props: { accept?: string; fileError?: string }) =>
      render(
        <InputLightbox
          caption="Mainboard firmware upload (*.bin)"
          confirmText="UPLOAD"
          defaultValue=""
          inputHeader="warning"
          maxLength={100}
          onClose={mockOnClose}
          onSubmit={mockOnSubmit}
          type="file"
          {...props}
        />,
      );

    const chooseFile = (input: HTMLInputElement, name: string) => {
      jest.spyOn(input, 'files', 'get').mockReturnValue([new File(['x'], name)] as any);
      fireEvent.change(input);
    };

    it('rejects a file with another extension and keeps Upload disabled', () => {
      const { baseElement, getByText } = renderFileInput({ accept: '.bin', fileError: 'Choose a .bin firmware file.' });
      const input = baseElement.querySelector('input') as HTMLInputElement;

      expect(input).toHaveAttribute('accept', '.bin');

      chooseFile(input, 'a.txt');

      const error = getByText('Choose a .bin firmware file.');
      const uploadButton = getByText('UPLOAD').closest('button');

      expect(uploadButton).toBeDisabled();
      expect(input.getAttribute('aria-describedby')).toContain(error.id);
      expect(input.getAttribute('aria-describedby')).toContain(getByText('warning').id);

      fireEvent.click(uploadButton);
      expect(mockOnSubmit).not.toHaveBeenCalled();
    });

    it('accepts the extension in any case', () => {
      const { baseElement, getByText, queryByText } = renderFileInput({
        accept: '.bin',
        fileError: 'Choose a .bin firmware file.',
      });
      const input = baseElement.querySelector('input') as HTMLInputElement;

      chooseFile(input, 'A.BIN');

      expect(queryByText('Choose a .bin firmware file.')).not.toBeInTheDocument();

      const uploadButton = getByText('UPLOAD').closest('button');

      expect(uploadButton).not.toBeDisabled();
      fireEvent.click(uploadButton);
      expect(mockOnSubmit).toHaveBeenCalledTimes(1);
      expect(mockOnClose).toHaveBeenCalledTimes(1);
    });

    it('without accept any file is taken, as before', () => {
      const { baseElement, getByText } = renderFileInput({});
      const input = baseElement.querySelector('input') as HTMLInputElement;

      expect(input).not.toHaveAttribute('accept');
      expect(input).not.toHaveAttribute('aria-describedby');

      chooseFile(input, 'a.txt');
      expect(getByText('UPLOAD').closest('button')).not.toBeDisabled();
    });
  });
});
