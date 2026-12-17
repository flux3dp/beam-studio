import React, { useCallback, useEffect, useMemo, useState } from 'react';

import { QuestionCircleOutlined } from '@ant-design/icons';
import { Tooltip } from 'antd';

import { getAddOnInfo } from '@core/app/constants/addOn';
import { getWorkarea, type WorkAreaModel } from '@core/app/constants/workarea-constants';
import { useDocumentStore } from '@core/app/stores/documentStore';
import { useStorageStore } from '@core/app/stores/storageStore';
import Select from '@core/app/widgets/AntdSelect';
import DraggableModal from '@core/app/widgets/DraggableModal';
import UnitInput from '@core/app/widgets/UnitInput';
import { getFeederPanelHint } from '@core/helpers/addOn/getFeederPanelHint';
import useI18n from '@core/helpers/useI18n';
import browser from '@core/implementations/browser';

import { FeatureTitle } from './icons';
import styles from './PassthroughSettings.module.scss';

export interface FeedDimensions {
  autoFeederHeight?: number;
  autoFeederScale: number;
  passThroughHeight?: number;
}

export interface Props {
  draft?: FeedDimensions;
  /**
   * true for passthrough, false for auto feeder
   */
  isManualMode?: boolean;
  onClose: () => void;
  onSave?: (values: Partial<FeedDimensions>) => void;
  workarea?: WorkAreaModel;
}

export const PassthroughSettings = ({ draft, isManualMode, onClose, onSave, workarea }: Props) => {
  const lang = useI18n();
  const {
    beambox: { document_panel: tDocument },
    global: tGlobal,
  } = lang;
  const isInch = useStorageStore((state) => state.isInch);
  const { autoFeederMaxHeight, minHeight, targetWorkarea } = useMemo(() => {
    const targetWorkarea = workarea ?? useDocumentStore.getState().workarea;
    const workareaObject = getWorkarea(targetWorkarea);
    const addOnInfo = getAddOnInfo(targetWorkarea);

    return {
      autoFeederMaxHeight: addOnInfo.autoFeeder?.maxHeight,
      minHeight: workareaObject.displayHeight ?? workareaObject.height,
      targetWorkarea,
    };
  }, [workarea]);
  const panelHint = getFeederPanelHint(targetWorkarea, lang);
  const [autoFeederHeight, setAutoFeederHeight] = useState(
    draft?.autoFeederHeight ?? useDocumentStore.getState()['auto-feeder-height'] ?? minHeight,
  );
  const [autoFeederScale, setAutoFeederScale] = useState(
    draft?.autoFeederScale ?? useDocumentStore.getState()['auto-feeder-scale'],
  );
  const [passThroughHeight, setPassThroughHeight] = useState(
    draft?.passThroughHeight ?? useDocumentStore.getState()['pass-through-height'] ?? minHeight,
  );

  useEffect(() => {
    if (isManualMode) setPassThroughHeight((cur) => Math.max(cur, minHeight));
  }, [minHeight, isManualMode]);
  useEffect(() => {
    if (!isManualMode) {
      setAutoFeederHeight((cur) => Math.min(autoFeederMaxHeight ?? cur, Math.max(minHeight, cur)));
    }
  }, [minHeight, autoFeederMaxHeight, isManualMode]);

  const handleSave = useCallback(() => {
    if (onSave) {
      onSave(isManualMode ? { passThroughHeight } : { autoFeederHeight, autoFeederScale });
    } else if (isManualMode) {
      useDocumentStore.getState().update({ 'pass-through-height': passThroughHeight });
    } else {
      useDocumentStore.getState().update({
        'auto-feeder-height': autoFeederHeight,
        'auto-feeder-scale': autoFeederScale,
      });
    }

    onClose();
  }, [onClose, onSave, isManualMode, passThroughHeight, autoFeederHeight, autoFeederScale]);

  return (
    <DraggableModal
      cancelText={tGlobal.cancel}
      okText={tGlobal.save}
      onCancel={onClose}
      onOk={handleSave}
      open
      scrollableContent
      title={
        <FeatureTitle feature="passThrough">
          {`${tDocument.pass_through} (${isManualMode ? tDocument.manual : tDocument.auto_feeder})`}
        </FeatureTitle>
      }
      width={410}
    >
      <div className={styles.container}>
        {isManualMode ? (
          <>
            <label className={styles.title}>{tDocument.extend_y_area}</label>
            <div className={styles.control}>
              <UnitInput
                addonAfter={isInch ? 'in' : 'mm'}
                className={styles.input}
                clipValue
                id="pass_through_height"
                isInch={isInch}
                min={minHeight}
                onChange={(val) => {
                  if (val) setPassThroughHeight(val);
                }}
                precision={isInch ? 2 : 0}
                size="small"
                value={passThroughHeight}
              />
              <Tooltip title={tDocument.pass_through_height_desc}>
                <QuestionCircleOutlined className={styles.hint} />
              </Tooltip>
            </div>
          </>
        ) : (
          <>
            <label className={styles.title}>{tDocument.extend_y_area}</label>
            <div className={styles.control}>
              <UnitInput
                addonAfter={isInch ? 'in' : 'mm'}
                className={styles.input}
                clipValue
                id="auto_feeder_height"
                isInch={isInch}
                max={autoFeederMaxHeight}
                min={minHeight}
                onChange={(val) => {
                  if (val) setAutoFeederHeight(val);
                }}
                precision={isInch ? 2 : 0}
                size="small"
                value={autoFeederHeight}
              />
              <QuestionCircleOutlined className={styles.hint} onClick={() => browser.open(tDocument.auto_feeder_url)} />
            </div>
            <label className={styles.title}>{tDocument.scale}</label>
            <div className={styles.control}>
              <Select
                className={styles.select}
                id="auto_feeder_scale"
                onChange={(val) => setAutoFeederScale(val)}
                options={[
                  { label: 0.5, value: 0.5 },
                  { label: 1.0, value: 1.0 },
                  { label: 1.5, value: 1.5 },
                  { label: 2.0, value: 2.0 },
                ]}
                value={autoFeederScale}
              />
            </div>
            {panelHint && <p className={styles.panelHint}>{panelHint}</p>}
          </>
        )}
      </div>
    </DraggableModal>
  );
};
