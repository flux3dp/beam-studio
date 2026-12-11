import React from 'react';

import { fireEvent, render, screen } from '@testing-library/react';

import Composer from './Composer';

const setup = (props: Partial<React.ComponentProps<typeof Composer>> = {}) => {
  const onSend = jest.fn();
  const onStop = jest.fn();

  render(<Composer busy={false} disabled={false} onSend={onSend} onStop={onStop} {...props} />);

  return { input: screen.getByRole('textbox', { name: 'Ask Beamy a question…' }), onSend, onStop };
};

describe('Composer', () => {
  it('sends with Enter and clears the field', () => {
    const { input, onSend } = setup();

    fireEvent.change(input, { target: { value: 'How do I focus?' } });
    fireEvent.keyDown(input, { key: 'Enter' });

    expect(onSend).toHaveBeenCalledWith('How do I focus?');
    expect(input).toHaveValue('');
  });

  it('keeps Shift+Enter for a new line', () => {
    const { input, onSend } = setup();

    fireEvent.change(input, { target: { value: 'Line' } });
    fireEvent.keyDown(input, { key: 'Enter', shiftKey: true });

    expect(onSend).not.toHaveBeenCalled();
  });

  it('does not send while an input method is composing', () => {
    const { input, onSend } = setup();

    fireEvent.change(input, { target: { value: 'ㄉㄨㄟˋ' } });
    fireEvent.keyDown(input, { isComposing: true, key: 'Enter' });
    fireEvent.keyDown(input, { key: 'Enter', keyCode: 229 });

    expect(onSend).not.toHaveBeenCalled();
    expect(input).toHaveValue('ㄉㄨㄟˋ');
  });

  it('sends with the button, never an empty question', () => {
    const { input, onSend } = setup();
    const send = screen.getByRole('button', { name: 'Send' });

    expect(send).toBeDisabled();
    fireEvent.change(input, { target: { value: '   ' } });
    expect(send).toBeDisabled();

    fireEvent.change(input, { target: { value: 'Hi' } });
    fireEvent.click(send);
    expect(onSend).toHaveBeenCalledWith('Hi');
  });

  it('offers Stop while Beamy answers', () => {
    const { input, onSend, onStop } = setup({ busy: true });

    fireEvent.change(input, { target: { value: 'Next' } });
    fireEvent.keyDown(input, { key: 'Enter' });
    fireEvent.click(screen.getByRole('button', { name: 'Stop answering' }));

    expect(onSend).not.toHaveBeenCalled();
    expect(onStop).toHaveBeenCalled();
    expect(input).toHaveValue('Next');
  });

  it('disables the field', () => {
    const { input } = setup({ disabled: true });

    expect(input).toBeDisabled();
  });
});
