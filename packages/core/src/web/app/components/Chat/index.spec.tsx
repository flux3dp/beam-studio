import React from 'react';

import { render } from '@testing-library/react';

import Chat from './index';

const mockUseWorkarea = jest.fn();

jest.mock('@core/helpers/hooks/useWorkarea', () => () => mockUseWorkarea());

const mockIsAtPage = jest.fn();

jest.mock('@core/helpers/hashHelper', () => ({
  isAtPage: (...args: any[]) => mockIsAtPage(...args),
}));

describe('test Chat', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockUseWorkarea.mockReturnValue('fbm1');
    mockIsAtPage.mockReturnValue(false);
  });

  it('should render the translated disclaimer and the chatbot for the workarea', () => {
    const { container, getByText } = render(<Chat />);

    expect(getByText('Beamy can make mistakes. Double-check important information.')).toBeInTheDocument();
    expect(container.querySelector('#beamy-chat')).toHaveAttribute('src', 'https://udify.app/chatbot/bPvkL6zLs0RnJUm9');
  });
});
