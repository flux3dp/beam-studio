import React, { useEffect, useMemo, useState } from 'react';

import { QuestionCircleOutlined } from '@ant-design/icons';
import { Checkbox, Segmented, Switch } from 'antd';
import { sprintf } from 'sprintf-js';

import { switchInnerEngravingMode } from '@core/app/actions/canvas/innerEngravingMode';
import rotaryAxis from '@core/app/actions/canvas/rotary-axis';
import { addDialogComponent, isIdExist, popDialogById } from '@core/app/actions/dialog-controller';
import { getAddOnInfo, RotaryType } from '@core/app/constants/addOn';
import type { WorkAreaModel } from '@core/app/constants/workarea-constants';
import RotaryIcons from '@core/app/icons/rotary/RotaryIcons';
import { useDocumentStore } from '@core/app/stores/documentStore';
import { useStorageStore } from '@core/app/stores/storageStore';
import changeWorkarea from '@core/app/svgedit/operations/changeWorkarea';
import { askModeSwitch } from '@core/app/svgedit/operations/import/innerEngravingGate';
import { chuckDiameter } from '@core/app/svgedit/rotary/geometry';
import Select from '@core/app/widgets/AntdSelect';
import DraggableModal from '@core/app/widgets/DraggableModal';
import UnitInput from '@core/app/widgets/UnitInput';
import { isInnerEngravingActive } from '@core/helpers/addOn/innerEngraving';
import { setExclusiveMode } from '@core/helpers/exclusiveModes';
import useI18n from '@core/helpers/useI18n';
import browser from '@core/implementations/browser';
import type { DocumentState } from '@core/interfaces/Preference';

import styles from './RotarySettings.module.scss';

export type RotaryDraft = Partial<
  Pick<DocumentState, 'extend-rotary-workarea' | 'rotary-mirror' | 'rotary-overlap' | 'rotary-scale' | 'rotary-split'>
>;

interface RotaryInput {
  diameter?: number;
  draft?: RotaryDraft;
  ring?: boolean;
  rotaryMode: boolean;
  rotaryType: RotaryType;
  workarea: WorkAreaModel;
}

interface Props {
  initData?: RotaryInput;
  onClose: () => void;
  onDraft?: (draft: RotaryDraft, mode: boolean, type: RotaryType, diameter: number) => void;
}

const RotarySettings = ({ initData, onClose, onDraft }: Props): React.JSX.Element => {
  const {
    beambox: { document_panel: tDocu },
    global: tGlobal,
    inner_engraving: tInner,
    rotary_settings: t,
    topbar: { menu: tMenu },
  } = useI18n();

  const workarea = useMemo(() => initData?.workarea ?? useDocumentStore.getState()['workarea'], [initData?.workarea]);
  const addOnInfo = useMemo(() => getAddOnInfo(workarea), [workarea]);
  const [rotaryMode, setRotaryMode] = useState<boolean>(
    initData?.rotaryMode ?? useDocumentStore.getState().rotary_mode,
  );
  const [rotaryType, setRotaryType] = useState<number>(
    initData?.rotaryType ?? useDocumentStore.getState()['rotary-type'],
  );
  const state = useDocumentStore.getState();
  const ring = initData?.ring ?? state['rotary-object']?.shape === 'ring';
  const [diameter, setDiaMeter] = useState(
    initData?.diameter ?? chuckDiameter(state['rotary-chuck-obj-d'], state['rotary-object']),
  );
  const draft = initData?.draft;
  const [scale, setScale] = useState<number>(draft?.['rotary-scale'] ?? state['rotary-scale']);
  const [split, setSplit] = useState(draft?.['rotary-split'] ?? state['rotary-split']);
  const [overlap, setOverlap] = useState(draft?.['rotary-overlap'] ?? state['rotary-overlap']);
  const [extend, setExtend] = useState<boolean>(
    Boolean(draft?.['extend-rotary-workarea'] ?? state['extend-rotary-workarea']),
  );
  const [mirror, setMirror] = useState<boolean>(Boolean(draft?.['rotary-mirror'] ?? state['rotary-mirror']));
  const isInch = useStorageStore((state) => state.isInch);

  useEffect(() => {
    if (overlap > split) setOverlap(split);
  }, [split, overlap]);

  const getOptions = (): RotaryDraft => {
    const newState: RotaryDraft = { 'rotary-scale': scale };

    if (addOnInfo.rotary?.mirror) {
      newState['rotary-mirror'] = mirror;
    }

    if (addOnInfo.rotary?.extendWorkarea) {
      newState['extend-rotary-workarea'] = extend;
    }

    if (addOnInfo.rotary?.split) {
      newState['rotary-split'] = split;
      newState['rotary-overlap'] = overlap;
    }

    return newState;
  };

  const handleSave = () => {
    const { update, ...origState } = useDocumentStore.getState();
    const rotaryChanged = rotaryMode !== origState.rotary_mode;
    const extendChanged = extend !== origState['extend-rotary-workarea'];

    const newState: Partial<DocumentState> = {
      ...getOptions(),
      'rotary-type': rotaryType,
    };

    setExclusiveMode('rotary', rotaryMode, {
      addOnInfo,
      update: (values) => Object.assign(newState, values),
      values: origState,
      workarea,
    });

    if (rotaryType === RotaryType.Chuck && !ring && initData?.diameter === undefined) {
      newState['rotary-chuck-obj-d'] = diameter;
    }

    update(newState);

    if (rotaryChanged || extendChanged) {
      changeWorkarea(workarea, { toggleModule: false });
    }

    if (rotaryChanged) {
      rotaryAxis.toggleDisplay();
    }
  };
  const saveAndClose = () => {
    handleSave();
    onClose();
  };

  /**
   * Enabling the rotary in an inner engraving document means leaving that mode, and leaving it is
   * a new-document operation (see `switchInnerEngravingMode`): ask, then let the switch run its
   * own save prompt and clear the canvas. Backing out of either leaves the dialog open.
   */
  const leaveInnerEngravingAndSave = async () => {
    if (!(await askModeSwitch(tInner.disable_mode_for_rotary))) return;

    if (!(await switchInnerEngravingMode(false))) return;

    saveAndClose();
  };

  const handleOk = () => {
    // Document Settings owns its confirmation, mode switch and work area update.
    if (onDraft) {
      onDraft(getOptions(), rotaryMode, rotaryType, diameter);
      onClose();

      return;
    }

    if (rotaryMode && isInnerEngravingActive()) {
      leaveInnerEngravingAndSave();

      return;
    }

    saveAndClose();
  };

  const rotaryDisabled = !rotaryMode;
  const hasRotary = Boolean(addOnInfo.rotary);
  const hasChuck = Boolean(addOnInfo.rotary?.chuck);
  const chuckOptionDisabled = rotaryDisabled || !hasChuck || rotaryType !== RotaryType.Chuck;
  let typeHint: null | string = null;

  if (hasChuck && rotaryDisabled) typeHint = t.enable_rotary_hint;
  else if (hasChuck && rotaryType !== RotaryType.Chuck) typeHint = sprintf(t.measurement_type_hint, t.chuck);

  const typeHintId = typeHint ? 'rotary_type_hint' : undefined;

  return (
    <DraggableModal
      cancelText={tGlobal.cancel}
      okText={tGlobal.save}
      onCancel={onClose}
      onOk={handleOk}
      open
      title={tMenu.rotary_setup}
    >
      <div className={styles.container}>
        <div className={styles.table}>
          <div className={styles.title}>
            <label htmlFor="rotary_mode">{tDocu.rotary_mode}</label>
          </div>
          <div>
            <Switch
              checked={rotaryMode}
              className={styles.switch}
              id="rotary_mode"
              onChange={() => setRotaryMode((cur) => !cur)}
            />
          </div>
          {hasRotary && !hasChuck && (
            <>
              <div className={styles.title} id="rotary_type_label">
                {t.type}
              </div>
              <div aria-labelledby="rotary_type_label" className={styles['static-type']} id="rotary_type" role="group">
                <RotaryIcons.Roller />
                <div>{t.roller}</div>
              </div>
            </>
          )}
          {hasChuck && (
            <>
              <div className={styles.title}>
                <label htmlFor="rotary_type" id="rotary_type_label">
                  {t.type}
                </label>
              </div>
              <div>
                <Segmented
                  aria-describedby={typeHintId}
                  aria-labelledby="rotary_type_label"
                  disabled={rotaryDisabled}
                  id="rotary_type"
                  onChange={(val: RotaryType) => setRotaryType(val)}
                  options={[
                    {
                      label: (
                        <div className={styles.seg}>
                          <RotaryIcons.Roller />
                          <div>{t.roller}</div>
                        </div>
                      ),
                      value: RotaryType.Roller,
                    },
                    {
                      label: (
                        <div className={styles.seg}>
                          <RotaryIcons.Chuck />
                          <div>{t.chuck}</div>
                        </div>
                      ),
                      value: RotaryType.Chuck,
                    },
                  ]}
                  value={rotaryType}
                />
              </div>
              {typeHint && (
                <div className={styles.hint} id={typeHintId}>
                  {typeHint}
                </div>
              )}
              <div className={styles.title}>
                <label htmlFor="object_diameter">{t.object_diameter}</label>
              </div>
              <div>
                <UnitInput
                  addonAfter={isInch ? 'in' : 'mm'}
                  aria-describedby={typeHintId}
                  className={styles.input}
                  disabled={chuckOptionDisabled || ring}
                  id="object_diameter"
                  isInch={isInch}
                  max={10000}
                  min={0.01}
                  onChange={(val) => {
                    if (val) {
                      setDiaMeter(val);
                    }
                  }}
                  outOfRange="reject"
                  precision={isInch ? 4 : 2}
                  value={diameter}
                />
              </div>
              <div className={styles.title}>
                <label htmlFor="circumference">{t.circumference}</label>
              </div>
              <div>
                <UnitInput
                  addonAfter={isInch ? 'in' : 'mm'}
                  aria-describedby={typeHintId}
                  className={styles.input}
                  disabled={chuckOptionDisabled || ring}
                  id="circumference"
                  isInch={isInch}
                  max={10000 * Math.PI}
                  min={0.01 * Math.PI}
                  onChange={(val) => {
                    if (val) {
                      setDiaMeter(val / Math.PI);
                    }
                  }}
                  outOfRange="reject"
                  precision={isInch ? 6 : 4}
                  value={diameter * Math.PI}
                />
              </div>
            </>
          )}
          <div className={styles.title}>
            <label htmlFor="scale">{t.rotary_scale}</label>
          </div>
          <Select
            className={styles.select}
            disabled={rotaryDisabled}
            id="scale"
            onChange={(val) => setScale(val)}
            options={[
              { label: 0.5, value: 0.5 },
              { label: 1.0, value: 1.0 },
              { label: 1.5, value: 1.5 },
              { label: 2.0, value: 2.0 },
            ]}
            value={scale}
          />
          {addOnInfo.rotary?.split && (
            <>
              <div className={styles['sub-item-title']}>
                {t.split_setting} <QuestionCircleOutlined onClick={() => browser.open(t.split_setting_url)} />
              </div>
              <div className={styles['sub-items']}>
                <div className={styles.title}>
                  <label htmlFor="split">{t.split_size}</label>
                </div>
                <div className={styles.control}>
                  <UnitInput
                    addonAfter="mm"
                    className={styles.input}
                    disabled={rotaryDisabled}
                    id="split"
                    max={100}
                    min={0.01}
                    onChange={(val) => {
                      if (val) setSplit(val);
                    }}
                    precision={2}
                    size="small"
                    value={split}
                  />
                </div>
                <div className={styles.title}>
                  <label htmlFor="overlap">{t.overlap_size}</label>
                </div>
                <div className={styles.control}>
                  <UnitInput
                    addonAfter="mm"
                    className={styles.input}
                    disabled={rotaryDisabled}
                    id="overlap"
                    max={Math.min(5, split)}
                    min={0}
                    onChange={(val) => {
                      if (typeof val === 'number') setOverlap(val);
                    }}
                    precision={2}
                    size="small"
                    value={overlap}
                  />
                </div>
              </div>
            </>
          )}
          {(addOnInfo.rotary?.mirror || addOnInfo.rotary?.extendWorkarea) && (
            <div className={styles.row}>
              {addOnInfo.rotary.mirror && (
                <Checkbox
                  checked={mirror}
                  disabled={rotaryDisabled}
                  id="mirror"
                  onChange={(e) => setMirror(e.target.checked)}
                >
                  {t.mirror}
                </Checkbox>
              )}
              {addOnInfo.rotary.extendWorkarea && (
                <Checkbox
                  checked={extend}
                  disabled={rotaryDisabled}
                  id="extend"
                  onChange={(e) => setExtend(e.target.checked)}
                >
                  {t.extend_workarea}
                </Checkbox>
              )}
            </div>
          )}
        </div>
      </div>
    </DraggableModal>
  );
};

export default RotarySettings;

export const showRotarySettings = (initData?: RotaryInput, onDraft?: Props['onDraft']): void => {
  if (!isIdExist('rotary-settings')) {
    addDialogComponent(
      'rotary-settings',
      <RotarySettings initData={initData} onClose={() => popDialogById('rotary-settings')} onDraft={onDraft} />,
    );
  }
};
