import React from 'react';

import type { GeneratorFieldProps } from '@core/app/components/Generators/GeneratorField';
import GeneratorField from '@core/app/components/Generators/GeneratorField';
import useI18n from '@core/helpers/useI18n';

import type { FieldIssue } from '../types';

import { getIssueMessage } from './issueMessage';

type FieldProps = Omit<GeneratorFieldProps, 'error'> & { issue?: FieldIssue };

export default function Field({ issue, ...props }: FieldProps) {
  const t = useI18n().recipe_generator;

  return <GeneratorField {...props} error={issue && getIssueMessage(issue, t)} />;
}
