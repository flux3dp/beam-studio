import React, { Activity, Suspense, use, useEffect, useMemo, useState } from 'react';

import classNames from 'classnames';
import { ErrorBoundary } from 'react-error-boundary';
import { sprintf } from 'sprintf-js';
import { useShallow } from 'zustand/react/shallow';

import { usePreviewCanvases } from '@core/app/actions/beambox/export/productionQueue/previewCanvas';
import { CraftEntry } from '@core/app/components/CraftTools/entry';
import { CanvasContext } from '@core/app/contexts/CanvasContext';
import { useCanvasStore } from '@core/app/stores/canvas/canvasStore';
import { leavePaths } from '@core/app/stores/canvas/previewNavigation';
import { useCurveEngravingStore } from '@core/app/stores/curveEngravingStore';
import { useDocumentStore } from '@core/app/stores/documentStore';
import { useGlobalPreferenceStore } from '@core/app/stores/globalPreferenceStore';
import { getCanvasLayerSelector } from '@core/app/svgedit/canvases/scope';
import { dashShapes } from '@core/app/svgedit/dashes/pattern';
import { useHistoryStore } from '@core/app/svgedit/history/historyStore';
import { isRotary } from '@core/app/svgedit/rotary/document';
import { useInnerEngravingActive } from '@core/helpers/addOn/innerEngraving';
import eventEmitterFactory from '@core/helpers/eventEmitterFactory';
import { getOS } from '@core/helpers/getOS';
import isWeb from '@core/helpers/is-web';
import useI18n from '@core/helpers/useI18n';

import DisabledReasonTooltip from '../TopBar/DisabledReasonTooltip';

import AssemblyLab from './AssemblyLab/LazyAssemblyLab';
import useParts from './AssemblyLab/useParts';
import CanvasNavigator from './CanvasNavigator';
import ObjectPreview from './LazyObjectPreview';
import type { Appearance } from './ObjectPreview/materials';
import PathPreview, { type PathPreviewCache } from './PathPreview';
import styles from './Preview.module.scss';
import { hasPreviewPower } from './previewLayer';
import { usePreviewMachine } from './previewMachine';
import { useLocalPreview } from './useLocalPreview';
import { usePreviewLabels } from './usePreviewLabels';

interface PlaybackProps {
  available: boolean;
  cache: PathPreviewCache;
  local: boolean;
  onExit: () => void;
}

// Prefer an output-ready job on entry. Discovery while a simulation is playing
// offers an explicit upgrade without interrupting playback.
function Playback({ available, cache, local, onExit }: PlaybackProps) {
  const [task, setTask] = useState(available);
  const cancelled = !task && !local;

  useEffect(() => {
    if (cancelled) onExit();
  }, [cancelled, onExit]);

  if (cancelled) return null;

  if (task) return <PathPreview cache={cache} key="task" />;

  return (
    <PathPreview
      cache={cache}
      key="local"
      localOnly
      onLocalError={onExit}
      onPrepareTask={available ? () => setTask(true) : undefined}
    />
  );
}

const canvasEvents = eventEmitterFactory.createEventEmitter('canvas');

function usePathSession(activeCanvasId: string, inner: boolean) {
  const { selectedDevice } = use(CanvasContext);
  const documentState = useDocumentStore(useShallow((state) => state));
  const preferences = useGlobalPreferenceStore();
  const curve = useCurveEngravingStore();
  const watt = useCanvasStore((state) => state.watt);
  const version = useHistoryStore((state) => state.version);
  const [machineRevision, setMachineRevision] = useState(0);

  useEffect(() => {
    // The picker can provisionally select another device while connecting.
    // Only a confirmed change should restart the visible player.
    const refresh = () => leavePaths(() => setMachineRevision((value) => value + 1));

    canvasEvents.on('preview-machine-changed', refresh);

    return () => {
      canvasEvents.off('preview-machine-changed', refresh);
    };
  }, []);

  // One slot, scoped to the active canvas and its immutable planner inputs.
  // An old player can only save to the slot it started with.
  const cache = useMemo<PathPreviewCache>(
    () => ({}),
    // eslint-disable-next-line hooks/exhaustive-deps -- changing any planner input replaces the cache
    [
      activeCanvasId,
      curve,
      documentState,
      inner,
      machineRevision,
      preferences,
      selectedDevice?.serial,
      selectedDevice?.source,
      selectedDevice?.uuid,
      selectedDevice?.version,
      version,
      watt,
    ],
  );

  return { cache, machineRevision };
}

// Keep optional tools in the editor bundle. A tab opened before an update may load
// the new preview chunks with an older editor that does not provide these actions.
function Preview() {
  const labels = usePreviewLabels();
  const { topbar } = useI18n();
  const inner = useInnerEngravingActive();
  const [requested, setMode] = useState<'3d' | 'assembly' | 'paths'>('3d');
  const { activeCanvasId, canvases } = usePreviewCanvases();
  const { cache, machineRevision } = usePathSession(activeCanvasId, inner);
  const rotary = useDocumentStore(isRotary);
  const parts = useParts(canvases, inner || rotary);
  const local = useLocalPreview();
  const mode = !parts.length && requested === 'assembly' ? '3d' : requested;
  const lab = mode === 'assembly';
  const paths = mode === 'paths';
  const connected = usePreviewMachine();
  const available = !isWeb() || connected || cache.playback?.prepared.localOnly === false;
  const [appearances] = useState(() => new Map<string, Appearance>());
  const multiple = canvases.length > 1 && !inner;
  const empty = useMemo(() => {
    if (inner || (mode !== '3d' && !multiple)) return false;

    const root = document.getElementById('svgcontent');

    if (!root) return false;

    const selector = `g.layer${getCanvasLayerSelector(activeCanvasId)}:not([display="none"]):not([data-repeat="0"])`;
    const artwork = `:is(${dashShapes},image,text,use):not(defs *,symbol *,mask *,clipPath *)`;

    for (const layer of root.querySelectorAll(selector)) {
      if (mode === '3d' && (!hasPreviewPower(layer) || (rotary && layer.matches('[data-ref="1"],[data-ref="true"]')))) {
        continue;
      }

      if (layer.querySelector(artwork)) return false;
    }

    return true;
  }, [activeCanvasId, inner, mode, multiple, rotary]);

  // A changed document may no longer have assemblable parts.
  if (mode !== requested) setMode(mode);

  if (inner) return <PathPreview key={machineRevision} />;

  return (
    <div
      className={classNames(styles.shell, {
        [styles.lab]: lab,
        [styles.rotary]: rotary && !paths,
        [styles.wide]: getOS() !== 'MacOS',
      })}
    >
      <div className={styles.navigation} id="preview-navigation">
        {multiple && !lab && <CanvasNavigator />}
        <div aria-label={labels.preview} className={styles.modes} role="group">
          <button
            aria-pressed={mode === '3d'}
            id="preview-3d"
            onClick={() => leavePaths(() => setMode('3d'))}
            type="button"
          >
            <svg
              aria-hidden="true"
              fill="none"
              height="16"
              stroke="currentColor"
              strokeLinejoin="round"
              strokeWidth="1.6"
              viewBox="0 0 20 20"
              width="16"
            >
              <path d="m10 1.8 7.2 4.1v8.2L10 18.2l-7.2-4.1V5.9zM3 6l7 4 7-4m-7 4v8" />
            </svg>
            3D
          </button>
          <DisabledReasonTooltip
            actionName={labels.paths}
            reason={
              available || local || paths ? null : sprintf(topbar.no_machine_for_action, topbar.menu.add_new_machine)
            }
          >
            {(props) => (
              <button
                {...props}
                aria-pressed={paths}
                id="preview-paths"
                onClick={() => (available || local) && setMode('paths')}
                type="button"
              >
                <svg
                  aria-hidden="true"
                  fill="none"
                  height="16"
                  stroke="currentColor"
                  strokeWidth="1.6"
                  viewBox="0 0 20 20"
                  width="16"
                >
                  <circle cx="4" cy="5" r="2" />
                  <circle cx="16" cy="15" r="2" />
                  <path d="M6 5h8.5a2.5 2.5 0 0 1 0 5h-9a2.5 2.5 0 0 0 0 5H14" />
                </svg>
                {labels.paths}
              </button>
            )}
          </DisabledReasonTooltip>
          {parts.length > 0 && (
            <button
              aria-pressed={lab}
              id="preview-assembly"
              onClick={() => leavePaths(() => setMode('assembly'))}
              type="button"
            >
              <svg
                aria-hidden="true"
                fill="none"
                height="16"
                stroke="currentColor"
                strokeLinejoin="round"
                strokeWidth="1.5"
                viewBox="0 0 20 20"
                width="16"
              >
                <path d="m10 2 7.4 4L10 10 2.6 6zM2.6 10l7.4 4 7.4-4M2.6 14l7.4 4 7.4-4" />
              </svg>
              {labels.assembly.lab}
            </button>
          )}
        </div>
      </div>
      {lab && (
        <ErrorBoundary
          fallback={
            <div className={styles.loading} role="alert">
              {labels.load_failed}
            </div>
          }
        >
          <Suspense
            fallback={
              <div className={styles.loading} role="status">
                {labels.loading}
              </div>
            }
          >
            <AssemblyLab parts={parts} />
          </Suspense>
        </ErrorBoundary>
      )}
      {empty ? (
        <div className={styles.empty} role="status">
          {labels.canvas_empty}
          <button onClick={() => useCanvasStore.getState().togglePathPreview()} type="button">
            {labels.design}
          </button>
        </div>
      ) : (
        <React.Fragment key={activeCanvasId}>
          {paths && (
            <Playback
              available={available}
              cache={cache}
              key={machineRevision}
              local={local}
              onExit={() => setMode('3d')}
            />
          )}
          {/* Preserve finished geometry and inspector settings for this preview session only.
          Hiding the model disconnects effects, including its worker and WebGL renderer. */}
          <Activity mode={mode === '3d' ? 'visible' : 'hidden'}>
            <ErrorBoundary
              fallback={
                <div className={styles.loading} role="alert">
                  {labels.load_failed}
                </div>
              }
            >
              <Suspense
                fallback={
                  <div className={styles.loading} role="status">
                    {labels.loading}
                  </div>
                }
              >
                <ObjectPreview
                  action={!rotary && <CraftEntry tool="inspect" />}
                  appearances={appearances}
                  canvasId={activeCanvasId}
                  key={String(rotary)}
                  parts={parts}
                  rotary={rotary}
                />
              </Suspense>
            </ErrorBoundary>
          </Activity>
        </React.Fragment>
      )}
    </div>
  );
}

export default Preview;
