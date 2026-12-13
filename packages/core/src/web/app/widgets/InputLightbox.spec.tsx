import * as React from 'react';

import { fireEvent, render } from '@testing-library/react';

import { queryRequired } from '@mocks/queryRequired';

import InputLightbox from './InputLightbox';

const mockOnSubmit = jest.fn();
const mockOnClose = jest.fn();
const mockOnCancel = jest.fn();

describe('test InputLightbox', () => {
  beforeEach(() => {
    jest.resetAllMocks();
  });

  it('should trigger onSubmit when file is selected and input events are triggered', () => {
    const { baseElement, getByRole } = render(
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
    const input = queryRequired<HTMLInputElement>(baseElement, 'input[type="file"]');

    const mockFile = new File(['mock-file'], 'mock-file');

    fireEvent.keyUp(input, { code: 'Enter', key: 'Enter', target: { files: [mockFile] } });

    // Ensure that the "UPLOAD" button is enabled after input interaction
    const uploadButton = getByRole('button', { name: 'UPLOAD' });

    expect(uploadButton).not.toBeDisabled();

    // Fire the click event on the enabled button
    fireEvent.click(uploadButton);

    // Ensure onSubmit is called
    expect(mockOnSubmit).toHaveBeenCalledTimes(1);
    expect(mockOnClose).toHaveBeenCalledTimes(1);
    expect(mockOnCancel).not.toHaveBeenCalled();
  });

  it('should render correctly when type is password', () => {
    const { baseElement, getByRole } = render(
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
    fireEvent.change(queryRequired<HTMLInputElement>(baseElement, 'input[type="password"]'), {
      target: { value: 'pAssw0rd' },
    });
    expect(mockOnSubmit).not.toHaveBeenCalled();
    fireEvent.click(getByRole('button', { name: 'CONNECT' }));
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
      fireEvent.change(input, { target: { files: [new File(['x'], name)] } });
    };

    it('rejects a file with another extension and keeps Upload disabled', () => {
      const { baseElement, getByRole, getByText } = renderFileInput({
        accept: '.bin',
        fileError: 'Choose a .bin firmware file.',
      });
      const input = queryRequired<HTMLInputElement>(baseElement, 'input[type="file"]');

      expect(input).toHaveAttribute('accept', '.bin');

      chooseFile(input, 'a.txt');

      const error = getByText('Choose a .bin firmware file.');
      const uploadButton = getByRole('button', { name: 'UPLOAD' });

      expect(uploadButton).toBeDisabled();
      expect(input.getAttribute('aria-describedby')).toContain(error.id);
      expect(input.getAttribute('aria-describedby')).toContain(getByText('warning').id);

      fireEvent.click(uploadButton);
      expect(mockOnSubmit).not.toHaveBeenCalled();
    });

    it('accepts the extension in any case', () => {
      const { baseElement, getByRole, queryByText } = renderFileInput({
        accept: '.bin',
        fileError: 'Choose a .bin firmware file.',
      });
      const input = queryRequired<HTMLInputElement>(baseElement, 'input[type="file"]');

      chooseFile(input, 'A.BIN');

      expect(queryByText('Choose a .bin firmware file.')).not.toBeInTheDocument();

      const uploadButton = getByRole('button', { name: 'UPLOAD' });

      expect(uploadButton).not.toBeDisabled();
      fireEvent.click(uploadButton);
      expect(mockOnSubmit).toHaveBeenCalledTimes(1);
      expect(mockOnClose).toHaveBeenCalledTimes(1);
    });

    it('without accept any file is taken, as before', () => {
      const { baseElement, getByRole } = renderFileInput({});
      const input = queryRequired<HTMLInputElement>(baseElement, 'input[type="file"]');

      expect(input).not.toHaveAttribute('accept');
      expect(input).not.toHaveAttribute('aria-describedby');

      chooseFile(input, 'a.txt');
      expect(getByRole('button', { name: 'UPLOAD' })).not.toBeDisabled();
    });
  });
});
