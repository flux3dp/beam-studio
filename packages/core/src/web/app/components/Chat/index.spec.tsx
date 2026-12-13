import React from 'react';

import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';

import type { DifyStreamEvent } from './api/parseSse';
import { useBeamyStore } from './useBeamyStore';

import Chat from './index';

const mockUseWorkarea = jest.fn();

jest.mock('@core/helpers/hooks/useWorkarea', () => () => mockUseWorkarea());

const mockIsAtPage = jest.fn();

jest.mock('@core/helpers/hashHelper', () => ({
  isAtPage: (...args: unknown[]) => mockIsAtPage(...args),
}));

const mockOpen = jest.fn();

jest.mock('@core/implementations/browser', () => ({ open: (...args: unknown[]) => mockOpen(...args) }));

const mockStreamChat = jest.fn();
const mockFetchBotSettings = jest.fn();
const mockFetchHistory = jest.fn();
const mockGetStoredConversation = jest.fn();

jest.mock('./api/difyClient', () => ({
  BeamyRequestError: class extends Error {},
  fetchBotSettings: (...args: unknown[]) => mockFetchBotSettings(...args),
  fetchFollowUps: jest.fn().mockResolvedValue([]),
  fetchHistory: (...args: unknown[]) => mockFetchHistory(...args),
  getStoredConversation: (...args: unknown[]) => mockGetStoredConversation(...args),
  sendFeedback: jest.fn().mockResolvedValue(undefined),
  setStoredConversation: jest.fn(),
  stopAnswer: jest.fn().mockResolvedValue(undefined),
  streamChat: (...args: unknown[]) => mockStreamChat(...args),
}));

const answerWith =
  (answer: string) =>
  async ({ onEvent }: { onEvent: (event: DifyStreamEvent) => void }) => {
    onEvent({ answer, conversation_id: 'c', event: 'message', message_id: 'm', task_id: 't' });
  };

describe('Chat', () => {
  let onLineSpy: jest.SpyInstance;

  beforeEach(() => {
    jest.clearAllMocks();
    useBeamyStore.setState({ sessions: {} });
    mockUseWorkarea.mockReturnValue('fbm1');
    mockIsAtPage.mockReturnValue(false);
    mockGetStoredConversation.mockReturnValue(undefined);
    // Never settles: the bot settings only matter to follow-up questions, tested in the store spec
    mockFetchBotSettings.mockReturnValue(new Promise(() => {}));
    onLineSpy = jest.spyOn(window.navigator, 'onLine', 'get').mockReturnValue(true);
  });

  afterEach(() => {
    onLineSpy.mockRestore();
  });

  it('greets in the app language with starter questions, and has no iframe', () => {
    const { container } = render(<Chat />);

    expect(container.querySelector('iframe')).toBeNull();
    expect(screen.getByRole('heading', { name: 'Hi, I’m Beamy' })).toBeInTheDocument();
    expect(screen.getByRole('list', { name: 'Suggested questions' }).children).toHaveLength(3);
    expect(screen.getByRole('log', { name: 'Conversation with Beamy' })).toBeInTheDocument();
    expect(screen.getByText('Beamy can make mistakes. Double-check important information.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'New chat' })).toBeDisabled();
  });

  it('asks a starter question and shows the answer with its actions', async () => {
    mockStreamChat.mockImplementation(answerWith('Use the **focus tool**.'));
    render(<Chat />);

    fireEvent.click(screen.getByRole('button', { name: 'How do I focus the laser?' }));

    expect(await screen.findByText('focus tool')).toHaveProperty('tagName', 'STRONG');
    expect(mockStreamChat).toHaveBeenCalledWith(
      expect.objectContaining({ inputs: { language: 'en', machine: 'beamo' }, query: 'How do I focus the laser?' }),
    );
    expect(screen.queryByRole('list', { name: 'Suggested questions' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Copy answer' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Helpful' })).toHaveAttribute('aria-pressed', 'false');

    fireEvent.click(screen.getByRole('button', { name: 'New chat' }));
    expect(screen.getByRole('heading', { name: 'Hi, I’m Beamy' })).toBeInTheDocument();
  });

  it('shows a failed answer with Retry and the Help Center', async () => {
    mockStreamChat.mockImplementation(async () => {});
    render(<Chat />);

    fireEvent.click(screen.getByRole('button', { name: 'How do I focus the laser?' }));

    expect(await screen.findByText('Beamy can’t answer right now. Please try again later.')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Visit Help Center/ }));
    expect(mockOpen).toHaveBeenCalled();

    mockStreamChat.mockImplementation(answerWith('Now it works'));
    fireEvent.click(screen.getByRole('button', { name: 'Retry' }));
    expect(await screen.findByText('Now it works')).toBeInTheDocument();
  });

  it('restores the last conversation of the bot', async () => {
    mockGetStoredConversation.mockImplementation((machine: string) => (machine === 'beamo' ? 'conv' : undefined));
    mockFetchHistory.mockResolvedValue([{ answer: 'Earlier answer', id: 'm1', query: 'Earlier question' }]);

    render(<Chat />);

    expect(screen.getByText('Connecting to Beamy…')).toBeInTheDocument();
    expect(screen.getByRole('textbox')).toBeDisabled();
    expect(await screen.findByText('Earlier answer')).toBeInTheDocument();
    expect(screen.getByText('Earlier question')).toBeInTheDocument();
    expect(mockFetchHistory).toHaveBeenCalledWith('conv');
  });

  it('tells the user when they are offline and blocks sending', () => {
    onLineSpy.mockReturnValue(false);
    render(<Chat />);

    expect(screen.getByRole('status')).toHaveTextContent('You’re offline. Reconnect to use Beamy.');
    expect(screen.getByRole('textbox')).toBeDisabled();

    const starter = screen.getByRole('button', { name: /How do I focus/ });

    expect(starter).toBeDisabled();
    fireEvent.click(starter);
    expect(mockStreamChat).not.toHaveBeenCalled();

    onLineSpy.mockReturnValue(true);
    act(() => {
      window.dispatchEvent(new Event('online'));
    });
    expect(screen.getByRole('status')).toBeEmptyDOMElement();
    expect(screen.getByRole('textbox')).toBeEnabled();
  });

  it('restores saved history on reconnect and offers a new chat while offline', async () => {
    onLineSpy.mockReturnValue(false);
    mockGetStoredConversation.mockReturnValue('saved');
    mockFetchHistory.mockResolvedValueOnce([{ answer: 'A', id: 'm', query: 'Earlier question' }]);
    render(<Chat />);

    expect(screen.getByRole('button', { name: 'New chat' })).toBeEnabled();
    expect(screen.getByRole('button', { name: 'Retry' })).toBeDisabled();
    expect(screen.queryByRole('list', { name: 'Suggested questions' })).toBeNull();
    expect(mockFetchHistory).not.toHaveBeenCalled();

    onLineSpy.mockReturnValue(true);
    act(() => {
      window.dispatchEvent(new Event('online'));
    });
    expect(await screen.findByText('Earlier question')).toBeInTheDocument();
    expect(mockFetchHistory).toHaveBeenCalledWith('saved');
    expect(screen.getByRole('textbox')).toBeEnabled();
  });

  it('lets the user retry failed history before sending', async () => {
    const warn = jest.spyOn(console, 'warn').mockImplementation(() => {});

    try {
      mockGetStoredConversation.mockReturnValue('saved');
      mockFetchHistory
        .mockRejectedValueOnce(new Error('offline'))
        .mockResolvedValueOnce([{ answer: 'A', id: 'm', query: 'Earlier question' }]);
      render(<Chat />);

      const retry = await screen.findByRole('button', { name: 'Retry' });

      expect(screen.getByRole('textbox')).toBeDisabled();
      fireEvent.click(retry);
      expect(await screen.findByText('Earlier question')).toBeInTheDocument();
      expect(mockFetchHistory).toHaveBeenCalledTimes(2);
    } finally {
      warn.mockRestore();
    }
  });

  it('keeps keys and copy inside the chat away from the editor', () => {
    const onWindowKeyDown = jest.fn();
    const onDocumentCopy = jest.fn();

    window.addEventListener('keydown', onWindowKeyDown);
    document.addEventListener('copy', onDocumentCopy);
    render(<Chat />);

    const button = screen.getByRole('button', { name: 'How do I focus the laser?' });

    fireEvent.keyDown(button, { key: 'v' });
    fireEvent.copy(button);
    fireEvent.keyDown(document.body, { key: 'v' });

    expect(onWindowKeyDown).toHaveBeenCalledTimes(1);
    expect(onDocumentCopy).not.toHaveBeenCalled();

    window.removeEventListener('keydown', onWindowKeyDown);
    document.removeEventListener('copy', onDocumentCopy);
  });

  describe('machine family', () => {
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

    it('names the machine family, describes the log with it, and talks to its bot', async () => {
      workarea = 'fbb2';
      mockStreamChat.mockImplementation(answerWith('ok'));
      render(<Chat />);

      const row = screen.getByText('Help for Beambox II');

      expect(screen.getByRole('log')).toHaveAttribute('aria-describedby', row.id);

      fireEvent.click(screen.getByRole('button', { name: 'How do I focus the laser?' }));
      await screen.findByText('ok');
      expect(mockStreamChat).toHaveBeenCalledWith(
        expect.objectContaining({ inputs: expect.objectContaining({ machine: 'Beambox II' }) }),
      );
    });

    it('keeps the conversation between work areas of one bot and switches it for another', async () => {
      workarea = 'fbb1b';
      mockStreamChat.mockImplementation(answerWith('Beambox answer'));
      render(<Chat />);

      fireEvent.click(screen.getByRole('button', { name: 'How do I focus the laser?' }));
      await screen.findByText('Beambox answer');

      setWorkarea('fbb1p');
      expect(screen.getByText('Help for Beambox / Beambox Pro')).toBeInTheDocument();
      expect(screen.getByText('Beambox answer')).toBeInTheDocument();

      setWorkarea('fhexa1');
      expect(screen.getByText('Help for HEXA')).toBeInTheDocument();
      expect(screen.queryByText('Beambox answer')).toBeNull();
      await waitFor(() => expect(mockFetchBotSettings).toHaveBeenCalledTimes(2));

      setWorkarea('fbb1b');
      expect(screen.getByText('Beambox answer')).toBeInTheDocument();
    });

    it('offers general help for a model without a dedicated bot', async () => {
      workarea = 'fuv1';
      mockStreamChat.mockImplementation(answerWith('ok'));
      render(<Chat />);

      expect(screen.getByText('General FLUX product help')).toBeInTheDocument();

      fireEvent.click(screen.getByRole('button', { name: 'How do I focus the laser?' }));
      await screen.findByText('ok');
      expect(mockStreamChat).toHaveBeenCalledWith(
        expect.objectContaining({ inputs: expect.objectContaining({ machine: 'General' }) }),
      );
    });
  });
});
