import React, { useCallback, useMemo } from 'react';

import { pick } from 'remeda';
import { useShallow } from 'zustand/shallow';

import EditorTemplates from '@core/app/components/ProjectTemplates/EditorTemplates';
import { ElementPanelProvider } from '@core/app/contexts/ElementPanelContext';
import { useCanvasStore } from '@core/app/stores/canvas/canvasStore';
import { isMobile, isTabletOrMobile } from '@core/app/stores/screenStore';
import { getDrawerContainer as getDockableDrawerContainer } from '@core/app/widgets/dockable/utils';
import { isInnerEngravingActive, useInnerEngravingActive } from '@core/helpers/addOn/innerEngraving';
import useI18n from '@core/helpers/useI18n';

import ElementPanelContent from './ElementPanelContent';
import type { PlaceAsset } from './MyAssets/ElementLibraryContext';
import ElementLibraryProvider from './MyAssets/ElementLibraryProvider';
import MyAssets from './MyAssets/MyAssets';
import type { ElementPanelSection } from './sections';
import { MY_ASSETS_SECTION_KEY } from './sections';
import { frameInsertedElement, importElementToCanvas } from './utils/importElement';

/** The open Elements drawer over the canvas, if any */
const getDrawerPanel = (): Element | null =>
  getDockableDrawerContainer()?.querySelector('.ant-drawer-content-wrapper') ?? null;

/** Whether the drawer leaves no canvas uncovered */
const coversWholeCanvas = (drawer: Element | null): boolean => {
  const workarea = document.getElementById('workarea');

  if (!drawer || !workarea) return false;

  const canvasRect = workarea.getBoundingClientRect();
  const drawerRect = drawer.getBoundingClientRect();
  const covered = Math.max(
    0,
    Math.min(canvasRect.right, drawerRect.right) - Math.max(canvasRect.left, drawerRect.left),
  );

  return canvasRect.width > 0 && covered >= canvasRect.width;
};

/**
 * The library closes after an insert on tablets and phones, in the 3D inner-engraving view, and
 * when the drawer covers the whole canvas; on wide windows it stays open for adding more.
 */
const shouldCloseAfterInsert = (): boolean =>
  isTabletOrMobile() || isInnerEngravingActive() || coversWholeCanvas(getDrawerPanel());

/**
 * Inserts the element, placed beside the drawer when the drawer stays open; on phones also zooms to
 * it once the sheet has closed (not awaited: the sheet closes after this resolves).
 */
const insertElement = async (key: string): Promise<void> => {
  const coveredBy = shouldCloseAfterInsert() ? null : getDrawerPanel();
  const elem = await importElementToCanvas(key, { coveredBy });

  if (elem && isMobile()) void frameInsertedElement(elem);
};

/**
 * My Assets inserts with the same placement and phone framing. My Assets exists in 2D only, so
 * an insert that placed nothing failed: the drawer then stays open and nothing is announced.
 */
const insertAsset = async (place: PlaceAsset): Promise<boolean> => {
  const coveredBy = shouldCloseAfterInsert() ? null : getDrawerPanel();
  const elem = await place({ coveredBy });

  if (!elem) return false;

  if (isMobile()) void frameInsertedElement(elem);

  return true;
};

const ElementPanel = () => {
  const { drawerMode, setDrawerMode } = useCanvasStore(useShallow(pick(['drawerMode', 'setDrawerMode'])));
  const innerEngraving = useInnerEngravingActive();
  const t = useI18n();
  // Templates are whole 2D projects and My Assets holds 2D artwork: the 3D inner engraving view
  // keeps the Icons interface alone
  const sections = useMemo<ElementPanelSection[] | undefined>(
    () =>
      innerEngraving
        ? undefined
        : [
            { content: <EditorTemplates />, key: 'templates', label: t.project_templates.templates },
            { content: <MyAssets />, key: MY_ASSETS_SECTION_KEY, label: t.my_assets.title },
          ],
    [innerEngraving, t],
  );
  const onClose = useCallback(() => {
    setDrawerMode('none');

    // Back to the toolbar button that opened the library (desktop; the phone sheet keeps its own)
    if (!isMobile()) document.getElementById('left-Element')?.focus();
  }, [setDrawerMode]);

  return (
    <ElementPanelProvider
      closeOnSelect={shouldCloseAfterInsert}
      onClose={onClose}
      onElementSelect={insertElement}
      open={drawerMode === 'element-panel'}
    >
      {innerEngraving ? (
        <ElementPanelContent getDrawerContainer={getDockableDrawerContainer} />
      ) : (
        <ElementLibraryProvider insertAsset={insertAsset}>
          <ElementPanelContent getDrawerContainer={getDockableDrawerContainer} sections={sections} />
        </ElementLibraryProvider>
      )}
    </ElementPanelProvider>
  );
};

export default ElementPanel;
