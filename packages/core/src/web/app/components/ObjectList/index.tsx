import React, { memo } from 'react';

import { useIsMobile } from '@core/app/stores/screenStore';

import MobileObjectList from './mobile/MobileObjectList';
import ObjectListPanel from './ObjectListPanel';
import { useObjectListArbitration } from './useObjectListAvailability';

/**
 * The object list (docs/prd/object-list.md), hosted by the SVG editor. Opened from the left toolbar
 * through the drawer mode `object-list`; renders nothing while closed.
 */
const ObjectList = (): React.ReactNode => {
  const isMobile = useIsMobile();

  useObjectListArbitration();

  return isMobile ? <MobileObjectList /> : <ObjectListPanel />;
};

export default memo(ObjectList);
