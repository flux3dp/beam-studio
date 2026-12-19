import React, { use, useEffect, useState } from 'react';

import Constant from '@core/app/actions/beambox/constant';
import OptionPanelIcons from '@core/app/icons/option-panel/OptionPanelIcons';
import { useIsMobile } from '@core/app/stores/screenStore';
import { useStorageStore } from '@core/app/stores/storageStore';
import { changeElementsAttribute } from '@core/app/svgedit/history/changeAttribute';
import { rectangleScale } from '@core/app/svgedit/transform/shapeFrame';
import { svgLength } from '@core/app/svgedit/transform/svgLength';
import { getSVGAsync } from '@core/helpers/svg-editor-helper';
import useI18n from '@core/helpers/useI18n';
import type ISVGCanvas from '@core/interfaces/ISVGCanvas';

import { ObjectPanelContext } from '../contexts/ObjectPanelContext';
import ObjectPanelController from '../contexts/ObjectPanelController';
import ObjectPanelItem from '../ObjectPanelItem';

import OptionsInput from './OptionsInput';
import styles from './RectOptions.module.scss';

let svgCanvas: ISVGCanvas;

getSVGAsync((globalSVG) => {
  svgCanvas = globalSVG.Canvas;
});

interface Props {
  elem: Element;
  roundedCorner?: { onChange: (valueMm: number) => void; valueMm: number };
}

function RectOptions({ elem, roundedCorner }: Props): React.JSX.Element {
  const lang = useI18n().beambox.right_panel.object_panel.option_panel;
  const isMobile = useIsMobile();
  const { dimensionValuesRef, updateDimensionValues } = use(ObjectPanelContext);
  const { rx: dimensionValuesRx } = dimensionValuesRef.current;
  const isInch = useStorageStore((state) => state.isInch);
  const [rx, setRx] = useState(roundedCorner ? roundedCorner.valueMm * Constant.dpmm : dimensionValuesRx || 0);

  useEffect(() => {
    setRx(roundedCorner ? roundedCorner.valueMm * Constant.dpmm : dimensionValuesRx || 0);
  }, [dimensionValuesRx, roundedCorner]);

  // A single radius must fit both axes. SVG otherwise clips rx and ry independently.
  const getMaxRadius = (scale = rectangleScale(elem as SVGElement)) => {
    if (roundedCorner || !elem) return undefined;

    const { style } = elem as SVGElement;
    const bounds = style?.width || style?.height ? (elem as SVGRectElement).getBBox() : undefined;
    const shortSide = Math.min(
      (bounds?.width ?? svgLength(elem, 'width')) * scale.x,
      (bounds?.height ?? svgLength(elem, 'height')) * scale.y,
    );

    return shortSide > 0 ? shortSide / (2 * Constant.dpmm) : undefined;
  };

  const handleRoundedCornerChange = (val: null | number) => {
    if (val === null) return;

    // A sibling size field can edit the SVG without rerendering this option.
    const scale = rectangleScale(elem as SVGElement);

    val = Math.min(val, getMaxRadius(scale) ?? val) * Constant.dpmm;
    setRx(val);

    if (roundedCorner) {
      roundedCorner.onChange(val / Constant.dpmm);

      return;
    }

    // The generic attribute editor recenters rotations. A radius change must
    // leave an explicitly positioned pivot alone.
    const inline = (elem as SVGElement)?.style;

    if (inline?.getPropertyValue('rx') || inline?.getPropertyValue('ry')) {
      const style = document.createElement('span').style;

      style.cssText = inline.cssText;
      style.removeProperty('rx');
      style.removeProperty('ry');
      changeElementsAttribute(
        [elem],
        { rx: String(val / scale.x), ry: String(val / scale.y), style: style.cssText || null },
        { addToHistory: true },
      );
    } else if (elem?.hasAttribute('ry') || elem?.hasAttribute('transform') || scale.x !== scale.y) {
      changeElementsAttribute([elem], { rx: String(val / scale.x), ry: String(val / scale.y) }, { addToHistory: true });
    } else {
      svgCanvas.changeSelectedAttribute('rx', val / scale.x, [elem]);
    }

    updateDimensionValues({ rx: val });
  };

  const renderRoundCornerBlock = () => {
    return isMobile ? (
      <ObjectPanelItem.Number
        id="rounded-corner"
        label={lang.rounded_corner}
        max={getMaxRadius()}
        min={0}
        updateValue={(val) => {
          handleRoundedCornerChange(val);
          ObjectPanelController.updateObjectPanel();
        }}
        value={rx / Constant.dpmm || 0}
      />
    ) : (
      <div className={styles['rounded-corner']} key="rounded-corner">
        <div className={styles.label} title={lang.rounded_corner}>
          <OptionPanelIcons.RoundedCorner />
        </div>
        <OptionsInput
          cancelOnEscape
          id="rounded-corner"
          isInch={isInch}
          min={0}
          onChange={handleRoundedCornerChange}
          precision={2}
          unit={isInch ? 'in' : 'mm'}
          value={rx / Constant.dpmm || 0}
          width={80}
        />
      </div>
    );
  };

  return isMobile ? renderRoundCornerBlock() : <div>{renderRoundCornerBlock()}</div>;
}

export default RectOptions;
