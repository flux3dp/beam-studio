import React from 'react';

import { Input, Radio } from 'antd';

import useI18n from '@core/helpers/useI18n';

import type { NameplateHoles } from '../types';
import { useNameplateStore } from '../useRecipeStore';

import Field from './Field';
import FontField from './FontField';
import MmField from './MmField';

/** Name, font, plate size and the fixed pair of mounting holes */
const NameplateFields = (): React.JSX.Element => {
  const t = useI18n().recipe_generator.nameplate;
  const form = useNameplateStore((s) => s.form);
  const issues = useNameplateStore((s) => s.issues);
  const update = useNameplateStore((s) => s.update);
  const retry = useNameplateStore((s) => s.retry);

  return (
    <>
      <Field id="nameplate-text" issue={issues.text} label={t.name}>
        {(control) => (
          <Input
            {...control}
            onChange={(e) => update({ text: e.target.value })}
            status={issues.text ? 'error' : undefined}
            value={form.text}
          />
        )}
      </Field>
      <FontField
        id="nameplate-font"
        issue={issues.font}
        onChange={(font) => update({ font })}
        onRetry={retry}
        value={form.font}
      />
      <MmField
        id="nameplate-width"
        issue={issues.width}
        label={t.width}
        onChange={(width) => update({ width })}
        value={form.width}
      />
      <MmField
        id="nameplate-height"
        issue={issues.height}
        label={t.height}
        onChange={(height) => update({ height })}
        value={form.height}
      />
      <Field group hint={t.hole_hint} id="nameplate-holes" label={t.holes}>
        {(control) => (
          <div role="radiogroup" {...control}>
            <Radio.Group
              onChange={(e) => update({ holes: e.target.value as NameplateHoles })}
              options={[
                { label: t.none, value: 'none' },
                { label: t.two_holes, value: 'pair' },
              ]}
              value={form.holes}
            />
          </div>
        )}
      </Field>
    </>
  );
};

export default NameplateFields;
