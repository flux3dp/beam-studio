import React from 'react';

import { StarFilled, StarOutlined } from '@ant-design/icons';
import { Space, Tag } from 'antd';
import { sprintf } from 'sprintf-js';
import { match, P } from 'ts-pattern';

import { getThicknessLabel } from '@core/helpers/api/material-catalog/thickness';
import { getMaterialDisplayName, getTagLabel } from '@core/helpers/api/material-catalog/utils';
import useI18n from '@core/helpers/useI18n';
import type { Material, MaterialVariant } from '@core/interfaces/IMaterial';

import styles from './MaterialCard.module.scss';
import { getCoverStyle } from './utils/coverStyle';

interface MaterialCardProps {
  isFavorite: boolean;
  material: Material;
  onOpen: (materialId: string) => void;
  onToggleFavorite: (materialId: string) => void;
  /** Variants visible for the current machine (getVisibleVariants) */
  variants: MaterialVariant[];
}

const MaterialCard = ({
  isFavorite,
  material,
  onOpen,
  onToggleFavorite,
  variants,
}: MaterialCardProps): React.JSX.Element => {
  const t = useI18n().beambox.material_browser;
  const name = getMaterialDisplayName(material);
  const badge = match(variants)
    .with([], () => null)
    .with([P._], () => getThicknessLabel(variants[0]))
    .otherwise(() => sprintf(t.variants, variants.length));

  return (
    // Not a <button>: the favorite button sits inside it, and buttons cannot nest
    <div
      aria-label={[name, badge].filter(Boolean).join(', ')}
      className={styles.card}
      data-testid={`material-card-${material.id}`}
      onClick={() => onOpen(material.id)}
      onKeyDown={(e) => {
        if (e.target !== e.currentTarget || (e.key !== 'Enter' && e.key !== ' ')) return;

        e.preventDefault();
        onOpen(material.id);
      }}
      role="button"
      tabIndex={0}
    >
      <div className={styles.cover} style={getCoverStyle(material)}>
        <button
          aria-label={`${t.favorites} · ${name}`}
          aria-pressed={isFavorite}
          className={styles.fav}
          data-testid="favorite-toggle"
          onClick={(e) => {
            e.stopPropagation();
            onToggleFavorite(material.id);
          }}
          type="button"
        >
          {isFavorite ? <StarFilled className={styles.favorite} /> : <StarOutlined />}
        </button>
        {badge && <span className={styles.badge}>{badge}</span>}
      </div>
      <div className={styles.info}>
        <div className={styles.name}>{name}</div>
        {material.tags && material.tags.length > 0 && (
          <Space size={[4, 4]} wrap>
            {material.tags.map((tag) => (
              <Tag bordered={false} className={styles.tag} key={tag}>
                {getTagLabel(tag)}
              </Tag>
            ))}
          </Space>
        )}
      </div>
    </div>
  );
};

export default MaterialCard;
