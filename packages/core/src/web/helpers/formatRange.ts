interface FormatOptions {
  /** decimals shown in the field */
  decimal?: number;
  /** the value is in mm and the field shows inches */
  isInch?: boolean;
  unit?: string;
}

/** a bound as the field shows it: '100%', '300 mm/s', '11.81 in/s' */
export const formatBound = (val: number, { decimal = 0, isInch, unit }: FormatOptions): string => {
  const shown = Number((isInch ? val / 25.4 : val).toFixed(decimal));

  if (!unit) return `${shown}`;

  return unit === '%' ? `${shown}%` : `${shown} ${unit}`;
};

/** a range as the field shows it: '0–100%', '1–300 mm/s' */
export const formatRange = (min: number, max: number, { decimal = 0, isInch, unit }: FormatOptions): string =>
  `${formatBound(min, { decimal, isInch })}–${formatBound(max, { decimal, isInch, unit })}`;
