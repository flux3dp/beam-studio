import type * as WebBackendEndpoint from './webBackendEndpoint';

type Module = typeof WebBackendEndpoint;

/** The module keeps the tab's own address: load a fresh copy per test, as a new tab would */
const loadTab = (): Module => {
  let tab: Module | undefined;

  jest.isolateModules(() => {
    tab = require('./webBackendEndpoint');
  });

  return tab!;
};

/** What another tab writing localStorage looks like to this one */
const otherTabWrites = (key: 'host' | 'port', newValue: null | string) => {
  const oldValue = localStorage.getItem(key);

  if (newValue === null) localStorage.removeItem(key);
  else localStorage.setItem(key, newValue);

  window.dispatchEvent(new StorageEvent('storage', { key, newValue, oldValue, storageArea: localStorage }));
};

describe('webBackendEndpoint', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  test('a tab follows the remembered address until something says otherwise', () => {
    const tab = loadTab();

    expect(tab.getWebBackendEndpoint()).toEqual({ host: null, port: null });
    localStorage.setItem('host', '192.168.1.23');
    localStorage.setItem('port', '8000');
    expect(tab.getWebBackendEndpoint()).toEqual({ host: '192.168.1.23', port: '8000' });
  });

  test("another tab's switch leaves this tab on the address its sockets use", () => {
    localStorage.setItem('host', '192.168.1.23');
    localStorage.setItem('port', '8000');

    const tab = loadTab();

    // a socket was opened with the current address
    tab.getWebBackendEndpoint();
    otherTabWrites('host', '192.168.1.34');
    otherTabWrites('port', '8000');

    expect(tab.getWebBackendEndpoint()).toEqual({ host: '192.168.1.23', port: '8000' });
    // new tabs start where the other tab went
    expect(localStorage.getItem('host')).toBe('192.168.1.34');
    expect(loadTab().getWebBackendEndpoint()).toEqual({ host: '192.168.1.34', port: '8000' });
  });

  test('without a socket yet, the address before the change is kept', () => {
    localStorage.setItem('host', '192.168.1.23');

    const tab = loadTab();

    otherTabWrites('host', '192.168.1.34');

    expect(tab.getWebBackendEndpoint()).toEqual({ host: '192.168.1.23', port: null });
  });

  test('other keys do not pin the address', () => {
    const tab = loadTab();

    tab.getWebBackendEndpoint();
    window.dispatchEvent(
      new StorageEvent('storage', { key: 'active-lang', newValue: 'de', storageArea: localStorage }),
    );
    localStorage.setItem('host', '192.168.1.34');

    expect(tab.getWebBackendEndpoint().host).toBe('192.168.1.34');
  });

  test('an explicit switch moves this tab now and becomes the remembered address', () => {
    localStorage.setItem('host', '192.168.1.23');

    const tab = loadTab();

    tab.switchWebBackend({ host: '192.168.1.34', port: '8000' });

    expect(tab.getWebBackendEndpoint()).toEqual({ host: '192.168.1.34', port: '8000' });
    expect(localStorage.getItem('host')).toBe('192.168.1.34');

    // a later change by another tab does not move it
    otherTabWrites('host', '192.168.1.45');
    expect(tab.getWebBackendEndpoint().host).toBe('192.168.1.34');
  });

  test("this tab's own write to the remembered address (setup's connection test) is followed again", () => {
    localStorage.setItem('host', '192.168.1.23');

    const tab = loadTab();

    tab.getWebBackendEndpoint();
    otherTabWrites('host', '192.168.1.34');
    tab.setRememberedWebBackend({ host: '192.168.1.45', port: '8000' });

    expect(tab.getWebBackendEndpoint()).toEqual({ host: '192.168.1.45', port: '8000' });

    tab.setRememberedWebBackend({ host: null, port: null });
    expect(localStorage.getItem('host')).toBeNull();
    expect(localStorage.getItem('port')).toBeNull();
  });

  test('a snapshot puts back both the tab address and the remembered one', () => {
    localStorage.setItem('host', '192.168.1.23');

    const tab = loadTab();
    const snapshot = tab.snapshotWebBackend();

    tab.switchWebBackend({ host: '192.168.1.34', port: '8000' });
    tab.restoreWebBackend(snapshot);

    expect(localStorage.getItem('host')).toBe('192.168.1.23');
    expect(localStorage.getItem('port')).toBeNull();
    // not pinned any more: follows the remembered address as before
    localStorage.setItem('host', '192.168.1.45');
    expect(tab.getWebBackendEndpoint().host).toBe('192.168.1.45');
  });
});
