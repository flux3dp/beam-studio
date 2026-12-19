import React, { useState } from 'react';

import { Button, message } from 'antd';

import { insertChart } from '@core/helpers/gradient-calibration/editor';
import { loadChart, rememberChart } from '@core/helpers/gradient-calibration/library';
import { chartError } from '@core/helpers/gradient-calibration/model';
import useI18n from '@core/helpers/useI18n';

import GeneratorDialog, { GeneratorWorkspace } from '../GeneratorDialog';
import GeneratorFooter from '../GeneratorFooter';
import GeneratorTitle from '../GeneratorTitle';

import { useAnalysis } from './Analyze';
import ChartPanel, { ChartPreview } from './ChartPanel';
import { messages } from './copy';
import styles from './Gradient.module.scss';
import { useProfiles } from './Profiles';

const tabs = ['chart', 'analyze', 'profiles'] as const;

type Tab = (typeof tabs)[number];

export default function GradientCalibration({ onClose }: { onClose: () => void }) {
  const { generators } = useI18n();
  const t = messages();
  const [tab, setTab] = useState<Tab>('chart');
  const [chart, setChart] = useState(loadChart);
  const [failure, setFailure] = useState('');
  const profiles = useProfiles();
  const analysis = useAnalysis(
    chart,
    (profile) => {
      profiles.refresh(profile);
      setTab('profiles');
    },
    () => setTab('chart'),
  );
  const problem = chartError(chart);
  const errors = {
    bounds: t.bounds,
    duplicate: t.duplicateSetting,
    fastGradient: t.fastGradient,
    material: t.invalidMaterial,
    settings: t.invalidSetting,
    size: t.invalidSize,
    unsupported: t.unsupported,
  };
  const invalid = problem && (problem !== 'material' || chart.material.trim()) ? errors[problem] : failure;
  const insert = () => {
    if (problem) return;

    const next = { ...chart, material: chart.material.trim() };

    try {
      insertChart(next);
    } catch {
      setFailure(t.insertFailed);

      return;
    }
    try {
      rememberChart(next);
    } catch {
      void message.warning(t.storage);
    }
    onClose();
  };
  const editor = {
    actions: (
      <Button disabled={!!problem} id="gradient-insert" onClick={insert} type="primary">
        {t.insert}
      </Button>
    ),
    preview: <ChartPreview chart={chart} />,
    settings: (
      <ChartPanel
        chart={chart}
        onChange={(next) => {
          analysis.clear();
          setFailure('');
          setChart(next);
        }}
      />
    ),
  };
  const view = { analyze: analysis, chart: editor, profiles }[tab];
  const nav = (
    <div aria-label={generators.gradient_calibration_generator} className={styles.nav} role="group">
      {tabs.map((key) => (
        <button
          aria-pressed={key === tab}
          disabled={key === 'analyze' && !!problem}
          id={`gradient-${key}`}
          key={key}
          onClick={() => {
            if (key === 'profiles') profiles.refresh();

            setTab(key);
          }}
          title={key === 'analyze' && problem ? errors[problem] : undefined}
          type="button"
        >
          {t[key]}
        </button>
      ))}
    </div>
  );

  return (
    <GeneratorDialog
      footer={
        <GeneratorFooter
          reset={
            tab === 'chart' &&
            (invalid ? (
              <span className={styles.error} role="alert">
                {invalid}
              </span>
            ) : (
              <span className={styles.hint}>{t.next}</span>
            ))
          }
        >
          <Button id="gradient-close" onClick={onClose}>
            {t.close}
          </Button>
          {view.actions}
        </GeneratorFooter>
      }
      large
      maskClosable={false}
      onCancel={onClose}
      open
      recenterOnResize
      title={<GeneratorTitle id="gradient-calibration" />}
    >
      <GeneratorWorkspace preview={view.preview} tabs={nav}>
        {view.settings}
      </GeneratorWorkspace>
    </GeneratorDialog>
  );
}
