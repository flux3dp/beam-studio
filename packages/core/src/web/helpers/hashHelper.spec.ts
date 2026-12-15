jest.mock('@core/app/actions/alert-caller', () => ({ popUp: jest.fn() }));

import { isAtPage } from './hashHelper';

describe('isAtPage', () => {
  afterEach(() => {
    window.location.hash = '';
  });

  test('matches the page of the hash', () => {
    window.location.hash = '#/studio/beambox';
    expect(isAtPage('editor')).toBe(true);
    expect(isAtPage('welcome')).toBe(false);

    window.location.hash = '#/studio/welcome';
    expect(isAtPage('editor')).toBe(false);
    expect(isAtPage('welcome')).toBe(true);
  });

  test('the editor opened with a query is the editor (the library symbol edit page)', () => {
    window.location.hash = '#/studio/beambox?symbolLibraryId=lib-1';
    expect(isAtPage('editor')).toBe(true);
  });

  test('another page whose path begins like the editor is not the editor', () => {
    window.location.hash = '#/studio/beambox-other';
    expect(isAtPage('editor')).toBe(false);
  });
});
