import React, { useCallback } from 'react';

import { pick } from 'remeda';
import { useShallow } from 'zustand/shallow';

import { ElementPanelProvider } from '@core/app/contexts/ElementPanelContext';
import { useCanvasStore } from '@core/app/stores/canvas/canvasStore';
import { isMobile } from '@core/app/stores/screenStore';
import { getDrawerContainer as getDockableDrawerContainer } from '@core/app/widgets/dockable/utils';

import ElementPanelContent from './ElementPanelContent';
import { frameInsertedElement, importElementToCanvas } from './utils/importElement';

/**
 * Inserts the element; on phones also zooms to it once the sheet has closed (not awaited: the sheet
 * closes after this resolves).
 */
const insertElement = async (key: string): Promise<void> => {
  const elem = await importElementToCanvas(key);

  if (elem && isMobile()) void frameInsertedElement(elem);
};

const ElementPanel = () => {
  const { drawerMode, setDrawerMode } = useCanvasStore(useShallow(pick(['drawerMode', 'setDrawerMode'])));
  const onClose = useCallback(() => setDrawerMode('none'), [setDrawerMode]);

  return (
    <ElementPanelProvider onClose={onClose} onElementSelect={insertElement} open={drawerMode === 'element-panel'}>
      <ElementPanelContent getDrawerContainer={getDockableDrawerContainer} />
    </ElementPanelProvider>
  );
};

export default ElementPanel;
