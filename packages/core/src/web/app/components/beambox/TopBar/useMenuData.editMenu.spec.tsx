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

import type { MenuNode } from './useMenuData';
import useMenuData from './useMenuData';

const getMenu = (label = i18n.lang.topbar.menu.edit): MenuNode => {
  const wrapper = ({ children }: { children: React.ReactNode }) => (
    <CanvasContext value={{ selectedDevice: null } as any}>{children}</CanvasContext>
  );
  const { result } = renderHook(() => useMenuData(), { wrapper });

  return result.current.find((node) => node.label === label)!;
};

describe('useMenuData edit menu', () => {
  test('Measure Two Points follows the ruler toggle without changing its shortcut', () => {
    const items = getMenu(i18n.lang.topbar.menu.view).children!;
    const ruler = items.findIndex(({ id }) => id === 'SHOW_RULERS');

    expect(ruler).toBeGreaterThanOrEqual(0);
    expect(items[ruler + 1]).toMatchObject({ id: 'MEASURE_POINTS', label: i18n.lang.measure_points.menu });
    expect(items[ruler + 1].hotkey).toBeUndefined();
  });

  test('Paste with Layers is an opt-in command beside Paste in Place, without an accelerator', () => {
    const items = getMenu().children!;
    const paste = items.findIndex(({ id }) => id === 'PASTE_IN_PLACE');

    expect(items[paste].hotkey).toBe('paste_in_place');
    expect(items[paste + 1]).toMatchObject({
      disabled: true,
      id: 'PASTE_WITH_LAYERS',
      label: i18n.lang.paste_layers.menu,
      title: i18n.lang.paste_layers.hint,
    });
    expect(items[paste + 1].hotkey).toBeUndefined();
    act(() => useMenuItemStatusStore.getState().enable(['PASTE_WITH_LAYERS']));
    expect(getMenu().children![paste + 1]).toMatchObject({ disabled: false, title: undefined });
  });

  test('Array, Smart Nest and the size commands follow Ungroup, before the separator above Path', () => {
    const ids = getMenu().children!.map((node) => (node.type === 'divider' ? '---' : node.id));
    const ungroup = ids.indexOf('UNGROUP');

    expect(ids.slice(ungroup, ungroup + 7)).toEqual([
      'UNGROUP',
      'ARRAY',
      'SMART_NEST',
      'SAME_WIDTH',
      'SAME_HEIGHT',
      '---',
      'PATH',
    ]);

    const t = i18n.lang.beambox.right_panel.object_panel.actions_panel;
    const find = (id: string) => getMenu().children!.find((node) => node.id === id)!;

    expect(find('ARRAY').label).toBe(t.array);
    expect(find('SMART_NEST').label).toBe(t.smart_nest);
  });

  test('disabled until the selection enables them', () => {
    const find = (id: string) => getMenu().children!.find((node) => node.id === id)!;

    expect(find('ARRAY').disabled).toBe(true);
    expect(find('SMART_NEST').disabled).toBe(true);

    act(() => useMenuItemStatusStore.getState().enable(['ARRAY']));
    expect(find('ARRAY').disabled).toBe(false);
    expect(find('SMART_NEST').disabled).toBe(true);
  });
});
