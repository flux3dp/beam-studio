import type { ReactNode } from 'react';
import React, { memo } from 'react';

import { SettingOutlined } from '@ant-design/icons';
import { Button, Segmented, Switch } from 'antd';
import classNames from 'classnames';

import { type RotaryDraft, showRotarySettings } from '@core/app/components/dialogs/RotarySettings';
import RotaryObjectFields from '@core/app/components/RotaryObject';
import type { AddOnInfo } from '@core/app/constants/addOn';
import { RotaryType } from '@core/app/constants/addOn';
import type { WorkAreaModel } from '@core/app/constants/workarea-constants';
import { useDocumentStore } from '@core/app/stores/documentStore';
import { chuckDiameter, type Dimensions } from '@core/app/svgedit/rotary/geometry';
import useI18n from '@core/helpers/useI18n';

import { FeatureIcon } from './icons';
import styles from './index.module.scss';

interface Props {
  addOnInfo: AddOnInfo;
  borderless: boolean;
  isCurveEngraving: boolean;
  lengthDisplay: (length: number) => string;
  renderWarningIcon: (tooltipText: string) => ReactNode;
  rotaryDimensions: Dimensions;
  rotaryDraft: RotaryDraft;
  rotaryMode: boolean;
  rotaryType: RotaryType;
  setBorderless: (borderless: boolean) => void;
  setRotaryDimensions: (next: Dimensions) => void;
  setRotaryDraft: (draft: RotaryDraft) => void;
  setRotaryMode: (mode: boolean) => void;
  setRotaryType: (type: RotaryType) => void;
  workarea: WorkAreaModel;
}

const RotaryBlock = memo(
  ({
    addOnInfo,
    borderless,
    isCurveEngraving,
    lengthDisplay,
    renderWarningIcon,
    rotaryDimensions,
    rotaryDraft,
    rotaryMode,
    rotaryType,
    setBorderless,
    setRotaryDimensions,
    setRotaryDraft,
    setRotaryMode,
    setRotaryType,
    workarea,
  }: Props) => {
    const {
      beambox: { document_panel: tDocument },
      global: tGlobal,
      rotary_settings: tRotarySettings,
      topbar: {
        menu: { rotary_setup: tRotarySetup },
      },
    } = useI18n();
    const rotaryScale = useDocumentStore((state) => rotaryDraft['rotary-scale'] ?? state['rotary-scale']);
    const chuck = Boolean(addOnInfo.rotary?.chuck && rotaryType === RotaryType.Chuck);

    const activeDiameter = chuckDiameter(rotaryDimensions.diameter, rotaryDimensions.object);
    const ring = rotaryDimensions.object.shape === 'ring';
    const renderRotarySettingsIcon = () => {
      return (
        <Button
          aria-label={tRotarySetup}
          className={styles.icon}
          icon={<SettingOutlined />}
          onClick={() =>
            showRotarySettings(
              { diameter: activeDiameter, draft: rotaryDraft, ring, rotaryMode, rotaryType, workarea },
              (draft, mode, type, diameter) => {
                if (!ring) setRotaryDimensions({ ...rotaryDimensions, diameter });

                setRotaryDraft(draft);
                setRotaryMode(mode);
                setRotaryType(type);
              },
            )
          }
          size="small"
          type="text"
        />
      );
    };

    if (!addOnInfo.rotary) return null;

    return (
      <>
        <div className={styles.block}>
          <div className={styles.row}>
            <div className={classNames(styles.title, styles['with-icon'])}>
              <FeatureIcon active={rotaryMode} feature="rotary" />
              <label htmlFor="rotaryMaster">
                <strong>{tDocument.rotary_mode}</strong>
              </label>
              {!addOnInfo.rotary.chuck && renderRotarySettingsIcon()}
              {renderWarningIcon(tGlobal.mode_conflict)}
            </div>
            <div className={styles.control}>
              <Switch
                checked={rotaryMode}
                disabled={!addOnInfo.rotary || isCurveEngraving}
                id="rotaryMaster"
                onChange={(on: boolean) => {
                  setRotaryMode(on);

                  if (addOnInfo.openBottom) setBorderless(false);
                }}
              />
            </div>
          </div>
          {rotaryMode && addOnInfo.rotary.chuck && (
            <>
              <div className={classNames(styles.row, styles.full)}>
                <Segmented
                  className={styles.segmented}
                  id="rotaryModeSelect"
                  onChange={(val) => setRotaryType(val as RotaryType)}
                  options={[
                    { label: tRotarySettings.roller, value: RotaryType.Roller },
                    { label: tRotarySettings.chuck, value: RotaryType.Chuck },
                  ]}
                  value={rotaryType}
                />
                <div className={styles.sub}>
                  <div
                    className={classNames(styles.desc, rotaryType === RotaryType.Chuck ? styles.right : styles.left)}
                  >
                    {rotaryType === RotaryType.Chuck ? (
                      <>
                        {`${tRotarySettings.object_diameter}: `}
                        <span className={styles.value}>{lengthDisplay(activeDiameter)}</span>
                        {`, ${tDocument.scale}: ${rotaryScale}`}
                      </>
                    ) : (
                      `${tDocument.scale}: ${rotaryScale}`
                    )}
                    {renderRotarySettingsIcon()}
                  </div>
                </div>
              </div>
              {addOnInfo.openBottom && (
                <div className={styles.row}>
                  <label className={styles.title} htmlFor="rotaryOpenBottom">
                    {tDocument.borderless_mode}
                  </label>
                  <div className={styles.control}>
                    <Switch checked={borderless} id="rotaryOpenBottom" onChange={setBorderless} />
                  </div>
                </div>
              )}
            </>
          )}
          {rotaryMode && (
            <div className={styles.row}>
              <RotaryObjectFields chuck={chuck} onChange={setRotaryDimensions} value={rotaryDimensions} />
            </div>
          )}
        </div>
      </>
    );
  },
);

export default RotaryBlock;
