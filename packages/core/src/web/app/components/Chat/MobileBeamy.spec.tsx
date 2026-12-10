import React from 'react';

import { fireEvent, render, screen } from '@testing-library/react';

jest.mock('.', () => () => <div>MockChat</div>);

const mockSetDrawerMode = jest.fn();

jest.mock('@core/app/stores/canvas/canvasStore', () => ({
  useCanvasStore: { getState: () => ({ setDrawerMode: mockSetDrawerMode }) },
}));

import MobileBeamy from './MobileBeamy';

describe('MobileBeamy', () => {
  test('is a dialog named Ask Beamy holding the chat, closed by its Close button', () => {
    render(<MobileBeamy />);

    expect(screen.getByRole('dialog', { name: 'Ask Beamy' })).toBeInTheDocument();
    expect(screen.getByText('MockChat')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Close' }));
    expect(mockSetDrawerMode).toHaveBeenCalledWith('none');
  });
});
