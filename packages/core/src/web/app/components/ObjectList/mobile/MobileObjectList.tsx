import React, { memo, useCallback, useMemo } from 'react';

import layoutConstants from '@core/app/constants/layout-constants';
import { useCanvasStore } from '@core/app/stores/canvas/canvasStore';
import FloatingPanel from '@core/app/widgets/FloatingPanel';
import useI18n from '@core/helpers/useI18n';

import { TOUCH_ROW_HEIGHT } from '../constants';
import ObjectListContent from '../ObjectListContent';
import { useObjectListModel } from '../useObjectListModel';

import styles from './MobileObjectList.module.scss';

const close = () => useCanvasStore.getState().setDrawerMode('none');

/** The phone picker: browse, search and pick one object; picking it closes the sheet, as in FLUX Go */
const Sheet = (): React.JSX.Element => {
  const { object_list: t } = useI18n();
  const model = useObjectListModel(true);
  // most of the screen to start with, the whole of it when pulled up
  const anchors = useMemo(
    () => [0, Math.round(window.innerHeight * 0.6), window.innerHeight - layoutConstants.menubarHeight],
    [],
  );
  const onSelected = useCallback(() => close(), []);

  return (
    <FloatingPanel anchors={anchors} className={styles.sheet} onClose={close} title={t.title}>
      <ObjectListContent
        model={model}
        onEscape={close}
        onSelected={onSelected}
        rowHeight={TOUCH_ROW_HEIGHT}
        variant="sheet"
      />
    </FloatingPanel>
  );
};

/** Mounted on phones while the drawer mode is `object-list`; closing it without a pick keeps the selection */
const MobileObjectList = (): React.ReactNode => {
  const isOpen = useCanvasStore((state) => state.drawerMode === 'object-list');

  return isOpen ? <Sheet /> : null;
};

export default memo(MobileObjectList);
