import React from 'react';

import { act, renderHook } from '@testing-library/react';

import { CanvasContext } from '@core/app/contexts/CanvasContext';
import { useMenuItemStatusStore } from '@core/app/stores/menuItemStatusStore';
import i18n from '@core/helpers/i18n';

jest.mock('@core/helpers/api/discover', () => ({
  discoverManager: { register: () => jest.fn() },
}));

// the real config loads every generator dialog
jest.mock('@core/app/components/Generators/generators.config', () => ({
  getGeneratorMenuId: (id: string) => `GENERATOR_${id.toUpperCase().replaceAll('-', '_')}`,
  getGenerators: () => [],
}));

const mockIsMobile = jest.fn(() => false);

jest.mock('@core/app/stores/screenStore', () => ({
  useIsMobile: () => mockIsMobile(),
}));

const mockIsWeb = jest.fn(() => true);

jest.mock('@core/helpers/is-web', () => () => mockIsWeb());

import type { MenuNode } from './useMenuData';
import useMenuData from './useMenuData';

const getHelpMenu = (): MenuNode => {
  const wrapper = ({ children }: { children: React.ReactNode }) => (
    <CanvasContext value={{ selectedDevice: null } as any}>{children}</CanvasContext>
  );
  const { result } = renderHook(() => useMenuData(), { wrapper });

  return result.current.find((node) => node.label === i18n.lang.topbar.menu.help)!;
};

const summarize = (nodes: MenuNode[]): string[] =>
  nodes.filter((node) => node.visible !== false).map((node) => (node.type === 'divider' ? '---' : (node.id ?? '')));

describe('useMenuData help menu', () => {
  beforeEach(() => {
    mockIsMobile.mockReturnValue(false);
  });

  test('Ask Beamy comes right before Help Center', () => {
    const ids = summarize(getHelpMenu().children!);

    expect(ids.indexOf('ASK_BEAMY')).toBe(ids.indexOf('HELP_CENTER') - 1);

    const askBeamy = getHelpMenu().children!.find((node) => node.id === 'ASK_BEAMY')!;

    expect(askBeamy.label).toBe(i18n.lang.beamy.ask_assistant);
    expect(askBeamy.url).toBeUndefined();
  });

  test('Troubleshoot Connection follows Help Center and is disabled by the menu item status', () => {
    const ids = summarize(getHelpMenu().children!);

    expect(ids.indexOf('CONNECTION_ISSUE_GUIDE')).toBe(ids.indexOf('HELP_CENTER') + 1);

    const find = () => getHelpMenu().children!.find((node) => node.id === 'CONNECTION_ISSUE_GUIDE')!;

    expect(find().label).toBe('Troubleshoot Connection');
    expect(find().disabled).toBe(false);

    act(() => useMenuItemStatusStore.getState().disable(['CONNECTION_ISSUE_GUIDE']));
    expect(find().disabled).toBe(true);
    act(() => useMenuItemStatusStore.getState().enable(['CONNECTION_ISSUE_GUIDE']));
  });

  describe('grouping', () => {
    const originalMaxTouchPoints = navigator.maxTouchPoints;
    const setMaxTouchPoints = (value: number) =>
      Object.defineProperty(navigator, 'maxTouchPoints', { configurable: true, value });

    afterEach(() => setMaxTouchPoints(originalMaxTouchPoints ?? 0));

    test('About, Learning, Getting help, Contact and community, Software, split by dividers', () => {
      setMaxTouchPoints(0);

      expect(summarize(getHelpMenu().children!)).toEqual([
        'ABOUT_BEAM_STUDIO',
        '---',
        'START_TUTORIAL',
        'START_UI_INTRO',
        'MACHINE_CHECKLIST',
        'START_101_COURSE',
        'KEYBOARD_SHORTCUTS',
        '---',
        'ASK_BEAMY',
        'HELP_CENTER',
        'CONNECTION_ISSUE_GUIDE',
        'MAINTENANCE_CHECKLIST',
        'RECENT_ERRORS',
        '---',
        'BUG_REPORT',
        'CONTACT_US',
        'FORUM',
        'FOLLOW_US',
        '---',
        'CHANGE_LOGS',
        '',
      ]);
      expect(
        getHelpMenu()
          .children!.at(-1)!
          .children!.map((node) => node.id),
      ).toEqual(['PLUGIN_AUTOCAD']);
    });

    test('Touch Gestures only with a touch screen', () => {
      setMaxTouchPoints(5);

      const ids = summarize(getHelpMenu().children!);

      expect(ids.indexOf('START_GESTURE_INTRO')).toBe(ids.indexOf('KEYBOARD_SHORTCUTS') + 1);

      // never in the desktop app
      mockIsWeb.mockReturnValue(false);
      expect(summarize(getHelpMenu().children!)).not.toContain('START_GESTURE_INTRO');
      mockIsWeb.mockReturnValue(true);
    });

    test('phones have no tours', () => {
      mockIsMobile.mockReturnValue(true);

      const ids = summarize(getHelpMenu().children!);

      expect(ids).not.toContain('START_TUTORIAL');
      expect(ids).not.toContain('START_UI_INTRO');
      expect(ids.slice(0, 5)).toEqual([
        'ABOUT_BEAM_STUDIO',
        '---',
        'MACHINE_CHECKLIST',
        'START_101_COURSE',
        'KEYBOARD_SHORTCUTS',
      ]);
    });
  });

  test('Keyboard Shortcuts opens the in-app reference, phones keep the online article', () => {
    const find = () => getHelpMenu().children!.find((node) => node.id === 'KEYBOARD_SHORTCUTS')!;

    expect(find().url).toBeUndefined();

    mockIsMobile.mockReturnValue(true);
    expect(find().url).toBe(i18n.lang.topbar.menu.link.shortcuts);
  });
});
