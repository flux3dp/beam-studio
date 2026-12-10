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

const getEditMenu = (): MenuNode => {
  const wrapper = ({ children }: { children: React.ReactNode }) => (
    <CanvasContext value={{ selectedDevice: null } as any}>{children}</CanvasContext>
  );
  const { result } = renderHook(() => useMenuData(), { wrapper });

  return result.current.find((node) => node.label === i18n.lang.topbar.menu.edit)!;
};

describe('useMenuData edit menu', () => {
  test('Array, Smart Nest and the size commands follow Ungroup, before the separator above Path', () => {
    const ids = getEditMenu().children!.map((node) => (node.type === 'divider' ? '---' : node.id));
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
    const find = (id: string) => getEditMenu().children!.find((node) => node.id === id)!;

    expect(find('ARRAY').label).toBe(t.array);
    expect(find('SMART_NEST').label).toBe(t.smart_nest);
  });

  test('disabled until the selection enables them', () => {
    const find = (id: string) => getEditMenu().children!.find((node) => node.id === id)!;

    expect(find('ARRAY').disabled).toBe(true);
    expect(find('SMART_NEST').disabled).toBe(true);

    act(() => useMenuItemStatusStore.getState().enable(['ARRAY']));
    expect(find('ARRAY').disabled).toBe(false);
    expect(find('SMART_NEST').disabled).toBe(true);
  });
});
