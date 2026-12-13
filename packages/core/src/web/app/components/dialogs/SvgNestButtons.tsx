import * as React from 'react';
import { useCallback, useEffect, useRef, useState } from 'react';

import { CaretRightOutlined, CheckOutlined, LoadingOutlined } from '@ant-design/icons';
import { Button, Checkbox } from 'antd';

import Alert from '@core/app/actions/alert-caller';
import constant from '@core/app/actions/beambox/constant';
import { useIsMobile } from '@core/app/stores/screenStore';
import { useStorageStore } from '@core/app/stores/storageStore';
import { GROUP_ANGLES_ATTR, GROUP_IDS_ATTR } from '@core/app/svgedit/group/crossLayerGroup';
import { wrapGroupsAsUnits } from '@core/app/svgedit/group/groupUnits';
import history from '@core/app/svgedit/history/history';
import undoManager from '@core/app/svgedit/history/undoManager';
import selectionManager from '@core/app/svgedit/selection';
import { getBBox } from '@core/app/svgedit/utils/getBBox';
import workareaManager from '@core/app/svgedit/workarea';
import DraggableModal from '@core/app/widgets/DraggableModal';
import UnitInput from '@core/app/widgets/UnitInput';
import getClipperLib from '@core/helpers/clipper/getClipperLib';
import isWeb from '@core/helpers/is-web';
import requirejsHelper from '@core/helpers/requirejs-helper';
import { getSVGAsync } from '@core/helpers/svg-editor-helper';
import useI18n from '@core/helpers/useI18n';

import getNestElements from './getNestElements';
import styles from './SvgNestButtons.module.scss';

let svgedit: any;

getSVGAsync((globalSVG) => {
  svgedit = globalSVG.Edit;
});

async function setUpSvgNest() {
  if (isWeb()) {
    await requirejsHelper('js/lib/svg-nest/svgnest');
    await requirejsHelper('js/lib/svg-nest/util/geometryutil');
    await requirejsHelper('js/lib/svg-nest/util/parallel');
  }
}

const getSvgNest = (): any => window['SvgNest' as any];

/** Loads the nesting library if needed; resolves whether it is available */
const ensureSvgNest = async (): Promise<boolean> => {
  if (getSvgNest()) return true;

  try {
    await setUpSvgNest();
  } catch (error) {
    console.error('Failed to load Smart Nest', error);
  }

  return Boolean(getSvgNest());
};

/** Default space between nested objects, in mm */
const DEFAULT_SPACING = 2;

interface SvgNestButtonsProps {
  onClose: () => void;
}

const SvgNestButtons = ({ onClose }: SvgNestButtonsProps): React.JSX.Element => {
  const [isWorking, setIsWorking] = useState(false);
  const [isLoading, setIsLoading] = useState(() => !getSvgNest());
  const [hasFailed, setHasFailed] = useState(false);
  /** In mm, null while the field holds no number */
  const [spacing, setSpacing] = useState<null | number>(DEFAULT_SPACING);
  const [allowRotation, setAllowRotation] = useState(true);
  const {
    beambox: { tool_panels: lang },
    buttons: tButtons,
  } = useI18n();
  const isMobile = useIsMobile();
  const isInch = useStorageStore((state) => state.isInch);

  const undoNestChangesRef = useRef<any[]>([]);
  const nestedElementsRef = useRef<any[]>([]);
  const unwrapGroupsRef = useRef<() => void>(() => {});

  useEffect(() => {
    if (getSvgNest()) return;

    let isMounted = true;

    ensureSvgNest().then((isLoaded) => {
      if (!isMounted) return;

      setIsLoading(false);
      setHasFailed(!isLoaded);
    });

    return () => {
      isMounted = false;
    };
  }, []);

  const isSpacingValid = typeof spacing === 'number' && Number.isFinite(spacing) && spacing >= 0;

  const nestElements = useCallback((elements: Element[], containerElem?: HTMLElement, config?: any) => {
    let containerPoints;
    const ClipperLib = getClipperLib();

    if (containerElem) {
      const containerDPath = svgedit.utilities.getPathDFromElement(containerElem);
      const bbox = getBBox(containerElem as SVGGraphicsElement, { ignoreTransform: true });
      const rotation = {
        angle: svgedit.utilities.getRotationAngle(containerElem),
        cx: bbox.x + bbox.width / 2,
        cy: bbox.y + bbox.height / 2,
      };

      containerPoints = ClipperLib.dPathToPointPathsAndScale(containerDPath, rotation, 1);
    } else {
      const {
        boundary: { maxX, maxY, minX, minY },
      } = workareaManager;

      containerPoints = [
        { x: minX, y: minY },
        { x: maxX, y: minY },
        { x: maxX, y: maxY },
        { x: minX, y: maxY },
      ];
    }

    const elemPoints = [];

    undoNestChangesRef.current = [];
    nestedElementsRef.current = [...elements];

    // a cross-layer group is nested as one object, like a <g> group
    const { elems: units, unwrap } = wrapGroupsAsUnits(elements);

    elements = units;
    unwrapGroupsRef.current = unwrap;
    for (let i = 0; i < elements.length; i++) {
      let elem = elements[i];

      if (!elem || elem.tagName === 'filter') {
        continue;
      }

      const bbox = getBBox(elem);
      const id = elem.getAttribute('id');
      const rotation = {
        angle: svgedit.utilities.getRotationAngle(elem),
        cx: bbox.x + bbox.width / 2,
        cy: bbox.y + bbox.height / 2,
      };

      let points;
      const d = svgedit.utilities.getPathDFromElement(elem);

      if (d) {
        const pointPaths = ClipperLib.dPathToPointPathsAndScale(d, rotation, 1);

        if (pointPaths.length === 1) {
          [points] = pointPaths;
        }
      }

      if (!points) {
        points = [
          { x: bbox.x, y: bbox.y },
          { x: bbox.x + bbox.width, y: bbox.y },
          { x: bbox.x + bbox.width, y: bbox.y + bbox.height },
          { x: bbox.x, y: bbox.y + bbox.height },
        ];

        if (rotation.angle) {
          const rad = rotation.angle * (Math.PI / 180);

          points = points.map((p) => {
            const x = p.x - rotation.cx;
            const y = p.y - rotation.cy;
            const newX = x * Math.cos(rad) - y * Math.sin(rad) + rotation.cx;
            const newY = y * Math.cos(rad) + x * Math.sin(rad) + rotation.cy;

            return { x: newX, y: newY };
          });
        }
      }

      points.source = id;
      points.id = elemPoints.length;

      // SvgNest does not support 2 points line segment, here is a hacking to allow the arrangement
      if (points.length === 2) {
        points.push(points[1]);
      }

      elemPoints.push(points);

      const elementsToUndo: any[] = [elem];

      while (elementsToUndo.length > 0) {
        elem = elementsToUndo.pop();

        if (elem.nodeType !== 1) {
          continue;
        }

        const undoRecord = {
          // the angles: a group that the nesting turned remembers it (see wrapGroupsAsUnits)
          attrs: {
            [GROUP_ANGLES_ATTR]: elem.getAttribute(GROUP_ANGLES_ATTR),
            [GROUP_IDS_ATTR]: elem.getAttribute(GROUP_IDS_ATTR),
            transform: elem.getAttribute('transform'),
          } as { [key: string]: null | string },
          element: elem,
        };

        switch (elem.tagName) {
          case 'path':
            undoRecord.attrs.d = elem.getAttribute('d');
            break;
          case 'polygon':
            undoRecord.attrs.points = elem.getAttribute('points');
            break;
          case 'ellipse':
            undoRecord.attrs.cx = elem.getAttribute('cx');
            undoRecord.attrs.cy = elem.getAttribute('cy');
            break;
          default:
            undoRecord.attrs.x = elem.getAttribute('x');
            undoRecord.attrs.y = elem.getAttribute('y');
            break;
        }

        elementsToUndo.push(...elem.childNodes);
        undoNestChangesRef.current.push(undoRecord);
      }
    }

    const SvgNest = getSvgNest();

    if (config) {
      SvgNest.config(config);
    }

    SvgNest.nestElements(containerPoints, elemPoints);
  }, []);

  const stopNestElement = useCallback((): void => {
    const SvgNest = getSvgNest();

    SvgNest.stop();
    // before the commands are built: they read the members' final attributes
    unwrapGroupsRef.current();
    unwrapGroupsRef.current = () => {};

    const batchCmd = new history.BatchCommand('Svg Nest');

    for (const change of undoNestChangesRef.current) {
      const elem = change.element;

      // the wrapper of a cross-layer group is gone by now
      if (!elem.isConnected) continue;

      const subCmd = new history.ChangeElementCommand(elem, change.attrs);

      batchCmd.addSubCommand(subCmd);
    }

    if (!batchCmd.isEmpty()) {
      undoManager.addCommandToHistory(batchCmd);
    }

    selectionManager.multiSelect(nestedElementsRef.current);
    nestedElementsRef.current = [];
  }, []);

  const stop = useCallback((): void => {
    stopNestElement();
    setIsWorking(false);
  }, [stopNestElement]);

  const close = useCallback((): void => {
    if (isWorking) {
      stopNestElement();
    }

    onClose();
  }, [isWorking, onClose, stopNestElement]);

  const start = useCallback(async (): Promise<void> => {
    if (!isSpacingValid) return;

    if (!getSvgNest()) {
      setIsLoading(true);

      const isLoaded = await ensureSvgNest();

      setIsLoading(false);

      if (!isLoaded) {
        setHasFailed(true);

        return;
      }
    }

    const elems = selectionManager.getSelectedElements(true);

    selectionManager.clearSelection();

    // nothing selected: everything on the shown, unlocked layers of the canvas being edited
    if (elems.length === 0) elems.push(...getNestElements());

    if (elems.length === 0) {
      Alert.popUp({ caption: lang.nest, message: lang._nest.no_element });

      return;
    }

    try {
      // the polygons handed to SvgNest are in canvas units, so convert the physical spacing exactly once
      nestElements(elems, undefined, {
        // svgnest ignores a rotation count of 0, so a single orientation means no rotation
        rotations: allowRotation ? 4 : 1,
        spacing: spacing! * constant.dpmm,
      });
    } catch (error) {
      console.error('Failed to start Smart Nest', error);
      setHasFailed(true);
      selectionManager.multiSelect(elems);

      return;
    }

    setHasFailed(false);
    setIsWorking(true);
  }, [allowRotation, isSpacingValid, lang, nestElements, spacing]);

  // Escape stops a run and leaves the result on the canvas; when idle it closes the panel
  const onEscape = useCallback((): void => {
    if (isWorking) stop();
    else close();
  }, [close, isWorking, stop]);

  const spacingErrorId = 'svg-nest-spacing-error';

  return (
    <DraggableModal
      className={styles.modal}
      defaultPosition={isMobile ? { x: 0, y: -56 } : { x: 60, y: -60 }}
      footer={
        <div className={styles.footer}>
          <Button
            disabled={!isWorking && (isLoading || !isSpacingValid)}
            icon={isWorking ? <LoadingOutlined aria-hidden /> : <CaretRightOutlined aria-hidden />}
            onClick={isWorking ? stop : start}
            type="primary"
          >
            {isWorking ? lang._nest.stop_nest : lang._nest.start_nest}
          </Button>
          <Button icon={<CheckOutlined aria-hidden />} onClick={close}>
            {tButtons.done}
          </Button>
        </div>
      }
      mask={isWorking}
      maskClosable={false}
      onCancel={onEscape}
      open
      scrollableContent
      styles={{ mask: { background: 'transparent' } }}
      title={lang.nest}
      width={280}
      // while idle the canvas stays usable (e.g. to change the selection); a run blocks background edits
      wrapClassName={isWorking ? undefined : styles['pass-through']}
      xRef={isMobile ? 'center' : 'left'}
      yRef="bottom"
    >
      <div className={styles.field}>
        <label className={styles.label} htmlFor="svg-nest-spacing">
          {lang._nest.spacing}
        </label>
        <UnitInput
          addonAfter={isInch ? 'in' : 'mm'}
          aria-describedby={isSpacingValid ? undefined : spacingErrorId}
          aria-invalid={isSpacingValid ? undefined : true}
          autoFocus
          className={styles.input}
          data-testid="spacing"
          disabled={isWorking}
          id="svg-nest-spacing"
          isInch={isInch}
          min={0}
          onChange={setSpacing}
          precision={isInch ? 3 : 2}
          status={isSpacingValid ? undefined : 'error'}
          step={isInch ? 2.54 : 1}
          type="number"
          value={spacing ?? undefined}
        />
      </div>
      {!isSpacingValid && (
        <div className={styles.error} id={spacingErrorId}>
          {lang._nest.invalid_spacing}
        </div>
      )}
      <div className={styles.field}>
        <Checkbox
          checked={allowRotation}
          data-testid="allow-rotation"
          disabled={isWorking}
          onChange={(e) => setAllowRotation(e.target.checked)}
        >
          {lang._nest.allow_rotation}
        </Checkbox>
      </div>
      <div aria-live="polite">{hasFailed && <div className={styles.error}>{lang._nest.start_failed}</div>}</div>
    </DraggableModal>
  );
};

export default SvgNestButtons;
