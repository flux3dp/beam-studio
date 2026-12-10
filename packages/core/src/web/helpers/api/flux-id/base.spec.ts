import { signIn, signInWithFBToken, signInWithGoogleCode } from './base';

const mockPost = jest.fn();

jest.mock('axios', () => ({
  create: () => ({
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
