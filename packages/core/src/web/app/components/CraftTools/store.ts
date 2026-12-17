import { create } from 'zustand';

import { getActiveLang } from '@core/helpers/i18n';

export type Tool = 'inspect' | 'sample' | 'slots';

export const useRequest = create<{ hidden: boolean; tool: null | Tool }>(() => ({ hidden: false, tool: null }));

export const isChinese = () => getActiveLang?.()?.startsWith('zh') ?? false;
export const craftLabel = (tool: Tool, zh = isChinese()) =>
  ({
    inspect: zh ? '檢查成品' : 'Check cutouts',
    sample: zh ? '從作品取樣' : 'Sample artwork',
    slots: zh ? '調整榫槽' : 'Resize slots & tabs',
  })[tool];

export function openCraft(tool: Tool) {
  const current = useRequest.getState();

  useRequest.setState({ hidden: false, tool: current.tool ?? tool });
}
