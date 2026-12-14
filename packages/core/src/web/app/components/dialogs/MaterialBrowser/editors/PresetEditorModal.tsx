import React, { useEffect, useState } from 'react';

import { Col, Form, Input, InputNumber, Modal, Row } from 'antd';
import { match } from 'ts-pattern';

import { type LayerModuleType, printingModules } from '@core/app/constants/layer-module/layer-modules';
import { defaultEngraveDpiOptions, dpiValueMap, valueDpiMap } from '@core/app/constants/resolutions';
import type { EngraveDpiValue } from '@core/app/constants/resolutions';
import { useMaterialStore } from '@core/app/stores/materialStore';
import { generateUserId } from '@core/app/stores/materialStore/utils';
import { useStorageStore } from '@core/app/stores/storageStore';
import Select from '@core/app/widgets/AntdSelect';
import type { ResolvedPresetRow } from '@core/helpers/api/material-catalog/selectors';
import { resolvePresetOverlay } from '@core/helpers/api/material-catalog/utils';
import { isPromarkUV } from '@core/helpers/layer/layer-config-helper';
import { uvFrequencyToPower, uvPowerToFrequency } from '@core/helpers/layer/uvPowerFrequency';
import units from '@core/helpers/units';
import useI18n from '@core/helpers/useI18n';
import type { PresetModel } from '@core/interfaces/ILayerConfig';
import type { Material, PresetValues } from '@core/interfaces/IMaterial';

import { useMaterialBrowserStore } from '../useMaterialBrowserStore';
import { getVariantTargetOptions } from '../utils/materialTargetOptions';

import styles from './PresetEditorModal.module.scss';

const round = (value: number) => Math.round(value * 10) / 10;

interface FormValues {
  dottingTime?: number;
  dpi?: EngraveDpiValue;
  fillInterval?: number;
  frequency?: number;
  ink?: number;
  multipass?: number;
  name: string;
  power?: number;
  pulseWidth?: number;
  repeat?: number;
  speed?: number;
}

interface PresetEditorModalProps {
  /** The row being edited (edit mode); undefined for a new manual preset */
  editingRow?: ResolvedPresetRow;
  /** The material the preset is created under (add mode); provides the variant options */
  material?: Material;
  model: PresetModel;
  module: LayerModuleType;
}

const PresetEditorModal = ({
  editingRow,
  material,
  model,
  module,
}: PresetEditorModalProps): null | React.JSX.Element => {
  const t = useI18n().beambox.material_browser;
  const tGlobal = useI18n().global;
  const laserPanelLang = useI18n().beambox.right_panel.laser_panel;
  const [form] = Form.useForm<FormValues>();
  const { closeEditors, presetEditor } = useMaterialBrowserStore();
  const materialStore = useMaterialStore();
  const { addPreset, updatePreset } = materialStore;
  // '' = whole material; otherwise a variant id
  const [variantTarget, setVariantTarget] = useState('');
  const variantOptions = material ? getVariantTargetOptions(material, model, module, materialStore) : [];

  const isPrinting = printingModules.has(module);
  const isPromark = model.startsWith('fpm1_');
  const isMopa = model.startsWith('fpm1_1');
  const isEdit = presetEditor.mode === 'edit';
  // Speed is stored in mm/s and shown in the user's unit, like SpeedBlock and the preset list
  const isInch = useStorageStore((state) => state.isInch);
  const shownSpeed = (speed: number | undefined) =>
    isInch && speed !== undefined ? units.convertUnit(speed, 'inch', 'mm', 2) : speed;
  const storedSpeed = isEdit ? editingRow?.values.speed : 10;
  // On Promark UV the power stands for a frequency (uvPowerFrequency.ts) and wins when applied,
  // so the two fields move together, as they do in the layer panel
  const isUV = isPromark && isPromarkUV();
  const linkUvFields = ({ frequency, power }: Partial<FormValues>) => {
    if (!isUV) return;

    if (typeof frequency === 'number') form.setFieldValue('power', round(uvFrequencyToPower(frequency)));
    else if (typeof power === 'number') form.setFieldValue('frequency', round(uvPowerToFrequency(power)));
  };

  // Numeric fields per machine context (same branching as getPresetDisplayParams)
  const laserFields = [
    { label: laserPanelLang.strength, max: 100, min: 0, name: 'power' },
    { addonAfter: isInch ? 'in/s' : 'mm/s', label: laserPanelLang.speed, min: 0, name: 'speed' },
    { label: laserPanelLang.repeat, min: 1, name: 'repeat' },
  ];
  const numberFields = match({ isMopa, isPrinting, isPromark })
    .with({ isPrinting: true }, () => [
      { label: laserPanelLang.ink_saturation, min: 0, name: 'ink' },
      { label: laserPanelLang.print_multipass, min: 1, name: 'multipass' },
      { label: laserPanelLang.repeat, min: 1, name: 'repeat' },
    ])
    .with({ isMopa: true, isPromark: true }, () => [
      ...laserFields,
      { label: laserPanelLang.pulse_width, min: 0, name: 'pulseWidth' },
      { label: laserPanelLang.frequency, min: 0, name: 'frequency' },
    ])
    .with({ isPromark: true }, () => [
      ...laserFields,
      { label: laserPanelLang.dottingTime, min: 0, name: 'dottingTime' },
      { label: laserPanelLang.fill_interval, min: 0.0001, name: 'fillInterval', step: 0.001 },
      { label: laserPanelLang.frequency, min: 0, name: 'frequency' },
    ])
    .otherwise(() => laserFields);

  useEffect(() => {
    if (!presetEditor.open) return;

    setVariantTarget(presetEditor.variantId ?? '');

    if (isEdit && editingRow) {
      const { values } = editingRow;

      form.setFieldsValue({
        dottingTime: values.dottingTime,
        dpi: values.dpi ? dpiValueMap[values.dpi] : undefined,
        fillInterval: values.fillInterval,
        frequency: values.frequency,
        ink: values.ink,
        multipass: values.multipass,
        name: editingRow.displayName,
        power: values.power,
        pulseWidth: values.pulseWidth,
        repeat: values.repeat,
        speed: shownSpeed(values.speed),
      });
    } else {
      form.resetFields();
      form.setFieldsValue(
        isPrinting
          ? { ink: 3, multipass: 3, name: '', repeat: 1 }
          : {
              dpi: 250,
              name: '',
              power: 50,
              repeat: 1,
              speed: shownSpeed(10),
              ...(isUV && { frequency: round(uvPowerToFrequency(50)) }),
            },
      );
    }
    // eslint-disable-next-line hooks/exhaustive-deps
  }, [presetEditor.open]);

  if (!presetEditor.open) return null;

  const handleOk = async () => {
    const { dpi, name, ...raw } = await form.validateFields();
    // A cleared field is dropped, except on the user's own preset, where undefined tells the
    // store to remove the value (a catalog edit falls back to the default instead)
    const isUserEdit = isEdit && editingRow?.preset.origin === 'user';
    const values: PresetValues & { name?: string } = Object.fromEntries(
      Object.entries(raw)
        .map(([key, value]) => [key, value ?? undefined])
        .filter(([, value]) => isUserEdit || value !== undefined),
    );

    if (dpi !== undefined && !isPrinting) values.dpi = valueDpiMap[dpi];

    if (isInch && values.speed !== undefined) {
      // An untouched field keeps the stored value: converting 0.39 in/s back would turn 10 mm/s into 9.9
      values.speed =
        values.speed === shownSpeed(storedSpeed) ? storedSpeed : units.convertUnit(values.speed, 'mm', 'inch', 1);
    }

    if (isEdit && editingRow) {
      // User presets write back to the cell this context resolves from; defaults
      // become [Customized] overlays at the context cell.
      // A catalog name left as shown is not a rename: storing it would freeze the language and
      // the "- 250 DPI" suffix it had when the editor opened
      const { displayName, preset, presetId } = editingRow;
      const isRenamed =
        preset.origin === 'user' ||
        name !== displayName ||
        Boolean(resolvePresetOverlay(materialStore.presetOverrides, presetId, model, module)?.name);

      updatePreset(presetId, model, `${module}`, { ...values, ...(isRenamed && { name }) });
    } else if (presetEditor.materialId) {
      addPreset(presetEditor.materialId, {
        id: generateUserId(),
        name,
        origin: 'user',
        settings: { '*': { [`${module}`]: values } },
        ...(variantTarget && { variantId: variantTarget }),
      });
    }

    closeEditors();
  };

  return (
    <Modal
      cancelText={tGlobal.cancel}
      okText={isEdit ? t.preset_editor.title_edit : t.preset_editor.title_new}
      onCancel={closeEditors}
      onOk={handleOk}
      open
      title={isEdit ? t.preset_editor.title_edit : t.preset_editor.title_new}
      width={480}
    >
      <Form form={form} layout="vertical" onValuesChange={linkUvFields}>
        <Form.Item
          label={t.preset_editor.name}
          name="name"
          rules={[{ message: t.preset_editor.name_required, required: true }]}
        >
          <Input />
        </Form.Item>
        {!isEdit && variantOptions.length > 0 && (
          <Form.Item label={t.thickness}>
            <Select onChange={setVariantTarget} options={variantOptions} value={variantTarget} />
          </Form.Item>
        )}
        <Row gutter={12}>
          {numberFields.map(({ label, name, ...inputProps }) => (
            <Col key={name} span={8}>
              <Form.Item label={label} name={name}>
                <InputNumber {...inputProps} className={styles.field} />
              </Form.Item>
            </Col>
          ))}
          {!isPrinting && !isPromark && (
            <Col span={8}>
              <Form.Item label="DPI" name="dpi">
                <Select
                  options={defaultEngraveDpiOptions.map((option) => ({
                    label: `${dpiValueMap[option]} DPI`,
                    value: dpiValueMap[option],
                  }))}
                />
              </Form.Item>
            </Col>
          )}
        </Row>
      </Form>
    </Modal>
  );
};

export default PresetEditorModal;
