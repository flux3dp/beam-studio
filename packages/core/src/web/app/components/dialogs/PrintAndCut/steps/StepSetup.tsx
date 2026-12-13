import React, { useEffect, useMemo, useRef } from 'react';

import { ExclamationCircleOutlined } from '@ant-design/icons';
import { Alert, InputNumber, Radio, Tooltip } from 'antd';
import { funnel } from 'remeda';

import { laserModules } from '@core/app/constants/layer-module/layer-modules';
import layerManager from '@core/app/svgedit/layer/layerManager';
import { toDisplayLayerName } from '@core/app/svgedit/layer/layerNames';
import Select from '@core/app/widgets/AntdSelect';
import { getData } from '@core/helpers/layer/layer-config-helper';
import useI18n from '@core/helpers/useI18n';

import { CONTOUR_ELEMENT_SELECTOR } from '../constants';
import styles from '../index.module.scss';
import type { ContourSource } from '../store';
import { usePrintAndCutStore } from '../store';
import { computeContourPathD } from '../utils/computeContourPathD';

const StepSetup = (): React.JSX.Element => {
  const { beambox, print_and_cut: t } = useI18n();
  const tOffset = beambox.tool_panels._offset;
  const contourLayerName = usePrintAndCutStore((state) => state.contourLayerName);
  const contourPathD = usePrintAndCutStore((state) => state.contourPathD);
  const contourPathOffset = usePrintAndCutStore((state) => state.contourPathOffset);
  const contourSource = usePrintAndCutStore((state) => state.contourSource);
  const offsetDistance = usePrintAndCutStore((state) => state.offsetDistance);
  const printingContentsBBox = usePrintAndCutStore((state) => state.printingContentsBBox);
  const setContourLayerName = usePrintAndCutStore((state) => state.setContourLayerName);
  const setContourPathD = usePrintAndCutStore((state) => state.setContourPathD);
  const setContourSource = usePrintAndCutStore((state) => state.setContourSource);
  const setOffsetDistance = usePrintAndCutStore((state) => state.setOffsetDistance);

  // layers usable as a cut path: laser-module layers (the cut layer inherits
  // the source layer's config) containing at least one cuttable vector element
  const pathLayers = useMemo(
    () =>
      layerManager
        .getAllLayers()
        .filter((layer) => {
          const group = layer.getGroup();

          return laserModules.has(getData(group, 'module')!) && group.querySelector(CONTOUR_ELEMENT_SELECTOR);
        })
        .map((layer) => ({ color: layer.getColor(), name: layer.getName() })),
    [],
  );

  // leading call computes the path right away on step entry, trailing call
  // coalesces rapid offset changes; current inputs are read from the store so
  // the funnel can live across renders without stale closures
  const runIdRef = useRef(0);
  const computeFunnel = useMemo(
    () =>
      funnel(
        async () => {
          const { offsetDistance, printingContentsBBox, setContourPathD } = usePrintAndCutStore.getState();

          runIdRef.current += 1;

          const runId = runIdRef.current;
          const contourPathD = await computeContourPathD(printingContentsBBox, offsetDistance);

          // a superseded run can still resolve after a newer one; only the
          // latest may commit its result, and only while its offset is still the
          // input (else a trace for a reverted offset could land after Next and
          // overwrite the current path once the funnel is cancelled on unmount)
          if (runIdRef.current === runId && usePrintAndCutStore.getState().offsetDistance === offsetDistance) {
            setContourPathD(contourPathD, offsetDistance);
          }
        },
        { minQuietPeriodMs: 300, triggerAt: 'both' },
      ),
    [],
  );

  useEffect(
    () => () => {
      // cancel stops queued calls only. An in-flight trace must not publish into the next sheet.
      runIdRef.current += 1;
      computeFunnel.cancel();
    },
    [computeFunnel],
  );

  useEffect(() => {
    if (contourSource === 'layer') {
      computeFunnel.cancel();
      // invalidate any in-flight run so it cannot overwrite the cleared path
      runIdRef.current += 1;
      setContourPathD(null);

      if (!contourLayerName && pathLayers.length > 0) setContourLayerName(pathLayers[0].name);

      return;
    }

    computeFunnel.call();
  }, [
    computeFunnel,
    contourLayerName,
    contourSource,
    printingContentsBBox,
    offsetDistance,
    pathLayers,
    setContourLayerName,
    setContourPathD,
  ]);

  return (
    <div className={styles.content}>
      <div className={styles.desc}>{t.step_setup_desc}</div>
      <Radio.Group
        className={styles.radioGroup}
        onChange={(e) => setContourSource(e.target.value as ContourSource)}
        options={[
          { label: t.generate_from_contour, value: 'outline' },
          {
            disabled: pathLayers.length === 0,
            label: (
              <span className={styles.optionLabel}>
                {t.use_layer_as_cut_path}
                {pathLayers.length === 0 && (
                  <Tooltip title={t.no_layer_with_path}>
                    <ExclamationCircleOutlined className={styles.hint} />
                  </Tooltip>
                )}
              </span>
            ),
            value: 'layer',
          },
        ]}
        value={contourSource}
      />
      {contourSource === 'outline' ? (
        <>
          <div className={styles.row}>
            <span className={styles.label}>{tOffset.dist}</span>
            <InputNumber
              addonAfter="mm"
              max={20}
              min={-3}
              onChange={(value) => {
                // negative insets the cut inside the print edge (bleed); 0 cuts on the edge
                if (value !== null) setOffsetDistance(value);
              }}
              step={0.5}
              value={offsetDistance}
            />
          </div>
          {/* a null path traced for the current inward offset means the inset ate the design */}
          {offsetDistance < 0 && contourPathOffset === offsetDistance && !contourPathD && (
            <Alert message={t.offset_swallows_design} showIcon type="warning" />
          )}
        </>
      ) : (
        <div className={styles.row}>
          <span className={styles.label}>{t.select_cut_layer}</span>
          <Select
            onChange={(value: string) => setContourLayerName(value)}
            options={pathLayers.map(({ color, name }) => ({
              label: (
                <span className={styles.optionLabel}>
                  {color && <span className={styles.swatch} style={{ backgroundColor: color }} />}
                  {toDisplayLayerName(name)}
                </span>
              ),
              value: name,
            }))}
            value={contourLayerName ?? undefined}
          />
        </div>
      )}
    </div>
  );
};

export default StepSetup;
