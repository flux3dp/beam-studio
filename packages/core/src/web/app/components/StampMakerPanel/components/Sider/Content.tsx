import React, { useId, useLayoutEffect, useRef, useState } from 'react';

import { DownOutlined, ExportOutlined, SlidersOutlined } from '@ant-design/icons';
import { Button, Switch } from 'antd';

import SettingHelp from '@core/app/components/settings/shared/components/SettingHelp';
import { useStorageStore } from '@core/app/stores/storageStore';
import UnitInput from '@core/app/widgets/UnitInput';
import useI18n from '@core/helpers/useI18n';
import browser from '@core/implementations/browser';

import { useStampMakerPanelStore } from '../../store';
import type { StampOptions } from '../../store/types';

import { Diagram, ParameterIcon, ProfileIcon, type Topic } from './Artwork';
import styles from './Content.module.scss';
import Proof, { type ProofProps } from './Proof';

interface GuideProps {
  htmlFor?: string;
  title: string;
  tooltip: string;
  topic: Topic;
}

function Guide({ htmlFor, title, tooltip, topic }: GuideProps) {
  return (
    <SettingHelp illustration={<Diagram topic={topic} />} inBody label={title} tooltip={tooltip}>
      <ParameterIcon topic={topic} />
      {htmlFor ? <label htmlFor={htmlFor}>{title}</label> : <span>{title}</span>}
    </SettingHelp>
  );
}

interface LengthInputProps {
  id: string;
  onChange: (value: number) => void;
  signed?: boolean;
  value: number;
}

function LengthInput({ id, onChange, signed, value }: LengthInputProps) {
  const isInch = useStorageStore((state) => state.isInch);

  return (
    <UnitInput
      addonAfter={isInch ? 'in' : 'mm'}
      displayFractionDigits={isInch ? 4 : 2}
      id={id}
      isInch={isInch}
      max={signed ? 1 : 10}
      min={signed ? -1 : 0}
      onChange={(next) => {
        if (next !== null) onChange(next);
      }}
      precision={isInch ? 6 : 2}
      step={isInch ? 0.0254 : signed ? 0.01 : 0.1}
      value={value}
    />
  );
}

const profiles: Array<StampOptions['profile']> = ['linear', 'broad', 'steep'];

export default function Content({ bitmap, onView }: ProofProps): React.JSX.Element {
  const {
    stamp_maker_panel: lang,
    support: { stamp_ui: t },
  } = useI18n();
  const { options, update } = useStampMakerPanelStore();
  const id = useId();
  const [expanded, setExpanded] = useState(false);
  const details = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    if (expanded) details.current?.scrollIntoView?.({ block: 'nearest' });
  }, [expanded]);

  return (
    <div className={styles.wrapper}>
      <Proof bitmap={bitmap} onView={onView} />
      <div className={styles.group}>
        <div className={styles.row}>
          <Guide htmlFor={id + 'invert'} title={lang.invert} tooltip={t.invert_help} topic="invert" />
          <Switch checked={options.inverted} id={id + 'invert'} onChange={(inverted) => update({ inverted })} />
        </div>
        <div className={styles.row}>
          <Guide htmlFor={id + 'flip'} title={lang.horizontal_flip} tooltip={t.flip_help} topic="flip" />
          <Switch
            checked={options.horizontalFlip}
            id={id + 'flip'}
            onChange={(horizontalFlip) => update({ horizontalFlip })}
          />
        </div>
      </div>
      <div className={styles.group}>
        <div className={styles.field}>
          <Guide htmlFor={id + 'bevel'} title={lang.bevel_radius} tooltip={t.bevel_help} topic="bevel" />
          <LengthInput
            id={id + 'bevel'}
            onChange={(bevelRadius) => update({ bevelRadius })}
            value={options.bevelRadius}
          />
        </div>
        <Guide title={t.profile} tooltip={t.profile_help} topic="profile" />
        <div aria-label={t.profile} className={styles.profiles} role="radiogroup">
          {profiles.map((profile) => (
            <label key={profile}>
              <input
                checked={profile === options.profile}
                disabled={options.bevelRadius === 0}
                name={id + 'profile'}
                onChange={() => update({ profile })}
                type="radio"
                value={profile}
              />
              <ProfileIcon profile={profile} />
              <span>{t[profile]}</span>
            </label>
          ))}
        </div>
      </div>
      <div className={styles.group}>
        <div className={styles.field}>
          <Guide htmlFor={id + 'padding'} title={t.padding} tooltip={t.padding_help} topic="padding" />
          <LengthInput
            id={id + 'padding'}
            onChange={(paddingWidth) => update({ paddingWidth })}
            value={options.paddingWidth ?? 0}
          />
        </div>
        <div aria-label={t.padding} className={styles.padding} role="radiogroup">
          {[false, true].map((ink) => (
            <label key={String(ink)}>
              <input
                checked={Boolean(options.paddingInk) === ink}
                name={id + 'border'}
                onChange={() => update({ paddingInk: ink })}
                type="radio"
              />
              <svg aria-hidden fill="none" height="18" stroke="currentColor" viewBox="0 0 20 20" width="18">
                <rect
                  height="14"
                  rx="2"
                  strokeDasharray={ink ? undefined : '2 2'}
                  strokeWidth={ink ? 3 : 1.2}
                  width="14"
                  x="3"
                  y="3"
                />
                <circle cx="10" cy="10" fill="currentColor" r="2.5" stroke="none" />
              </svg>
              {ink ? t.padding_ink : t.padding_clear}
            </label>
          ))}
        </div>
        <div className={styles.row}>
          <Guide htmlFor={id + 'cut'} title={t.cut_line} tooltip={t.cut_line_help} topic="cut" />
          <Switch checked={Boolean(options.cutLine)} id={id + 'cut'} onChange={(cutLine) => update({ cutLine })} />
        </div>
      </div>
      <button
        aria-controls={id + 'advanced'}
        aria-expanded={expanded}
        className={styles.advanced}
        onClick={() => setExpanded(!expanded)}
        type="button"
      >
        <SlidersOutlined aria-hidden />
        {t.advanced}
        <DownOutlined aria-hidden />
      </button>
      <div hidden={!expanded} id={id + 'advanced'} ref={details}>
        {expanded && (
          <div className={styles.details}>
            <div className={styles.row}>
              <Guide htmlFor={id + 'binary'} title={t.binary} tooltip={t.binary_help} topic="binary" />
              <Switch checked={options.binary} id={id + 'binary'} onChange={(binary) => update({ binary })} />
            </div>
            <div className={styles.field}>
              <Guide htmlFor={id + 'threshold'} title={t.threshold} tooltip={t.threshold_help} topic="threshold" />
              <UnitInput
                disabled={!options.binary}
                id={id + 'threshold'}
                max={255}
                min={1}
                onChange={(threshold) => {
                  if (threshold !== null) update({ threshold: Math.round(threshold) });
                }}
                precision={0}
                step={1}
                value={options.threshold}
              />
            </div>
            <div className={styles.field}>
              <Guide htmlFor={id + 'widening'} title={t.widening} tooltip={t.widening_help} topic="widening" />
              <LengthInput
                id={id + 'widening'}
                onChange={(widening) => update({ widening })}
                signed
                value={options.widening}
              />
            </div>
            <div className={styles.field}>
              <Guide htmlFor={id + 'margin'} title={t.margin} tooltip={t.margin_help} topic="margin" />
              <LengthInput id={id + 'margin'} onChange={(margin) => update({ margin })} value={options.margin} />
            </div>
          </div>
        )}
      </div>
      <Button className={styles.link} onClick={() => browser.open(lang.how_to.url)} type="link">
        {lang.how_to.text}
        <ExportOutlined aria-hidden />
      </Button>
    </div>
  );
}
