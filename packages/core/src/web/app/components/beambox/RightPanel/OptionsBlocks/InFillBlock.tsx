import React, { useEffect, useState } from 'react';

import { Button, ConfigProvider, Switch } from 'antd';
import classNames from 'classnames';

import { iconButtonTheme } from '@core/app/constants/antd-config';
import OptionPanelIcons from '@core/app/icons/option-panel/OptionPanelIcons';
import { useIsMobile } from '@core/app/stores/screenStore';
import layerManager from '@core/app/svgedit/layer/layerManager';
import useDidUpdateEffect from '@core/helpers/hooks/useDidUpdateEffect';
import { getSVGAsync } from '@core/helpers/svg-editor-helper';
import useI18n from '@core/helpers/useI18n';
import type ISVGCanvas from '@core/interfaces/ISVGCanvas';

import HintTooltip from '../HintTooltip';
import ObjectPanelItem from '../ObjectPanelItem';

import styles from './InFillBlock.module.scss';
import SelectionSwitch from './SelectionSwitch';

let svgCanvas: ISVGCanvas;

getSVGAsync((globalSVG) => {
  svgCanvas = globalSVG.Canvas;
});

interface Props {
  elems: Element[];
  id?: string;
  label?: string;
  /**
   * row: the shapes' bucket, label and switch. text: the text panel's own controls, which share a row
   * with spacing and direction: the bucket button alone, a labelled switch on a text path, the
   * panel item on mobile
   */
  variant?: 'row' | 'text';
}

const InFillBlock = ({ elems, id = 'infill', label, variant = 'row' }: Props): React.ReactNode => {
  const lang = useI18n().beambox.right_panel.object_panel.option_panel;
  const isMobile = useIsMobile();
  const calculateFillInfo = (elements: Element[]) => {
    let isFillable = elements.length > 0;
    let isAllFilled = true;
    let isAnyFilled = false;

    for (const element of elements) {
      const hiddenGuide =
        element.localName === 'path' &&
        element.getAttribute('display') === 'none' &&
        !!element.closest('g[data-textpath-g]');

      isFillable = !hiddenGuide && svgCanvas.isElemFillable(element);

      if (!isFillable) break;

      const { isAllFilled: subIsAllFilled, isAnyFilled: subIsAnyFilled } = svgCanvas.calcElemFilledInfo(element);

      isAllFilled = isAllFilled && subIsAllFilled;
      isAnyFilled = isAnyFilled || subIsAnyFilled;
    }

    return {
      isAllFilled,
      isAnyFilled,
      isFillable,
    };
  };
  const [fillInfo, setFillInfo] = useState(() => calculateFillInfo(elems));
  const { isAllFilled, isAnyFilled, isFillable } = fillInfo;

  useDidUpdateEffect(() => {
    setFillInfo(calculateFillInfo(elems));
  }, [elems]);

  useEffect(() => {
    const observer = new MutationObserver(() => setFillInfo(calculateFillInfo(elems)));

    elems.forEach((element) => observer.observe(element, { attributeFilter: ['fill', 'fill-opacity'], subtree: true }));

    return () => observer.disconnect();
  }, [elems]);

  if (!isFillable) {
    return null;
  }

  const onClick = () => {
    if (isAnyFilled) {
      svgCanvas.setElemsUnfill(elems);
    } else {
      svgCanvas.setElemsFill(elems);
    }

    setFillInfo((prev) => ({
      ...prev,
      isAllFilled: !isAnyFilled,
      isAnyFilled: !isAnyFilled,
    }));
    layerManager.checkVector();
  };

  const isPartiallyFilled = isAnyFilled && !isAllFilled;

  if (variant === 'text') {
    if (isMobile) {
      return (
        <ObjectPanelItem.Item
          content={<Switch checked={isAnyFilled} />}
          id={id}
          label={label || lang.fill}
          onClick={onClick}
        />
      );
    }

    if (label) {
      return (
        <div className={styles['option-block']}>
          <div className={styles['option-label']}>{label}</div>
          <HintTooltip className={styles['tooltip-wrapper']} inline title={lang.fill_desc}>
            <Switch
              aria-description={lang.fill_desc}
              aria-label={label}
              checked={isAnyFilled}
              onClick={onClick}
              size="small"
            />
          </HintTooltip>
        </div>
      );
    }

    return (
      <ConfigProvider theme={iconButtonTheme}>
        <HintTooltip className={styles['tooltip-wrapper']} inline title={lang.fill_desc}>
          <Button
            aria-description={lang.fill_desc}
            aria-label={lang.fill}
            aria-pressed={isPartiallyFilled ? 'mixed' : isAllFilled}
            className={classNames({ [styles.filled]: isAllFilled, [styles.mixed]: isPartiallyFilled })}
            icon={isPartiallyFilled ? <OptionPanelIcons.InfillPartial /> : <OptionPanelIcons.Infill />}
            id={id}
            onClick={onClick}
            type="text"
          />
        </HintTooltip>
      </ConfigProvider>
    );
  }

  const control = (
    <SelectionSwitch
      aria-description={lang.fill_desc}
      aria-label={label || lang.fill}
      checked={isAnyFilled}
      id={id}
      mixed={isPartiallyFilled}
      onChange={onClick}
    />
  );

  return (
    <div className={styles.row}>
      <label className={styles.label} htmlFor={id}>
        {isPartiallyFilled ? <OptionPanelIcons.InfillPartial /> : <OptionPanelIcons.Infill />}
        {label || lang.fill}
      </label>
      {isMobile ? (
        control
      ) : (
        <HintTooltip className={styles.control} inline title={lang.fill_desc}>
          {control}
        </HintTooltip>
      )}
    </div>
  );
};

export default InFillBlock;
