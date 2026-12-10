import wheelEventHandlerGenerator from './wheelEventHandler';

const mockGetOS = jest.fn();

jest.mock('@core/helpers/getOS', () => ({
  getOS: () => mockGetOS(),
}));

const createEvent = (init: Partial<WheelEvent> & { wheelDelta?: number }) => {
  const event = {
    clientX: 10,
    clientY: 20,
    ctrlKey: false,
    deltaX: 0,
    detail: 0,
    metaKey: false,
    preventDefault: jest.fn(),
    stopPropagation: jest.fn(),
    wheelDelta: 120,
    ...init,
  };

  return event as unknown as WheelEvent & { preventDefault: jest.Mock; stopPropagation: jest.Mock };
};

describe('test wheelEventHandler', () => {
  let ratio = 1;
  const mockZoom = jest.fn();

  beforeEach(() => {
    jest.useFakeTimers();
    jest.clearAllMocks();
    ratio = 1;
    mockZoom.mockImplementation((newRatio: number) => {
      ratio = newRatio;
    });
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  const createHandler = () => wheelEventHandlerGenerator(() => ratio, mockZoom);

  test('Cmd+wheel zooms on MacOS', () => {
    mockGetOS.mockReturnValue('MacOS');

    const handler = createHandler();
    const event = createEvent({ metaKey: true });

    handler(event);
    expect(mockZoom).toHaveBeenCalledTimes(1);
    expect(mockZoom).toHaveBeenCalledWith(expect.any(Number), { x: 10, y: 20 });
    expect(mockZoom.mock.calls[0][0]).toBeGreaterThan(1);
    expect(event.preventDefault).toHaveBeenCalledTimes(1);
    expect(event.stopPropagation).toHaveBeenCalledTimes(1);
  });

  test('plain wheel does not zoom on MacOS', () => {
    mockGetOS.mockReturnValue('MacOS');

    const handler = createHandler();
    const event = createEvent({});

    handler(event);
    jest.runAllTimers();
    expect(mockZoom).not.toHaveBeenCalled();
    expect(event.preventDefault).not.toHaveBeenCalled();
  });

  test('Ctrl+wheel (pinch) zooms on MacOS', () => {
    mockGetOS.mockReturnValue('MacOS');

    const handler = createHandler();
    const event = createEvent({ ctrlKey: true });

    handler(event);
    expect(mockZoom).toHaveBeenCalledTimes(1);
    expect(event.preventDefault).toHaveBeenCalledTimes(1);
  });

  test('Ctrl+Cmd+wheel zooms one step per event on MacOS', () => {
    mockGetOS.mockReturnValue('MacOS');

    const handler = createHandler();
    const ctrlOnly = createHandler();

    handler(createEvent({ ctrlKey: true, metaKey: true }));
    expect(mockZoom).toHaveBeenCalledTimes(1);

    const bothRatio = mockZoom.mock.calls[0][0];

    ratio = 1;
    ctrlOnly(createEvent({ ctrlKey: true }));
    expect(mockZoom).toHaveBeenCalledTimes(2);
    expect(mockZoom.mock.calls[1][0]).toBe(bothRatio);
  });

  test('plain wheel zooms on Windows', () => {
    mockGetOS.mockReturnValue('Windows');

    const handler = createHandler();
    const event = createEvent({});

    handler(event);
    expect(mockZoom).toHaveBeenCalledTimes(1);
    expect(event.preventDefault).toHaveBeenCalledTimes(1);
  });

  test('horizontal wheel without modifier does not zoom on Windows', () => {
    mockGetOS.mockReturnValue('Windows');

    const handler = createHandler();
    const event = createEvent({ deltaX: 5 });

    handler(event);
    jest.runAllTimers();
    expect(mockZoom).not.toHaveBeenCalled();
    expect(event.preventDefault).not.toHaveBeenCalled();
  });

  test('meta key does not change Windows horizontal wheel', () => {
    mockGetOS.mockReturnValue('Windows');

    const handler = createHandler();
    const event = createEvent({ deltaX: 5, metaKey: true });

    handler(event);
    jest.runAllTimers();
    expect(mockZoom).not.toHaveBeenCalled();
  });

  test('throttles quick successive zoom events', () => {
    mockGetOS.mockReturnValue('MacOS');

    const handler = createHandler();

    handler(createEvent({ metaKey: true }));
    handler(createEvent({ metaKey: true }));
    expect(mockZoom).toHaveBeenCalledTimes(1);
    jest.advanceTimersByTime(20);
    expect(mockZoom).toHaveBeenCalledTimes(2);
  });
});
