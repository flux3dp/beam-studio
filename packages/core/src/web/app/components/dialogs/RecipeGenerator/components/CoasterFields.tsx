import React from 'react';

import { StopOutlined } from '@ant-design/icons';
import { Input } from 'antd';

import useI18n from '@core/helpers/useI18n';

import { MOTIF_PATHS } from '../builders/motifs';
import type { CoasterMotif, CoasterShape } from '../types';
import { useCoasterStore } from '../useRecipeStore';

import Choices from './Choices';
import Field from './Field';
import styles from './Fields.module.scss';
import FontField from './FontField';
import { OutlineIcon } from './Frames';
import LibraryButton from './LibraryButton';
import MmField from './MmField';
import SizePresets from './SizePresets';

const motifs = ['leaf', 'coffee', 'heart', 'flower', 'none'] as const;

const CoasterFields = (): React.JSX.Element => {
  const {
    beambox,
    generators,
    recipe_generator: { coaster: t, details, nameplate },
  } = useI18n();
  const form = useCoasterStore((s) => s.form);
  const issues = useCoasterStore((s) => s.issues);
  const update = useCoasterStore((s) => s.update);
  const retry = useCoasterStore((s) => s.retry);

  return (
    <>
      <Choices<CoasterShape>
        id="coaster-shape"
        label={t.shape}
        onChange={(shape) => update({ shape })}
        options={(['circle', 'rounded-square', 'hexagon', 'octagon', 'scallop', 'shield'] as const).map((value) => ({
          icon: <OutlineIcon shape={value} />,
          label: {
            circle: t.circle,
            hexagon: beambox.elements_panel.shape_names.hexagon,
            octagon: beambox.elements_panel.shape_names.octagon,
            'rounded-square': t.rounded_square,
            scallop: details.scallop,
            shield: details.shield,
          }[value],
          value,
        }))}
        value={form.shape}
      />
      <div className={styles.sizing}>
        <MmField
          id="coaster-size"
          issue={issues.size}
          label={
            form.shape === 'circle' || form.shape === 'scallop'
              ? t.diameter
              : form.shape === 'rounded-square'
                ? t.side
                : nameplate.width
          }
          onChange={(size) => update({ size })}
          value={form.size}
        />
        <SizePresets onChange={(size) => update({ size })} options={[[80], [90], [100], [110]]} width={form.size} />
      </div>
      <Choices<CoasterMotif>
        id="coaster-motif"
        label={t.motif}
        onChange={(motif) => update({ leftIcon: undefined, motif })}
        options={motifs.map((value) => ({
          icon:
            value === 'none' ? (
              <StopOutlined />
            ) : (
              <svg fill="currentColor" viewBox="0 0 72 72">
                <path d={MOTIF_PATHS[value]} />
              </svg>
            ),
          label: t[value],
          value,
        }))}
        value={form.leftIcon ? undefined : form.motif}
      />
      <LibraryButton
        id="coaster-library"
        label={details.art_library}
        onChange={(leftIcon) => update({ leftIcon, motif: 'none' })}
        value={form.leftIcon}
      />
      <Field id="coaster-text" issue={issues.text} label={t.text}>
        {(control) => (
          <Input
            {...control}
            allowClear
            className={styles.text}
            onChange={(e) => update({ text: e.target.value })}
            placeholder={generators.text_options.text_placeholder}
            status={issues.text ? 'error' : undefined}
            value={form.text}
          />
        )}
      </Field>
      {form.text.trim() !== '' && (
        <FontField
          id="coaster-font"
          includeBundled
          issue={issues.font}
          onChange={(font) => update({ font })}
          onRetry={retry}
          value={form.font}
        />
      )}
    </>
  );
};

export default CoasterFields;
