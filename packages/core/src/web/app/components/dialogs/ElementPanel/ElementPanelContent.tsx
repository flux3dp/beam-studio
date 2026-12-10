import type { ReactNode } from 'react';
import React, { use, useEffect, useState } from 'react';

import { CloseOutlined } from '@ant-design/icons';
import { Button } from 'antd';
import classNames from 'classnames';

import { ContentType } from '@core/app/constants/element-panel-constants';
import layoutConstants from '@core/app/constants/layout-constants';
import { ElementPanelContext } from '@core/app/contexts/ElementPanelContext';
import { useIsMobile } from '@core/app/stores/screenStore';
import Drawer from '@core/app/widgets/Drawer';
import FloatingPanel from '@core/app/widgets/FloatingPanel';
import useI18n from '@core/helpers/useI18n';

import BackButton from './BackButton';
import styles from './ElementPanel.module.scss';
import MainContent from './MainContent';
import MainTypeSelector from './MainTypeSelector';
import SearchBar from './SearchBar';
import type { ElementPanelSection } from './sections';
import { getSectionPanelId, getSectionTabId, ICONS_SECTION_KEY } from './sections';
import SectionTabs from './SectionTabs';
import sectionStyles from './SectionTabs.module.scss';

interface ElementPanelContentProps {
  drawerPlacement?: React.ComponentProps<typeof Drawer>['placement'];
  getDrawerContainer?: () => HTMLElement;
  /**
   * First-level sections beside Icons (the canvas drawer's Templates). Without them, as in the
   * generators' picker, the panel is the icon browser alone, with no tabs.
   */
  sections?: ElementPanelSection[];
}

const ElementPanelContent = ({
  drawerPlacement,
  getDrawerContainer,
  sections,
}: ElementPanelContentProps): ReactNode => {
  const { addedCount, allTypes, contentType, onClose, open } = use(ElementPanelContext);
  const t = useI18n();
  const lang = t.beambox.elements_panel;
  const isMobile = useIsMobile();
  const anchors = [0, window.innerHeight - layoutConstants.menubarHeight];
  const [sectionKey, setSectionKey] = useState(ICONS_SECTION_KEY);
  // undefined while Icons shows; search and categories belong to Icons only
  const activeSection = sections?.find(({ key }) => key === sectionKey);

  // every opening starts at Icons
  useEffect(() => {
    if (open) setSectionKey(ICONS_SECTION_KEY);
  }, [open]);

  const sectionTabs = sections?.length ? (
    <SectionTabs
      activeKey={activeSection?.key ?? ICONS_SECTION_KEY}
      items={[{ key: ICONS_SECTION_KEY, label: t.project_templates.icons }, ...sections]}
      label={lang.title}
      onChange={setSectionKey}
    />
  ) : null;
  const mainContent = <MainContent types={allTypes} />;
  const body = sections?.length ? (
    <div
      aria-labelledby={getSectionTabId(activeSection?.key ?? ICONS_SECTION_KEY)}
      className={sectionStyles.panel}
      id={getSectionPanelId(activeSection?.key ?? ICONS_SECTION_KEY)}
      role="tabpanel"
    >
      {activeSection ? activeSection.content : mainContent}
    </div>
  ) : (
    mainContent
  );

  return isMobile ? (
    <FloatingPanel
      anchors={anchors}
      className={styles.panel}
      fixedContent={
        <>
          {sectionTabs}
          {!activeSection && (
            <div
              className={classNames(styles.header, {
                [styles['hide-search']]: contentType !== ContentType.Search,
                [styles['hide-select']]: contentType !== ContentType.MainType,
              })}
            >
              <BackButton />
              <SearchBar />
              <MainTypeSelector />
            </div>
          )}
        </>
      }
      forceClose={!open}
      onClose={onClose}
      title={lang.title}
    >
      {body}
    </FloatingPanel>
  ) : (
    <Drawer
      classNames={{ body: styles['drawer-body'], header: styles['drawer-header'] }}
      closeIcon={null}
      destroyOnClose
      enableResizable={false}
      getContainer={getDrawerContainer}
      isOpen={open}
      onClose={onClose}
      placement={drawerPlacement}
      rootClassName={styles.drawer}
      title={
        <>
          <div className={classNames(styles.header, { [styles['hide-search']]: contentType !== ContentType.Search })}>
            {activeSection ? (
              <div className={styles.title}>{lang.title}</div>
            ) : (
              <>
                <BackButton />
                <MainTypeSelector />
                <SearchBar />
              </>
            )}
            <Button
              aria-label={t.alert.close}
              className={styles['close-button']}
              icon={<CloseOutlined />}
              onClick={onClose}
              shape="circle"
              type="text"
            />
          </div>
          {sectionTabs}
        </>
      }
    >
      <div aria-live="polite" className={styles['visually-hidden']} role="status">
        {/* the trailing no-break space alternates so a repeated insert is announced again */}
        {addedCount > 0 ? `${lang.added_to_canvas}${addedCount % 2 ? '' : '\u00A0'}` : ''}
      </div>
      {body}
    </Drawer>
  );
};

export default ElementPanelContent;
