import { useEffect } from 'react';

import { DockviewReact, themeLight } from 'dockview';
import 'dockview/dist/styles/dockview.css';

import { createComponents } from './constants';
import styles from './DockViewLayout.module.scss';
import RightComponent from './RightComponent';
import Tab from './Tab';
import { disableDockview, getPanelHintGeometry, onDockLayoutChange, onReady } from './utils';

const components = createComponents({
  measure: () => getPanelHintGeometry('panelObjectProperties'),
  subscribe: onDockLayoutChange,
});

const DockViewLayout = () => {
  useEffect(() => disableDockview, []);

  return (
    <DockviewReact
      className={styles.dockview}
      components={components}
      defaultTabComponent={Tab}
      disableAutoResizing={false}
      floatingGroupBounds="boundedWithinViewport"
      onReady={onReady}
      rightHeaderActionsComponent={RightComponent}
      scrollbars="native"
      theme={themeLight}
    />
  );
};

export default DockViewLayout;
