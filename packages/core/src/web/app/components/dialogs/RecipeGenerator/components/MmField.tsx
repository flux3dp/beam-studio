import React from 'react';

import { Input } from 'antd';

import type { FieldIssue } from '../types';

import Field from './Field';

interface MmFieldProps {
  id: string;
  issue?: FieldIssue;
  label: string;
  onChange: (value: string) => void;
  value: string;
}

/**
 * A size in mm, kept exactly as typed: a blank or out-of-range entry stays visible with its
 * explanation instead of being replaced by a clamped number.
 */
const MmField = ({ id, issue, label, onChange, value }: MmFieldProps): React.JSX.Element => (
  <Field id={id} issue={issue} label={label}>
    {(control) => (
      <Input
        {...control}
        inputMode="decimal"
        onChange={(e) => onChange(e.target.value)}
        status={issue ? 'error' : undefined}
        value={value}
      />
    )}
  </Field>
);

export default MmField;
