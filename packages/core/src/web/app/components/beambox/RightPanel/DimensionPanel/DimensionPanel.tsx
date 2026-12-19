import React, { use, useCallback, useMemo } from 'react';

import { ConfigProvider } from 'antd';
import { match } from 'ts-pattern';

import Constant from '@core/app/actions/beambox/constant';
import { iconButtonTheme } from '@core/app/constants/antd-config';
import { useIsMobile } from '@core/app/stores/screenStore';
import { isBitmapUse } from '@core/app/svgedit/bitmapInstances/model';
import { getSelectedGroupAngle } from '@core/app/svgedit/group/crossLayerGroup';
import changeAttribute from '@core/app/svgedit/history/changeAttribute';
import HistoryCommandFactory from '@core/app/svgedit/history/HistoryCommandFactory';
import undoManager from '@core/app/svgedit/history/undoManager';
import { normalizeAngle } from '@core/app/svgedit/operations/clipboard/utils/circularArray';
import { resizeSelector } from '@core/app/svgedit/selector';
import { setFitTextBBox } from '@core/app/svgedit/text/fitText';
import { isFitText } from '@core/app/svgedit/text/textedit';
import { getIsVertical } from '@core/app/svgedit/text/textedit/getters';
import { lineAttributes, lineEndpoints } from '@core/app/svgedit/transform/line';
import { getRotationAngle, setRotationAngle } from '@core/app/svgedit/transform/rotation';
import {
  ellipseCenter,
  ellipseSizeAttributes,
  moveEllipseCenter,
  rotatedRectAttributes,
} from '@core/app/svgedit/transform/shapeFrame';
import { hasSizeTransform } from '@core/app/svgedit/transform/transformlist';
import { getBBox } from '@core/app/svgedit/utils/getBBox';
import { getSVGAsync, getSVGEditor } from '@core/helpers/svg-editor-helper';
import SymbolMaker from '@core/helpers/symbol-helper/symbolMaker';
import useForceUpdate from '@core/helpers/use-force-update';
import type { ICommand } from '@core/interfaces/IHistory';
import type ISVGCanvas from '@core/interfaces/ISVGCanvas';
import type { DimensionOrderMap, DimensionValues, SizeKey } from '@core/interfaces/ObjectPanel';
import { isPositionKey, isSizeKeyShort } from '@core/interfaces/ObjectPanel';

import { ObjectPanelContext } from '../contexts/ObjectPanelContext';
import ObjectPanelItem from '../ObjectPanelItem';

import styles from './DimensionPanel.module.scss';
import FlipButtons from './FlipButtons';
import { lockedLinePosition } from './lockedLine';
import PositionInput from './PositionInput';
import RatioLock from './RatioLock';
import Rotation from './Rotation';
import ShapeTransform from './ShapeTransform';
import SizeInput from './SizeInput';
import { getValue } from './utils';

let svgCanvas: ISVGCanvas;

getSVGAsync((globalSVG) => {
  svgCanvas = globalSVG.Canvas;
});

const panelMap: DimensionOrderMap = {
  ellipse: ['cx', 'cy', 'rx', 'ry'],
  g: ['x', 'y', 'w', 'h'],
  image: ['x', 'y', 'w', 'h'],
  img: ['x', 'y', 'w', 'h'],
  line: ['x1', 'y1', 'x2', 'y2'],
  path: ['x', 'y', 'w', 'h'],
  polygon: ['x', 'y', 'w', 'h'],
  rect: ['x', 'y', 'w', 'h'],
  text: ['x', 'y', 'w', 'h'],
  use: ['x', 'y', 'w', 'h'],
};

const panelMapMobile: DimensionOrderMap = {
  circle: ['w', 'h', 'rot', 'x', 'y'],
  ellipse: ['rx', 'lock', 'ry', 'rot', 'cx', 'cy'],
  g: ['w', 'lock', 'h', 'rot', 'x', 'y'],
  image: ['w', 'lock', 'h', 'rot', 'x', 'y'],
  img: ['w', 'lock', 'h', 'rot', 'x', 'y'],
  line: ['x1', 'y1', 'lock', 'x2', 'y2', 'rot'],
  path: ['w', 'lock', 'h', 'rot', 'x', 'y'],
  polygon: ['w', 'lock', 'h', 'rot', 'x', 'y'],
  polyline: ['w', 'lock', 'h', 'rot', 'x', 'y'],
  rect: ['w', 'lock', 'h', 'rot', 'x', 'y'],
  text: ['w', 'lock', 'h', 'rot', 'x', 'y'],
  use: ['w', 'lock', 'h', 'rot', 'x', 'y'],
};

const fixedSizeMapping: { [key in SizeKey]: SizeKey } = {
  height: 'width',
  rx: 'ry',
  ry: 'rx',
  width: 'height',
};

// Inline SVG geometry takes precedence over its presentation attribute.
// Remove the edited declaration in the same command as the new coordinate.
function rectangleEdit(elem: SVGElement, type: string, value: number): null | Record<string, null | string> {
  const rotated = elem.getAttribute('transform') ? rotatedRectAttributes(elem, type, value) : null;

  if (!elem.getAttribute('style') || !elem.style.getPropertyValue(type)) return rotated;

  const style = document.createElement('span').style;

  style.cssText = elem.style.cssText;
  style.removeProperty(type);

  return { ...(rotated || { [type]: String(value) }), style: style.cssText || null };
}

interface Props {
  elem: null | SVGElement;
}

const DimensionPanel = ({ elem }: Props): React.JSX.Element => {
  const { getDimensionValues, updateDimensionValues } = use(ObjectPanelContext);

  const isMobile = useIsMobile();

  const forceUpdate = useForceUpdate();

  const handleSizeBlur = useCallback(async () => {
    if (elem?.tagName === 'use') {
      SymbolMaker.reRenderImageSymbol(elem as SVGUseElement);
    } else if (elem?.tagName === 'g') {
      const allUses = Array.from(elem.querySelectorAll('use'));

      SymbolMaker.reRenderImageSymbolArray(allUses);
    }
  }, [elem]);
  const isFitTextElem = useMemo(() => {
    if (!elem) return false;

    return isFitText(elem);
  }, [elem]);

  const getDisabledSizeKeys = useCallback((): Set<'h' | 'w'> => {
    const disabled = new Set<'h' | 'w'>();

    if (!elem) return disabled;

    const fitTextElems = [elem, ...elem.querySelectorAll('text')].filter((e) => isFitText(e)) as SVGTextElement[];

    for (const text of fitTextElems) {
      if (disabled.has('h') && disabled.has('w')) {
        break;
      }

      disabled.add(getIsVertical(text) ? 'w' : 'h');
    }

    return disabled;
  }, [elem]);

  const handlePositionChange = useCallback(
    (type: string, val: number): void => {
      if (!elem) return;

      const posVal = val * Constant.dpmm;

      const transformed = elem.getAttribute('transform');
      let attributes: null | Record<string, null | string> = null;
      let values: DimensionValues = { [type]: posVal };

      if (elem.tagName === 'line') {
        const locked = elem.getAttribute('data-ratiofixed') === 'true';
        const points = lineEndpoints(elem);
        const changes = locked ? lockedLinePosition(elem, type, posVal, points) : { [type]: posVal };
        const positions = { ...points, ...changes };

        if (
          Math.hypot(positions.x2 - positions.x1, positions.y2 - positions.y1) < 1e-8 &&
          (points.x1 !== points.x2 || points.y1 !== points.y2)
        ) {
          forceUpdate();

          return;
        }

        if (transformed || locked) {
          if (points[type as keyof typeof points] === changes[type]) return;

          attributes = lineAttributes(elem as SVGLineElement, positions);

          if (!attributes) return;

          values = positions;
        }
      } else if (elem.tagName === 'ellipse' && transformed) {
        attributes = moveEllipseCenter(elem, type, posVal);

        if (!attributes) return;
      } else if (elem.tagName === 'rect') {
        attributes = rectangleEdit(elem, type, posVal);
      }

      if (attributes) {
        const command = changeAttribute(elem, attributes);

        if (command) undoManager.addCommandToHistory(command);

        resizeSelector(elem);
      } else if (
        elem.tagName === 'circle' ||
        (elem.tagName === 'rect' && transformed) ||
        (['text', 'use'].includes(elem.tagName) && !isBitmapUse(elem))
      ) {
        svgCanvas.setSvgElemPosition(type as 'x' | 'y', posVal, elem);
      } else {
        svgCanvas.changeSelectedAttribute(type, posVal, [elem]);
      }

      updateDimensionValues(values);
      forceUpdate();
    },
    [elem, updateDimensionValues, forceUpdate],
  );

  const startRotationPreview = useCallback(() => {
    // Angle alone cannot restore an imported pivot or the order of its transforms.
    const transform = elem?.getAttribute('transform');
    const style = (elem?.style?.transform || elem?.style?.transformOrigin) && elem.getAttribute('style');
    const origin = elem?.getAttribute('transform-origin');
    const response = { dimensionValues: {} as DimensionValues };

    getDimensionValues(response);

    const rotation = response.dimensionValues.rotation ?? 0;

    return () => {
      if (!elem) return;

      if (transform) elem.setAttribute('transform', transform);
      else elem.removeAttribute('transform');

      if (style) elem.setAttribute('style', style);

      if (origin) elem.setAttribute('transform-origin', origin);

      updateDimensionValues({
        rotation,
        ...(elem.tagName === 'line' && lineEndpoints(elem)),
        ...(elem.tagName === 'ellipse' && ellipseCenter(elem)),
      });
      resizeSelector(elem);
      forceUpdate();
    };
  }, [elem, forceUpdate, getDimensionValues, updateDimensionValues]);

  const handleRotationChange = useCallback(
    (val: number, addToHistory = false): void => {
      if (!elem) return;

      const isTempGroup = elem.getAttribute('data-tempgroup') === 'true';
      const rotationDeg = normalizeAngle(val);

      // A temporary group is turned by the given angle and goes back to 0. A cross-layer group
      // remembers its angle, so it is turned by the difference and shows the remembered angle.
      const groupAngle = isTempGroup ? getSelectedGroupAngle(elem) : 0;
      let finalRotation = rotationDeg;

      // Rebuilding an unchanged rotation would replace an imported pivot.
      if (isTempGroup || !elem.getAttribute('transform') || normalizeAngle(getRotationAngle(elem)) !== rotationDeg) {
        setRotationAngle(elem, rotationDeg - groupAngle, { addToHistory });
      }

      if (isTempGroup && addToHistory) {
        // Committing distributes the transform to the children, changing the selection frame.
        finalRotation = getSelectedGroupAngle(elem);
        getSVGEditor().updateContextPanel();
      }

      // The panel uses the rotated group's position and the unrotated size.
      // Refresh only on commit, because the path preview may be expensive.
      const position =
        addToHistory && !isTempGroup && ['g', 'path', 'polygon', 'polyline'].includes(elem.tagName)
          ? getBBox(elem, { ignoreRotation: false, useShapeBounds: elem.tagName === 'polygon' })
          : null;

      updateDimensionValues({
        ...(position && { x: position.x, y: position.y }),
        rotation: finalRotation,
        ...(elem.tagName === 'line' && lineEndpoints(elem)),
        ...(elem.tagName === 'ellipse' && ellipseCenter(elem)),
      });
      resizeSelector(elem);

      forceUpdate();
    },
    [elem, forceUpdate, updateDimensionValues],
  );

  const changeSize = useCallback(
    (type: SizeKey, elemSize: number): ICommand | null => {
      let cmd: ICommand | null = null;

      const setSizeAttribute = () => {
        if (elem?.tagName === 'rect') {
          const attributes = rectangleEdit(elem, type, elemSize);

          if (attributes) {
            cmd = changeAttribute(elem, attributes);
            resizeSelector(elem);

            return;
          }
        }

        undoManager.beginUndoableChange(type, [elem!]);
        svgCanvas.changeSelectedAttributeNoUndo(type, elemSize, [elem!]);

        const batchCmd = undoManager.finishUndoableChange();

        cmd = batchCmd.isEmpty() ? null : batchCmd;
      };

      match(isBitmapUse(elem) ? 'image' : elem?.tagName)
        .with(
          'ellipse',
          () =>
            !!elem!.getAttribute('transform') ||
            (!!elem!.getAttribute('style') && !!elem!.style.getPropertyValue(type)),
          () => {
            const box = getBBox(elem!, { useShapeBounds: true });
            const diameter = type === 'rx' ? box.width : box.height;

            if (!diameter) return;

            cmd = changeAttribute(elem!, ellipseSizeAttributes(elem!, type, (2 * elemSize) / diameter, elemSize));
            resizeSelector(elem!);
          },
        )
        .with('ellipse', 'image', setSizeAttribute)
        .with('rect', () => !hasSizeTransform(elem!), setSizeAttribute)
        .with('circle', 'g', 'polygon', 'polyline', 'path', 'rect', 'text', 'use', (tag) => {
          if (tag === 'text' && isFitText(elem!)) {
            cmd = setFitTextBBox(elem as SVGTextElement, { [type]: elemSize }, { addToHistory: false });
          } else {
            const batchCmd = svgCanvas.setSvgElemSize(type, elemSize);

            cmd = batchCmd?.isEmpty() ? null : batchCmd;
          }
        })
        .otherwise(() => {});

      return cmd;
    },
    [elem],
  );

  const handleSizeChange = useCallback(
    (type: SizeKey, val: number): void => {
      const batchCmd = HistoryCommandFactory.createBatchCommand('Object Panel Size Change');
      const response = {
        dimensionValues: {} as DimensionValues,
      };

      getDimensionValues(response);

      const { dimensionValues } = response;
      const isRatioFixed = dimensionValues.isRatioFixed || false;
      // Use the applied SVG size for both the panel and aspect-ratio calculations.
      const minimum = type === 'rx' || type === 'ry' ? 0.05 : 0.1;
      const counterPart = fixedSizeMapping[type];
      const current = dimensionValues[type];
      const other = dimensionValues[counterPart];

      if (current === 0) return;

      // Both dimensions must be feasible at the same scale when locked.
      const lockedMinimum = isRatioFixed && current && other ? (minimum * current) / other : minimum;
      const sizeVal = Math.max(minimum, lockedMinimum, val * Constant.dpmm);

      let cmd = changeSize(type, sizeVal);

      if (cmd) {
        batchCmd.addSubCommand(cmd);
      }

      const newValues = { [type]: sizeVal };

      if (elem?.tagName === 'circle' && dimensionValues[type] && dimensionValues[counterPart]) {
        // A circle stretched by a group keeps that aspect when its radius changes.
        newValues[counterPart] = (sizeVal / dimensionValues[type]!) * dimensionValues[counterPart]!;
      } else if (isRatioFixed && dimensionValues[counterPart]) {
        const ratio = sizeVal / dimensionValues[type]!;
        const newCounterPartVal = Math.max(minimum, ratio * dimensionValues[counterPart]!);

        cmd = changeSize(counterPart, newCounterPartVal);

        if (cmd) {
          batchCmd.addSubCommand(cmd);
        }

        newValues[counterPart] = newCounterPartVal;
      }

      updateDimensionValues(newValues);

      if (batchCmd && !batchCmd.isEmpty()) {
        undoManager.addCommandToHistory(batchCmd);
      }

      forceUpdate();
    },
    [changeSize, elem, getDimensionValues, updateDimensionValues, forceUpdate],
  );

  const handleFixRatio = useCallback((): void => {
    const isRatioFixed = elem?.getAttribute('data-ratiofixed') === 'true';

    if (elem?.getAttribute('data-tempgroup') === 'true') {
      // This wrapper exists only until deselection and has no persistent history.
      elem.setAttribute('data-ratiofixed', String(!isRatioFixed));
    } else if (elem?.getAttribute('transform')) {
      // Constraint metadata does not change geometry or the rotation pivot.
      const cmd = changeAttribute(elem, { 'data-ratiofixed': String(!isRatioFixed) });

      if (cmd) undoManager.addCommandToHistory(cmd);
    } else if (elem) {
      svgCanvas.changeSelectedAttribute('data-ratiofixed', String(!isRatioFixed), [elem]);
    }

    updateDimensionValues({ isRatioFixed: !isRatioFixed });
    forceUpdate();
  }, [elem, updateDimensionValues, forceUpdate]);

  const response = { dimensionValues: {} as DimensionValues };

  getDimensionValues(response);

  const { dimensionValues } = response;
  const disabledSizeKeys = getDisabledSizeKeys();

  // A scale along a collapsed path axis cannot create an extent.
  if (elem?.tagName === 'path') {
    if (dimensionValues.width === 0) disabledSizeKeys.add('w');

    if (dimensionValues.height === 0) disabledSizeKeys.add('h');
  }

  const renderBlock = (type: string): React.ReactNode => {
    if (isPositionKey(type)) {
      return (
        <PositionInput
          key={type}
          onChange={handlePositionChange}
          type={type}
          value={getValue(dimensionValues, type, { unit: 'mm' })}
        />
      );
    }

    if (isSizeKeyShort(type)) {
      return (
        <SizeInput
          disabled={disabledSizeKeys.has(type as 'h' | 'w')}
          key={type}
          onBlur={handleSizeBlur}
          onChange={handleSizeChange}
          type={type}
          value={getValue(dimensionValues, type, { unit: 'mm' })}
        />
      );
    }

    if (type === 'rot') {
      return (
        <Rotation
          key="rot"
          onChange={handleRotationChange}
          onPreviewStart={startRotationPreview}
          value={dimensionValues.rotation || 0}
        />
      );
    }

    if (type === 'lock' && !isFitTextElem && elem?.tagName !== 'circle') {
      return <RatioLock isLocked={dimensionValues.isRatioFixed || false} key="lock" onClick={handleFixRatio} />;
    }

    return null;
  };
  const tagName = elem?.tagName.toLowerCase() ?? '';
  const panels: string[] = (isMobile ? panelMapMobile : panelMap)[tagName] || ['x', 'y', 'w', 'h'];
  const contents: React.ReactNode[] = [];

  panels.forEach((type) => {
    contents.push(renderBlock(type));
  });

  return isMobile ? (
    <div className={styles.container}>
      <ObjectPanelItem.Divider />
      {contents}
      <ShapeTransform elem={elem} />
      <FlipButtons />
    </div>
  ) : (
    <div className={styles.panel}>
      <ConfigProvider theme={iconButtonTheme}>
        {contents}
        {renderBlock('lock')}
        {renderBlock('rot')}
      </ConfigProvider>
      <ShapeTransform elem={elem} />
      <ConfigProvider theme={iconButtonTheme}>
        <FlipButtons />
      </ConfigProvider>
    </div>
  );
};

export default DimensionPanel;
