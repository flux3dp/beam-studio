import React, { useEffect, useMemo, useRef, useState } from 'react';

import { Button, Checkbox, Flex, InputNumber } from 'antd';
import classNames from 'classnames';
import { sprintf } from 'sprintf-js';

import { LayerModule } from '@core/app/constants/layer-module/layer-modules';
import type { WorkAreaModel } from '@core/app/constants/workarea-constants';
import UnitInput from '@core/app/widgets/UnitInput';
import getOpenCV from '@core/helpers/api/open-cv';
import { getFixBacklash, setFixBacklash } from '@core/helpers/device/galvoCalibration/backlash';
import { captureCoupon } from '@core/helpers/device/galvoCalibration/capture';
import type { CapturedCoupon } from '@core/helpers/device/galvoCalibration/captureGrid';
import { CAPTURE_AIM_INSET_MM } from '@core/helpers/device/galvoCalibration/captureGrid';
import {
  L_FRAME_MARK_FEEDRATE,
  L_FRAME_WARM_UP_ROUNDS,
  markCoupon,
  markLFrame,
  markSquare,
  stationFor,
  stationProblem,
  stitchStations,
  stitchTest,
} from '@core/helpers/device/galvoCalibration/mark';
import type { CalibrationRound, ScaleSuggestion, SolveResult } from '@core/helpers/device/galvoCalibration/solve';
import {
  buildSolveParams,
  composeFieldCorrection,
  formatSolverNumber,
  formatValidation,
  gridMaxShift,
  suggestScales,
} from '@core/helpers/device/galvoCalibration/solve';
import type { GalvoConfig, GalvoFieldCorrection, GalvoModule } from '@core/helpers/device/galvoConfig';
import { COUPON_GRID_BY_FIELD, galvoBlockMm } from '@core/helpers/device/galvoCoupon';
import type { GalvoPoint } from '@core/helpers/device/galvoExec';
import i18n from '@core/helpers/i18n';
import type { IDeviceInfo } from '@core/interfaces/IDevice';

import blockStyles from './Block.module.scss';
import { getGalvoCalibrationStrings } from './galvoCalibrationStrings';
import type { GalvoAction } from './GalvoManualBlock';
import type { MarkParameters } from './ParametersBlock';

interface Props {
  config: GalvoConfig;
  device: IDeviceInfo;
  isInch: boolean;
  module: GalvoModule;
  offsets: GalvoPoint;
  /** Put a field correction (null: none) into the settings on screen (not the machine). */
  onApplyGrid: (correction: GalvoFieldCorrection | null) => void;
  /** Apply the suggested scales to the settings on screen (not to the machine). */
  onApplyScales: (scales: { scaleX: number; scaleY: number }) => void;
  pending: GalvoAction | null;
  run: (action: GalvoAction, label: string, body: () => Promise<void>) => Promise<void>;
}

const DEFAULT_CENTER: GalvoPoint = { x: 100, y: 100 };

const fmt = formatSolverNumber;

/**
 * What the galvo marks (coupon, square, stitch test) start with on each head; the operator can
 * change them here without touching the mark parameters of the dialog above.
 */
const GALVO_MARK_DEFAULTS: Record<GalvoModule, MarkParameters> = {
  [LayerModule.GALVO_CO2]: { power: 30, speed: 500 },
  [LayerModule.GALVO_MOPA]: { power: 20, speed: 100 },
};

/** The nozzle's L frame: power %, speed mm/s (the gantry is driven in mm/min, so ×60). */
const L_FRAME_DEFAULTS = { passes: 1, power: 0.1, speedMmS: L_FRAME_MARK_FEEDRATE / 60 };

/**
 * The field-lens calibration loop (PRD docs/prd/hexa-ii-galvo/hexa-g-galvo-calibration.md): mark
 * the coupon and its ruler, photograph them, solve, apply the suggestion, and check the result
 * with three stitched squares. Every button couples or parks the head itself.
 *
 * TODO: dev only, hence the untranslated labels; the release flow is meant to be a step-by-step
 * dialog of its own (PRD §11 decision 6).
 */
const GalvoCalibrationBlock = ({
  config,
  device,
  isInch,
  module,
  offsets,
  onApplyGrid,
  onApplyScales,
  pending,
  run,
}: Props): React.JSX.Element => {
  const model = device.model as WorkAreaModel;
  const ts = useMemo(() => getGalvoCalibrationStrings(i18n.getActiveLang()), []);
  const [center, setCenter] = useState<GalvoPoint>(DEFAULT_CENTER);
  const [galvoMark, setGalvoMark] = useState<MarkParameters>(GALVO_MARK_DEFAULTS[module]);
  const [lFrame, setLFrame] = useState({ ...L_FRAME_DEFAULTS, warmUpRounds: L_FRAME_WARM_UP_ROUNDS });
  /** The result on screen is a photograph loaded from a file, not a capture: solved as one. */
  const [isPhotograph, setIsPhotograph] = useState(false);
  const photoInput = useRef<HTMLInputElement>(null);
  const [fixBacklash, setFix] = useState(getFixBacklash);
  const [step, setStep] = useState<null | string>(null);
  const [captured, setCaptured] = useState<CapturedCoupon | null>(null);
  const [captureWarnings, setCaptureWarnings] = useState<string[]>([]);
  const [aimInset, setAimInset] = useState(CAPTURE_AIM_INSET_MM);
  const [solved, setSolved] = useState<null | { result: SolveResult; suggestion: ScaleSuggestion }>(null);
  const [annotatedUrl, setAnnotatedUrl] = useState<null | string>(null);
  const [rounds, setRounds] = useState<CalibrationRound[]>([]);
  /**
   * What the coupon on the bed was marked with: the scales a solved round records as "sent", and
   * the field correction its points were pre-distorted with -- the one on screen, since Beam Studio
   * applies it itself before anything reaches the machine.
   */
  const markedWith = useRef<null | {
    correction: GalvoFieldCorrection | null | undefined;
    scaleX: number;
    scaleY: number;
  }>(null);
  const cancelRequested = useRef(false);

  const busy = pending !== null;
  const station = stationFor(center, offsets);
  const problem = stationProblem(model, station);
  // the lens in the settings decides the coupon's node count and the square's side
  const squareMm = galvoBlockMm(config.workarea);
  const nodeCount = COUPON_GRID_BY_FIELD[config.workarea] ** 2;
  const stitchProblem = useMemo(
    () =>
      stitchStations(center, offsets, squareMm)
        .map((s) => stationProblem(model, s))
        .find(Boolean) ?? null,
    [center, model, offsets, squareMm],
  );

  // a different head starts from its own defaults
  useEffect(() => setGalvoMark(GALVO_MARK_DEFAULTS[module]), [module]);

  // Object URLs are only released here; the results they show outlive the actions that made them.
  useEffect(
    () => () => {
      if (captured) URL.revokeObjectURL(captured.url);
    },
    [captured],
  );
  useEffect(
    () => () => {
      if (annotatedUrl) URL.revokeObjectURL(annotatedUrl);
    },
    [annotatedUrl],
  );

  // Esc cancels a capture after the tile in progress. Only listened to while capturing.
  useEffect(() => {
    if (pending !== 'capture') return undefined;

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') cancelRequested.current = true;
    };

    window.addEventListener('keydown', onKeyDown);

    return () => window.removeEventListener('keydown', onKeyDown);
  }, [pending]);

  const withStep = async (body: () => Promise<void>) => {
    try {
      await body();
    } finally {
      setStep(null);
    }
  };

  const site = { center, fixBacklash, model, offsets };
  const { power, speed } = galvoMark;

  const handleCoupon = () =>
    run('coupon', ts.markCoupon, () =>
      withStep(async () => {
        await markCoupon({ ...site, config, module, onStep: setStep, power, speed });
        markedWith.current = {
          correction: config.fieldCorrection,
          scaleX: config.galvoParameters.x.scale,
          scaleY: config.galvoParameters.y.scale,
        };
      }),
    );

  const handleSquare = () =>
    run('square', ts.markSquareAction, () =>
      withStep(() => markSquare({ ...site, config, module, onStep: setStep, power, speed })),
    );

  const handleLFrame = () =>
    run('lframe', ts.markLFrame, () =>
      withStep(() =>
        markLFrame({
          ...site,
          feedrate: Math.round(lFrame.speedMmS * 60),
          onStep: setStep,
          passes: lFrame.passes,
          power: lFrame.power,
          warmUpRounds: lFrame.warmUpRounds,
        }),
      ),
    );

  const handleCapture = () =>
    run('capture', ts.capture, () =>
      withStep(async () => {
        cancelRequested.current = false;

        setCaptureWarnings([]);

        const result = await captureCoupon({
          aimInsetMm: aimInset,
          center,
          isCancelled: () => cancelRequested.current,
          model,
          onProgress: (done, total) => setStep(sprintf(ts.capturing, done, total)),
          onStep: setStep,
          onWarning: (message) => setCaptureWarnings((warnings) => [...warnings, message]),
        });

        if (result) {
          setCaptured(result);
          setIsPhotograph(false);
          setSolved(null);
          setAnnotatedUrl(null);
        }
      }),
    );

  /**
   * A photograph of the sheet from any camera, a phone included: the solver finds the coupon
   * and fits a projective ruler, so the scale and origin given here are only a starting point
   * (an image of about 250 mm across, centred on the sheet).
   */
  const handlePhotograph = async (file: File | null | undefined) => {
    if (!file) return;

    const url = URL.createObjectURL(file);
    const { height, width } = await new Promise<{ height: number; width: number }>((resolve, reject) => {
      const img = new Image();

      img.onload = () => resolve({ height: img.naturalHeight, width: img.naturalWidth });
      img.onerror = () => reject(new Error(ts.notAnImage));
      img.src = url;
    });
    const pxPerMm = Math.max(width, height) / 250;

    setCaptured({
      blob: file,
      heightPx: height,
      originMm: { x: center.x - width / 2 / pxPerMm, y: center.y - height / 2 / pxPerMm },
      pxPerMm,
      url,
      widthPx: width,
    });
    setIsPhotograph(true);
    setCaptureWarnings([]);
    setSolved(null);
    setAnnotatedUrl(null);
  };

  const handleSolve = () =>
    run('solve', ts.solve, () =>
      withStep(async () => {
        if (!captured) return;

        setStep(ts.solving);

        const params = buildSolveParams(captured, config, { center, photograph: isPhotograph });
        let answer: { annotated: Blob | null; result: SolveResult };

        try {
          answer = await getOpenCV().solveGalvoCoupon<SolveResult>(captured.blob, params);
        } catch (error) {
          // fluxghost's refusals carry a reason the generic formatter drops (RULER_INVALID: why)
          const { info, reason } = (error ?? {}) as { info?: string; reason?: string };

          throw info ? new Error(`${info}${reason ? `: ${reason}` : ''}`) : error;
        }

        const { annotated, result } = answer;
        const sent = markedWith.current ?? {
          scaleX: config.galvoParameters.x.scale,
          scaleY: config.galvoParameters.y.scale,
        };
        const round: CalibrationRound = {
          measured: {
            affine_rms: result.affine_rms,
            scale_x: result.scale_x,
            scale_y: result.scale_y,
            skew_deg: result.skew_deg,
          },
          sent,
        };

        setSolved({ result, suggestion: suggestScales(round) });
        setRounds((cur) => [...cur, round]);
        setAnnotatedUrl(annotated ? URL.createObjectURL(annotated) : null);
      }),
    );

  const handleApply = () => {
    if (!solved) return;

    const { scaleX, scaleY } = solved.suggestion;

    onApplyScales({
      scaleX: scaleX ?? config.galvoParameters.x.scale,
      scaleY: scaleY ?? config.galvoParameters.y.scale,
    });
  };

  /**
   * The measured residual added to the correction the coupon was marked with. A loaded photograph
   * has no record of that, so the correction on screen stands in for it.
   */
  const handleApplyGrid = () => {
    if (!solved?.result.grid) return;

    const marked = markedWith.current ? markedWith.current.correction : config.fieldCorrection;

    onApplyGrid(composeFieldCorrection(marked, solved.result.grid));
  };

  const handleStitch = () =>
    run('stitch', ts.stitchTest, () =>
      withStep(() => stitchTest({ ...site, config, module, onStep: setStep, power, speed })),
    );

  const toggleFix = (value: boolean) => {
    setFixBacklash(value);
    setFix(value);
  };

  const result = solved?.result;
  const suggestion = solved?.suggestion;

  const moduleName = module === LayerModule.GALVO_MOPA ? ts.mopaGalvo : ts.co2Galvo;
  const galvoDefaults = GALVO_MARK_DEFAULTS[module];
  const grid = config.fieldCorrection;

  return (
    <Flex className={classNames(blockStyles.block, blockStyles['full-row'])} gap={8} vertical>
      <div className={blockStyles.title}>{ts.title}</div>

      <div className={blockStyles.subtitle}>{ts.position}</div>
      <Flex align="center" gap={16} wrap>
        <span>{ts.fieldCenterOnBed}</span>
        {(['x', 'y'] as const).map((axis) => (
          <Flex align="center" className={blockStyles.row} gap={8} key={axis}>
            <span className={blockStyles.label}>{axis.toUpperCase()}</span>
            <UnitInput
              addonAfter={isInch ? 'in' : 'mm'}
              className={blockStyles.input}
              data-testid={`calibration-center-${axis}`}
              isInch={isInch}
              onChange={(value) => {
                if (value !== null) setCenter({ ...center, [axis]: value });
              }}
              precision={isInch ? 4 : 2}
              size="small"
              value={center[axis]}
            />
          </Flex>
        ))}
        <span data-testid="calibration-station" style={problem ? { color: '#d4380d' } : undefined}>
          {sprintf(ts.gantryStation, station.x, station.y)}
          {problem ? ` — ${problem}` : ''}
        </span>
      </Flex>
      <Flex align="center" gap={8} wrap>
        <Checkbox checked={fixBacklash} data-testid="fix-backlash" onChange={(e) => toggleFix(e.target.checked)}>
          {ts.fixBacklash}
        </Checkbox>
        <span className={blockStyles.hint}>{ts.fixBacklashHint}</span>
      </Flex>

      <div className={blockStyles.subtitle}>{ts.galvo}</div>
      <Flex align="center" gap={16} wrap>
        <Flex align="center" className={blockStyles.row} gap={8}>
          <span className={blockStyles.label}>{ts.power}</span>
          <InputNumber
            addonAfter="%"
            className={blockStyles.input}
            data-testid="galvo-mark-power"
            max={100}
            min={0}
            onChange={(value) => setGalvoMark({ ...galvoMark, power: value ?? galvoDefaults.power })}
            size="small"
            value={galvoMark.power}
          />
        </Flex>
        <Flex align="center" className={blockStyles.row} gap={8}>
          <span className={blockStyles.label}>{ts.speed}</span>
          <InputNumber
            addonAfter="mm/s"
            className={blockStyles.input}
            data-testid="galvo-mark-speed"
            max={10000}
            min={1}
            onChange={(value) => setGalvoMark({ ...galvoMark, speed: value ?? galvoDefaults.speed })}
            precision={0}
            size="small"
            value={galvoMark.speed}
          />
        </Flex>
        <span className={blockStyles.hint}>
          {sprintf(ts.moduleDefault, moduleName, galvoDefaults.power, galvoDefaults.speed)}
        </span>
      </Flex>
      <Flex align="center" gap={8} wrap>
        <Button
          data-testid="mark-coupon"
          disabled={busy || Boolean(problem)}
          loading={pending === 'coupon'}
          onClick={handleCoupon}
          size="small"
        >
          {ts.markCoupon}
        </Button>
        <Button
          data-testid="mark-square"
          disabled={busy || Boolean(problem)}
          loading={pending === 'square'}
          onClick={handleSquare}
          size="small"
        >
          {sprintf(ts.markSquare, squareMm)}
        </Button>
        <Button
          data-testid="stitch-test"
          disabled={busy || Boolean(stitchProblem)}
          loading={pending === 'stitch'}
          onClick={handleStitch}
          size="small"
          title={stitchProblem ?? undefined}
        >
          {ts.stitchTest}
        </Button>
      </Flex>

      <div className={blockStyles.subtitle}>{ts.nozzle}</div>
      <Flex align="center" gap={16} wrap>
        <Flex align="center" className={blockStyles.row} gap={8}>
          <span className={blockStyles.label}>{ts.power}</span>
          <InputNumber
            addonAfter="%"
            className={blockStyles.input}
            data-testid="lframe-power"
            max={100}
            min={0}
            onChange={(value) => setLFrame({ ...lFrame, power: value ?? 0 })}
            precision={1}
            size="small"
            step={0.1}
            value={lFrame.power}
          />
        </Flex>
        <Flex align="center" className={blockStyles.row} gap={8}>
          <span className={blockStyles.label}>{ts.speed}</span>
          <InputNumber
            addonAfter="mm/s"
            className={blockStyles.input}
            data-testid="lframe-speed"
            max={100}
            min={2}
            onChange={(value) => setLFrame({ ...lFrame, speedMmS: value ?? L_FRAME_DEFAULTS.speedMmS })}
            precision={0}
            size="small"
            value={lFrame.speedMmS}
          />
        </Flex>
        <Flex align="center" className={blockStyles.row} gap={8}>
          <span className={blockStyles.label}>{ts.passes}</span>
          <InputNumber
            className={classNames(blockStyles.input, blockStyles.short)}
            data-testid="lframe-passes"
            max={10}
            min={1}
            onChange={(value) => setLFrame({ ...lFrame, passes: value ?? 1 })}
            precision={0}
            size="small"
            value={lFrame.passes}
          />
        </Flex>
        <Flex align="center" className={blockStyles.row} gap={8}>
          <span className={blockStyles.label}>{ts.warmUp}</span>
          <InputNumber
            addonAfter={ts.rounds}
            className={blockStyles.input}
            data-testid="lframe-warm-up"
            max={50}
            min={0}
            onChange={(value) => setLFrame({ ...lFrame, warmUpRounds: value ?? 0 })}
            precision={0}
            size="small"
            value={lFrame.warmUpRounds}
          />
        </Flex>
        <Button
          data-testid="mark-lframe"
          disabled={busy}
          loading={pending === 'lframe'}
          onClick={handleLFrame}
          size="small"
        >
          {ts.markLFrame}
        </Button>
      </Flex>

      <div className={blockStyles.subtitle}>{ts.captureAndSolve}</div>
      <Flex align="center" gap={8} wrap>
        <Flex align="center" className={blockStyles.row} gap={8}>
          <span className={blockStyles.label}>{ts.aimInset}</span>
          <InputNumber
            addonAfter="mm"
            className={blockStyles.input}
            data-testid="capture-aim-inset"
            max={200}
            min={25}
            onChange={(value) => setAimInset(value ?? CAPTURE_AIM_INSET_MM)}
            size="small"
            value={aimInset}
          />
        </Flex>
        <Button
          data-testid="capture"
          disabled={busy}
          loading={pending === 'capture'}
          onClick={handleCapture}
          size="small"
        >
          {ts.capture}
        </Button>
        <Button data-testid="load-photograph" disabled={busy} onClick={() => photoInput.current?.click()} size="small">
          {ts.loadPhotograph}
        </Button>
        <input
          accept="image/*"
          data-testid="photograph-input"
          hidden
          onChange={(e) => {
            handlePhotograph(e.target.files?.[0]);
            e.target.value = '';
          }}
          ref={photoInput}
          type="file"
        />
      </Flex>
      <div className={blockStyles.hint}>{ts.aimInsetHint}</div>
      <Flex align="center" gap={8} wrap>
        <Button
          data-testid="solve"
          disabled={busy || !captured}
          loading={pending === 'solve'}
          onClick={handleSolve}
          size="small"
        >
          {ts.solve}
        </Button>
        <Button data-testid="apply-suggestion" disabled={busy || !solved} onClick={handleApply} size="small">
          {ts.applySuggestion}
        </Button>
      </Flex>
      {step && <div data-testid="calibration-step">{step}</div>}
      {captureWarnings.length > 0 && (
        <ul data-testid="capture-warnings" style={{ color: '#b45309', margin: 0, paddingLeft: 20 }}>
          {captureWarnings.map((message) => (
            <li key={message}>{message}</li>
          ))}
        </ul>
      )}
      {captured && (
        <Flex align="flex-start" gap={16}>
          <a href={captured.url} rel="noreferrer" target="_blank">
            <img alt={ts.imageCaptured} src={captured.url} style={{ border: '1px solid #ccc', width: 180 }} />
          </a>
          {annotatedUrl && (
            <a href={annotatedUrl} rel="noreferrer" target="_blank">
              <img alt={ts.imageAnnotated} src={annotatedUrl} style={{ border: '1px solid #ccc', width: 180 }} />
            </a>
          )}
          <span>
            {sprintf(
              ts.capturedInfo,
              captured.widthPx,
              captured.heightPx,
              captured.pxPerMm,
              captured.originMm.x,
              captured.originMm.y,
            )}{' '}
            <a data-testid="save-stitched" download="galvo-coupon-stitched.png" href={captured.url}>
              {ts.savePng}
            </a>
            {captured.savedTo && (
              <>
                <br />
                {sprintf(ts.keptIn, captured.savedTo)}
              </>
            )}
          </span>
        </Flex>
      )}
      {result && suggestion && (
        <table data-testid="solve-result">
          <tbody>
            <tr>
              <td>{ts.ruler}</td>
              <td>
                {sprintf(
                  ts.rulerDetail,
                  fmt(result.ruler.px_per_mm_x, 3),
                  fmt(result.ruler.px_per_mm_y, 3),
                  result.ruler.vertices_used,
                  fmt(result.ruler.rms_mm, 3),
                )}
                {result.ruler.model ? ` (${result.ruler.model})` : ''}
                {result.located ? sprintf(ts.rulerLocated, fmt(result.located.px_per_mm, 2)) : ''}
                {result.rotated_deg ? sprintf(ts.rulerRotated, result.rotated_deg) : ''}
              </td>
            </tr>
            <tr>
              <td>{ts.nodesFound}</td>
              <td style={result.nodes_found < nodeCount * 0.86 ? { color: '#d4380d' } : undefined}>
                {result.nodes_found} / {nodeCount}
              </td>
            </tr>
            <tr>
              <td>scale_x / scale_y</td>
              <td>
                {fmt(result.scale_x)} / {fmt(result.scale_y)}
              </td>
            </tr>
            <tr>
              <td>{ts.skewRotation}</td>
              <td>
                {fmt(result.skew_deg, 3)}° / {fmt(result.rotation_deg, 3)}°{result.mirrored ? ts.mirrored : ''}
                {result.orientation ? sprintf(ts.orientationFrom, result.orientation.source) : ''}
              </td>
            </tr>
            <tr>
              <td>{ts.affineResidual}</td>
              <td>
                {fmt(result.affine_rms, 3)} / {fmt(result.affine_max, 3)} mm
              </td>
            </tr>
            <tr>
              <td>{ts.rawError}</td>
              <td>
                {fmt(result.raw_rms, 3)} / {fmt(result.raw_max, 3)} mm
              </td>
            </tr>
            <tr>
              <td>{ts.validationAffine}</td>
              <td>{formatValidation(result.validation_affine)}</td>
            </tr>
            <tr>
              <td>{ts.validationBilinear}</td>
              <td>{formatValidation(result.validation_bilinear)}</td>
            </tr>
            <tr>
              <td>{ts.fieldCenterInLFrame}</td>
              <td>
                {result.field_center_mm
                  ? sprintf(ts.fieldCenterValue, fmt(result.field_center_mm[0], 3), fmt(result.field_center_mm[1], 3))
                  : '—'}
              </td>
            </tr>
            <tr>
              <td>{ts.fieldCorrection}</td>
              <td data-testid="grid-result">
                {result.grid
                  ? sprintf(
                      ts.gridResultValue,
                      result.grid.size,
                      result.grid.size,
                      fmt(gridMaxShift(result.grid), 3),
                      fmt(result.grid.fit_rms_mm, 3),
                      fmt(result.grid.fit_max_mm, 3),
                      result.grid.extrapolated,
                    )
                  : ts.gridResultNone}
              </td>
            </tr>
            <tr>
              <td>{ts.suggestedScale}</td>
              <td data-testid="suggestion">
                {fmt(suggestion.scaleX, 2)} / {fmt(suggestion.scaleY, 2)}
              </td>
            </tr>
          </tbody>
        </table>
      )}
      {rounds.length > 0 && (
        <table data-testid="rounds">
          <thead>
            <tr>
              <th>{ts.round}</th>
              <th>{ts.sentScale}</th>
              <th>scale_x / scale_y</th>
              <th>{ts.skew}</th>
              <th>{ts.affineResidual}</th>
            </tr>
          </thead>
          <tbody>
            {rounds.map((round, i) => (
              <tr key={i}>
                <td>{i + 1}</td>
                <td>
                  {round.sent.scaleX} / {round.sent.scaleY}
                </td>
                <td>
                  {fmt(round.measured.scale_x)} / {fmt(round.measured.scale_y)}
                </td>
                <td>{fmt(round.measured.skew_deg, 3)}</td>
                <td>{fmt(round.measured.affine_rms, 3)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}

      <div className={blockStyles.subtitle}>{ts.fieldCorrection}</div>
      <div className={blockStyles.hint} data-testid="grid-warning" style={{ color: '#d4380d' }}>
        {ts.gridWarning}
      </div>
      <span data-testid="grid-status">
        {sprintf(
          ts.current,
          grid
            ? sprintf(ts.gridStatus, grid.size, grid.size, grid.field, fmt(gridMaxShift(grid), 3)) +
                (grid.fitRmsMm === undefined ? '' : sprintf(ts.fitRms, fmt(grid.fitRmsMm, 3))) +
                (grid.createdAt ? `, ${grid.createdAt.slice(0, 16).replace('T', ' ')}` : '')
            : ts.none,
        )}
      </span>
      <Flex align="center" gap={8} wrap>
        <Button
          data-testid="apply-grid"
          disabled={busy || !solved?.result.grid}
          onClick={handleApplyGrid}
          size="small"
          title={ts.applyGridTitle}
        >
          {ts.applyGrid}
        </Button>
        <Button data-testid="clear-grid" disabled={busy || !grid} onClick={() => onApplyGrid(null)} size="small">
          {ts.clearGrid}
        </Button>
      </Flex>
      <div className={blockStyles.hint}>{ts.gridHint}</div>
    </Flex>
  );
};

export default GalvoCalibrationBlock;
