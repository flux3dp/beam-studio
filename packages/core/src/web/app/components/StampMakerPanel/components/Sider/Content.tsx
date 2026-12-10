import React, { useEffect } from 'react';

import { Button, Flex, Form, Switch } from 'antd';

import UnitInput from '@core/app/widgets/UnitInput';
import useI18n from '@core/helpers/useI18n';
import browser from '@core/implementations/browser';

import { useStampMakerPanelStore } from '../../store';

import styles from './Content.module.scss';

export default function Content(): React.JSX.Element {
  const { stamp_maker_panel } = useI18n();
  const { bevelRadius, horizontalFlip, isInverted, setBevelRadius, setHorizontalFlip, toggleInvert } =
    useStampMakerPanelStore();
  const handleToggleFlip = () => setHorizontalFlip(!horizontalFlip);

  // Initialize bevel radius to 0.35 on mount as default value
  useEffect(() => {
    setBevelRadius(0.35);
    // eslint-disable-next-line hooks/exhaustive-deps
  }, []);

  return (
    <div className={styles.wrapper}>
      <Form layout="horizontal">
        <Button className={styles.link} onClick={() => browser.open(stamp_maker_panel.how_to.url)} type="link">
          {stamp_maker_panel.how_to.text}
        </Button>
        <Form.Item label={stamp_maker_panel.invert}>
          <Flex align="center" gap={8}>
            <Switch checked={isInverted()} onChange={toggleInvert} />
          </Flex>
        </Form.Item>
        <Form.Item label={stamp_maker_panel.horizontal_flip}>
          <Flex align="center" gap={8}>
            <Switch checked={horizontalFlip} onChange={handleToggleFlip} />
          </Flex>
        </Form.Item>
        <Form.Item label={stamp_maker_panel.bevel_radius} layout="vertical">
          <Flex justify="space-between">
            <UnitInput
              addonAfter="mm"
              max={10}
              min={0}
              onChange={(value) => {
                if (value !== null) {
                  setBevelRadius(value);
                }
              }}
              precision={2}
              step={0.1}
              value={bevelRadius}
            />
          </Flex>
        </Form.Item>
      </Form>
    </div>
  );
}
