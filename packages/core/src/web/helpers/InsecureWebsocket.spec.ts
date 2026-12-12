const mockPopUp = jest.fn();
const mockSwitchProtocol = jest.fn();

jest.mock('@core/app/actions/alert-caller', () => ({ popById: jest.fn(), popUp: mockPopUp }));
jest.mock('@core/helpers/browser', () => ({ getBrowser: () => 'Chrome', isAndroid: false }));
jest.mock('@core/helpers/is-web', () => () => true);
jest.mock('@core/helpers/switch-protocol', () => mockSwitchProtocol);
jest.mock('@core/implementations/browser', () => ({ open: jest.fn() }));

import { checkFluxTunnel } from './InsecureWebsocket';

describe('Beam Studio Connect detection', () => {
  const detectExtension = (url: string) => {
    const { hostname, protocol } = new URL(url);

    jest.spyOn(window, 'location', 'get').mockReturnValue({ ...window.location, hostname, protocol });
    window.dispatchEvent(new CustomEvent('FluxTunnelLoaded'));
  };

  beforeEach(() => jest.clearAllMocks());
  afterEach(() => jest.restoreAllMocks());

  it.each(['http://localhost:8080', 'http://127.0.0.1', 'http://[::1]:8080', 'https://studio.flux3dp.com'])(
    'recognizes the extension without prompting or redirecting on %s',
    (url) => {
      detectExtension(url);

      expect(checkFluxTunnel()).toBe(true);
      expect(mockPopUp).not.toHaveBeenCalled();
      expect(mockSwitchProtocol).not.toHaveBeenCalled();
    },
  );

  it('still offers HTTPS on a remote HTTP site and waits for confirmation', () => {
    detectExtension('http://studio.flux3dp.com');

    expect(mockPopUp).toHaveBeenCalledWith(expect.objectContaining({ id: 'insecure_websocket' }));
    expect(mockSwitchProtocol).not.toHaveBeenCalled();
    mockPopUp.mock.calls[0][0].onConfirm();
    expect(mockSwitchProtocol).toHaveBeenCalledWith('https:');
  });
});
