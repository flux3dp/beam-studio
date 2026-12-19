import React, { memo, useEffect, useMemo, useState } from 'react';

import { Button, ConfigProvider } from 'antd';
import classNames from 'classnames';

import { iconButtonTheme } from '@core/app/constants/antd-config';
import OptionPanelIcons from '@core/app/icons/option-panel/OptionPanelIcons';
import { useIsMobile } from '@core/app/stores/screenStore';
import type { FitTextAlign } from '@core/app/svgedit/text/textedit';
import { getFitTextAlign, setFitTextAlign } from '@core/app/svgedit/text/textedit';
import useI18n from '@core/helpers/useI18n';

import ObjectPanelItem from '../../../ObjectPanelItem';

import styles from './FitTextAlignBlock.module.scss';

interface Props {
  textElements: SVGTextElement[];
  vertical: boolean;
}

const getValue = (textElements: SVGTextElement[]): FitTextAlign | null => {
  const firstAlign = getFitTextAlign(textElements[0]);

  for (let i = 1; i < textElements.length; i++) {
    if (getFitTextAlign(textElements[i]) !== firstAlign) {
      return null;
    }
  }

  return firstAlign;
};

const FitTextAlignBlock = ({ textElements, vertical }: Props): React.ReactNode => {
  const {
    beambox,
    manual_config: { region },
  } = useI18n();
  const t = beambox.right_panel.object_panel.option_panel;

  const alignOptions: Array<{ Icon: React.ComponentType; title: string; value: FitTextAlign }> = useMemo(
    () => [
      { Icon: OptionPanelIcons.AlignLeft, title: vertical ? region.top : t.text_align_left, value: 'start' },
      { Icon: OptionPanelIcons.AlignCenter, title: t.text_align_center, value: 'middle' },
      { Icon: OptionPanelIcons.AlignRight, title: vertical ? region.bottom : t.text_align_right, value: 'end' },
      { Icon: OptionPanelIcons.Justify, title: t.text_align_justify, value: 'justify' },
    ],
    [t, vertical, region],
  );
  const isMobile = useIsMobile();
  const [currentAlign, setCurrentAlign] = useState(getValue(textElements));
  const handleClick = (align: FitTextAlign) => {
    textElements.forEach((textElement) => {
      setFitTextAlign(textElement, align);
    });
    setCurrentAlign(align);
  };

  useEffect(() => {
    setCurrentAlign(getValue(textElements));
  }, [textElements]);

  return (
    <ConfigProvider theme={iconButtonTheme}>
      <div className={styles.container}>
        {alignOptions.map(({ Icon, title, value }) =>
          isMobile ? (
            <ObjectPanelItem.Item
              content={
                <span className={vertical ? styles.vertical : undefined}>
                  <Icon />
                </span>
              }
              id={`fit-text-align-${value}`}
              isActive={currentAlign === value}
              key={value}
              label={title}
              onClick={() => handleClick(value)}
            />
          ) : (
            <Button
              className={classNames(styles.btn, { [styles.active]: currentAlign === value })}
              icon={
                <span className={vertical ? styles.vertical : undefined}>
                  <Icon />
                </span>
              }
              key={value}
              onClick={() => handleClick(value)}
              title={title}
              type="text"
            />
          ),
        )}
      </div>
    </ConfigProvider>
  );
};

export default memo(FitTextAlignBlock);
