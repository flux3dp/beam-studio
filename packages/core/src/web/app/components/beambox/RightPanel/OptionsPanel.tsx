import React, { useEffect, useMemo, useState } from 'react';

import { match, P } from 'ts-pattern';

import { CanvasElements } from '@core/app/constants/canvasElements';
import { useIsMobile } from '@core/app/stores/screenStore';
import { useStlStore } from '@core/app/stores/stlStore';
import { isBitmapUse } from '@core/app/svgedit/bitmapInstances/model';
import { dashShapes } from '@core/app/svgedit/dashes/pattern';
import { hasPolygonConstruction } from '@core/app/svgedit/polygon/resamplePolygon';
import { PHOTO_TO_3D_ATTR, POINT_CLOUD_ATTR } from '@core/app/svgedit/stl/constants';
import { is3dProjection, isPhotoPlaneProjection, isStlProjection } from '@core/app/svgedit/stl/getters';
import { SymbolAttr } from '@core/app/svgedit/symbolDef/constants';
import { getSelectedInstanceParts, getSymbolDef } from '@core/app/svgedit/symbolDef/getters';
import { hasOffsetVariableText } from '@core/app/svgedit/symbolDef/vtOffset';
import eventEmitterFactory from '@core/helpers/eventEmitterFactory';
import { isAllSingleLineFont, isSingleLineFont } from '@core/helpers/fonts/singleLineFont';
import useWorkarea from '@core/helpers/hooks/useWorkarea';
import { getData } from '@core/helpers/layer/layer-config-helper';
import { getObjectLayer } from '@core/helpers/layer/layer-helper';
import { getSVGAsync } from '@core/helpers/svg-editor-helper';
import useI18n from '@core/helpers/useI18n';
import { isVariableTextSupported } from '@core/helpers/variableText';
import type ISVGCanvas from '@core/interfaces/ISVGCanvas';

import ColorPanel from './ColorPanel';
import ObjectPanelItem from './ObjectPanelItem';
import DashOptions from './OptionsBlocks/DashOptions';
import ImageOptions from './OptionsBlocks/ImageOptions';
import InFillBlock from './OptionsBlocks/InFillBlock';
import MultiColorOptions from './OptionsBlocks/MultiColorOptions';
import PolygonOptions from './OptionsBlocks/PolygonOptions';
import RectOptions from './OptionsBlocks/RectOptions';
import SymbolVtOffsetBlock from './OptionsBlocks/SymbolVtOffsetBlock';
import TextOptions from './OptionsBlocks/TextOptions';
import ThreeDOptions from './OptionsBlocks/ThreeDOptions';
import useThreeDSourceOptions from './OptionsBlocks/useThreeDSourceOptions';
import VariableTextBlock from './OptionsBlocks/VariableTextBlock';
import VertexCornerOptions from './OptionsBlocks/VertexCornerOptions';
import styles from './OptionsPanel.module.scss';

let svgCanvas: ISVGCanvas;

getSVGAsync((globalSVG) => {
  svgCanvas = globalSVG.Canvas;
});

const objectPanelEventEmitter = eventEmitterFactory.createEventEmitter('object-panel');

const getIsFullColor = (elem: null | SVGElement): boolean =>
  elem ? (getData(getObjectLayer(elem)?.elem, 'fullcolor') ?? false) : false;

interface Props {
  elem: null | SVGElement;
}

function OptionsPanel({ elem }: Props): React.JSX.Element {
  const isMobile = useIsMobile();
  const sectionTitle = useI18n().beambox.right_panel.object_panel.section_title;
  const stlObjectKind = useStlStore((state) => (elem ? state.objects[elem.id]?.kind : undefined));
  const workarea = useWorkarea();
  const supportVariableBlock = useMemo(isVariableTextSupported, [workarea]);
  const showVariableBlock = useMemo(
    () => !isMobile && supportVariableBlock && elem?.getAttribute('data-props'),
    [elem, supportVariableBlock, isMobile],
  );
  const [isFullColor, setIsFullColor] = useState(() => getIsFullColor(elem));
  const threeDSourceOptions = useThreeDSourceOptions(
    elem && isStlProjection(elem) && !isPhotoPlaneProjection(elem) ? elem : null,
  );
  const optionElem = threeDSourceOptions.sourceElem ?? elem;

  useEffect(() => {
    const handleUpdateFullColor = () => setIsFullColor(getIsFullColor(elem));

    handleUpdateFullColor();
    objectPanelEventEmitter.on('UPDATE_FULL_COLOR', handleUpdateFullColor);

    return () => {
      objectPanelEventEmitter.off('UPDATE_FULL_COLOR', handleUpdateFullColor);
    };
  }, [elem]);

  const elemTagName = useMemo(() => optionElem?.tagName.toLowerCase(), [optionElem]);
  const showColorPanel = useMemo(() => {
    if (!elem || is3dProjection(elem) || !CanvasElements.fillableWithContainers.includes(elemTagName!)) {
      return false;
    }

    return isFullColor;
  }, [elem, elemTagName, isFullColor]);

  const contents = useMemo(() => {
    if (!elem) return [];

    // a photo turned into 3D is a point cloud too, but one recomputed from its depth: its own
    // parameters (ThreeDOptions → PhotoTo3dOptions) and not the bitmap options, which would change
    // the image under the dots without touching them
    if (isPhotoPlaneProjection(elem) && elem.hasAttribute(PHOTO_TO_3D_ATTR.marker)) {
      return [<ThreeDOptions elem={elem} key="3d" />];
    }

    // A point cloud is the final representation. A generated one's source bitmap remains in the
    // SVG for save/rebuild purposes, but neither generated nor directly imported point clouds have
    // editable source controls here.
    if (stlObjectKind === 'point-cloud' || elem.hasAttribute(POINT_CLOUD_ATTR.marker)) return [];

    if (isPhotoPlaneProjection(elem)) {
      return [<ImageOptions elem={elem} key="image" />, <ThreeDOptions elem={elem} key="3d" />];
    }

    // a projection rect is a `rect`, so without this it would fall into the RectOptions branch below
    // (corner radius). It has no infill either: how it is engraved, solid included, is set on its layer
    if (isStlProjection(elem) && !threeDSourceOptions.sourceElem) return [];

    const sourceElem = threeDSourceOptions.sourceElem;
    const matchedElem = sourceElem ?? elem;
    const tagName = isBitmapUse(matchedElem) ? 'image' : matchedElem.tagName.toLowerCase();
    const is3d = is3dProjection(elem);
    const infillBlock = (key: string) =>
      svgCanvas?.isElemFillable(elem) ? <InFillBlock elems={[elem]} key={key} /> : null;
    const strokeOptions = (elements: Element[], key: string) => (
      <DashOptions
        elems={elements}
        infill={
          elements.every((element) => svgCanvas?.isElemFillable(element)) ? <InFillBlock elems={elements} /> : null
        }
        key={key}
      />
    );
    const colorOrInfill = (key = 'infill') => {
      if (showColorPanel) return <ColorPanel elem={elem} key="color" />;

      if (is3d) return null;

      return !isFullColor && elem.matches(dashShapes) ? strokeOptions([elem], key) : infillBlock(key);
    };

    if (elem.hasAttribute('data-tempgroup') && !isFullColor) {
      const children = Array.from(elem.children);

      if (
        children.length &&
        children.every(
          (child) => child.matches(dashShapes) && !is3dProjection(child) && !getIsFullColor(child as SVGElement),
        )
      ) {
        return [strokeOptions(children, 'strokes')];
      }
    }

    const matchedOptions = match(tagName)
      .with('rect', () => [
        <RectOptions elem={elem} key="rect" roundedCorner={threeDSourceOptions.roundedCorner} />,
        colorOrInfill('fill'),
      ])
      .with('polygon', () => [
        threeDSourceOptions.sideControl || hasPolygonConstruction(matchedElem) ? (
          <PolygonOptions elem={elem} key="polygon" sideControl={threeDSourceOptions.sideControl} />
        ) : null,
        colorOrInfill('fill'),
      ])
      .with('text', () => [
        <TextOptions
          elem={elem}
          key="text"
          onSourceChange={threeDSourceOptions.onTextChange}
          showColorPanel={showColorPanel}
          textElements={[matchedElem as SVGTextElement]}
        />,
        showColorPanel ? (
          <ColorPanel elem={elem} key="color" />
        ) : isMobile && !is3d && !isSingleLineFont(matchedElem) ? (
          <InFillBlock elems={[elem]} key="fill" variant="text" />
        ) : null,
      ])
      .with(P.union('image', 'img'), () =>
        elem.getAttribute('data-fullcolor') === '1' ? [] : [<ImageOptions elem={elem} key="image" />],
      )
      .with('g', () => {
        // the content of an instance is edited through its definition (docs/prd/symbol.md §5.5); the
        // parts of a multi-layer instance come as a temporary group
        const instanceParts = getSelectedInstanceParts(matchedElem);

        if (instanceParts) {
          const def = getSymbolDef(instanceParts[0].getAttribute(SymbolAttr.ref));

          // what the instance has of its own: its variable text offset (§5.8)
          return !isMobile && supportVariableBlock && def && hasOffsetVariableText(def)
            ? [
                <SymbolVtOffsetBlock
                  key={`symbol-vt-${instanceParts[0].getAttribute(SymbolAttr.instance)}`}
                  parts={instanceParts}
                />,
              ]
            : [];
        }

        if (matchedElem.getAttribute('data-textpath-g')) {
          const textElem = matchedElem.querySelector('text');

          return [<TextOptions elem={elem} isTextPath key="textpath" textElements={[textElem!]} />];
        }

        if (!matchedElem.querySelector(':scope > :not(text):not(g[data-textpath-g="1"])')) {
          const textElems = Array.from(matchedElem.querySelectorAll('text'));
          const includeTextPath = Boolean(matchedElem.querySelector('g[data-textpath-g="1"]'));

          return [
            <TextOptions elem={elem} isTextPath={includeTextPath} key="textpath" textElements={textElems} />,
            !includeTextPath && isMobile && !isAllSingleLineFont(textElems) ? (
              <InFillBlock elems={[elem]} key="fill" variant="text" />
            ) : null,
          ];
        }

        return [showColorPanel ? <MultiColorOptions elem={elem} key="multi-color" /> : infillBlock('infill')];
      })
      .with('use', () => [
        showColorPanel ? <MultiColorOptions elem={elem} key="multi-color" /> : null,
        showVariableBlock ? (
          <VariableTextBlock elems={[elem]} id={elem.id} key="variable" withDivider={showColorPanel} />
        ) : null,
      ])
      .otherwise(() => [colorOrInfill()]);

    if (!is3d && ['path', 'polygon', 'polyline'].includes(tagName)) {
      matchedOptions.unshift(<VertexCornerOptions className={styles.corners} elem={elem} key="vertex-corners" />);
    }

    return matchedOptions;
  }, [
    elem,
    showColorPanel,
    showVariableBlock,
    supportVariableBlock,
    isMobile,
    threeDSourceOptions,
    stlObjectKind,
    isFullColor,
  ]);

  return isMobile ? (
    <div className={styles.container}>
      <ObjectPanelItem.Divider />
      {contents.toReversed()}
    </div>
  ) : (
    <>
      {contents.filter(Boolean).length ? (
        <div className={styles.panel}>
          <div aria-level={2} className={styles.title} role="heading">
            {sectionTitle.options}
          </div>
          {contents}
        </div>
      ) : null}
    </>
  );
}

export default OptionsPanel;
