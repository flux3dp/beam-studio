import React, { useEffect, useId, useState } from 'react';

import { Button, Space } from 'antd';
import { createPortal } from 'react-dom';

import type { ISVGEditor } from '@core/app/actions/beambox/svg-editor';
import { clickSelect } from '@core/app/actions/canvas/clickSelect';
import { getSessionKey } from '@core/app/components/ObjectList/projection';
import type { NodeLinkType } from '@core/app/constants/link-type-constants';
import { TrashIcon } from '@core/app/icons/icons';
import PathEditIcons from '@core/app/icons/path-edit-panel/PathEditIcons';
import { useCanvasStore } from '@core/app/stores/canvas/canvasStore';
import { useIsMobile } from '@core/app/stores/screenStore';
import { useStorageStore } from '@core/app/stores/storageStore';
import type Path from '@core/app/svgedit/path/Path';
import { selectedCubic, selectedDistanceMm } from '@core/app/svgedit/path/selectedPair';
import { selectedCut, selectedPosition } from '@core/app/svgedit/path/straightEdits';
import { nodePosition, removableLine } from '@core/app/svgedit/path/straightNodes';
import FloatingPanel from '@core/app/widgets/FloatingPanel';
import eventEmitterFactory from '@core/helpers/eventEmitterFactory';
import { getSVGAsync } from '@core/helpers/svg-editor-helper';
import useForceUpdate from '@core/helpers/use-force-update';
import useI18n from '@core/helpers/useI18n';
import type ISVGCanvas from '@core/interfaces/ISVGCanvas';
import type { ISegment } from '@core/interfaces/ISVGPath';

import { CutSegment, InactivePosition, NodePosition } from './NodeEditControls';
import VertexCornerOptions from './OptionsBlocks/VertexCornerOptions';
import styles from './PathEditPanel.module.scss';
import PathNodePosition from './PathNodePosition';
import { focusCanvas } from './utils/focusCanvas';

let svgedit: { path: { path: Path } };
let svgEditor: ISVGEditor;
let svgCanvas: ISVGCanvas;

getSVGAsync((globalSVG) => {
  svgedit = globalSVG.Edit;
  svgEditor = globalSVG.Editor;
  svgCanvas = globalSVG.Canvas;
});

const rightPanelEventEmitter = eventEmitterFactory.createEventEmitter('right-panel');

const LINKTYPE_CORNER = 0;
const LINKTYPE_SMOOTH = 1; // same direction, different dist
const LINKTYPE_SYMMETRIC = 2; // same direction, same dist

function RemoveSegment({ className, line, title }: { className: string; line: ISegment; title: string }) {
  const [hover, setHover] = useState(false);
  const [focus, setFocus] = useState(false);
  const host = document.getElementById('selectorParentGroup');
  const preview = host && (hover || focus);
  const start = preview && line.startPoint?.getDisplayPosition();
  const end = preview && line.endPoint?.getDisplayPosition();

  return (
    <>
      <Button
        block
        className={className}
        id="remove-path-segment"
        onBlur={() => setFocus(false)}
        onClick={() => {
          svgCanvas.pathActions.removeSegment(line);
          focusCanvas();
        }}
        onFocus={() => setFocus(true)}
        onMouseEnter={() => setHover(true)}
        onMouseLeave={() => setHover(false)}
      >
        <span className={styles.label}>{title}</span>
      </Button>
      {start &&
        end &&
        host &&
        createPortal(
          <line
            aria-hidden="true"
            className={styles.preview}
            id="segment-removal-preview"
            pointerEvents="none"
            stroke="currentColor"
            strokeWidth={4}
            x1={start.x}
            x2={end.x}
            y1={start.y}
            y2={end.y}
          />,
          host,
        )}
    </>
  );
}

const PanelContent = ({ isMobile = false }: { isMobile?: boolean }): React.ReactNode => {
  const i18n = useI18n();
  const lang = i18n.beambox.right_panel.object_panel.path_edit_panel;
  const positionForm = useId();
  const isPathEditing = useCanvasStore((state) => state.mouseMode === 'pathedit');
  const isInch = useStorageStore((state) => state.isInch);
  const forceUpdate = useForceUpdate();
  const onNodeTypeChange = (newType: NodeLinkType) => {
    svgedit.path.path.setSelectedNodeType(newType);
  };

  useEffect(() => {
    rightPanelEventEmitter.on('UPDATE_PATH_EDIT_PANEL', forceUpdate);

    return () => {
      rightPanelEventEmitter.off('UPDATE_PATH_EDIT_PANEL', forceUpdate);
    };
  }, [forceUpdate]);

  const currentPath = svgedit?.path.path;
  let containsSharpNodes = false;
  let containsRoundNodes = false;
  const isDisabled = !currentPath || currentPath.selected_pts.length === 0;
  let selectedNodeTypes: NodeLinkType[] = [];
  const selectedNodes = currentPath?.selected_pts
    .map((index) => currentPath.nodePoints[index])
    .filter((point) => point);

  if (currentPath) {
    containsSharpNodes = selectedNodes.some((node) => node.isSharp());
    containsRoundNodes = selectedNodes.some((node) => node.isRound());
    selectedNodes.forEach((node) => {
      if (node) {
        selectedNodeTypes.push(node.linkType);
      }
    });
    selectedNodeTypes = [...new Set(selectedNodeTypes)];
    selectedNodeTypes.sort();

    if (selectedNodeTypes.length > 1) {
      selectedNodeTypes = [];
    }
  }

  const distance = isPathEditing && currentPath ? selectedDistanceMm(currentPath) : null;
  const cubic = distance !== null ? selectedCubic(currentPath) : null;
  const cut = distance !== null && !cubic ? selectedCut(currentPath) : null;
  // Keep a single editor per selection. Only desktop supports shared axes and interior cuts on compound paths.
  const line = !isMobile && distance !== null && !cubic && !cut ? removableLine(currentPath) : null;
  const single = isPathEditing && currentPath ? selectedPosition(currentPath) : null;
  const position = !isMobile && isPathEditing && selectedNodes?.length > 1 ? nodePosition(currentPath) : null;
  const canExtend =
    isPathEditing &&
    selectedNodes?.length === 1 &&
    Boolean(selectedNodes[0].prevSeg) !== Boolean(selectedNodes[0].nextSeg) &&
    svgCanvas.pathActions.canExtend();
  const canConnect = selectedNodes?.length === 2 && selectedNodes.every((point) => !point.prevSeg || !point.nextSeg);
  const canDisconnect = selectedNodes?.length === 1 && selectedNodes[0].prev && selectedNodes[0].next;
  // A corner requires two straight edges. Don't parse an entire trace on every drag of a curve.
  const mayHaveCorners = selectedNodes?.some(
    ({ nextSeg, prevSeg }) => (!prevSeg || prevSeg.type === 4) && (!nextSeg || nextSeg.type === 4),
  );
  const hasSelectedControlPoint = Boolean(currentPath?.selectedControlPoint);
  const canDelete = isPathEditing && (selectedNodes?.length > 0 || hasSelectedControlPoint);
  const showEmptyHint = !selectedNodes?.length && !hasSelectedControlPoint;
  const buttonShape = isMobile ? 'round' : 'default';
  const emptyHint = isMobile ? lang.empty_hint_mobile : lang.empty_hint_desktop;

  const onDone = () => {
    // Keep the edited path selected, just like Esc.
    clickSelect();
    focusCanvas();
  };

  const onDelete = (e: React.MouseEvent<HTMLButtonElement>) => {
    const button = e.currentTarget;

    svgEditor.deleteSelected();
    // deleting usually leaves nothing to delete (or ends the edit); don't strand focus on a dead button
    setTimeout(() => {
      const { activeElement } = document;

      if (activeElement !== button && activeElement !== document.body) return;

      if (button.disabled || !button.isConnected) focusCanvas();
    });
  };

  return (
    <div className={styles['node-type-panel']}>
      {isPathEditing && (
        <div aria-label={lang.node_position} className={styles.position} role="group">
          <div aria-level={2} className={styles.title} role="heading">
            {lang.node_position}
            <span aria-hidden className={styles.unit}>
              {isInch ? 'in' : 'mm'}
            </span>
          </div>
          {single ? (
            <NodePosition
              canvas={svgCanvas}
              formId={positionForm}
              isInch={isInch}
              key={String(isInch)}
              onDone={onDone}
              target={single}
            />
          ) : position ? (
            <PathNodePosition
              isInch={isInch}
              key={JSON.stringify([
                getSessionKey(currentPath.elem),
                isInch,
                position.source,
                position.a,
                position.b,
                position.c,
                position.d,
                position.nodes.map(({ point, x, y }) => [point.index, x, y]),
              ])}
              onCommit={svgCanvas.pathActions.setNodePosition}
              position={position}
            />
          ) : (
            <InactivePosition hint={showEmptyHint ? emptyHint : lang.position_unavailable} isInch={isInch} />
          )}
        </div>
      )}
      {!isMobile && (
        <div aria-level={2} className={styles.title} role="heading">
          {lang.node_type}
        </div>
      )}
      <Space.Compact aria-label={lang.node_type} block role="group">
        {(
          [
            { icon: <PathEditIcons.Corner />, name: lang.corner, value: LINKTYPE_CORNER },
            { icon: <PathEditIcons.Smooth />, name: lang.smooth, value: LINKTYPE_SMOOTH },
            { icon: <PathEditIcons.Symmetry />, name: lang.symmetric, value: LINKTYPE_SYMMETRIC },
          ] as const
        ).map(({ icon, name, value }) => {
          const isPressed = selectedNodeTypes.includes(value);

          return (
            <Button
              aria-label={name}
              aria-pressed={isPressed}
              className={styles['compact-button']}
              disabled={isDisabled}
              icon={icon}
              key={value}
              onClick={() => onNodeTypeChange(value)}
              shape={buttonShape}
            >
              <span className={styles.label}>{name}</span>
            </Button>
          );
        })}
      </Space.Compact>
      {/* a property of the selected nodes, like their type: above the actions, so a short dock shows it unscrolled */}
      {isPathEditing && currentPath && !hasSelectedControlPoint && mayHaveCorners && (
        <VertexCornerOptions className={styles.corners} elem={currentPath.elem} selected={currentPath.selected_pts} />
      )}
      {distance !== null && (
        <div className={styles.pair}>
          <output>
            <span>{lang.distance}</span>
            <strong>{isInch ? `${(distance / 25.4).toFixed(4)} in` : `${distance.toFixed(2)} mm`}</strong>
          </output>
          {cut && <CutSegment canvas={svgCanvas} target={cut} />}
          {line && <RemoveSegment className={styles.button} line={line} title={lang.remove_segment} />}
          {cubic && (
            <Button
              block
              className={styles.button}
              onClick={() => {
                svgCanvas.pathActions.straightenSegment(cubic);
                focusCanvas();
              }}
              shape={buttonShape}
            >
              <span className={styles.label}>{lang.straighten}</span>
            </Button>
          )}
        </div>
      )}
      <div
        aria-label={i18n.beambox.right_panel.object_panel.section_title.actions}
        className={styles.actions}
        role="group"
      >
        <Button
          block
          className={styles.button}
          disabled={!containsRoundNodes}
          icon={<PathEditIcons.Sharp />}
          onClick={() => svgCanvas.pathActions.setSharp()}
          shape={buttonShape}
        >
          <span className={styles.label}>{lang.sharp}</span>
        </Button>
        <Button
          block
          className={styles.button}
          disabled={!containsSharpNodes}
          icon={<PathEditIcons.Round />}
          onClick={() => svgCanvas.pathActions.setRound()}
          shape={buttonShape}
        >
          <span className={styles.label}>{lang.round}</span>
        </Button>
        <Button
          block
          className={styles.button}
          disabled={!canConnect && !canExtend}
          icon={<PathEditIcons.Connect />}
          onClick={() => {
            if (canExtend) {
              svgCanvas.pathActions.extendPath();
              focusCanvas();
            } else {
              svgCanvas.pathActions.connectNodes();
            }
          }}
          shape={buttonShape}
        >
          <span className={styles.label}>{canExtend ? lang.extend : lang.connect}</span>
        </Button>
        <Button
          block
          className={styles.button}
          disabled={!canDisconnect}
          icon={<PathEditIcons.Disconnect />}
          onClick={() => svgCanvas.pathActions.disconnectNode()}
          shape={buttonShape}
        >
          <span className={styles.label}>{lang.disconnect}</span>
        </Button>
        <Button
          block
          className={styles.button}
          disabled={!canDelete}
          icon={<TrashIcon />}
          onClick={onDelete}
          shape={buttonShape}
        >
          <span className={styles.label}>{lang.delete}</span>
        </Button>
      </div>
      {!isMobile && isPathEditing && (
        <div className={styles.footer}>
          <Button
            block
            className={styles.done}
            form={single ? positionForm : undefined}
            htmlType={single ? 'submit' : 'button'}
            onClick={single ? undefined : onDone}
            type="primary"
          >
            {i18n.buttons.done}
          </Button>
        </div>
      )}
    </div>
  );
};

function PathEditPanel(): React.ReactNode {
  const isMobile = useIsMobile();
  const title = useI18n().topbar.menu.tab_path_edit;

  return isMobile ? (
    // a box-less wrapper: the floating panel takes no props of its own for the landmark
    <div aria-label={title} className={styles.landmark} role="complementary">
      <FloatingPanel
        anchors={[0, 300]}
        className={styles.panel}
        onClose={() => svgCanvas?.pathActions.toSelectMode(svgedit?.path.path.elem)}
        title={title}
      >
        <PanelContent isMobile />
      </FloatingPanel>
    </div>
  ) : (
    <div aria-label={title} className={styles.panel} id="pathedit-panel" role="complementary">
      <PanelContent />
    </div>
  );
}

export default PathEditPanel;
