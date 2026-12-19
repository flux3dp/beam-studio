import React, { useMemo, useRef, useState } from 'react';

import { PlusOutlined, QuestionCircleOutlined } from '@ant-design/icons';
import { Button, Divider, Form, InputNumber, Radio, Slider, Space, Switch, Tooltip } from 'antd';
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
import useI18n from '@core/helpers/useI18n';
import type { IController } from '@core/interfaces/IBoxgen';

import styles from './Controller.module.scss';
import LengthInputItem from './LengthInputItem';
import useBoxgenWorkarea from './useBoxgenWorkarea';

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

// Stock is stored to 0.001 mm. Show enough decimals to distinguish adjacent
// stored values in either unit, including after switching box type.
const stockOption = (value: number, unit: string, unitRatio: number) => ({
  label: `${+(value / unitRatio).toFixed(unit === 'mm' ? 3 : 5)} ${unit}`,
  value,
});

function boxFingerLimit(data: IController) {
  const inset = boxInsets(data);

  return Math.min(data.width - inset.width, data.depth - inset.width, data.height - inset.height) - 5;
}

interface BoxFormProps {
  addStock: (thickness: number) => void;
  stock: number[];
}

const BoxForm = ({ addStock, stock }: BoxFormProps): React.JSX.Element => {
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
  const thicknessOptions = useMemo(() => {
    const defaults = isMM ? SHEET_THICKNESS_MM : SHEET_THICKNESS_INCH;

    return [...defaults, ...stock.map((value) => stockOption(value, unit, unitRatio))];
  }, [isMM, stock, unit, unitRatio]);
  const [jointWarning, setJointWarning] = useState<string | undefined>(undefined);
  const canAddCustomThickness = useMemo(() => {
    if (
      round(customThickness * unitRatio, 3) <= 0 ||
      boxData.sheetThickness === round(customThickness * unitRatio, 3)
    ) {
      return false;
    }

    return !thicknessOptions.some((option) => option.value === round(customThickness * unitRatio, 3));
  }, [boxData.sheetThickness, customThickness, thicknessOptions, unitRatio]);

  const screwSizes = isMM ? SCREW_SIZE_MM : SCREW_SIZE_INCH;
  const screwLens = isMM ? SCREW_LENGTH_MM : SCREW_LENGTH_INCH;

  // Switching box type remounts the form, but its selected stock is stored in mm.
  const stockOptions = useMemo(() => {
    const value = boxData.sheetThickness;

    if (thicknessOptions.some((option) => option.value === value)) return thicknessOptions;

    return [...thicknessOptions, stockOption(value, unit, unitRatio)];
  }, [boxData.sheetThickness, thicknessOptions, unitRatio, unit]);

  const maxTSlotCount = useMemo(
    () => Math.floor(Math.min(boxData.width, boxData.height, boxData.depth) / 30),
    [boxData],
  );
  const maxTeethLength = useMemo(() => {
    if (polygon) return prismFingerLimit(boxData) || boxData.teethLength || 4;

    return boxFingerLimit(boxData);
  }, [boxData, polygon]);

  const [form] = Form.useForm();

  const editingDimension = useRef(false);

  const onValuesChange = (): void => {
    // A partial dimension (e.g. the first digit of 125) can force an
    // irreversible switch to butt joints. Validate the finished edit.
    if (editingDimension.current) return;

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

    const shortest = Math.min(width, height, depth);
    const slotLimit = Math.floor(shortest / 30);
    const fingerLimit = boxFingerLimit({ ...fields, depth, height, width });

    if (joint === 't-slot') {
      if (slotLimit < 1) {
        joint = 'edge';
        form.setFieldValue('joint', joint);
        setJointWarning(lang.tSlot_warning);
      } else {
        tSlotCount = Math.min(Math.max(tSlotCount, 1), slotLimit);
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
      } else if (fingerLimit < 1) {
        joint = 'edge';
        form.setFieldValue('joint', joint);
        setJointWarning(lang.finger_warning);
      } else {
        teethLength = Math.min(Math.max(teethLength, 1), fingerLimit);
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

  const dimensionEvents = {
    onCommit: () => {
      editingDimension.current = false;
      onValuesChange();
    },
    onFocus: () => {
      editingDimension.current = true;
    },
  };

  const addThicknessOptions = () => {
    if (!canAddCustomThickness) return;

    addStock(round(customThickness * unitRatio, 3));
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
            {...dimensionEvents}
            label={polygon ? lang.side_length : tGlobal.width}
            lengthUnit={lengthUnit}
            max={longSideLimit}
            min={1}
            name="width"
          />
          <LengthInputItem
            {...dimensionEvents}
            label={tGlobal.height}
            lengthUnit={lengthUnit}
            max={shortSideLimit}
            min={1}
            name="height"
          />
          {!polygon && (
            <LengthInputItem
              {...dimensionEvents}
              label={lang.depth}
              lengthUnit={lengthUnit}
              max={shortSideLimit}
              min={1}
              name="depth"
            />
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
                      setCustomThickness(v ?? 0);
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
            options={stockOptions}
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
                disabled={maxTeethLength <= 1}
                max={maxTeethLength}
                min={maxTeethLength === 1 ? 0 : 1}
                step={0.01}
                tooltip={{
                  formatter: (val?: number) => (val! / unitRatio).toFixed(decimal),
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

// Form fields are specific to the box type. The stock list belongs to the entire dialog.
const Controller = (): React.JSX.Element => {
  const { boxData } = useBoxgenStore();
  const [stock, setStock] = useState<number[]>([]);

  return (
    <BoxForm
      addStock={(value) => setStock((prev) => [...prev, value])}
      key={boxData.sides === undefined ? 'box' : 'prism'}
      stock={stock}
    />
  );
};

export default Controller;
