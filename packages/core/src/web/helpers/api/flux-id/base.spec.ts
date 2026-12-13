import { getCurrentUser, getInfo, signIn, signInWithFBToken, signInWithGoogleCode, updateUser } from './base';

const mockGet = jest.fn();
const mockPost = jest.fn();

jest.mock('axios', () => ({
  create: () => ({
    get: (...args: unknown[]) => mockGet(...args),
    interceptors: { response: { use: jest.fn() } },
    post: (...args: any[]) => mockPost(...args),
  }),
}));

const mockOpenNonstopProgress = jest.fn();
const mockPopById = jest.fn();

jest.mock('@core/app/actions/progress-caller', () => ({
  openNonstopProgress: (...args: any[]) => mockOpenNonstopProgress(...args),
  popById: (...args: any[]) => mockPopById(...args),
}));

const mockPopUpError = jest.fn();

jest.mock('@core/app/actions/alert-caller', () => ({
  popUpError: (...args: any[]) => mockPopUpError(...args),
}));

describe('FLUX ID sign-in progress', () => {
  const signingIn = { id: 'flux-id-login', message: 'Signing in…' };
  const rejected = { data: { info: 'INVALID', status: 'error' }, status: 200 };

  beforeEach(() => {
    jest.clearAllMocks();
    mockPost.mockResolvedValue(rejected);
  });

  const expectProgressAroundRequest = () => {
    expect(mockOpenNonstopProgress).toHaveBeenCalledTimes(1);
    expect(mockOpenNonstopProgress).toHaveBeenCalledWith(signingIn);
    expect(mockOpenNonstopProgress.mock.invocationCallOrder[0]).toBeLessThan(mockPost.mock.invocationCallOrder[0]);
    expect(mockPopById).toHaveBeenCalledWith('flux-id-login');
  };

  it('says it is signing in while the email sign-in request is out', async () => {
    const data = await signIn({ email: 'user@example.com', password: 'test-password' });

    expect(data).toBe(rejected.data);
    expectProgressAroundRequest();
  });

  it('says it is signing in while the Facebook token is exchanged', async () => {
    expect(await signInWithFBToken('fb-token')).toBe(false);
    expectProgressAroundRequest();
    expect(mockPopUpError).toHaveBeenCalledWith({ message: 'INVALID' });
  });

  it('says it is signing in while the Google code is exchanged', async () => {
    expect(await signInWithGoogleCode({ code: 'google-code', redirect_url: 'https://example.com' })).toBe(false);
    expectProgressAroundRequest();
    expect(mockPopUpError).toHaveBeenCalledWith({ message: 'INVALID' });
  });
});

describe('FLUX ID profile response ownership', () => {
  const first = { email: 'one@example.test' };
  const second = { email: 'two@example.test' };
  const local = { sendToOtherTabs: false };

  beforeEach(() => {
    jest.clearAllMocks();
    updateUser(null, local);
  });

  afterEach(() => updateUser(null, local));

  const readFirstProfile = () => {
    mockGet.mockResolvedValueOnce({ data: { ...first, credit: 17, status: 'ok' }, status: 200 });

    return getInfo({ ...local, silent: true });
  };

  it('respects a sign-out in another tab before the initial profile is known', async () => {
    const pending = readFirstProfile();

    updateUser(null, local);
    await expect(pending).resolves.toBeNull();
    expect(getCurrentUser()).toBeNull();
  });

  it('does not return or publish the previous profile after switching accounts', async () => {
    updateUser(first, local);

    const pending = readFirstProfile();

    updateUser(second, local);
    await expect(pending).resolves.toBeNull();
    expect(getCurrentUser()?.email).toBe(second.email);
  });

  it('ignores a response that predates signing back into the same account', async () => {
    updateUser({ ...first }, local);

    const pending = readFirstProfile();

    updateUser(null, local);

    const fresh = { ...first, credit: 42 };

    updateUser(fresh, local);
    await expect(pending).resolves.toBeNull();
    expect(getCurrentUser()?.info).toEqual({ ...first, credit: 42 });
  });

  it('allows startup and same-account profile refreshes', async () => {
    await expect(readFirstProfile()).resolves.toMatchObject(first);

    const pending = readFirstProfile();

    updateUser({ ...first }, local);
    await expect(pending).resolves.toMatchObject({ ...first, credit: 17 });
    expect(getCurrentUser()?.info.credit).toBe(17);
  });
});
