import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import { PlusOutlined, QuestionCircleOutlined } from '@ant-design/icons';
import { Button, Divider, Form, InputNumber, Radio, Slider, Space, Switch, Tooltip } from 'antd';
import type { InputNumberProps } from 'antd';
import type { DefaultOptionType } from 'antd/es/select';
import { round } from 'remeda';
import { sprintf } from 'sprintf-js';

import {
  SCREW_LENGTH_INCH,
  SCREW_LENGTH_MM,
  SCREW_SIZE_INCH,
  SCREW_SIZE_MM,
  SHEET_THICKNESS_INCH,
  SHEET_THICKNESS_MM,
} from '@core/app/constants/boxgen-constants';
import { useBoxgenStore } from '@core/app/stores/boxgenStore';
import Select from '@core/app/widgets/AntdSelect';
import { boxInsets, prismFingerLimit, prismWarning } from '@core/helpers/boxgen/prism';
import { formatBound } from '@core/helpers/formatRange';
import useI18n from '@core/helpers/useI18n';
import type { IController } from '@core/interfaces/IBoxgen';

import styles from './Controller.module.scss';
import type { LengthUnit } from './useBoxgenWorkarea';
import useBoxgenWorkarea from './useBoxgenWorkarea';

const LengthInputItem = ({
  hidden,
  label,
  lengthUnit,
  max,
  min = 0,
  name,
  step = 1,
}: {
  hidden?: boolean;
  label: string;
  lengthUnit: LengthUnit;
  max?: number;
  min?: number;
  name: string;
  step?: number;
}) => {
  const { unit_input: tUnitInput } = useI18n();
  const { decimal, unit, unitRatio } = lengthUnit;
  // the number last typed, in mm: InputNumber pulls an out-of-range value back into range on blur without a word
  const typed = useRef<null | number>(null);
  const [notice, setNotice] = useState<string | undefined>(undefined);
  // Both keep their identity between renders: InputNumber puts the committed value back in the field
  // whenever it is handed a new formatter, which wiped what was being typed as soon as a render came
  // in the middle of it (the note below clearing, or the first digit reaching the store)
  const formatter = useCallback<NonNullable<InputNumberProps<number>['formatter']>>(
    (value, { input, userTyping }) => (userTyping ? input : (Number(value) / unitRatio).toFixed(decimal)),
    [decimal, unitRatio],
  );
  const parser = useCallback((text?: string) => Number(text) * unitRatio, [unitRatio]);

  const explainClamp = () => {
    const value = typed.current;

    typed.current = null;

    if (value === null || Number.isNaN(value)) return;

    // the note sits under one of three narrow fields: the number and its unit stay on one line
    const format = (limit: number) =>
      formatBound(limit, { decimal, isInch: unit === 'inch', unit }).replace(' ', '\u00A0');

    if (max !== undefined && value > max) {
      setNotice(sprintf(tUnitInput.adjusted_to_maximum, { value: format(max) }));
    } else if (value < min) {
      setNotice(sprintf(tUnitInput.adjusted_to_minimum, { value: format(min) }));
    }
  };

  return (
    <Form.Item help={notice} hidden={hidden} label={label} name={name} validateStatus={notice ? 'warning' : undefined}>
      <InputNumber<number>
        addonAfter={unit}
        className={styles['number-input']}
        formatter={formatter}
        max={max}
        min={min}
        onBlur={explainClamp}
        onInput={(text) => {
          setNotice(undefined);
          typed.current = text.trim() === '' ? null : Number(text) * unitRatio;
        }}
        onPressEnter={explainClamp}
        parser={parser}
        step={step * unitRatio}
        type="number"
      />
    </Form.Item>
  );
};

function formValues(data: IController) {
  if (data.volume === 'outer') return data;

  const inset = boxInsets(data);

  return {
    ...data,
    depth: data.sides === undefined ? data.depth - inset.width : data.depth,
    height: data.height - inset.height,
    width: data.width - inset.width,
  };
}

const Controller = (): React.JSX.Element => {
  const { boxgen: lang, global: tGlobal } = useI18n();
  const { boxData, setBoxData } = useBoxgenStore();
  const { lengthUnit, workarea } = useBoxgenWorkarea();
  const polygon = boxData.sides !== undefined;
  const warning = prismWarning(boxData, workarea);
  const longSideLimit = Math.max(workarea.canvasWidth, workarea.canvasHeight);
  const shortSideLimit = Math.min(workarea.canvasWidth, workarea.canvasHeight);
  const { decimal, unit, unitRatio } = lengthUnit;
  const isMM = unit === 'mm';

  const [customThickness, setCustomThickness] = useState(0);
  const [thicknessOptions, setOptions] = useState<DefaultOptionType[]>([]);
  const [jointWarning, setJointWarning] = useState<string | undefined>(undefined);
  const canAddCustomThickness = useMemo(() => {
    if (customThickness <= 0) return false;

    return !thicknessOptions.some((option) => option.value === round(customThickness * unitRatio, 3));
  }, [customThickness, thicknessOptions, unitRatio]);

  const screwSizes = isMM ? SCREW_SIZE_MM : SCREW_SIZE_INCH;
  const screwLens = isMM ? SCREW_LENGTH_MM : SCREW_LENGTH_INCH;

  useEffect(() => {
    setOptions(isMM ? SHEET_THICKNESS_MM : SHEET_THICKNESS_INCH);
  }, [isMM]);

  const maxTSlotCount = useMemo(
    () => Math.floor(Math.min(boxData.width, boxData.height, boxData.depth) / 30),
    [boxData],
  );
  const maxTeethLength = useMemo(() => {
    if (polygon) return prismFingerLimit(boxData) || boxData.teethLength || 4;

    return Math.min(boxData.width, boxData.height, boxData.depth) - boxData.sheetThickness * 2 - 5;
  }, [boxData, polygon]);

  const [form] = Form.useForm();

  const onValuesChange = (): void => {
    setJointWarning(undefined);

    const fields: IController = form.getFieldsValue(true);
    let { depth, height, joint, teethLength, tSlotCount, width } = fields;

    if (fields.volume === 'inner') {
      const inset = boxInsets(fields);

      width += inset.width;
      height += inset.height;
      depth += inset.width;
    }

    if (fields.sides !== undefined) depth = width / Math.sin(Math.PI / fields.sides);

    if (joint === 't-slot') {
      if (maxTSlotCount < 1) {
        joint = 'edge';
        form.setFieldValue('joint', joint);
        setJointWarning(lang.tSlot_warning);
      } else {
        tSlotCount = Math.min(Math.max(tSlotCount, 1), maxTSlotCount);
        form.setFieldValue('tSlotCount', tSlotCount);
        teethLength = Math.min(width, height, depth) / (tSlotCount * 2 + 1);
        form.setFieldValue('teethLength', teethLength);
      }
    } else if (joint === 'finger') {
      if (polygon) {
        const limit = prismFingerLimit({ ...fields, height, width });

        if (limit && teethLength > limit) {
          teethLength = limit;
          form.setFieldValue('teethLength', teethLength);
        }
      } else if (maxTeethLength < 1) {
        joint = 'edge';
        form.setFieldValue('joint', joint);
        setJointWarning(lang.finger_warning);
      } else {
        teethLength = Math.min(teethLength, maxTeethLength);
        form.setFieldValue('teethLength', teethLength);
      }
    }

    if (joint === 'edge') {
      teethLength = Math.max(width, height, depth);
    }

    const newData = {
      ...fields,
      depth,
      height,
      joint,
      teethLength,
      tSlotCount,
      width,
    };

    setBoxData(newData);
  };

  useEffect(() => {
    const { joint, tSlotCount }: IController = form.getFieldsValue(true);

    if (joint === 't-slot' && (maxTSlotCount < 1 || tSlotCount > maxTSlotCount)) {
      onValuesChange();
    }
    // eslint-disable-next-line hooks/exhaustive-deps
  }, [maxTSlotCount]);

  useEffect(() => {
    const { joint, teethLength }: IController = form.getFieldsValue(true);

    if (!polygon && joint === 'finger' && (maxTeethLength < 1 || teethLength > maxTeethLength)) {
      onValuesChange();
    }
    // eslint-disable-next-line hooks/exhaustive-deps
  }, [maxTeethLength]);

  const addThicknessOptions = () => {
    if (!canAddCustomThickness) return;

    setOptions([
      ...thicknessOptions,
      {
        label: `${+customThickness.toFixed(decimal)} ${unit}`,
        value: round(customThickness * unitRatio, 3),
      },
    ]);
  };

  const width = (workarea.canvasWidth / unitRatio).toFixed(isMM ? 0 : 2);
  const height = (workarea.canvasHeight / unitRatio).toFixed(isMM ? 0 : 2);

  return (
    <div className={styles.controller}>
      <div className={styles.workarea}>
        <Tooltip
          arrow={{ pointAtCenter: true }}
          placement="bottomLeft"
          title={sprintf(
            lang.max_dimension_tooltip,
            `${(longSideLimit / unitRatio).toFixed(isMM ? 0 : 2)}${unit}`,
            `${(shortSideLimit / unitRatio).toFixed(isMM ? 0 : 2)}${unit}`,
          )}
        >
          <QuestionCircleOutlined className={styles.icon} />
        </Tooltip>
        <span>
          {lang.workarea} : {workarea.label}{' '}
          <span className={styles.dimensions}>{`(${width} × ${height}\u00A0${unit})`}</span>
        </span>
      </div>
      <Form
        className={styles.form}
        form={form}
        initialValues={formValues(boxData)}
        layout="vertical"
        onValuesChange={onValuesChange}
      >
        <Form.Item label={lang.volume} name="volume">
          <Radio.Group>
            <Radio.Button value="outer">{lang.outer}</Radio.Button>
            <Radio.Button value="inner">{lang.inner}</Radio.Button>
          </Radio.Group>
        </Form.Item>
        <Form.Item className={styles.toggle} label={lang.cover} name="cover" valuePropName="checked">
          <Switch />
        </Form.Item>
        <div className={styles.dimensionsGroup}>
          {polygon && (
            <Form.Item label={lang.sides} name="sides">
              <Select options={Array.from({ length: 10 }, (_, i) => ({ label: String(i + 3), value: i + 3 }))} />
            </Form.Item>
          )}
          <LengthInputItem
            label={polygon ? lang.side_length : tGlobal.width}
            lengthUnit={lengthUnit}
            max={longSideLimit}
            min={1}
            name="width"
          />
          <LengthInputItem label={tGlobal.height} lengthUnit={lengthUnit} max={shortSideLimit} min={1} name="height" />
          {!polygon && (
            <LengthInputItem label={lang.depth} lengthUnit={lengthUnit} max={shortSideLimit} min={1} name="depth" />
          )}
        </div>
        {warning && (
          <div className={styles.warning} role="alert">
            {lang[warning]}
          </div>
        )}
        <Form.Item label={lang.thickness} name="sheetThickness">
          <Select
            dropdownRender={(menu) => (
              <>
                {menu}
                <Divider className={styles.divider} />
                <Space className={styles['thickness-editor']} onKeyDown={(e) => e.stopPropagation()}>
                  <InputNumber<number>
                    addonAfter={unit}
                    defaultValue={customThickness}
                    min={0}
                    onChange={(v) => {
                      if (v !== null) setCustomThickness(v);
                    }}
                    onPressEnter={addThicknessOptions}
                    type="number"
                    width={60}
                  />
                  <Button
                    disabled={!canAddCustomThickness}
                    icon={<PlusOutlined />}
                    onClick={addThicknessOptions}
                    type="text"
                  >
                    {lang.add_option}
                  </Button>
                </Space>
              </>
            )}
            options={thicknessOptions}
            popupMatchSelectWidth={false}
          />
        </Form.Item>
        <Form.Item
          help={jointWarning}
          label={lang.joints}
          name="joint"
          validateStatus={jointWarning ? 'warning' : undefined}
        >
          <Select
            options={[
              { label: lang.edge, value: 'edge' },
              { disabled: !polygon && maxTeethLength < 1, label: lang.finger, value: 'finger' },
              ...(polygon ? [] : [{ disabled: maxTSlotCount < 1, label: lang.tSlot, value: 't-slot' }]),
            ]}
          />
        </Form.Item>

        <Form.Item hidden={boxData.joint !== 'finger'} htmlFor="teethLength" label={lang.finger_length}>
          <div className={styles.teethLengthControls}>
            <Form.Item name="teethLength" noStyle>
              <Slider
                max={maxTeethLength}
                min={maxTeethLength === 1 ? 0 : 1}
                step={0.1 * unitRatio}
                tooltip={{
                  formatter: (val?: number) => (val! / unitRatio).toFixed(decimal + 1),
                }}
              />
            </Form.Item>
            <LengthInputItem
              hidden={boxData.joint !== 'finger'}
              label=""
              lengthUnit={lengthUnit}
              max={maxTeethLength}
              min={1}
              name="teethLength"
              step={0.1}
            />
          </div>
        </Form.Item>

        <Form.Item
          hidden={boxData.joint !== 't-slot'}
          label={lang.tCount}
          name="tSlotCount"
          tooltip={lang.tCount_tooltip}
        >
          <Slider disabled={maxTSlotCount === 1} max={maxTSlotCount} min={maxTSlotCount === 1 ? 0 : 1} step={1} />
        </Form.Item>
        <Form.Item hidden={boxData.joint !== 't-slot'} label={lang.tDiameter} name="tSlotDiameter">
          <Select options={screwSizes} />
        </Form.Item>
        <Form.Item hidden={boxData.joint !== 't-slot'} label={lang.tLength} name="tSlotLength">
          <Select options={screwLens} />
        </Form.Item>
        {polygon && boxData.sides !== 4 && <div className={styles.hint}>{lang.polygon_joint_hint}</div>}
      </Form>
    </div>
  );
};

export default Controller;
