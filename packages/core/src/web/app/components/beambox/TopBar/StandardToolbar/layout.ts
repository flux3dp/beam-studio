import type { Tool } from './availability';

export type ToolbarLayout = 'desktop' | 'web';

export function getToolbarLayout(isWeb: boolean, enabled: boolean, phone: boolean): null | ToolbarLayout {
  if (!enabled || phone) return null;

  if (process.env.NODE_ENV === 'development') {
    const override = sessionStorage.getItem('beam-studio.toolbar-layout');

    if (override === 'desktop' || override === 'web') return override;
  }

  return isWeb ? 'web' : 'desktop';
}

export function getFileEditGroups(web: boolean, level: number): Tool[][] {
  return [
    ...(web ? [['home'] as Tool[]] : []),
    level >= 2 ? ['file', 'save'] : ['open', 'save', 'import'],
    ['undo', 'redo'],
    level >= 1 ? ['more'] : ['copy', 'cut', 'paste', 'delete'],
  ];
}
