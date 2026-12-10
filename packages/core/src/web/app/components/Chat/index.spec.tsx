import React from 'react';

import { act, fireEvent, render } from '@testing-library/react';

import Chat from './index';

const mockUseWorkarea = jest.fn();

jest.mock('@core/helpers/hooks/useWorkarea', () => () => mockUseWorkarea());

const mockIsAtPage = jest.fn();

jest.mock('@core/helpers/hashHelper', () => ({
  isAtPage: (...args: any[]) => mockIsAtPage(...args),
}));

const mockOpen = jest.fn();

jest.mock('@core/implementations/browser', () => ({ open: (...args: any[]) => mockOpen(...args) }));

const getFrame = (container: HTMLElement) => container.querySelector('#beamy-chat') as HTMLIFrameElement;

describe('test Chat', () => {
  let onLineSpy: jest.SpyInstance;

  beforeEach(() => {
    jest.clearAllMocks();
    mockUseWorkarea.mockReturnValue('fbm1');
    mockIsAtPage.mockReturnValue(false);
    onLineSpy = jest.spyOn(window.navigator, 'onLine', 'get').mockReturnValue(true);
  });

  afterEach(() => {
    onLineSpy.mockRestore();
  });

  it('should render the translated disclaimer and the chatbot for the workarea', () => {
    const { container, getByText } = render(<Chat />);

    expect(getByText('Beamy can make mistakes. Double-check important information.')).toBeInTheDocument();
    expect(getFrame(container)).toHaveAttribute('src', 'https://udify.app/chatbot/bPvkL6zLs0RnJUm9');
    expect(getFrame(container)).toHaveAttribute('title', 'Beamy AI assistant');
  });

  it('should render the disclaimer in its own row after the chat viewport', () => {
    const { container, getByText } = render(<Chat />);
    const viewport = container.querySelector('.chat-viewport');
    const disclaimerRow = getByText('Beamy can make mistakes. Double-check important information.').parentElement;

    expect(viewport).toContainElement(getFrame(container));
    expect(viewport).not.toContainElement(disclaimerRow);
    expect(disclaimerRow).toHaveClass('floating-area');
    expect(viewport.nextElementSibling).toBe(disclaimerRow);
  });

  describe('model row', () => {
    // A tiny external store so the workarea can change while the chat stays mounted
    let workarea = 'fbm1';
    const listeners = new Set<() => void>();
    const setWorkarea = (value: string) => {
      workarea = value;
      act(() => listeners.forEach((listener) => listener()));
    };

    beforeEach(() => {
      listeners.clear();
      mockUseWorkarea.mockImplementation(() =>
        React.useSyncExternalStore(
          (listener) => {
            listeners.add(listener);

            return () => listeners.delete(listener);
          },
          () => workarea,
        ),
      );
    });

    it('should name the machine family above the chat and describe the frame with it', () => {
      workarea = 'fbb2';

      const { container, getByText } = render(<Chat />);
      const row = getByText('Help for Beambox II');

      expect(row.nextElementSibling).toBe(container.querySelector('.chat-viewport'));
      expect(getFrame(container)).toHaveAttribute('aria-describedby', row.id);
      expect(getFrame(container)).toHaveAttribute('src', 'https://udify.app/chatbot/MmX2ialzth55uAjH');
    });

    it('should keep the frame when switching between workareas of the same bot', () => {
      workarea = 'fbb1b';

      const { container, getByText } = render(<Chat />);
      const frame = getFrame(container);

      expect(getByText('Help for Beambox / Beambox Pro')).toBeInTheDocument();

      setWorkarea('fbb1p');
      expect(getByText('Help for Beambox / Beambox Pro')).toBeInTheDocument();
      expect(getFrame(container)).toBe(frame);
      expect(frame).toHaveAttribute('src', 'https://udify.app/chatbot/N05117vn4lNB5WJk');

      setWorkarea('fhexa1');
      expect(getByText('Help for HEXA')).toBeInTheDocument();
      expect(getFrame(container)).not.toBe(frame);
      expect(getFrame(container)).toHaveAttribute('src', 'https://udify.app/chatbot/18ssC0u14uPrRxHJ');
    });

    it('should show general help for a model without a dedicated bot', () => {
      workarea = 'fuv1';

      const { container, getByText } = render(<Chat />);

      expect(getByText('General FLUX product help')).toBeInTheDocument();
      expect(getFrame(container)).toHaveAttribute('src', 'https://udify.app/chatbot/bNnVJgi3N9b7X4KV');
    });
  });

  describe('loading states', () => {
    beforeEach(() => jest.useFakeTimers());
    afterEach(() => jest.useRealTimers());

    it('should show the connecting state until the frame loads', () => {
      const { container, getByRole, queryByTestId } = render(<Chat />);

      expect(getByRole('status')).toHaveTextContent('Connecting to Beamy…');
      expect(queryByTestId('beamy-spinner')).toBeInTheDocument();
      expect(getFrame(container)).toHaveAttribute('tabindex', '-1');

      fireEvent.load(getFrame(container));

      expect(getByRole('status')).toHaveTextContent('');
      expect(queryByTestId('beamy-spinner')).not.toBeInTheDocument();
      expect(getFrame(container)).not.toHaveAttribute('tabindex');

      act(() => jest.advanceTimersByTime(10000));
      expect(getByRole('status')).toHaveTextContent('');
    });

    it('should offer Retry and Help Center after 10 seconds', () => {
      const { container, getByRole, queryByRole } = render(<Chat />);

      act(() => jest.advanceTimersByTime(9999));
      expect(queryByRole('button', { name: 'Retry' })).not.toBeInTheDocument();

      act(() => jest.advanceTimersByTime(1));
      expect(getByRole('status')).toHaveTextContent('This is taking longer than usual…');

      fireEvent.click(getByRole('button', { name: /Visit Help Center/ }));
      expect(mockOpen).toHaveBeenCalledWith('https://helpcenter.flux3dp.com/');

      // A late load of the current attempt still opens the chat
      fireEvent.load(getFrame(container));
      expect(getByRole('status')).toHaveTextContent('');
      expect(queryByRole('button', { name: 'Retry' })).not.toBeInTheDocument();
    });

    it('should start a fresh attempt on Retry and ignore the old attempt', () => {
      const { container, getByRole, queryByRole } = render(<Chat />);
      const firstFrame = getFrame(container);

      act(() => jest.advanceTimersByTime(10000));

      const retryButton = getByRole('button', { name: 'Retry' });

      retryButton.focus();
      fireEvent.click(retryButton);

      const secondFrame = getFrame(container);

      expect(secondFrame).not.toBe(firstFrame);
      expect(secondFrame).toHaveAttribute('src', 'https://udify.app/chatbot/bPvkL6zLs0RnJUm9');
      expect(getByRole('status')).toHaveTextContent('Connecting to Beamy…');
      expect(getByRole('status')).toHaveFocus();
      expect(queryByRole('button', { name: 'Retry' })).not.toBeInTheDocument();

      fireEvent.load(firstFrame);
      expect(getByRole('status')).toHaveTextContent('Connecting to Beamy…');

      act(() => jest.advanceTimersByTime(10000));
      expect(getByRole('button', { name: 'Retry' })).toBeInTheDocument();

      fireEvent.load(secondFrame);
      expect(getByRole('status')).toHaveTextContent('');
      expect(secondFrame).toHaveFocus();
    });

    it('should show the offline state at mount and load when back online', () => {
      onLineSpy.mockReturnValue(false);

      const { container, getByRole, queryByTestId } = render(<Chat />);
      const firstFrame = getFrame(container);

      expect(getByRole('status')).toHaveTextContent('You’re offline. Reconnect to use Beamy.');
      expect(queryByTestId('beamy-spinner')).not.toBeInTheDocument();

      // The browser error page loaded while offline does not count
      fireEvent.load(firstFrame);
      act(() => jest.advanceTimersByTime(10000));
      expect(getByRole('status')).toHaveTextContent('You’re offline. Reconnect to use Beamy.');

      onLineSpy.mockReturnValue(true);
      act(() => {
        window.dispatchEvent(new Event('online'));
      });

      expect(getFrame(container)).not.toBe(firstFrame);
      expect(getByRole('status')).toHaveTextContent('Connecting to Beamy…');
      expect(queryByTestId('beamy-spinner')).toBeInTheDocument();
    });

    it('should keep a loaded chat when going offline and back online', () => {
      const { container, getByRole } = render(<Chat />);
      const frame = getFrame(container);

      fireEvent.load(frame);

      onLineSpy.mockReturnValue(false);
      act(() => {
        window.dispatchEvent(new Event('offline'));
      });

      expect(getByRole('status')).toHaveTextContent('You’re offline. Reconnect to use Beamy.');
      expect(getByRole('status').parentElement).toHaveClass('offline-row');
      expect(getFrame(container)).toBe(frame);

      onLineSpy.mockReturnValue(true);
      act(() => {
        window.dispatchEvent(new Event('online'));
      });

      expect(getByRole('status')).toHaveTextContent('');
      expect(getFrame(container)).toBe(frame);
    });
  });
});
