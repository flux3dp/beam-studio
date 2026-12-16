import React, { lazy, memo, Suspense, use, useState } from 'react';

import { Button, ConfigProvider } from 'antd';
import classNames from 'classnames';
import { useShallow } from 'zustand/shallow';

import type { ISVGEditor } from '@core/app/actions/beambox/svg-editor';
import FnWrapper from '@core/app/actions/beambox/svgeditor-function-wrapper';
import dialogCaller from '@core/app/actions/dialog-caller';
import { getSessionKey } from '@core/app/components/ObjectList/projection';
import { iconButtonTheme } from '@core/app/constants/antd-config';
import { CanvasElements } from '@core/app/constants/canvasElements';
import { CanvasContext } from '@core/app/contexts/CanvasContext';
import ObjectPanelIcons from '@core/app/icons/object-panel/ObjectPanelIcons';
import { getToolbarLabels } from '@core/app/lang/toolbarLabels';
import { useIsMobile } from '@core/app/stores/screenStore';
import { useSelectedElementStore } from '@core/app/stores/selectedElementStore';
import { useStlStore } from '@core/app/stores/stlStore';
import { groupSelectedElements, ungroupSelectedElement } from '@core/app/svgedit/group/group';
import { getArrangeSelection } from '@core/app/svgedit/operations/arrangeSelection';
import { cloneSelectedElements } from '@core/app/svgedit/operations/clipboard';
import { distributeSelectedElements } from '@core/app/svgedit/operations/distribute';
import { isPhotoPlaneProjection } from '@core/app/svgedit/stl/getters';
import { getExtrusionSourceTagName } from '@core/app/svgedit/stl/sourceType';
import { setWarpPanelHost, useWarpDraft } from '@core/app/svgedit/warp/draft';
import { getSVGAsync } from '@core/helpers/svg-editor-helper';
import useI18n from '@core/helpers/useI18n';
import type ISVGCanvas from '@core/interfaces/ISVGCanvas';

import ActionsPanel from './ActionsPanel';
import ActionsPanelStl from './ActionsPanelStl';
import ConfigPanel from './ConfigPanel/ConfigPanel';
import DimensionPanel from './DimensionPanel/DimensionPanel';
import DimensionPanelStl from './DimensionPanel/DimensionPanelStl';
import DimensionPanelStlMulti from './DimensionPanel/DimensionPanelStlMulti';
import HintTooltip, { type DockHintGeometry } from './HintTooltip';
import MobileToolStrip from './MobileToolStrip';
import MoreArrange from './MoreArrange';
import ObjectLayerRow from './ObjectLayerRow';
import ObjectNameRow from './ObjectNameRow';
import styles from './ObjectPanel.module.scss';
import ObjectPanelItem from './ObjectPanelItem';
import OptionsPanel from './OptionsPanel';
import SubtractionPreview from './SubtractionPreview';
import { convertAndBooleanOperate } from './utils/convertAndBooleanOperate';

const TextCurve = lazy(() => import('./TextCurve'));

let svgCanvas: ISVGCanvas;
let svgEditor: ISVGEditor;

getSVGAsync((globalSVG) => {
  svgCanvas = globalSVG.Canvas;
  svgEditor = globalSVG.Editor;
});

interface Props {
  dockGeometry?: DockHintGeometry;
  hide?: boolean;
}

function ObjectPanel({ dockGeometry, hide }: Props): React.JSX.Element {
  const lang = useI18n();
  const tObjectPanel = lang.beambox.right_panel.object_panel;
  const [curveText, setCurveText] = useState<null | SVGTextElement>(null);
  const draft = useWarpDraft((s) => s.draft);
  const isMobile = useIsMobile();
  const { isPathEditing } = use(CanvasContext);
  const elem = useSelectedElementStore((state) => state.selectedElement);
  // an STL object is a 3D mesh behind a projection rect: the rect's tagName says 'rect', so every
  // dispatch here has to go through nodeType instead
  const nodeType = useSelectedElementStore((state) => state.nodeType);
  const isStlMulti = nodeType === 'stl_multi';
  const isStl = nodeType === 'stl' || isStlMulti;
  const stlIds = useSelectedElementStore(useShallow((state) => state.selectedElements.map(({ id }) => id)));
  // a photo turned into a point cloud is no image any more: none of the bitmap actions apply to it
  const isPhotoCloud = useStlStore((state) => !!elem && state.objects[elem.id]?.kind === 'point-cloud');
  const sourceType = isPhotoPlaneProjection(elem)
    ? isPhotoCloud
      ? null
      : 'image'
    : elem
      ? getExtrusionSourceTagName(elem)
      : null;
  const groupAvailability = useSelectedElementStore(
    useShallow((state) => ({ group: state.canGroup, ungroup: state.canUngroup })),
  );
  const getAvailableFunctions = () => {
    if (!elem) {
      return {};
    }

    const elems = getArrangeSelection(elem);

    const allowBooleanOperations = (e: Element) => {
      const lowerCase = e.tagName.toLowerCase();

      if (!CanvasElements.fillableElems.includes(lowerCase)) return false;

      if (lowerCase === 'path' && !svgCanvas.calcPathClosed(e)) return false;

      return true;
    };
    const canDoBoolean = elems?.every(allowBooleanOperations);

    return {
      boolean: elems?.length > 1 && canDoBoolean,
      difference: elems?.length > 1 && canDoBoolean,
      dist: elems.length > 2,
      intersect: elems?.length > 1 && canDoBoolean,
      sameSize: elems.length > 1,
      subtract: elems?.length === 2 && canDoBoolean,
      union: elems?.length > 1 && canDoBoolean,
    };
  };

  const renderToolBtn = (
    label: string,
    icon: React.JSX.Element,
    disabled: boolean,
    onClick: () => void,
    id: string,
  ): React.JSX.Element => {
    const preview = id === 'subtract' && !disabled && !hide && elem instanceof SVGElement;

    return (
      <HintTooltip
        className={styles['tool-btn']}
        dockGeometry={dockGeometry}
        inline
        key={preview ? getSessionKey(elem) : undefined}
        panelEdge
        preview={preview && <SubtractionPreview group={elem} />}
        title={label}
      >
        <Button aria-label={label} disabled={disabled} icon={icon} id={id} onClick={onClick} type="text" />
      </HintTooltip>
    );
  };

  const renderCommonActionPanel = (): React.JSX.Element => (
    <div className={styles.tools}>
      <ObjectPanelItem.Item
        content={<ObjectPanelIcons.Trash />}
        id="delete"
        label={lang.topbar.menu.delete}
        onClick={() => svgEditor.deleteSelected()}
      />
      <ObjectPanelItem.Item
        content={<ObjectPanelIcons.Duplicate />}
        id="duplicate"
        label={lang.topbar.menu.duplicate}
        onClick={async () => cloneSelectedElements(20, 20)}
      />
      <ObjectPanelItem.Item
        autoClose={false}
        content={<ObjectPanelIcons.Parameter />}
        id="parameter"
        label={lang.beambox.right_panel.laser_panel.parameters}
        onClick={() => {
          dialogCaller.addDialogComponent('config-panel', <ConfigPanel UIType="modal" />);
        }}
      />
    </div>
  );

  const renderToolBtns = (): React.JSX.Element => {
    const buttonAvailability = getAvailableFunctions();

    const sizeLabels = getToolbarLabels(lang);
    const sizeButtons =
      buttonAvailability.sameSize &&
      (['width', 'height'] as const).map((axis) => {
        const Icon = axis === 'width' ? ObjectPanelIcons.SameWidth : ObjectPanelIcons.SameHeight;
        const label = axis === 'width' ? sizeLabels.same_width : sizeLabels.same_height;
        const id = `same-${axis}`;
        const onClick = () => svgCanvas.makeSameSize(axis);

        return isMobile ? (
          <ObjectPanelItem.Item content={<Icon />} id={id} key={id} label={label} onClick={onClick} />
        ) : (
          <React.Fragment key={id}>{renderToolBtn(label, <Icon />, false, onClick, id)}</React.Fragment>
        );
      });

    return isMobile ? (
      <div className={styles.tools}>
        <ObjectPanelItem.Divider />
        <ObjectPanelItem.Item
          content={<ObjectPanelIcons.Group />}
          disabled={!groupAvailability.group}
          id="group"
          label={tObjectPanel.group}
          onClick={() => groupSelectedElements()}
        />
        <ObjectPanelItem.Item
          content={<ObjectPanelIcons.Ungroup />}
          disabled={!groupAvailability.ungroup}
          id="ungroup"
          label={tObjectPanel.ungroup}
          onClick={() => ungroupSelectedElement()}
        />
        {sizeButtons}
        <ObjectPanelItem.ActionList
          actions={[
            { icon: <ObjectPanelIcons.VAlignTop />, label: tObjectPanel.top_align, onClick: FnWrapper.alignTop },
            { icon: <ObjectPanelIcons.VAlignMid />, label: tObjectPanel.middle_align, onClick: FnWrapper.alignMiddle },
            { icon: <ObjectPanelIcons.VAlignBot />, label: tObjectPanel.bottom_align, onClick: FnWrapper.alignBottom },
            { icon: <ObjectPanelIcons.HAlignLeft />, label: tObjectPanel.left_align, onClick: FnWrapper.alignLeft },
            { icon: <ObjectPanelIcons.HAlignMid />, label: tObjectPanel.center_align, onClick: FnWrapper.alignCenter },
            { icon: <ObjectPanelIcons.HAlignRight />, label: tObjectPanel.right_align, onClick: FnWrapper.alignRight },
          ]}
          content={<ObjectPanelIcons.VAlignMid />}
          id="align"
          label={tObjectPanel.align}
        />
        <ObjectPanelItem.ActionList
          actions={[
            {
              icon: <ObjectPanelIcons.HDist />,
              label: tObjectPanel.hdist,
              onClick: () => distributeSelectedElements('x'),
            },
            {
              icon: <ObjectPanelIcons.VDist />,
              label: tObjectPanel.vdist,
              onClick: () => distributeSelectedElements('y'),
            },
          ]}
          content={<ObjectPanelIcons.VDist />}
          disabled={!buttonAvailability.dist}
          id="distribute"
          label={tObjectPanel.distribute}
        />
        <ObjectPanelItem.ActionList
          actions={[
            {
              disabled: !buttonAvailability.union,
              icon: <ObjectPanelIcons.Union />,
              label: tObjectPanel.union,
              onClick: async () => convertAndBooleanOperate({ element: elem as SVGGElement, operation: 'union' }),
            },
            {
              disabled: !buttonAvailability.subtract,
              icon: <ObjectPanelIcons.Subtract />,
              label: tObjectPanel.subtract,
              onClick: async () => convertAndBooleanOperate({ element: elem as SVGGElement, operation: 'diff' }),
            },
            {
              disabled: !buttonAvailability.intersect,
              icon: <ObjectPanelIcons.Intersect />,
              label: tObjectPanel.intersect,
              onClick: async () => convertAndBooleanOperate({ element: elem as SVGGElement, operation: 'intersect' }),
            },
            {
              disabled: !buttonAvailability.difference,
              icon: <ObjectPanelIcons.Diff />,
              label: tObjectPanel.difference,
              onClick: async () => convertAndBooleanOperate({ element: elem as SVGGElement, operation: 'xor' }),
            },
          ]}
          content={<ObjectPanelIcons.Union />}
          disabled={!buttonAvailability.boolean}
          id="boolean"
          label={tObjectPanel.boolean}
        />
      </div>
    ) : (
      <div className={styles.tools}>
        <ConfigProvider theme={iconButtonTheme}>
          <div className={styles.row}>
            <div className={classNames(styles.half, styles.left, styles.sep)}>
              {renderToolBtn(
                tObjectPanel.hdist,
                <ObjectPanelIcons.HDist />,
                !buttonAvailability.dist,
                () => distributeSelectedElements('x'),
                'hdist',
              )}
              {renderToolBtn(
                tObjectPanel.top_align,
                <ObjectPanelIcons.VAlignTop />,
                false,
                FnWrapper.alignTop,
                'top_align',
              )}
              {renderToolBtn(
                tObjectPanel.middle_align,
                <ObjectPanelIcons.VAlignMid />,
                false,
                FnWrapper.alignMiddle,
                'middle_align',
              )}
              {renderToolBtn(
                tObjectPanel.bottom_align,
                <ObjectPanelIcons.VAlignBot />,
                false,
                FnWrapper.alignBottom,
                'bottom_align',
              )}
            </div>
            <div className={classNames(styles.half, styles.right)}>
              {renderToolBtn(
                tObjectPanel.vdist,
                <ObjectPanelIcons.VDist />,
                !buttonAvailability.dist,
                () => distributeSelectedElements('y'),
                'vdist',
              )}
              {renderToolBtn(
                tObjectPanel.left_align,
                <ObjectPanelIcons.HAlignLeft />,
                false,
                FnWrapper.alignLeft,
                'left_align',
              )}
              {renderToolBtn(
                tObjectPanel.center_align,
                <ObjectPanelIcons.HAlignMid />,
                false,
                FnWrapper.alignCenter,
                'center_align',
              )}
              {renderToolBtn(
                tObjectPanel.right_align,
                <ObjectPanelIcons.HAlignRight />,
                false,
                FnWrapper.alignRight,
                'right_align',
              )}
            </div>
          </div>
          <div className={styles.row}>
            <div className={classNames(styles.half, styles.left)}>
              {renderToolBtn(
                tObjectPanel.group,
                <ObjectPanelIcons.Group />,
                !groupAvailability.group,
                () => groupSelectedElements(),
                'group',
              )}
              {renderToolBtn(
                tObjectPanel.ungroup,
                <ObjectPanelIcons.Ungroup />,
                !groupAvailability.ungroup,
                () => ungroupSelectedElement(),
                'ungroup',
              )}
              {sizeButtons}
            </div>
            <div className={classNames(styles.half, styles.right)}>
              {renderToolBtn(
                tObjectPanel.union,
                <ObjectPanelIcons.Union />,
                !buttonAvailability.union,
                async () => convertAndBooleanOperate({ element: elem as SVGGElement, operation: 'union' }),
                'union',
              )}
              {renderToolBtn(
                tObjectPanel.subtract,
                <ObjectPanelIcons.Subtract />,
                !buttonAvailability.subtract,
                async () => convertAndBooleanOperate({ element: elem as SVGGElement, operation: 'diff' }),
                'subtract',
              )}
              {renderToolBtn(
                tObjectPanel.intersect,
                <ObjectPanelIcons.Intersect />,
                !buttonAvailability.intersect,
                async () => convertAndBooleanOperate({ element: elem as SVGGElement, operation: 'intersect' }),
                'intersect',
              )}
              {renderToolBtn(
                tObjectPanel.difference,
                <ObjectPanelIcons.Diff />,
                !buttonAvailability.difference,
                async () => convertAndBooleanOperate({ element: elem as SVGGElement, operation: 'xor' }),
                'difference',
              )}
            </div>
          </div>
        </ConfigProvider>
        {buttonAvailability.sameSize && groupAvailability.group && elem && !hide && (
          <MoreArrange group={elem} key={elem.id} />
        )}
      </div>
    );
  };

  const renderDimensionPanel = (): React.ReactNode => {
    // the 2D panel edits the projection rect's own x/y/w/h, which are derived values: the edit would
    // be thrown away by the next re-projection. The STL version edits the 3D transform instead
    if (isStlMulti) return <DimensionPanelStlMulti ids={stlIds} />;

    if (isStl) return <DimensionPanelStl id={elem!.id} />;

    return <DimensionPanel elem={elem as SVGElement} />;
  };

  // the 3D options belong to one object's source (its text, its image), which a multi-selection has none of
  const renderOptionPanel = (): null | React.JSX.Element =>
    isStlMulti ? null : <OptionsPanel elem={elem as SVGElement} />;

  const renderActionPanel = (): React.JSX.Element =>
    isStl ? (
      <>
        {sourceType && !isStlMulti && (
          <ActionsPanel dockGeometry={dockGeometry} elem={elem as SVGElement} is3d typeOverride={sourceType} />
        )}
        <ActionsPanelStl ids={stlIds} />
      </>
    ) : (
      <ActionsPanel
        dockGeometry={dockGeometry}
        elem={elem as SVGElement}
        onCurveText={() => setCurveText(elem as SVGTextElement)}
      />
    );

  // the tool row is entirely about arranging several objects relative to each other — align,
  // distribute, group, boolean — and none of it applies to STL objects: group and boolean are
  // 2D-only, and they would move projection rects that the 3D objects do not follow
  if (curveText && (elem !== curveText || hide || draft)) setCurveText(null);

  if (curveText && elem === curveText && !hide && !draft) {
    return (
      <Suspense fallback={null}>
        <TextCurve mobile={isMobile} onClose={() => setCurveText(null)} text={curveText} />
      </Suspense>
    );
  }

  if (draft) return <div id="warp-properties" ref={setWarpPanelHost} />;

  const contents = isMobile ? (
    <>
      {renderCommonActionPanel()}
      {renderOptionPanel()}
      {renderDimensionPanel()}
      {!isStl && renderToolBtns()}
      {renderActionPanel()}
    </>
  ) : (
    <>
      <ObjectNameRow />
      <ObjectLayerRow />
      {!isStl && renderToolBtns()}
      {renderDimensionPanel()}
      {renderOptionPanel()}
      {renderActionPanel()}
    </>
  );

  return (
    <div
      aria-label={lang.topbar.menu.tab_objects}
      className={classNames(styles.container, {
        [styles.desktop]: !isMobile,
        [styles.hide]: hide,
      })}
      id="object-panel"
      role="complementary"
    >
      {isMobile ? (
        <MobileToolStrip className={styles['mobile-strip']}>{elem && contents}</MobileToolStrip>
      ) : (
        elem && contents
      )}
      {/* node editing clears the selection, so the hint would show under the path edit panel */}
      {!elem && !isMobile && !isPathEditing && <p className={styles['empty-hint']}>{tObjectPanel.empty_hint}</p>}
    </div>
  );
}

export default memo(ObjectPanel);
