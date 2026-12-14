import React, { useState } from 'react';

import { EditOutlined } from '@ant-design/icons';
import { Button, theme } from 'antd';

import LayerColorConfigPanel from '@core/app/components/dialogs/LayerColorConfig';
import normalizeLayerColor from '@core/helpers/color/normalizeLayerColor';
import useI18n from '@core/helpers/useI18n';
import type { Storage } from '@core/interfaces/IStorage';

import { useSettingStore } from '../shared';

import styles from './ImportSettings.module.scss';

const key = 'layer-color-config';

const ImportSettings = (): React.JSX.Element => {
  const lang = useI18n();
  const t = lang.beambox.layer_color_config_panel;
  const labels = lang.support.import_colors;
  const { token } = theme.useToken();
  const [editing, setEditing] = useState(false);
  const { configChanges, getConfig, setConfig } = useSettingStore();
  const config = getConfig(key) as Storage[typeof key] | undefined;
  const rows = Array.isArray(config?.array) ? config.array : [];

  return (
    <>
      <div className={styles.heading}>
        <strong>{t.layer_color_config}</strong>
        <Button
          aria-describedby="import-color-description"
          icon={<EditOutlined />}
          id="edit-import-colors"
          onClick={() => setEditing(true)}
        >
          {lang.topbar.menu.edit}
        </Button>
      </div>
      <p className={styles.description} id="import-color-description" style={{ color: token.colorTextSecondary }}>
        {labels.description}
      </p>
      {rows.length > 0 ? (
        <div className={styles.palette}>
          <table aria-label={t.layer_color_config}>
            <thead style={{ backgroundColor: token.colorFillQuaternary, color: token.colorTextSecondary }}>
              <tr>
                <th scope="col">{t.color}</th>
                <th scope="col">{t.speed} (mm/s)</th>
                <th scope="col">{t.power} (%)</th>
                <th scope="col">{t.repeat}</th>
              </tr>
            </thead>
            <tbody>
              {rows.map(({ color, power, repeat, speed }, index) => {
                const hex = normalizeLayerColor(color);

                return (
                  <tr key={index} style={{ borderBottom: `1px solid ${token.colorSplit}` }}>
                    <th scope="row">
                      <span
                        className={styles.swatch}
                        style={{ backgroundColor: hex ?? undefined, borderColor: token.colorBorder }}
                      />
                      {hex ?? color}
                    </th>
                    <td>{speed}</td>
                    <td>{power}</td>
                    <td>{repeat}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      ) : (
        <p className={styles.empty} style={{ backgroundColor: token.colorFillQuaternary }}>
          {labels.empty}
        </p>
      )}
      {key in configChanges && (
        <div role="status" style={{ color: token.colorPrimary }}>
          {labels.pending}
        </div>
      )}
      {editing && (
        <LayerColorConfigPanel
          draft={{ config, onDone: (next) => setConfig(key, next) }}
          onClose={() => setEditing(false)}
        />
      )}
    </>
  );
};

export default ImportSettings;
