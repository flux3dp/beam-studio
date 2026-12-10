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
});
