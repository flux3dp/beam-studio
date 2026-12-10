import { act, fireEvent, render, screen } from '@testing-library/react';

import { useCanvasStore } from '@core/app/stores/canvas/canvasStore';

import { useAiGenerateStore } from '../useAiGenerateStore';

import { dismissGenerationReady, notifyGenerationReady } from './notifyGenerationReady';

const mockOpenMessage = jest.fn();
const mockCloseMessage = jest.fn();
const mockHasAnyModal = jest.fn();
const mockIsAtPage = jest.fn();

jest.mock('@core/app/actions/message-caller', () => ({
  __esModule: true,
  default: {
    closeMessage: (...args: any[]) => mockCloseMessage(...args),
    openMessage: (...args: any[]) => mockOpenMessage(...args),
  },
  MessageLevel: { SUCCESS: 1 },
}));
jest.mock('@core/app/actions/dialog-caller', () => ({ hasAnyModal: () => mockHasAnyModal() }));
jest.mock('@core/helpers/hashHelper', () => ({ isAtPage: (...args: any[]) => mockIsAtPage(...args) }));
jest.mock('@core/helpers/api/ai-image', () => ({ getAiImageHistory: jest.fn() }));

let uuidCount = 0;
const nextUuid = () => `uuid-${++uuidCount}`;

const setHidden = (hidden: boolean) => {
  Object.defineProperty(document, 'hidden', { configurable: true, get: () => hidden });
};

describe('notifyGenerationReady', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    jest.useFakeTimers();
    dismissGenerationReady();
    setHidden(false);
    mockHasAnyModal.mockReturnValue(false);
    mockIsAtPage.mockReturnValue(true);
    useCanvasStore.setState({ drawerMode: 'none' });
    useAiGenerateStore.setState({ focusResultsOnOpen: false, showHistory: true, user: { email: 'a@b.c' } as any });
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  const finish = () => {
    const uuid = nextUuid();

    useAiGenerateStore.setState({ generationUuid: uuid });

    return uuid;
  };

  test('with AI Create closed and the tab visible, shows the message once per generation', () => {
    const uuid = finish();

    notifyGenerationReady(uuid);
    notifyGenerationReady(uuid);

    expect(mockOpenMessage).toHaveBeenCalledTimes(1);
    expect(mockOpenMessage).toHaveBeenCalledWith(
      expect.objectContaining({ duration: 10, key: `ai-ready-${uuid}`, level: 1 }),
    );
  });

  test('says the generation is complete and offers View results, which reopens the results', () => {
    const uuid = finish();

    notifyGenerationReady(uuid);
    render(mockOpenMessage.mock.calls[0][0].content);

    expect(screen.getByRole('status')).toHaveTextContent('AI generation complete.');
    fireEvent.click(screen.getByRole('button', { name: 'View results' }));

    expect(mockCloseMessage).toHaveBeenCalledWith(`ai-ready-${uuid}`);
    expect(useCanvasStore.getState().drawerMode).toBe('ai-generate');
    expect(useAiGenerateStore.getState().showHistory).toBe(false);
    expect(useAiGenerateStore.getState().focusResultsOnOpen).toBe(true);
  });

  test('keeps the message open while View results has keyboard focus', () => {
    notifyGenerationReady(finish());
    render(mockOpenMessage.mock.calls[0][0].content);

    fireEvent.focus(screen.getByRole('button', { name: 'View results' }));
    expect(mockOpenMessage).toHaveBeenLastCalledWith(expect.objectContaining({ duration: 0 }));
    fireEvent.blur(screen.getByRole('button', { name: 'View results' }));
    expect(mockOpenMessage).toHaveBeenLastCalledWith(expect.objectContaining({ duration: 10 }));
  });

  test('is deferred while the tab is hidden and shown once it becomes visible', () => {
    setHidden(true);

    const uuid = finish();

    notifyGenerationReady(uuid);
    expect(mockOpenMessage).not.toHaveBeenCalled();

    setHidden(false);
    act(() => {
      document.dispatchEvent(new Event('visibilitychange'));
    });
    expect(mockOpenMessage).toHaveBeenCalledTimes(1);

    act(() => {
      jest.advanceTimersByTime(5000);
    });
    expect(mockOpenMessage).toHaveBeenCalledTimes(1);
  });

  test('waits while a dialog is open', () => {
    mockHasAnyModal.mockReturnValue(true);
    notifyGenerationReady(finish());
    expect(mockOpenMessage).not.toHaveBeenCalled();

    mockHasAnyModal.mockReturnValue(false);
    act(() => {
      jest.advanceTimersByTime(1000);
    });
    expect(mockOpenMessage).toHaveBeenCalledTimes(1);
  });

  test.each([
    ['a newer generation finished', () => useAiGenerateStore.setState({ generationUuid: 'newer' })],
    ['the user opened AI Create', () => useCanvasStore.setState({ drawerMode: 'ai-generate' })],
    ['the account changed', () => useAiGenerateStore.setState({ user: { email: 'x@y.z' } as any })],
    ['the editor was left', () => mockIsAtPage.mockReturnValue(false)],
  ])('a deferred message is discarded when %s', (_, change) => {
    setHidden(true);
    notifyGenerationReady(finish());
    change();
    setHidden(false);
    act(() => {
      document.dispatchEvent(new Event('visibilitychange'));
      jest.advanceTimersByTime(3000);
    });
    expect(mockOpenMessage).not.toHaveBeenCalled();
  });

  test('opening AI Create closes a visible message', () => {
    const uuid = finish();

    notifyGenerationReady(uuid);
    dismissGenerationReady();
    expect(mockCloseMessage).toHaveBeenCalledWith(`ai-ready-${uuid}`);
  });
});
