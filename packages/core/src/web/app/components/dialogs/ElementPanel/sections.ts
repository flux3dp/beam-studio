import type { ReactNode } from 'react';

/** A first-level section of the canvas Elements drawer beside Icons (Templates, My Assets) */
export interface ElementPanelSection {
  content: ReactNode;
  key: string;
  label: string;
}

export const ICONS_SECTION_KEY = 'icons';
export const MY_ASSETS_SECTION_KEY = 'my-assets';

export const getSectionTabId = (key: string): string => `element-panel-section-${key}`;
export const getSectionPanelId = (key: string): string => `element-panel-section-${key}-panel`;
