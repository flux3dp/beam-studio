import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import { QuestionCircleOutlined, SettingOutlined, WarningOutlined } from '@ant-design/icons';
import { Button, Checkbox, ConfigProvider, Popover, Segmented, Switch, Tooltip } from 'antd';
import classNames from 'classnames';
import { sprintf } from 'sprintf-js';
import { match } from 'ts-pattern';

import alertCaller from '@core/app/actions/alert-caller';
import { modelsWithModules, promarkModels } from '@core/app/actions/beambox/constant';
import { switchInnerEngravingMode } from '@core/app/actions/canvas/innerEngravingMode';
import presprayArea from '@core/app/actions/canvas/prespray-area';
import rotaryAxis from '@core/app/actions/canvas/rotary-axis';
import initConfigPanel from '@core/app/components/beambox/RightPanel/ConfigPanel/initState';
import { applyDpiOverrides } from '@core/app/components/beambox/RightPanel/ConfigPanel/sideEffects';
import MachineModelIcon, { GenericMachineIcon } from '@core/app/components/common/MachineModelIcon';
import type { RotaryDraft } from '@core/app/components/dialogs/RotarySettings';
import { getAddOnInfo } from '@core/app/constants/addOn';
import alertConstants from '@core/app/constants/alert-constants';
import { CanvasMode } from '@core/app/constants/canvasMode';
import { fullColorHeadModules, LayerModule, printingModules } from '@core/app/constants/layer-module/layer-modules';
import {
  getDefaultPromarkWorkarea,
  getPromarkWorkareaOptions,
  isPromarkWorkareaCompatible,
  laserSourceWattMap,
  LaserType,
  laserTypes,
} from '@core/app/constants/promark-constants';
import type { EngraveDpiOption } from '@core/app/constants/resolutions';
import { defaultEngraveDpiOptions, dpiValueMap } from '@core/app/constants/resolutions';
import type { AnnotatedWorkareaModel, ModelAnnotation } from '@core/app/constants/workarea-constants';
import { getWorkarea, workareaConstants, workareaOptions } from '@core/app/constants/workarea-constants';
import AlertIcons from '@core/app/icons/alerts/AlertIcons';
import { useCanvasStore } from '@core/app/stores/canvas/canvasStore';
import { useConfigPanelStore } from '@core/app/stores/configPanel';
import { useCurveEngravingStore } from '@core/app/stores/curveEngravingStore';
import { useDocumentStore } from '@core/app/stores/documentStore';
import { useGlobalPreferenceStore } from '@core/app/stores/globalPreferenceStore';
import { useStorageStore } from '@core/app/stores/storageStore';
import currentFileManager from '@core/app/svgedit/currentFileManager';
import { getFileNotes, MAX_MARKDOWN, setFileNotes } from '@core/app/svgedit/fileNotes/storage';
import history from '@core/app/svgedit/history/history';
import undoManager from '@core/app/svgedit/history/undoManager';
import layerManager from '@core/app/svgedit/layer/layerManager';
import changeWorkarea from '@core/app/svgedit/operations/changeWorkarea';
import { dimensions } from '@core/app/svgedit/rotary/document';
import { getBBox } from '@core/app/svgedit/utils/getBBox';
import type { WorkareaBoundary, WorkareaDocumentState } from '@core/app/svgedit/workarea';
import workareaManager, { getWorkareaBoundary } from '@core/app/svgedit/workarea';
import Select from '@core/app/widgets/AntdSelect';
import DraggableModal from '@core/app/widgets/DraggableModal';
import { getAutoFeeder, getPassThrough } from '@core/helpers/addOn';
import { supportInnerEngraving } from '@core/helpers/addOn/innerEngraving';
import { checkFpm1UV } from '@core/helpers/checkFeature';
import { fhx2rfWatts, setHexa2RfWatt } from '@core/helpers/device/deviceStore';
import { getPromarkInfo, setPromarkInfo } from '@core/helpers/device/promark/promark-info';
import { decodeWorkareaAnnotation, encodeWorkareaAnnotation } from '@core/helpers/device/workarea-annotation';
import eventEmitterFactory from '@core/helpers/eventEmitterFactory';
import { applyExclusiveModePatch, type ExclusiveMode } from '@core/helpers/exclusiveModes';
import { getData, writeDataLayer } from '@core/helpers/layer/layer-config-helper';
import { syncUvLayerFrequency } from '@core/helpers/layer/syncUvLayerFrequency';
import { changeLayersModule } from '@core/helpers/layer-module/change-module';
import {
  getDefaultModule,
  getLayersByModule,
  getModulesTranslations,
  hasModuleLayer,
} from '@core/helpers/layer-module/layer-module-helper';
import { switchPresetDpiGroup } from '@core/helpers/materials/material-apply';
import { regulateEngraveDpiOption } from '@core/helpers/regulateEngraveDpi';
import units from '@core/helpers/units';
import useI18n from '@core/helpers/useI18n';
import browser from '@core/implementations/browser';
import type { DocumentState } from '@core/interfaces/Preference';
import type { PromarkInfo } from '@core/interfaces/Promark';

import { FeatureIcon } from './icons';
import styles from './index.module.scss';
import InnerEngravingBlock from './InnerEngravingBlock';
import JobOriginBlock from './JobOriginBlock';
import NotesEditor from './Notes';
import RotaryBlock from './RotaryBlock';
import { showModuleSettings4C, showPassthroughSettings } from './utils';

// same release gate as the machine initialization flow (SelectPromarkLaserSource): UV stays hidden
// until the feature ships, so it is resolved at render time rather than once at module load
const getPromarkLaserOptions = () =>
  laserTypes
    .filter((type) => type !== 'UV' || checkFpm1UV())
    .map((type) =>
      laserSourceWattMap[type].map((watt) => ({ label: `${type} - ${watt}W`, value: `${LaserType[type]}-${watt}` })),
    )
    .flat();

// layer children that are not artwork
const nonDrawableTags = new Set([
  'clipPath',
  'defs',
  'desc',
  'filter',
  'linearGradient',
  'marker',
  'mask',
  'metadata',
  'pattern',
  'radialGradient',
  'style',
  'symbol',
  'title',
]);

/**
 * Counts the top-level objects of visible layers that have a part inside the old work area which
 * falls outside the new one. `unmeasured` is set when an object's bounds cannot be read.
 */
const countObjectsLeavingWorkarea = (
  oldBoundary: WorkareaBoundary,
  newBoundary: WorkareaBoundary,
): { count: number; unmeasured: boolean } => {
  let count = 0;
  let unmeasured = false;

  layerManager.getDocumentLayers().forEach((layer) => {
    if (!layer.isVisible()) return;

    Array.from(layer.getGroup().children).forEach((elem) => {
      if (nonDrawableTags.has(elem.tagName)) return;

      const bbox = getBBox(elem as SVGElement, { ignoreRotation: false });

      if (![bbox?.x, bbox?.y, bbox?.width, bbox?.height].every(Number.isFinite)) {
        unmeasured = true;

        return;
      }

      // the part of the object inside the current work area
      const minX = Math.max(bbox.x, oldBoundary.minX);
      const minY = Math.max(bbox.y, oldBoundary.minY);
      const maxX = Math.min(bbox.x + bbox.width, oldBoundary.maxX);
      const maxY = Math.min(bbox.y + bbox.height, oldBoundary.maxY);

      if (minX > maxX || minY > maxY) return;

      // touching the new edge counts as inside
      if (minX < newBoundary.minX || minY < newBoundary.minY || maxX > newBoundary.maxX || maxY > newBoundary.maxY) {
        count += 1;
      }
    });
  });

  return { count, unmeasured };
};

interface Props {
  /** Focus the machine field once the dialog has opened (e.g. from the #804 work area alert) */
  focusWorkarea?: boolean;
  unmount: () => void;
}

const DocumentSettings = ({ focusWorkarea = false, unmount }: Props): React.JSX.Element => {
  const {
    alert: tAlert,
    beambox: { document_panel: tDocument },
    device: tDevice,
    global: tGlobal,
    layer_module: tModule,
    pass_through: tPassThrough,
    resolution: tResolution,
  } = useI18n();
  const {
    autoFeeder: origAutoFeeder,
    passThrough: origPassThrough,
    workarea: origWorkarea,
  } = useMemo(() => {
    const workarea = useDocumentStore.getState().workarea;
    const addOnInfo = getAddOnInfo(workarea);
    const autoFeeder = getAutoFeeder({ addOnInfo });
    const passThrough = getPassThrough({ addOnInfo });

    return { autoFeeder, passThrough, workarea };
  }, []);
  const [originalNotes] = useState(() => getFileNotes(document.getElementById('svgcontent')));
  const notesDraft = useRef(originalNotes);
  const [notesPending, setNotesPending] = useState(false);
  const [notesTooLong, setNotesTooLong] = useState(false);
  const [pmInfo, setPmInfo] = useState(getPromarkInfo());
  const [workarea, setWorkarea] = useState(origWorkarea || 'fbb1b');
  const [workareaAnnotation, setWorkareaAnnotation] = useState<ModelAnnotation>(
    () => useDocumentStore.getState()['workarea-annotation'] ?? {},
  );
  const [customDimension, setCustomDimension] = useState(useDocumentStore.getState()['customized-dimension']);
  const addOnInfo = useMemo(() => getAddOnInfo(workarea), [workarea]);
  const isPromark = useMemo(() => promarkModels.has(workarea), [workarea]);
  const [innerEngraving, setInnerEngraving] = useState(useDocumentStore.getState()['inner-engraving']);
  const supportsInnerEngraving = useMemo(
    () => supportInnerEngraving(workarea, pmInfo, customDimension),
    [customDimension, pmInfo, workarea],
  );
  const [rotaryMode, setRotaryMode] = useState(useDocumentStore.getState().rotary_mode);
  const [rotaryDimensions, setRotaryDimensions] = useState(() => dimensions(useDocumentStore.getState()));
  const [rotaryType, setRotaryType] = useState(useDocumentStore.getState()['rotary-type']);
  const [enableStartButton, setEnableStartButton] = useState(useDocumentStore.getState()['promark-start-button']);
  const [shouldFrame, setShouldFrame] = useState(useDocumentStore.getState()['frame-before-start']);
  const [enableJobOrigin, setEnableJobOrigin] = useState(useDocumentStore.getState()['enable-job-origin']);
  const [jobOrigin, setJobOrigin] = useState(useDocumentStore.getState()['job-origin']);
  const [borderless, setBorderless] = useState(!!useDocumentStore.getState().borderless);
  const [enableDiode, setEnableDiode] = useState(!!useDocumentStore.getState()['enable-diode']);
  const [enableAutofocus, setEnableAutofocus] = useState(!!useDocumentStore.getState()['enable-autofocus']);
  const [passThrough, setPassThrough] = useState(useDocumentStore.getState()['pass-through']);
  const [autoFeeder, setAutoFeeder] = useState(useDocumentStore.getState()['auto-feeder']);
  const [checkSafetyDoor, setCheckSafetyDoor] = useState(useDocumentStore.getState()['promark-safety-door']);
  const [autoShrink, setAutoShrink] = useState(useDocumentStore.getState()['auto_shrink']);
  const [enable4C, setEnable4C] = useState(!!useDocumentStore.getState()['enable-4c']);
  const [enable1064, setEnable1064] = useState(!!useDocumentStore.getState()['enable-1064']);
  const lastPassthroughMode = useRef<'auto' | 'manual' | null>(null);
  const savingRef = useRef(false);
  const [autoShrinkHelpOpen, setAutoShrinkHelpOpen] = useState(false);
  const autoShrinkHelpRef = useRef<HTMLButtonElement>(null);
  const workareaObj = useMemo(() => getWorkarea(workarea), [workarea]);
  const pmWorkareaOptions = useMemo(() => getPromarkWorkareaOptions(pmInfo.laserType), [pmInfo.laserType]);
  const wattsOptions = useMemo(() => {
    return match(workarea)
      .with('fhx2rf', () => fhx2rfWatts.map((watt) => ({ label: `${watt}W`, value: watt })))
      .otherwise(() => null);
  }, [workarea]);
  const [watt, setWatt] = useState(useCanvasStore.getState().watt);
  const isInch = useStorageStore((state) => state.isInch);
  const prefDpi = useGlobalPreferenceStore((state) => state.engrave_dpi);
  // each model's silhouette and name; in the list the nominal size of every fixed-size model follows in a
  // quieter tone (Promark sizes are chosen separately). The field shows the name only, on one line: with the
  // size it wrapped to two lines and pushed the dialog's rows apart (Beambox Pro, Beambox II); the size stays
  // in the field's tooltip.
  const modelOptions = useMemo(
    () =>
      workareaOptions.map((option) => {
        const { workarea: model } = decodeWorkareaAnnotation(option.value);
        const constants = workareaConstants[model];
        const toDisplay = (value: number) => (isInch ? units.convertUnit(value, 'inch', 'mm', 2) : value);
        const dimensions =
          constants && !constants.dimensionCustomizable
            ? sprintf(tDocument.model_dimensions, {
                height: toDisplay(constants.height),
                unit: isInch ? 'in' : 'mm',
                width: toDisplay(constants.width),
              })
            : null;
        const icon = (
          <span className={styles['model-icon']}>
            <MachineModelIcon fallback={<GenericMachineIcon />} model={model} />
          </span>
        );

        return {
          ...option,
          dimensions,
          icon,
          label: (
            <span className={styles['model-option']}>
              {icon}
              <span className={styles['model-name']}>{option.label}</span>
            </span>
          ),
          name: option.label,
          title: dimensions ? `${option.label} ${dimensions}` : option.label,
        };
      }),
    [isInch, tDocument.model_dimensions],
  );
  const renderModelOption = useCallback(
    ({ data }: { data: (typeof modelOptions)[number] }) => (
      <span className={styles['model-option']}>
        {data.icon}
        <span className={styles['model-name']}>{data.name}</span>
        {data.dimensions && (
          <>
            {' '}
            <span className={styles['model-dimensions']}>{data.dimensions}</span>
          </>
        )}
      </span>
    ),
    [],
  );
  const [initialDpi] = useState<'mixed' | EngraveDpiOption>(() => {
    const defaultDpi = defaultEngraveDpiOptions[0];
    const getDpiFromGroups = (groups: Element[]) => {
      const dpiValues = new Set(groups.map((g) => getData(g, 'dpi') as EngraveDpiOption).filter(Boolean));

      if (dpiValues.size > 1) return 'mixed';

      const opt = [...dpiValues][0] as EngraveDpiOption;

      return opt || defaultDpi;
    };

    return getDpiFromGroups(layerManager.getDocumentLayers().map((l) => l.getGroup()));
  });
  const [requestedDpi, setDpiValue] = useState<'mixed' | EngraveDpiOption>(initialDpi);
  const dpiValue = requestedDpi === 'mixed' ? 'mixed' : regulateEngraveDpiOption(workarea, requestedDpi);
  // a document opened with mixed layer resolutions keeps Mixed selectable, so a pick can be undone
  const openedMixed = initialDpi === 'mixed';

  const dpiOptions = useMemo(() => {
    const options = (workareaObj.engraveDpiOptions ?? defaultEngraveDpiOptions).map((value) => ({
      label: `${tResolution.values[value]} (${dpiValueMap[value]} DPI)`,
      value,
    }));

    if (openedMixed) {
      options.push({ label: tResolution.values.mixed, value: 'mixed' as any });
    }

    return options;
  }, [workareaObj.engraveDpiOptions, openedMixed, tResolution.values]);

  // saving a single resolution also becomes the default for new layers (engrave_dpi preference)
  const showDpiDefaultHint = dpiValue !== 'mixed' && dpiValue !== prefDpi;

  const [rotaryDraft, setRotaryDraft] = useState<RotaryDraft>({});
  const [feed, setFeed] = useState(() => {
    const state = useDocumentStore.getState();

    return {
      autoFeederHeight: state['auto-feeder-height'],
      autoFeederScale: state['auto-feeder-scale'],
      passThroughHeight: state['pass-through-height'],
    };
  });
  const { autoFeederHeight, autoFeederScale, passThroughHeight } = feed;
  const hasCurveEngravingData = useCurveEngravingStore((state) => state.hasData);
  const mode = useCanvasStore((state) => state.mode);
  const isCurveEngraving = useMemo(() => {
    if (!addOnInfo.curveEngraving) return false;

    return hasCurveEngravingData || mode === CanvasMode.CurveEngraving;
  }, [addOnInfo.curveEngraving, hasCurveEngravingData, mode]);

  const onWorkareaChange = useCallback((value: AnnotatedWorkareaModel) => {
    const { annotation, workarea: newWorkarea } = decodeWorkareaAnnotation(value);

    setWorkareaAnnotation((pre) => ({
      ...pre,
      [newWorkarea]: annotation[newWorkarea as keyof typeof annotation],
    }));
    setWorkarea(newWorkarea);

    if (newWorkarea === 'fpm1') {
      setCheckSafetyDoor(!!annotation.fpm1?.safe);
    }
  }, []);

  const applyExclusiveDraft = useCallback(
    (mode: ExclusiveMode) => {
      const patch: Partial<DocumentState> = {};

      if (
        !applyExclusiveModePatch(patch, mode, true, {
          addOnInfo,
          promarkInfo: pmInfo,
          values: { 'customized-dimension': customDimension },
          workarea,
        })
      ) {
        return;
      }

      if (patch.rotary_mode !== undefined) setRotaryMode(patch.rotary_mode);

      if (patch['pass-through'] !== undefined) setPassThrough(patch['pass-through']);

      if (patch['auto-feeder'] !== undefined) setAutoFeeder(patch['auto-feeder']);

      if (patch['inner-engraving'] !== undefined) setInnerEngraving(patch['inner-engraving']);
    },
    [addOnInfo, customDimension, pmInfo, workarea],
  );

  useEffect(() => {
    if (rotaryMode) applyExclusiveDraft('rotary');
  }, [applyExclusiveDraft, rotaryMode]);
  useEffect(() => {
    if (passThrough) applyExclusiveDraft('pass-through');
  }, [applyExclusiveDraft, passThrough]);
  useEffect(() => {
    if (autoFeeder) applyExclusiveDraft('auto-feeder');
  }, [applyExclusiveDraft, autoFeeder]);
  useEffect(() => {
    if (innerEngraving) applyExclusiveDraft('inner-engraving');
  }, [applyExclusiveDraft, innerEngraving]);

  useEffect(() => {
    if (workarea !== 'fpm1') return;

    setCustomDimension((current) => {
      const dimension = current.fpm1;
      const size = dimension?.width ?? workareaObj.width;

      if (isPromarkWorkareaCompatible(pmInfo.laserType, size) && dimension?.height === size) return current;

      const defaultSize = getDefaultPromarkWorkarea(pmInfo);

      return { ...current, fpm1: { height: defaultSize, width: defaultSize } };
    });
  }, [pmInfo, workarea, workareaObj.width]);

  // for openBottom machine, path-through and autofeed require open-bottom mode
  const { showAutoFeeder, showPassThrough } = useMemo(() => {
    const canUseBorderlessModules = addOnInfo.openBottom ? borderless : true;

    return {
      showAutoFeeder: addOnInfo.autoFeeder && canUseBorderlessModules,
      showPassThrough: addOnInfo.passThrough && canUseBorderlessModules,
    };
  }, [addOnInfo, borderless]);

  useEffect(() => {
    if (addOnInfo.openBottom && !borderless) {
      setPassThrough(false);
      setAutoFeeder(false);
    }
  }, [addOnInfo, borderless]);

  useEffect(() => {
    if (enable4C) setEnable1064(false);
  }, [enable4C]);

  useEffect(() => {
    if (enable1064) setEnable4C(false);
  }, [enable1064]);

  const minHeight = useMemo(() => workareaObj.displayHeight ?? workareaObj.height, [workareaObj]);

  /** the document values that size the work area, as handleSave would write them */
  const getDraftWorkareaState = (): WorkareaDocumentState => {
    const origState = useDocumentStore.getState();
    const newPassThrough = Boolean(showPassThrough && passThrough);
    const newAutoFeeder = Boolean(showAutoFeeder && autoFeeder);
    let { autoFeederHeight, passThroughHeight } = feed;

    if (newPassThrough && (!passThroughHeight || passThroughHeight < minHeight)) passThroughHeight = minHeight;

    if (newAutoFeeder) {
      if (!autoFeederHeight || autoFeederHeight < minHeight) autoFeederHeight = minHeight;
      else if (autoFeederHeight > addOnInfo.autoFeeder!.maxHeight) autoFeederHeight = addOnInfo.autoFeeder!.maxHeight;
    }

    return {
      'auto-feeder': newAutoFeeder,
      'auto-feeder-height': autoFeederHeight,
      borderless: Boolean(addOnInfo.openBottom && borderless),
      'customized-dimension': workareaObj.dimensionCustomizable
        ? { ...origState['customized-dimension'], [workarea]: customDimension[workarea] }
        : origState['customized-dimension'],
      // printing off takes beamo II's printing band away, so artwork in it is reviewed like any other
      'enable-4c': enable4C,
      'extend-rotary-workarea': rotaryDraft['extend-rotary-workarea'] ?? origState['extend-rotary-workarea'],
      'pass-through': newPassThrough,
      'pass-through-height': passThroughHeight,
      // A work area without a rotary (BeamGo) must not inherit the previous toggle.
      rotary_mode: Boolean(addOnInfo.rotary && rotaryMode),
    };
  };

  /** the paragraph warning that artwork will end up outside a smaller work area, if any */
  const getWorkareaReview = (): null | string => {
    const oldBoundary = workareaManager.boundary;
    const newBoundary = getWorkareaBoundary(workarea, getDraftWorkareaState());

    if (
      newBoundary.minX <= oldBoundary.minX &&
      newBoundary.minY <= oldBoundary.minY &&
      newBoundary.maxX >= oldBoundary.maxX &&
      newBoundary.maxY >= oldBoundary.maxY
    ) {
      return null;
    }

    const { count, unmeasured } = countObjectsLeavingWorkarea(oldBoundary, newBoundary);
    const encodedWorkarea = encodeWorkareaAnnotation(workarea, workareaAnnotation);
    const model = workareaOptions.find(({ value }) => value === encodedWorkarea)?.label ?? workareaObj.label;

    if (count > 0) return sprintf(tDocument.notification.outsideWorkarea, { count, model });

    if (unmeasured) return sprintf(tDocument.notification.unmeasuredWorkarea, { model });

    return null;
  };

  /** @returns whether the settings were saved — false when a prompt along the way was cancelled */
  const handleSave = async (): Promise<boolean> => {
    const workareaChanged = workarea !== origWorkarea;
    let customDimensionChanged = false;
    const { update, ...origState } = useDocumentStore.getState();

    const rotaryChanged =
      rotaryMode !== origState.rotary_mode ||
      (rotaryDraft['extend-rotary-workarea'] !== undefined &&
        rotaryDraft['extend-rotary-workarea'] !== origState['extend-rotary-workarea']);
    const newInnerEngraving = Boolean(supportsInnerEngraving && innerEngraving);
    const modeChanged = newInnerEngraving !== Boolean(origState['inner-engraving']);
    const isPromark = promarkModels.has(workarea);
    const wasUV = promarkModels.has(origWorkarea) && getPromarkInfo().laserType === LaserType.UV;
    const becomesUV = isPromark && pmInfo.laserType === LaserType.UV;

    // first, because it starts a new document: 2D and 3D hold different things, so the canvas, the
    // meshes and the undo stack all go. Nothing else may be applied if the user backs out of that.
    // The target machine goes with it: the switch initialises the new document's first layer, and
    // its defaults depend on the laser source and the work area being switched to
    if (modeChanged) {
      const switched = await switchInnerEngravingMode(newInnerEngraving, {
        promarkInfo: isPromark ? pmInfo : undefined,
        workarea: workareaChanged ? workarea : undefined,
      });

      if (!switched) return false;
    }

    // a layer brought over from another source keeps its power: on UV the frequency has to be
    // derived from it, or the layer fires at whatever its old frequency means on UV. A document
    // that just switched to 3D has freshly initialised layers instead
    if (becomesUV && !wasUV && !newInnerEngraving) syncUvLayerFrequency();

    const newState: Partial<DocumentState> = {
      borderless: Boolean(addOnInfo.openBottom && borderless),
      'enable-4c': enable4C,
      'enable-1064': enable1064,
      'enable-autofocus': Boolean(addOnInfo.autoFocus && enableAutofocus),
      'enable-diode': Boolean(addOnInfo.hybridLaser && enableDiode),
    };

    const defaultModule = getDefaultModule(workarea);

    if (origState['enable-4c'] && !enable4C) {
      const layers = getLayersByModule(fullColorHeadModules);

      if (layers.length > 0) {
        const res = await changeLayersModule(Array.from(layers), LayerModule.PRINTER_4C, defaultModule);

        if (!res) {
          delete newState['enable-4c'];
          newState['enable-1064'] = false;
        }
      }
    }

    if (origState['enable-1064'] && !newState['enable-1064']) {
      const layers = getLayersByModule([LayerModule.LASER_1064]);

      if (layers.length > 0) {
        await changeLayersModule(Array.from(layers), LayerModule.LASER_1064, defaultModule);
      }
    }

    if (workareaObj.dimensionCustomizable) {
      const origVal = origState['customized-dimension'];

      customDimensionChanged =
        customDimension[workarea]?.width !== origVal[workarea]?.width ||
        customDimension[workarea]?.height !== origVal[workarea]?.height;

      newState['customized-dimension'] = { ...origVal, [workarea]: customDimension[workarea] };
    }

    const draft = getDraftWorkareaState();

    if (addOnInfo.rotary) Object.assign(newState, rotaryDraft);

    newState.rotary_mode = draft.rotary_mode;
    newState['inner-engraving'] = newInnerEngraving;

    if (addOnInfo.rotary?.chuck) newState['rotary-type'] = rotaryType;

    const current = dimensions(origState);
    const objectChanged =
      rotaryMode &&
      !!addOnInfo.rotary &&
      (rotaryDimensions.object !== current.object || rotaryDimensions.diameter !== current.diameter);

    if (objectChanged) {
      newState['rotary-object'] = rotaryDimensions.object;

      if (rotaryDimensions.diameter !== current.diameter) newState['rotary-chuck-obj-d'] = rotaryDimensions.diameter;
    }

    const passThroughChanged =
      draft['pass-through'] !== origPassThrough ||
      (draft['pass-through'] && origState['pass-through-height'] !== draft['pass-through-height']);
    const autoFeederChanged =
      draft['auto-feeder'] !== origAutoFeeder ||
      (draft['auto-feeder'] &&
        (origState['auto-feeder-height'] !== draft['auto-feeder-height'] ||
          origState['auto-feeder-scale'] !== autoFeederScale));

    newState['pass-through'] = draft['pass-through'];
    newState['auto-feeder'] = draft['auto-feeder'];

    if (draft['pass-through'] && origState['pass-through-height'] !== draft['pass-through-height']) {
      newState['pass-through-height'] = draft['pass-through-height'];
    }

    if (draft['auto-feeder']) {
      if (origState['auto-feeder-height'] !== draft['auto-feeder-height']) {
        newState['auto-feeder-height'] = draft['auto-feeder-height'];
      }

      if (origState['auto-feeder-scale'] !== autoFeederScale) newState['auto-feeder-scale'] = autoFeederScale;
    }

    newState['enable-job-origin'] = enableJobOrigin;
    newState.auto_shrink = autoShrink;
    newState['job-origin'] = jobOrigin;

    if (promarkModels.has(workarea)) {
      setPromarkInfo(pmInfo);
      newState['workarea-annotation'] = workareaAnnotation;
      newState['promark-start-button'] = enableStartButton;
      newState['frame-before-start'] = shouldFrame;
      newState['promark-safety-door'] = checkSafetyDoor;
    }

    update(newState);

    const rotaryOptionsChanged = (Object.keys(rotaryDraft) as Array<keyof RotaryDraft>).some(
      (key) => rotaryDraft[key] !== origState[key],
    );

    if (
      (!modeChanged && workareaChanged) ||
      Boolean(newState['enable-autofocus']) !== Boolean(origState['enable-autofocus']) ||
      Boolean(newState['enable-diode']) !== Boolean(origState['enable-diode']) ||
      objectChanged ||
      rotaryChanged ||
      rotaryOptionsChanged ||
      (rotaryMode && rotaryType !== origState['rotary-type']) ||
      passThroughChanged ||
      autoFeederChanged ||
      (dpiValue !== 'mixed' && dpiValue !== initialDpi)
    ) {
      currentFileManager.setHasUnsavedChanges(true);
    }

    if (dpiValue !== 'mixed') {
      // Resolution and any preset adjustments are one edit, just as in the layer panel.
      const batchCmd = new history.BatchCommand('Change document resolution');
      let refreshPanel = false;

      layerManager.getDocumentLayers().forEach((layer) => {
        const group = layer.getGroup();
        const previous = getData(group, 'dpi') ?? defaultEngraveDpiOptions[0];

        writeDataLayer(group, 'dpi', dpiValue, { batchCmd });

        if (previous === dpiValue) return;

        if (
          switchPresetDpiGroup(group, dpiValue, { batchCmd }) ||
          applyDpiOverrides(group, previous, dpiValue, workarea, batchCmd)
        ) {
          refreshPanel = true;
        }
      });

      if (!batchCmd.isEmpty() && !modeChanged && !workareaChanged && dpiValue !== initialDpi) {
        batchCmd.onAfter = initConfigPanel;
        undoManager.addCommandToHistory(batchCmd);
      }

      if (refreshPanel) initConfigPanel();
      else useConfigPanelStore.getState().change({ dpi: dpiValue });

      useGlobalPreferenceStore.getState().set('engrave_dpi', dpiValue);
    }

    if (workareaChanged || customDimensionChanged || rotaryChanged || passThroughChanged || autoFeederChanged) {
      // the mode switch above already moved a changed work area
      const workareaPending = workareaChanged && !modeChanged;

      if (workareaPending || customDimensionChanged || rotaryChanged || passThroughChanged || autoFeederChanged) {
        changeWorkarea(workarea, { toggleModule: workareaPending });
      }

      rotaryAxis.toggleDisplay();
    }

    presprayArea.togglePresprayArea();

    const canvasEvents = eventEmitterFactory.createEventEmitter('canvas');

    canvasEvents.emit('document-settings-saved');

    if (wattsOptions) {
      useCanvasStore.setState({ watt });
      setHexa2RfWatt(undefined, watt);
    }

    return true;
  };

  const renderWarningIcon = (title: string) => {
    if (!isCurveEngraving) return null;

    return (
      <Tooltip title={title}>
        <WarningOutlined className={styles.icon} />
      </Tooltip>
    );
  };

  const renderPassThroughBlock = (isBold = false) => {
    return (
      <>
        <div className={styles.row}>
          <label className={classNames(styles.title, styles['with-icon'])} htmlFor="passthroughMaster">
            <FeatureIcon active={autoFeeder || passThrough} feature="passThrough" />
            {isBold ? <strong>{tDocument.pass_through}</strong> : <div>{tDocument.pass_through}</div>}
            {renderWarningIcon(tGlobal.mode_conflict)}
          </label>
          <div className={styles.control}>
            <Switch
              checked={autoFeeder || passThrough}
              disabled={isCurveEngraving}
              id="passthroughMaster"
              onChange={(on: boolean) => {
                if (on) {
                  if (lastPassthroughMode.current) {
                    if (lastPassthroughMode.current === 'auto' && showAutoFeeder) {
                      setAutoFeeder(true);
                      setPassThrough(false);

                      return;
                    }

                    if (lastPassthroughMode.current === 'manual' && showPassThrough) {
                      setPassThrough(true);
                      setAutoFeeder(false);

                      return;
                    }
                  }

                  if (showAutoFeeder) {
                    setAutoFeeder(true);
                    setPassThrough(false);
                  } else {
                    setPassThrough(true);
                    setAutoFeeder(false);
                  }
                } else {
                  setPassThrough(false);
                  setAutoFeeder(false);
                }
              }}
            />
          </div>
        </div>
        {(autoFeeder || passThrough) && (
          <div className={classNames(styles.row, styles.full)}>
            <Segmented
              className={styles.segmented}
              id="ptMode"
              onChange={(val) => {
                if (val === 'auto') {
                  setAutoFeeder(true);
                  setPassThrough(false);
                } else {
                  setPassThrough(true);
                  setAutoFeeder(false);
                }

                lastPassthroughMode.current = val as 'auto' | 'manual';
              }}
              options={[
                showAutoFeeder && { label: tDocument.auto_feeder, value: 'auto' as const },
                showPassThrough && { label: tDocument.manual, value: 'manual' as const },
              ].filter(Boolean)}
              value={autoFeeder ? 'auto' : 'manual'}
            />
            <div className={classNames(styles.sub)}>
              <div className={classNames(styles.desc, autoFeeder ? styles.left : styles.right)}>
                {`${tDocument.object_length}:`}
                <span className={styles.value}>
                  {` ${lengthDisplay(
                    autoFeeder
                      ? Math.min(Math.max(autoFeederHeight ?? minHeight, minHeight), addOnInfo.autoFeeder!.maxHeight)
                      : Math.max(passThroughHeight ?? minHeight, minHeight),
                  )}`}
                </span>
                {autoFeeder && `, ${tDocument.scale}: ${autoFeederScale}`}
                <Button
                  aria-label={tPassThrough.title}
                  className={styles.icon}
                  icon={<SettingOutlined />}
                  onClick={() =>
                    showPassthroughSettings({
                      draft: feed,
                      isManualMode: !autoFeeder,
                      onSave: (values) => setFeed((current) => ({ ...current, ...values })),
                      workarea,
                    })
                  }
                  size="small"
                  type="text"
                />
              </div>
            </div>
          </div>
        )}
      </>
    );
  };

  const lengthDisplay = useCallback(
    (value: number) => {
      if (!isInch) return `${value} mm`;

      return `${units.convertUnit(value, 'inch', 'mm', 2)} in`;
    },
    [isInch],
  );

  return (
    <ConfigProvider
      theme={{
        components: {
          Modal: { contentBg: '#f8f8f8', headerBg: '#f8f8f8' },
          // the chosen option reads in the app's blue, with a thin blue edge (index.module.scss)
          Segmented: { itemSelectedColor: '#1677ff' },
        },
      }}
    >
      <DraggableModal
        // autoFocus alone is lost when the modal moves focus to itself after its open animation
        afterOpenChange={(open) => {
          if (open && focusWorkarea) document.getElementById('workareaSelect')?.focus();
        }}
        cancelText={tGlobal.cancel}
        okButtonProps={{ disabled: notesPending || notesTooLong }}
        okText={tGlobal.save}
        onCancel={unmount}
        onOk={async () => {
          // a second Save while a prompt or the save itself is pending is ignored
          if (savingRef.current) return;

          savingRef.current = true;
          try {
            if (
              origWorkarea !== workarea &&
              modelsWithModules.has(origWorkarea) &&
              !modelsWithModules.has(workarea) &&
              hasModuleLayer(Array.from(printingModules))
            ) {
              const res = await new Promise((resolve) => {
                alertCaller.popUp({
                  buttonType: alertConstants.CONFIRM_CANCEL,
                  id: 'save-document-settings',
                  message: tDocument.notification.changeFromPrintingWorkareaTitle,
                  messageIcon: 'notice',
                  onCancel: () => resolve(false),
                  onConfirm: () => resolve(true),
                });
              });

              if (!res) return;
            }

            // changes the save would make without the user seeing them in the dialog; reviewed in one
            // confirmation. Switching inner engraving starts a new document and has its own prompt
            const modeChanging =
              Boolean(supportsInnerEngraving && innerEngraving) !==
              Boolean(useDocumentStore.getState()['inner-engraving']);
            const reviewParagraphs: string[] = [];
            const workareaReview = modeChanging ? null : getWorkareaReview();

            if (workareaReview) reviewParagraphs.push(workareaReview);

            if (!modeChanging && openedMixed && dpiValue !== 'mixed') {
              reviewParagraphs.push(
                sprintf(tDocument.notification.replaceLayerResolutions, {
                  count: layerManager.getDocumentLayers().length,
                  dpi: dpiValueMap[dpiValue],
                }),
              );
            }

            if (reviewParagraphs.length > 0) {
              const confirmed = await new Promise<boolean>((resolve) => {
                alertCaller.popUp({
                  buttons: [
                    { autoFocus: true, isDismiss: true, label: tGlobal.cancel, onClick: () => resolve(false) },
                    { label: tGlobal.save, onClick: () => resolve(true), type: 'primary' },
                  ],
                  caption: tDocument.notification.reviewChanges,
                  id: 'document-settings-review',
                  message: (
                    <>
                      {reviewParagraphs.map((paragraph) => (
                        <p key={paragraph}>{paragraph}</p>
                      ))}
                    </>
                  ),
                  messageIcon: 'notice',
                });
              });

              if (!confirmed) return;
            }

            // awaited: turning inner engraving on or off starts a new document, and cancelling that
            // save prompt has to leave the dialog open with everything untouched
            if (await handleSave()) {
              const notes = notesDraft.current;
              const root = document.getElementById('svgcontent');

              if (root && notes.markdown !== originalNotes.markdown) {
                setFileNotes(root, notes);
                currentFileManager.setHasUnsavedChanges(true, false);
              }

              unmount();
            }
          } finally {
            savingRef.current = false;
          }
        }}
        open
        scrollableContent
        title={tDocument.document_settings}
        width="min(960px, calc(100vw - 32px))"
        wrapClassName={styles.modal}
      >
        <div className={styles.columns}>
          <section aria-labelledby="document-setup-title" className={styles.container}>
            <h3 className={styles.sectionHeading} id="document-setup-title">
              {tDocument.machine_setup}
            </h3>
            <div className={styles.block}>
              <div className={styles.row}>
                <label className={styles.title} htmlFor="workareaSelect">
                  {tDocument.machine}
                </label>
                <Select<(typeof modelOptions)[number]>
                  className={classNames(styles.control, styles['model-select'])}
                  id="workareaSelect"
                  onChange={onWorkareaChange}
                  optionRender={renderModelOption}
                  options={modelOptions}
                  popupClassName={styles['model-select-popup']}
                  value={encodeWorkareaAnnotation(workarea, workareaAnnotation)}
                  variant="outlined"
                />
              </div>
              {isPromark && (
                <div className={styles.row}>
                  <label className={styles.title} htmlFor="pm-laser-source">
                    {tDocument.laser_source}
                  </label>
                  <Select
                    className={styles.control}
                    id="pm-laser-source"
                    onChange={(val) => {
                      const [type, watt] = val.split('-').map(Number);

                      setPmInfo({ laserType: type, watt } as PromarkInfo);
                    }}
                    options={getPromarkLaserOptions()}
                    value={`${pmInfo.laserType}-${pmInfo.watt}`}
                    variant="outlined"
                  />
                </div>
              )}
              {workareaObj.dimensionCustomizable && (
                <div className={styles.row}>
                  <label className={styles.title} htmlFor="customDimension">
                    {tDocument.workarea}
                  </label>
                  <Select
                    className={styles.control}
                    id="customDimension"
                    onChange={(val) => {
                      setCustomDimension((cur) => ({
                        ...cur,
                        [workarea]: { height: val, width: val },
                      }));
                    }}
                    options={pmWorkareaOptions.map((value) => ({ label: `${value} x ${value} mm`, value }))}
                    value={customDimension[workarea]?.width ?? workareaObj.width}
                    variant="outlined"
                  />
                </div>
              )}
              {wattsOptions && (
                <div className={styles.row}>
                  <label className={styles.title} htmlFor="laser-source">
                    {tDocument.laser_source}
                  </label>
                  <Select
                    className={styles.control}
                    id="laser-source"
                    onChange={(val) => setWatt(val)}
                    options={wattsOptions}
                    value={watt}
                    variant="outlined"
                  />
                </div>
              )}
            </div>
            <h3 className={styles.sectionHeading}>{tDocument.engraving}</h3>
            <div className={styles.block}>
              <div className={classNames(styles.row, styles.wrap)}>
                <label className={styles.title} htmlFor="document-dpi-select">
                  {tDocument.resolution_all_layers}
                </label>
                <Select
                  aria-describedby={showDpiDefaultHint ? 'dpi-default-hint' : undefined}
                  className={styles.control}
                  id="document-dpi-select"
                  onChange={(val) => setDpiValue(val)}
                  options={dpiOptions}
                  value={dpiValue}
                  variant="outlined"
                />
                <div aria-live="polite" className={styles['hint-container']}>
                  {showDpiDefaultHint && (
                    <div className={styles.hint} id="dpi-default-hint">
                      {tDocument.resolution_default_hint}
                    </div>
                  )}
                </div>
              </div>
              {!isPromark && (
                <div className={styles.row}>
                  <div className={styles.title}>
                    <label htmlFor="autoShrink">{tDocument.auto_shrink}</label>
                    <Popover
                      content={
                        <div
                          className={styles['help-popover']}
                          onKeyDown={(e) => {
                            if (e.key !== 'Escape') return;

                            // close only the help, not Document Settings
                            e.stopPropagation();
                            setAutoShrinkHelpOpen(false);
                            autoShrinkHelpRef.current?.focus();
                          }}
                        >
                          <p>
                            {workareaObj.autoShrink ? tDocument.auto_shrink_tooltip : tDocument.auto_shrink_unavailable}
                          </p>
                          <Button
                            className={styles['learn-more']}
                            onClick={() => browser.open(tDocument.auto_shrink_url)}
                            type="link"
                          >
                            {tAlert.learn_more}
                            <AlertIcons.ExtLink />
                          </Button>
                        </div>
                      }
                      // rendered next to the button so Learn More is the next tab stop
                      getPopupContainer={(trigger) => trigger.parentElement ?? document.body}
                      onOpenChange={setAutoShrinkHelpOpen}
                      open={autoShrinkHelpOpen}
                      trigger="click"
                    >
                      <Button
                        aria-expanded={autoShrinkHelpOpen}
                        aria-label={tDocument.auto_shrink_help}
                        className={styles['help-button']}
                        icon={<QuestionCircleOutlined />}
                        onKeyDown={(e) => {
                          if (e.key !== 'Escape' || !autoShrinkHelpOpen) return;

                          e.stopPropagation();
                          setAutoShrinkHelpOpen(false);
                        }}
                        ref={autoShrinkHelpRef}
                        size="small"
                        type="text"
                      />
                    </Popover>
                  </div>
                  <div className={styles.control}>
                    <Switch checked={autoShrink} id="autoShrink" onChange={setAutoShrink} />
                  </div>
                </div>
              )}
            </div>
            {addOnInfo.jobOrigin && (
              <JobOriginBlock
                enableJobOrigin={enableJobOrigin}
                jobOrigin={jobOrigin}
                rotaryMode={Boolean(rotaryMode && addOnInfo.rotary)}
                setEnableJobOrigin={setEnableJobOrigin}
                setJobOrigin={setJobOrigin}
              />
            )}
            {(isPromark || addOnInfo.autoFocus || addOnInfo.hybridLaser) && (
              <>
                <div className={styles.separator}>{tDocument.add_on}</div>
                <div className={styles.block}>
                  {isPromark && (
                    <>
                      <div className={styles.row}>
                        <div className={styles.title}>
                          <label htmlFor="start_button">{tDocument.start_work_button}</label>
                          <Button
                            aria-label={tDocument.execute_button_guide}
                            className={styles['help-button']}
                            icon={<AlertIcons.ExtLink />}
                            onClick={() => browser.open(tDocument.frame_before_start_url)}
                            role="link"
                            size="small"
                            type="link"
                          />
                        </div>
                        <div className={styles.control}>
                          <Switch checked={enableStartButton} id="start_button" onChange={setEnableStartButton} />
                        </div>
                      </div>
                      {enableStartButton && (
                        <div className={styles.row}>
                          <Checkbox
                            checked={shouldFrame}
                            id="frame_before_start"
                            onChange={(e) => setShouldFrame(e.target.checked)}
                          >
                            {tDocument.frame_before_start}
                          </Checkbox>
                        </div>
                      )}
                      <div className={styles.row}>
                        <div className={styles.title}>
                          <label htmlFor="door_protect">{tDocument.door_protect}</label>
                          <Tooltip title={tDocument.door_protect_desc}>
                            <QuestionCircleOutlined className={styles.icon} />
                          </Tooltip>
                        </div>
                        <div className={styles.control}>
                          <Switch checked={checkSafetyDoor} id="door_protect" onChange={setCheckSafetyDoor} />
                        </div>
                      </div>
                    </>
                  )}
                  {addOnInfo.autoFocus && (
                    <div className={styles.row}>
                      <div className={styles.title}>
                        <label htmlFor="autofocus-module">{tDocument.enable_autofocus}</label>
                      </div>
                      <div className={styles.control}>
                        <Switch
                          checked={addOnInfo.autoFocus && enableAutofocus}
                          disabled={!addOnInfo.autoFocus}
                          id="autofocus-module"
                          onChange={setEnableAutofocus}
                        />
                      </div>
                    </div>
                  )}
                  {addOnInfo.hybridLaser && (
                    <div className={styles.row}>
                      <div className={styles.title}>
                        <label htmlFor="diode_module">{tDocument.enable_diode}</label>
                      </div>
                      <div className={styles.control}>
                        <Switch
                          checked={addOnInfo.hybridLaser && enableDiode}
                          disabled={!addOnInfo.hybridLaser}
                          id="diode_module"
                          onChange={setEnableDiode}
                        />
                      </div>
                    </div>
                  )}
                </div>
              </>
            )}
            {addOnInfo.multiModules && (
              <>
                <div className={classNames(styles.separator, styles['with-icon'])}>
                  <FeatureIcon feature="beamoIIModules" />
                  {tDevice.submodule_type}
                </div>
                <div className={styles.block}>
                  {workareaObj.supportedModules?.includes(LayerModule.PRINTER_4C) && (
                    <div className={styles.row}>
                      <div className={classNames(styles.title, styles['with-icon'])}>
                        <FeatureIcon active={enable4C} feature="printing" />
                        <label htmlFor="print_4c_module">{getModulesTranslations()[LayerModule.PRINTER]}</label>
                        <button
                          // named after the dialog it opens (ModuleSettings4C)
                          aria-label={sprintf('%s (%s)', tDevice.submodule_type, tModule.printing)}
                          className={styles['icon-button']}
                          onClick={showModuleSettings4C}
                          type="button"
                        >
                          <SettingOutlined aria-hidden />
                        </button>
                      </div>
                      <div className={styles.control}>
                        <Switch checked={enable4C} id="print_4c_module" onChange={setEnable4C} />
                      </div>
                    </div>
                  )}
                  {workareaObj.supportedModules?.includes(LayerModule.LASER_1064) && (
                    <div className={styles.row}>
                      <div className={classNames(styles.title, styles['with-icon'])}>
                        <FeatureIcon active={enable1064} feature="infraredLaser" />
                        <label htmlFor="laser_1064_module">{getModulesTranslations()[LayerModule.LASER_1064]}</label>
                      </div>
                      <div className={styles.control}>
                        <Switch checked={enable1064} id="laser_1064_module" onChange={setEnable1064} />
                      </div>
                    </div>
                  )}
                </div>
              </>
            )}
            <RotaryBlock
              addOnInfo={addOnInfo}
              borderless={borderless}
              isCurveEngraving={isCurveEngraving}
              lengthDisplay={lengthDisplay}
              renderWarningIcon={renderWarningIcon}
              rotaryDimensions={rotaryDimensions}
              rotaryDraft={rotaryDraft}
              rotaryMode={rotaryMode}
              rotaryType={rotaryType}
              setBorderless={setBorderless}
              setRotaryDimensions={setRotaryDimensions}
              setRotaryDraft={setRotaryDraft}
              setRotaryMode={setRotaryMode}
              setRotaryType={setRotaryType}
              workarea={workarea}
            />
            {addOnInfo.openBottom ? (
              <div className={styles.block}>
                <div className={styles.row}>
                  <label className={styles.title} htmlFor="openBottomMaster">
                    <strong>{tDocument.borderless_mode}</strong>
                  </label>
                  <div className={styles.control}>
                    <Switch
                      checked={borderless && !rotaryMode}
                      id="openBottomMaster"
                      onChange={(val) => {
                        if (val) setRotaryMode(false);

                        setBorderless(val);
                      }}
                    />
                  </div>
                </div>
                {!rotaryMode && borderless && renderPassThroughBlock(false)}
              </div>
            ) : (
              (showPassThrough || showAutoFeeder) && <div className={styles.block}>{renderPassThroughBlock(true)}</div>
            )}
            <InnerEngravingBlock
              innerEngraving={innerEngraving}
              isCurveEngraving={isCurveEngraving}
              renderWarningIcon={renderWarningIcon}
              setInnerEngraving={setInnerEngraving}
              show={supportsInnerEngraving}
              workarea={workarea}
            />
          </section>
          <NotesEditor
            initial={originalNotes}
            onChange={(notes) => {
              notesDraft.current = notes;
              setNotesTooLong(notes.markdown.length > MAX_MARKDOWN);
            }}
            onPending={setNotesPending}
          />
        </div>
      </DraggableModal>
    </ConfigProvider>
  );
};

export default DocumentSettings;
