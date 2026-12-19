import React from 'react';

import { Input, Radio } from 'antd';

import Select from '@core/app/widgets/AntdSelect';
import useI18n from '@core/helpers/useI18n';

import type { CoasterMotif, CoasterShape } from '../types';
import { useCoasterStore } from '../useRecipeStore';

import Field from './Field';
import FontField from './FontField';
import MmField from './MmField';

/** Shape, size, motif and optional text of the coaster; the font appears once there is text */
const CoasterFields = (): React.JSX.Element => {
  const t = useI18n().recipe_generator.coaster;
  const form = useCoasterStore((s) => s.form);
  const issues = useCoasterStore((s) => s.issues);
  const update = useCoasterStore((s) => s.update);
  const retry = useCoasterStore((s) => s.retry);

  return (
    <>
      <Field group id="coaster-shape" label={t.shape}>
        {(control) => (
          <div role="radiogroup" {...control}>
            <Radio.Group
              onChange={(e) => update({ shape: e.target.value as CoasterShape })}
              options={[
                { label: t.circle, value: 'circle' },
                { label: t.rounded_square, value: 'rounded-square' },
              ]}
              value={form.shape}
            />
          </div>
        )}
      </Field>
      {/* one size field: its label follows the shape, its value is kept when the shape changes */}
      <MmField
        id="coaster-size"
        issue={issues.size}
        label={form.shape === 'circle' ? t.diameter : t.side}
        onChange={(size) => update({ size })}
        value={form.size}
      />
      <Field id="coaster-motif" label={t.motif}>
        {(control) => (
          <Select
            {...control}
            onChange={(motif: CoasterMotif) => update({ motif })}
            options={[
              { label: t.leaf, value: 'leaf' },
              { label: t.none, value: 'none' },
            ]}
            value={form.motif}
          />
        )}
      </Field>
      <Field id="coaster-text" issue={issues.text} label={t.text}>
        {(control) => (
          <Input
            {...control}
            onChange={(e) => update({ text: e.target.value })}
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
