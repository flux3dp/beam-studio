import { renderHook } from '@testing-library/react';

jest.mock('@core/helpers/api/discover', () => ({
  discoverManager: { register: () => () => {} },
}));
jest.mock('@core/helpers/layer-module/layer-module-helper', () => ({ getModulesTranslations: () => ({}) }));
// the real config loads every generator dialog
jest.mock('@core/app/components/Generators/generators.config', () => ({
  getGeneratorMenuId: (id: string) => `GENERATOR_${id.toUpperCase().replaceAll('-', '_')}`,
  getGenerators: () => [],
}));

const mockUseIsMobile = jest.fn();

jest.mock('@core/app/stores/screenStore', () => ({ useIsMobile: () => mockUseIsMobile() }));

import { useMenuItemStatusStore } from '@core/app/stores/menuItemStatusStore';

import type { MenuNode } from './useMenuData';
import useMenuData from './useMenuData';

const getFileItems = (menus: MenuNode[]) => menus.find((node) => node.label === 'File')!.children!;

describe('useMenuData File menu', () => {
  beforeEach(() => {
    mockUseIsMobile.mockReturnValue(false);
  });

  it('puts Import right after Open, both with shortcuts', () => {
    useMenuItemStatusStore.setState({ disabledKeys: new Set() });

    const { result } = renderHook(() => useMenuData());
    const items = getFileItems(result.current);
    const openIndex = items.findIndex((item) => item.id === 'OPEN');

    expect(items[openIndex - 1]).toMatchObject({ disabled: false, id: 'PCB_PROTOTYPE', label: 'New PCB Prototype…' });
    expect(items[openIndex]).toMatchObject({ disabled: false, hotkey: 'open' });
    expect(items[openIndex + 1]).toMatchObject({ disabled: false, hotkey: 'import', id: 'IMPORT', type: 'item' });
    expect(items[openIndex + 2]).toMatchObject({ id: 'SHOW_MY_CLOUD' });
  });

  it('disables Import where the menu is attached without it (Welcome page)', () => {
    // what beambox-global-interaction attaches on the Welcome page
    const enabledOnWelcome = ['CLEAR_SCENE', 'OPEN', 'RECENT', 'SAMPLES'];
    const { MENU_ITEMS } = jest.requireActual('@core/helpers/menubar/menuItemStatus');

    useMenuItemStatusStore.setState({
      disabledKeys: new Set((MENU_ITEMS as string[]).filter((item) => !enabledOnWelcome.includes(item))),
    });

    const { result } = renderHook(() => useMenuData());
    const items = getFileItems(result.current);

    expect(items.find((item) => item.id === 'OPEN')?.disabled).toBe(false);
    expect(items.find((item) => item.id === 'IMPORT')?.disabled).toBe(true);
    // local job history needs no document, machine or account
    expect(items.find((item) => item.id === 'WORK_MANAGER')?.disabled).toBe(false);
  });

  it('offers Work Manager… between Export and Preferences, on phones too', () => {
    mockUseIsMobile.mockReturnValue(true);
    useMenuItemStatusStore.setState({ disabledKeys: new Set() });

    const { result } = renderHook(() => useMenuData());
    const ids = getFileItems(result.current).map((item) => item.id ?? item.type);
    const index = ids.indexOf('WORK_MANAGER');

    expect(getFileItems(result.current)[index]).toMatchObject({ label: 'Work Manager…', type: 'item' });
    expect(ids.slice(index - 2, index + 6)).toEqual([
      'EXPORT_TO',
      'divider',
      'WORK_MANAGER',
      'divider',
      'IMPORT_SYMBOLS',
      'EXPORT_SYMBOLS',
      'divider',
      'PREFERENCE',
    ]);
  });
});
