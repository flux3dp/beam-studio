import type { Copy, NumberField } from './types';

export const mm = (key: string, label: Copy, initial: number, min: number, max: number, step = 0.1): NumberField => ({
  initial,
  key,
  label,
  max,
  min,
  step,
});
export const count = (key: string, label: Copy, initial: number, min: number, max: number): NumberField => ({
  initial,
  key,
  label,
  max,
  min,
  step: 1,
  unit: 'count',
});

export const choice = (key: string, label: Copy, choices: Copy[], initial = 0): NumberField => ({
  ...count(key, label, initial, 0, choices.length - 1),
  choices,
});

export const when = (visible: NonNullable<NumberField['visible']>, ...fields: NumberField[]): NumberField[] =>
  fields.map((field) => ({ ...field, visible }));
