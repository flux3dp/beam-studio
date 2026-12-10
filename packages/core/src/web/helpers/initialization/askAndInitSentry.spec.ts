import { askAndInitSentry } from './askAndInitSentry';

const mockPopUp = jest.fn();

jest.mock('@core/app/actions/alert-caller', () => ({
  popUp: (...args: unknown[]) => mockPopUp(...args),
}));

const mockStorageGet = jest.fn();
const mockStorageSet = jest.fn();

jest.mock('@core/implementations/storage', () => ({
  get: (...args: unknown[]) => mockStorageGet(...args),
  set: (...args: unknown[]) => mockStorageSet(...args),
}));

const mockInitSentry = jest.fn();

jest.mock('../sentry-helper', () => ({
  initSentry: (...args: unknown[]) => mockInitSentry(...args),
}));

jest.mock('../i18n', () => ({
  lang: { beambox: { popup: { sentry: { message: 'message', title: 'title' } } } },
}));

describe('askAndInitSentry', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('does not ask again once an answer is stored', async () => {
    mockStorageGet.mockReturnValue(false);
    await askAndInitSentry();
    expect(mockPopUp).not.toHaveBeenCalled();
  });

  it('asks a question that Esc cannot answer and waits for a button', async () => {
    mockStorageGet.mockReturnValue(null);

    let settled = false;
    const promise = askAndInitSentry().then(() => {
      settled = true;
    });

    await Promise.resolve();
    expect(mockPopUp).toHaveBeenCalledTimes(1);
    expect(mockPopUp.mock.calls[0][0]).toEqual(expect.objectContaining({ id: 'ask-sentry', keyboard: false }));
    expect(settled).toBe(false);
    expect(mockStorageSet).not.toHaveBeenCalled();

    mockPopUp.mock.calls[0][0].onNo();
    await promise;
    expect(mockStorageSet).toHaveBeenCalledWith('enable-sentry', false);
    expect(mockInitSentry).not.toHaveBeenCalled();
  });

  it('starts error reporting on Yes', async () => {
    mockStorageGet.mockReturnValue(null);

    const promise = askAndInitSentry();

    mockPopUp.mock.calls[0][0].onYes();
    await promise;
    expect(mockStorageSet).toHaveBeenCalledWith('enable-sentry', true);
    expect(mockInitSentry).toHaveBeenCalledTimes(1);
  });
});
