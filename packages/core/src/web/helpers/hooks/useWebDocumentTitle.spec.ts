import { act, renderHook } from '@testing-library/react';

import TopBarController from '@core/app/components/beambox/TopBar/contexts/TopBarController';
import currentFileManager from '@core/app/svgedit/currentFileManager';

const mockIsWeb = jest.fn();

jest.mock('@core/helpers/is-web', () => () => mockIsWeb());

jest.mock('@core/helpers/auto-save-helper', () => ({ toggleAutoSave: jest.fn() }));

const enLang = { beambox: { accessibility: { document_title: '%s - Beam Studio' } }, topbar: { untitled: 'Untitled' } };
const zhLang = { beambox: { accessibility: { document_title: '%s - Beam Studio' } }, topbar: { untitled: '未命名' } };
let mockLang = enLang;

jest.mock('@core/helpers/useI18n', () => () => mockLang);

import useWebDocumentTitle, { WEB_DEFAULT_TITLE } from './useWebDocumentTitle';

describe('useWebDocumentTitle', () => {
  beforeEach(() => {
    mockIsWeb.mockReturnValue(true);
    mockLang = enLang;
    currentFileManager.clear();
    document.title = WEB_DEFAULT_TITLE;
  });

  it('shows Untitled for a new document', () => {
    renderHook(() => useWebDocumentTitle());
    expect(document.title).toBe('Untitled - Beam Studio');
  });

  it('follows the file name, rename and unsaved changes', () => {
    renderHook(() => useWebDocumentTitle());

    act(() => currentFileManager.setFileName('Coaster set'));
    expect(document.title).toBe('Coaster set - Beam Studio');

    act(() => currentFileManager.setHasUnsavedChanges(true, false));
    expect(document.title).toBe('Coaster set* - Beam Studio');

    act(() => currentFileManager.setFileName('Coaster set v2'));
    expect(document.title).toBe('Coaster set v2* - Beam Studio');

    act(() => currentFileManager.setHasUnsavedChanges(false, false));
    expect(document.title).toBe('Coaster set v2 - Beam Studio');
  });

  it('does not rewrite the title when an edit keeps it the same', () => {
    renderHook(() => useWebDocumentTitle());
    act(() => currentFileManager.setHasUnsavedChanges(true, false));
    // another page took the title for a moment (the maintenance checklist print does)
    document.title = 'Checklist';
    act(() => currentFileManager.setHasUnsavedChanges(true, false));
    act(() => TopBarController.updateTitle('', false));
    expect(document.title).toBe('Checklist');
  });

  it('follows a language change', () => {
    const { rerender } = renderHook(() => useWebDocumentTitle());

    act(() => currentFileManager.setHasUnsavedChanges(true, false));
    mockLang = zhLang;
    rerender();
    expect(document.title).toBe('未命名* - Beam Studio');
  });

  it('restores the web page title on unmount', () => {
    const { unmount } = renderHook(() => useWebDocumentTitle());

    act(() => currentFileManager.setFileName('Box'));
    unmount();
    expect(document.title).toBe(WEB_DEFAULT_TITLE);
    act(() => currentFileManager.setFileName('Other'));
    expect(document.title).toBe(WEB_DEFAULT_TITLE);
  });

  it('leaves the desktop app title alone', () => {
    mockIsWeb.mockReturnValue(false);
    document.title = 'Beam Studio';

    const { unmount } = renderHook(() => useWebDocumentTitle());

    act(() => currentFileManager.setFileName('Box'));
    unmount();
    expect(document.title).toBe('Beam Studio');
  });
});
