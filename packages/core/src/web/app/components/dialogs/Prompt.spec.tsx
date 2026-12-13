import React from 'react';

import { fireEvent, render, waitFor } from '@testing-library/react';

import { queryRequired } from '@mocks/queryRequired';

import Prompt from './Prompt';

const mockWrite = jest.fn();
const mockRead = jest.fn();

jest.mock('@core/helpers/api/alert-config', () => ({
  read: (...args: any[]) => mockRead(...args),
  write: (...args: any[]) => mockWrite(...args),
}));

const onYes = jest.fn();
const onCancel = jest.fn();
const onClose = jest.fn();

describe('test Prompt', () => {
  beforeEach(() => {
    jest.resetAllMocks();
  });

  test('should render correctly', () => {
    const { baseElement, getByRole, getByText } = render(
      <Prompt caption="New Preset Name" defaultValue="" onCancel={onCancel} onClose={onClose} onYes={onYes} />,
    );

    expect(baseElement).toMatchSnapshot();

    expect(onYes).not.toHaveBeenCalled();
    expect(onClose).not.toHaveBeenCalled();
    fireEvent.change(getByRole('textbox'), { target: { value: 'value' } });
    fireEvent.click(getByText('OK'));
    expect(onYes).toHaveBeenCalledTimes(1);
    expect(onYes).toHaveBeenLastCalledWith('value');
    expect(onClose).toHaveBeenCalledTimes(1);

    expect(onCancel).not.toHaveBeenCalled();
    fireEvent.click(getByText('Cancel'));
    expect(onCancel).toHaveBeenCalledTimes(1);
    expect(onClose).toHaveBeenCalledTimes(2);
  });

  it('should work with confirmValue', () => {
    const { baseElement, getByRole, getByText } = render(
      <Prompt
        caption="New Preset Name"
        confirmValue="value"
        defaultValue=""
        onCancel={onCancel}
        onClose={onClose}
        onYes={onYes}
      />,
    );

    expect(baseElement).toMatchSnapshot();

    expect(onYes).not.toHaveBeenCalled();
    fireEvent.change(getByRole('textbox'), { target: { value: 'not-value' } });
    fireEvent.click(getByText('OK'));
    expect(onYes).toHaveBeenCalledTimes(1);
    expect(onYes).toHaveBeenLastCalledWith('not-value');
    expect(onClose).not.toHaveBeenCalled();

    fireEvent.change(getByRole('textbox'), { target: { value: 'value' } });
    fireEvent.click(getByText('OK'));
    expect(onYes).toHaveBeenCalledTimes(2);
    expect(onYes).toHaveBeenLastCalledWith('value');
    expect(onClose).toHaveBeenCalledTimes(1);

    expect(onCancel).not.toHaveBeenCalled();
    fireEvent.click(getByText('Cancel'));
    expect(onCancel).toHaveBeenCalledTimes(1);
    expect(onClose).toHaveBeenCalledTimes(2);
  });

  it('should work with alertConfigKey', () => {
    const { baseElement, getByRole, getByText } = render(
      <Prompt
        alertConfigKey="skip_svg_version_warning"
        caption="New Preset Name"
        confirmValue="value"
        defaultValue=""
        onCancel={onCancel}
        onClose={onClose}
        onYes={onYes}
      />,
    );

    expect(baseElement).toMatchSnapshot();

    fireEvent.click(getByRole('checkbox'));
    expect(onYes).not.toHaveBeenCalled();
    fireEvent.change(getByRole('textbox'), { target: { value: 'not-value' } });
    fireEvent.click(getByText('OK'));
    expect(onYes).toHaveBeenCalledTimes(1);
    expect(onYes).toHaveBeenLastCalledWith('not-value');
    expect(onClose).not.toHaveBeenCalled();
    expect(mockWrite).not.toHaveBeenCalled();

    fireEvent.change(getByRole('textbox'), { target: { value: 'value' } });
    fireEvent.click(getByText('OK'));
    expect(onYes).toHaveBeenCalledTimes(2);
    expect(onYes).toHaveBeenLastCalledWith('value');
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(mockWrite).toHaveBeenCalledTimes(1);
    expect(mockWrite).toHaveBeenLastCalledWith('skip_svg_version_warning', true);

    expect(onCancel).not.toHaveBeenCalled();
    fireEvent.click(getByText('Cancel'));
    expect(onCancel).toHaveBeenCalledTimes(1);
    expect(onClose).toHaveBeenCalledTimes(2);
  });

  it('should keep the prompt open when onYes returns false', () => {
    onYes.mockReturnValue(false);

    const { getByRole, getByText } = render(
      <Prompt caption="Rename" defaultValue="" onCancel={onCancel} onClose={onClose} onYes={onYes} />,
    );

    fireEvent.change(getByRole('textbox'), { target: { value: 'taken' } });
    fireEvent.click(getByText('OK'));
    expect(onYes).toHaveBeenLastCalledWith('taken');
    expect(onClose).not.toHaveBeenCalled();

    fireEvent.keyDown(getByRole('textbox'), { key: 'Enter' });
    expect(onYes).toHaveBeenCalledTimes(2);
    expect(onClose).not.toHaveBeenCalled();

    onYes.mockReturnValue(undefined);
    fireEvent.click(getByText('OK'));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('should focus the input and select the default value with selectOnOpen', async () => {
    const { baseElement } = render(
      <Prompt caption="Rename" defaultValue="Layer 1" onClose={onClose} onYes={onYes} selectOnOpen />,
    );
    const input = queryRequired<HTMLInputElement>(baseElement, 'input[type="text"]');

    await waitFor(() => expect(document.activeElement).toBe(input));
    expect(input.selectionStart).toBe(0);
    expect(input.selectionEnd).toBe('Layer 1'.length);
  });

  it('should focus the input without selecting by default', async () => {
    const { baseElement } = render(<Prompt caption="Rename" defaultValue="Layer 1" onClose={onClose} onYes={onYes} />);
    const input = queryRequired<HTMLInputElement>(baseElement, 'input[type="text"]');

    await waitFor(() => expect(document.activeElement).toBe(input));
    expect(input.selectionStart).not.toBeNull();
    expect(input.selectionEnd).toBe(input.selectionStart);
  });

  it('should list rows under a heading only when items are given', () => {
    const { getByRole, getByText, queryByRole, rerender } = render(
      <Prompt
        caption="Power Too High"
        listItems={['Cut — 85%', 'Cut — 80%']}
        listTitle="Layers above 70% power"
        message="message"
        onClose={onClose}
        onYes={onYes}
      />,
    );
    const list = getByRole('list', { name: 'Layers above 70% power' });

    expect(getByRole('heading', { name: 'Layers above 70% power' })).toBeInTheDocument();
    expect(Array.from(list.querySelectorAll('li')).map((li) => li.textContent)).toEqual(['Cut — 85%', 'Cut — 80%']);
    expect(list).toHaveAttribute('tabindex', '0');
    // the list comes before the message
    expect(list.compareDocumentPosition(getByText('message'))).toBe(Node.DOCUMENT_POSITION_FOLLOWING);

    rerender(<Prompt caption="Power Too High" listItems={[]} listTitle="title" onClose={onClose} onYes={onYes} />);
    expect(queryByRole('list')).not.toBeInTheDocument();
    expect(queryByRole('heading')).not.toBeInTheDocument();
  });

  it('should keep the input focused and not save "Don\'t show again" on Cancel', async () => {
    const { getByRole, getByText } = render(
      <Prompt
        alertConfigKey="skip-high-power-confirm"
        caption="Power Too High"
        confirmValue="NOTED"
        listItems={['Cut — 85%']}
        listTitle="Layers above 70% power"
        onCancel={onCancel}
        onClose={onClose}
        onYes={onYes}
      />,
    );
    const input = getByRole('textbox');

    await waitFor(() => expect(document.activeElement).toBe(input));
    fireEvent.click(getByRole('checkbox'));
    fireEvent.click(getByText('Cancel'));
    expect(onCancel).toHaveBeenCalledTimes(1);
    expect(mockWrite).not.toHaveBeenCalled();
  });
});
