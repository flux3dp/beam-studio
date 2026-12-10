import type { ReactNode } from 'react';
import React, { use } from 'react';

import { RightOutlined } from '@ant-design/icons';
import { Button } from 'antd';

import { ContentType } from '@core/app/constants/element-panel-constants';
import { type Content, ElementPanelContext } from '@core/app/contexts/ElementPanelContext';
import useI18n from '@core/helpers/useI18n';

import styles from './Content.module.scss';
import BuiltinElement from './Element/BuiltinElement';
import NPElement from './Element/NPElement';
import Skeleton from './Element/Skeleton';
import type { TileGridItem } from './TileGrid';
import TileGrid from './TileGrid';

interface Props {
  content: Content;
}

const GridContent = ({ content }: Props): ReactNode => {
  const { activeSubType, contentType, getNPIcons, hasLogin, setActiveSubType } = use(ElementPanelContext);
  const lang = useI18n().beambox.elements_panel;
  // what the tiles are shown under: the sub-category, or the search term as typed
  const subType = content.subType ?? (contentType === ContentType.SubType ? activeSubType : undefined);
  const label = subType ? lang[subType] : (content.label ?? content.term);
  const items: TileGridItem[] = [
    ...(content.fileNames ?? []).map((fileName) => ({
      key: content.mainType ? `${content.mainType}/${fileName}` : fileName,
      node: <BuiltinElement mainType={content.mainType} path={fileName} />,
    })),
    ...(hasLogin
      ? (content.npIcons ?? []).map((icon) => ({
          key: `np/${icon.id}`,
          node: <NPElement contextLabel={label} icon={icon} />,
        }))
      : []),
  ];

  return (
    <>
      {content.subType &&
        (hasLogin ? (
          <Button
            block
            className={styles.subtitle}
            icon={<RightOutlined />}
            iconPosition="end"
            onClick={() => setActiveSubType(content.subType)}
            type="text"
          >
            {lang[content.subType]}
          </Button>
        ) : (
          <div className={styles.subtitle}>{lang[content.subType]}</div>
        ))}
      {items.length > 0 && <TileGrid items={items} label={label} />}
      {hasLogin && (
        <>
          {content.loading ? (
            <Skeleton count={100} />
          ) : (
            content.nextPage && (
              <Button block className={styles.more} onClick={() => getNPIcons(content)}>
                {lang.load_more}
              </Button>
            )
          )}
        </>
      )}
    </>
  );
};

export default GridContent;
