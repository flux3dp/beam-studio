import React, { memo } from 'react';

import { QuestionCircleOutlined } from '@ant-design/icons';
import { Flex, Form, InputNumber, Slider } from 'antd';

import useI18n from '@core/helpers/useI18n';

import { useImageEditPanelStore } from '../../store';

import styles from './PanelContent.module.scss';
import ShapeSelect from './ShapeSelect';

const CornerRadius = ({ image }: { image?: SVGElement }): React.JSX.Element => {
  const { image_edit_panel: lang } = useI18n();
  const cornerRadius = useImageEditPanelStore((state) => state.cornerRadius);
  const setCornerRadius = useImageEditPanelStore((state) => state.setCornerRadius);

  // InputNumber clamps out-of-range text after its blur callback. Record
  // that final value now, so the subsequent preview cannot bypass history.
  const commit = (event: React.SyntheticEvent<HTMLInputElement>) => {
    const raw = event.currentTarget.value.trim();
    const value = raw && Number.isFinite(Number(raw)) ? Number(raw) : cornerRadius;

    setCornerRadius(Math.max(0, Math.min(100, value)), true);
  };

  return (
    <div className={styles.wrapper}>
      <div className={styles.title}>{lang.shape_mask.title}</div>
      {image && <ShapeSelect image={image} />}
      <Form layout="vertical">
        <Form.Item label={lang.rounded_corner.radius}>
          <Flex align="center" gap={12}>
            <Slider
              {...({ ariaLabelForHandle: lang.rounded_corner.radius } as object)}
              className={styles.slider}
              max={100}
              min={0}
              onChange={(val) => setCornerRadius(val, false)}
              onChangeComplete={(val) => setCornerRadius(val, true)}
              step={1}
              value={cornerRadius}
            />
            <InputNumber
              aria-label={lang.rounded_corner.radius}
              max={100}
              min={0}
              onBlur={commit}
              onChange={(val) => {
                if (val !== null) setCornerRadius(val, false);
              }}
              onPressEnter={commit}
              step={1}
              suffix="%"
              value={cornerRadius}
            />
          </Flex>
        </Form.Item>
      </Form>
      <div className={styles['hint-text']}>
        <QuestionCircleOutlined className={styles.icon} />
        <span>{lang.rounded_corner.description}</span>
      </div>
    </div>
  );
};

export default memo(CornerRadius);
