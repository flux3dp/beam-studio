import React from 'react';

import { RightOutlined } from '@ant-design/icons';
import classNames from 'classnames';

import { showMaterialBrowser } from '@core/app/components/dialogs/MaterialBrowser/show';
import { getCoverStyle } from '@core/app/components/dialogs/MaterialBrowser/utils/coverStyle';
import { useConfigPanelStore } from '@core/app/stores/configPanel';
import { getThicknessLabel } from '@core/helpers/api/material-catalog/thickness';
import { getMaterialDisplayName, getPresetDisplayName } from '@core/helpers/api/material-catalog/utils';
import useI18n from '@core/helpers/useI18n';

import MaterialThumbnail from '../MaterialPicker/MaterialThumbnail';
import ObjectPanelItem from '../ObjectPanelItem';

import styles from './MaterialChip.module.scss';
import { useAppliedMaterial } from './useAppliedMaterial';

interface MaterialChipProps {
  UIType: 'default' | 'modal' | 'panel-item';
}

const MaterialChip = ({ UIType }: MaterialChipProps): React.JSX.Element => {
  const {
    material_browser: t,
    right_panel: { laser_panel: lang },
  } = useI18n().beambox;
  const module = useConfigPanelStore((state) => state.module.value);
  const { applied, isVarious } = useAppliedMaterial();
  const compact = UIType === 'panel-item';
  const name = applied ? getMaterialDisplayName(applied.material) : t.title;
  const detail = applied
    ? [applied.variant && getThicknessLabel(applied.variant), getPresetDisplayName(applied.preset)]
        .filter(Boolean)
        .join(' · ')
    : isVarious
      ? lang.various_preset
      : t.manual_settings;
  const description = [applied && t.title, name, detail, applied?.isModified && t.modified].filter(Boolean).join(' · ');
  const openBrowser = () => showMaterialBrowser({ module, writeLayers: UIType !== 'modal' });
  const field = (
    <span className={classNames(styles.field, { [styles.compact]: compact })}>
      {applied ? (
        <span aria-hidden className={styles.swatch} style={getCoverStyle(applied.material)} />
      ) : (
        <MaterialThumbnail kind="manual" size={compact ? 16 : 32} />
      )}
      <span className={styles.label}>
        <span className={styles.title}>
          <span className={styles.name}>
            {compact && !applied ? (isVarious ? lang.various_preset : t.manual) : name}
          </span>
          {applied?.isModified && <span className={styles['modified-dot']} />}
        </span>
        {!compact && <span className={styles.detail}>{detail}</span>}
      </span>
      <RightOutlined aria-hidden className={styles.chevron} />
    </span>
  );

  if (compact) {
    return (
      <ObjectPanelItem.Item
        ariaLabel={description}
        content={field}
        id="material-chip"
        label={t.title}
        onClick={openBrowser}
      />
    );
  }

  return (
    <button
      aria-haspopup="dialog"
      aria-label={description}
      className={styles.chip}
      id="material-chip"
      onClick={openBrowser}
      title={description}
      type="button"
    >
      {field}
    </button>
  );
};

export default MaterialChip;
