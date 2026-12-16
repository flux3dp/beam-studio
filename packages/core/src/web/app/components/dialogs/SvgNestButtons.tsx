import * as React from 'react';
import { useCallback, useEffect, useRef, useState } from 'react';

import { CaretRightOutlined, CheckOutlined, LoadingOutlined } from '@ant-design/icons';
import { Button, Checkbox } from 'antd';

import Alert from '@core/app/actions/alert-caller';
import constant from '@core/app/actions/beambox/constant';
import { useIsMobile } from '@core/app/stores/screenStore';
import { useStorageStore } from '@core/app/stores/storageStore';
import selectionManager from '@core/app/svgedit/selection';
import DraggableModal from '@core/app/widgets/DraggableModal';
import UnitInput from '@core/app/widgets/UnitInput';
import isWeb from '@core/helpers/is-web';
import requirejsHelper from '@core/helpers/requirejs-helper';
import useI18n from '@core/helpers/useI18n';

import getNestElements from './getNestElements';
import type { NestReport } from './smartNest/placement';
import type { NestEngine } from './smartNest/session';
import { startNest } from './smartNest/session';
import { InvalidStockError, onReferenceLayer, stockOptions } from './smartNest/stock';
import styles from './SvgNestButtons.module.scss';

async function setUpSvgNest() {
  if (isWeb()) {
    await requirejsHelper('js/lib/svg-nest/svgnest');
    await requirejsHelper('js/lib/svg-nest/util/geometryutil');
    await requirejsHelper('js/lib/svg-nest/util/parallel');
  }
}

const getSvgNest = (): NestEngine | undefined => (window as Window & { SvgNest?: NestEngine }).SvgNest;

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
  const [invalidStock, setInvalidStock] = useState(false);
  const [stock, setStock] = useState<SVGElement>();
  const [choices, setChoices] = useState(stockOptions);
  /** In mm, null while the field holds no number */
  const [spacing, setSpacing] = useState<null | number>(DEFAULT_SPACING);
  const [allowRotation, setAllowRotation] = useState(true);
  const {
    beambox: {
      document_panel: { workarea },
      right_panel: {
        laser_panel: { common_line: mergeLabel },
      },
      tool_panels: lang,
    },
    buttons: tButtons,
  } = useI18n();
  const isMobile = useIsMobile();
  const isInch = useStorageStore((state) => state.isInch);

  const [report, setReport] = useState<NestReport | null>(null);
  const finishRef = useRef<((commit: boolean) => boolean) | null>(null);

  useEffect(
    () => () => {
      finishRef.current?.(false);
      finishRef.current = null;
    },
    [],
  );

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

  const stop = useCallback((): boolean => {
    const finish = finishRef.current;

    finishRef.current = null;
    setIsWorking(false);

    return finish?.(true) ?? false;
  }, []);

  const close = useCallback((): void => {
    // Keep a failed run's explanation visible. Done while idle still dismisses the panel.
    if (!isWorking || stop()) onClose();
  }, [isWorking, onClose, stop]);

  const start = useCallback(async (): Promise<void> => {
    if (!isSpacingValid || finishRef.current) return;

    setReport(null);
    setInvalidStock(false);

    if (!getSvgNest()) {
      setIsLoading(true);

      const isLoaded = await ensureSvgNest();

      setIsLoading(false);

      if (!isLoaded) {
        setHasFailed(true);

        return;
      }
    }

    const selected = [...selectionManager.getSelectedElements(true)];
    const candidates = selected.length ? selected : getNestElements();

    selectionManager.clearSelection();

    // Clearing selection first returns members of a temporary group to their real layers.
    const elems = stock ? candidates.filter((elem) => elem !== stock && !onReferenceLayer(elem)) : candidates;

    if (elems.length === 0) {
      if (selected.length) selectionManager.multiSelect(selected);

      Alert.popUp({ caption: lang.nest, message: lang._nest.no_element });

      return;
    }

    try {
      // the polygons handed to SvgNest are in canvas units, so convert the physical spacing exactly once
      const finish = startNest(
        getSvgNest()!,
        elems,
        {
          rotations: allowRotation ? 4 : 1,
          spacing: spacing! * constant.dpmm,
        },
        setReport,
        stock,
      );

      finishRef.current = (commit) => {
        const { applied, restoreSelection } = finish(commit);

        if (restoreSelection && (applied || selected.length)) selectionManager.multiSelect(elems);

        if (applied) setReport(null);

        return applied;
      };
    } catch (error) {
      setInvalidStock(error instanceof InvalidStockError);
      setHasFailed(!(error instanceof InvalidStockError));

      if (!(error instanceof InvalidStockError)) console.error('Failed to start Smart Nest', error);

      if (selected.length) selectionManager.multiSelect(selected);

      return;
    }

    setHasFailed(false);
    setIsWorking(true);
  }, [allowRotation, isSpacingValid, lang, spacing, stock]);

  // Escape stops a run and leaves the result on the canvas; when idle it closes the panel
  const onEscape = useCallback((): void => {
    if (isWorking) stop();
    else close();
  }, [close, isWorking, stop]);

  const messages = lang._nest;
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
        <label className={styles.label} htmlFor="svg-nest-stock">
          {messages.stock}
        </label>
        <select
          aria-describedby="svg-nest-stock-hint"
          className={styles.stock}
          disabled={isWorking}
          id="svg-nest-stock"
          onChange={(event) => {
            setReport(null);
            setInvalidStock(false);
            setHasFailed(false);
            setStock(choices.find((option) => option.id === event.target.value));
          }}
          onFocus={() => setChoices(stockOptions())}
          value={stock?.id ?? ''}
        >
          <option value="">{workarea}</option>
          {stock && !choices.includes(stock) && (
            <option disabled value={stock.id}>
              {messages.invalid_stock}
            </option>
          )}
          {choices.map((elem) => (
            <option key={elem.id} value={elem.id}>
              {elem.getAttribute('data-object-name') || '#' + elem.id.replace(/^svg_/, '')}
            </option>
          ))}
        </select>
      </div>
      <div className={styles.hint} id="svg-nest-stock-hint">
        {messages.stock_hint}
      </div>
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
          onChange={(value) => {
            setReport(null);
            setSpacing(value);
          }}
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
          onChange={(e) => {
            setReport(null);
            setAllowRotation(e.target.checked);
          }}
        >
          {lang._nest.allow_rotation}
        </Checkbox>
      </div>
      {spacing === 0 && !isWorking && <div className={styles.hint}>{messages.merge_hint}</div>}
      <div aria-live="polite">
        {invalidStock && <div className={styles.error}>{messages.invalid_stock}</div>}
        {hasFailed && <div className={styles.error}>{messages.start_failed}</div>}
        {report?.type === 'empty' && <div>{messages.no_result}</div>}
        {report?.type === 'invalid' && <div className={styles.error}>{messages.invalid_result}</div>}
        {report?.type === 'partial' && (
          <div className={styles.summary}>
            <strong>
              {messages.this_sheet} {report.count} / {report.total}
            </strong>
            {(['other', 'oversized', 'unplaced'] as const).map(
              (key) =>
                (report[key].length > 0 || key === 'oversized') && (
                  <div key={key}>
                    {messages[key]} {report[key].length}
                    {report[key].map(({ label, locate }, index) => (
                      <Button
                        aria-label={messages.locate + ' ' + label}
                        className={styles.part}
                        key={index}
                        onClick={locate}
                        size="small"
                        title={messages.locate}
                        type="link"
                      >
                        {label}
                      </Button>
                    ))}
                  </div>
                ),
            )}
            <div>{messages.unchanged}</div>
          </div>
        )}
        {report?.type === 'ready' && (
          <>
            <strong>
              {messages.this_sheet} {report.outlines.length} / {report.outlines.length}
            </strong>
            {report.common && (
              <div>
                {mergeLabel} ≈ {(report.common.length / constant.dpmm / (isInch ? 25.4 : 1)).toFixed(isInch ? 3 : 2)}{' '}
                {isInch ? 'in' : 'mm'}
              </div>
            )}
            <svg
              aria-hidden
              className={styles.preview}
              viewBox={[
                report.boundary.minX,
                report.boundary.minY,
                report.boundary.maxX - report.boundary.minX,
                report.boundary.maxY - report.boundary.minY,
              ].join(' ')}
            >
              {report.stock && (
                <path
                  className={styles.sheet}
                  d={[report.stock.outline, ...report.stock.holes]
                    .map((ring) => 'M' + ring.map(({ x, y }) => [x, y].join(',')).join('L') + 'Z')
                    .join('')}
                  fillRule="evenodd"
                  vectorEffect="non-scaling-stroke"
                />
              )}
              {report.outlines.map((points, index) => (
                <polygon
                  key={report.placements[index].id}
                  points={points.map(({ x, y }) => [x, y].join(',')).join(' ')}
                  vectorEffect="non-scaling-stroke"
                />
              ))}
              {report.common?.shared.map(([start, end], i) => (
                <line
                  className={styles.shared}
                  key={i}
                  vectorEffect="non-scaling-stroke"
                  x1={start.x}
                  x2={end.x}
                  y1={start.y}
                  y2={end.y}
                />
              ))}
            </svg>
          </>
        )}
      </div>
    </DraggableModal>
  );
};

export default SvgNestButtons;
