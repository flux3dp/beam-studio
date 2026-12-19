import React from 'react';

import { SwapOutlined } from '@ant-design/icons';
import { Input } from 'antd';

import useI18n from '@core/helpers/useI18n';

import type { NameplateHoles } from '../types';
import { useNameplateStore } from '../useRecipeStore';

import Choices from './Choices';
import Field from './Field';
import styles from './Fields.module.scss';
import FontField from './FontField';
import LibraryButton from './LibraryButton';
import MmField from './MmField';
import SizePresets from './SizePresets';

const NameplateFields = (): React.JSX.Element => {
  const {
    recipe_generator: { details, nameplate: t },
  } = useI18n();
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
            allowClear
            className={styles.text}
            onChange={(e) => update({ text: e.target.value })}
            placeholder={t.sample_text}
            status={issues.text ? 'error' : undefined}
            value={form.text}
          />
        )}
      </Field>
      <FontField
        id="nameplate-font"
        includeBundled
        issue={issues.font}
        onChange={(font) => update({ font })}
        onRetry={retry}
        value={form.font}
      />
      <div className={styles.sizing}>
        <div className={styles.dimensions}>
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
        </div>
        <SizePresets
          height={form.height}
          onChange={(width, height) => update({ height, width })}
          options={[
            [80, 25],
            [120, 40],
            [160, 50],
          ]}
          width={form.width}
        />
      </div>
      <Choices<NameplateHoles>
        hint={form.holes === 'pair' ? t.hole_hint : undefined}
        id="nameplate-holes"
        label={t.holes}
        onChange={(holes) => update({ holes })}
        options={(['none', 'pair'] as const).map((value) => ({
          icon: (
            <svg fill="currentColor" viewBox="0 0 24 24">
              <rect fill="none" height="14" rx="3" stroke="currentColor" strokeWidth="1.8" width="22" x="1" y="5" />
              {value === 'pair' && (
                <>
                  <circle cx="5" cy="12" r="1.5" />
                  <circle cx="19" cy="12" r="1.5" />
                </>
              )}
            </svg>
          ),
          label: value === 'pair' ? t.two_holes : t.none,
          value,
        }))}
        value={form.holes}
      />
      <div className={styles.sizing}>
        <div className={styles.dimensions}>
          <LibraryButton
            id="plate-left"
            label={details.left}
            onChange={(leftIcon) => update({ leftIcon })}
            value={form.leftIcon}
          />
          <LibraryButton
            id="plate-right"
            label={details.right}
            onChange={(rightIcon) => update({ mirror: undefined, rightIcon })}
            reflect={form.mirror}
            value={form.rightIcon}
          />
        </div>
        {(form.leftIcon || form.rightIcon) && (
          <button
            className={styles.reflect}
            onClick={() =>
              update({
                leftIcon: form.leftIcon ?? form.rightIcon,
                mirror: true,
                rightIcon: form.leftIcon ?? form.rightIcon,
              })
            }
            type="button"
          >
            <SwapOutlined aria-hidden />
            {details.pair}
          </button>
        )}
      </div>
    </>
  );
};

export default NameplateFields;
