import React, { useState } from 'react';

import { fireEvent, render } from '@testing-library/react';

import CompareButton from './CompareButton';

const Comparison = () => {
  const [pressed, setPressed] = useState(false);

  return <CompareButton onChange={setPressed} pressed={pressed} />;
};

describe('CompareButton', () => {
  it('stops comparing if the user switches windows before releasing the key', () => {
    const { getByRole } = render(<Comparison />);
    const button = getByRole('button');

    fireEvent.keyDown(button, { key: 'Enter' });
    fireEvent.blur(window);
    expect(button).toHaveAttribute('aria-pressed', 'false');
  });

  it.each([' ', 'Enter'])('compares only while holding %s and restores on blur', (key) => {
    const { getByRole } = render(<Comparison />);
    const button = getByRole('button');

    fireEvent.keyDown(button, { key });
    expect(button).toHaveAttribute('aria-pressed', 'true');
    fireEvent.keyUp(button, { key });
    expect(button).toHaveAttribute('aria-pressed', 'false');
    fireEvent.keyDown(button, { key });
    fireEvent.blur(button);
    expect(button).toHaveAttribute('aria-pressed', 'false');
  });

  it.each([fireEvent.pointerUp, fireEvent.pointerLeave, fireEvent.pointerCancel])(
    'restores the edited image when the pointer interaction ends',
    (finish) => {
      const { getByRole } = render(<Comparison />);
      const button = getByRole('button');

      button.hasPointerCapture = () => true;
      button.releasePointerCapture = jest.fn();

      fireEvent.pointerDown(button, { pointerId: 1 });
      expect(button.releasePointerCapture).toHaveBeenCalledTimes(1);
      expect(button).toHaveAttribute('aria-pressed', 'true');
      finish(button, { pointerId: 1 });
      expect(button).toHaveAttribute('aria-pressed', 'false');
    },
  );
});
