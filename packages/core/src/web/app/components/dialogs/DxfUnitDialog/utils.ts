/** Millimetres per drawing unit */
export const DXF_UNIT_FACTORS = { cm: 10, ft: 304.8, in: 25.4, m: 1000, mm: 1 } as const;

export type DxfUnit = keyof typeof DXF_UNIT_FACTORS;
export type DxfUnitChoice = 'custom' | DxfUnit;

/** DXF header $INSUNITS codes the picker can name */
export const INSUNITS_TO_UNIT: Record<number, DxfUnit> = { 1: 'in', 2: 'ft', 4: 'mm', 5: 'cm', 6: 'm' };

/** Exact custom scales for smaller drawing units. Decimal text also covers angstroms without exponents. */
export const INSUNITS_CUSTOM_MM: Partial<Record<number, string>> = {
  8: '0.0000254', // microinch
  9: '0.0254', // mil
  10: '914.4', // yard
  11: '0.0000001', // angstrom
  12: '0.000001', // nanometre
  13: '0.001', // micrometre
  14: '100', // decimetre
};

/** The order the picker lists the units in */
export const UNIT_ORDER: DxfUnitChoice[] = ['mm', 'cm', 'm', 'in', 'ft', 'custom'];

export interface DxfDrawingSize {
  height: number;
  width: number;
}

export const getDecimalSeparator = (locale: string): string => {
  try {
    return new Intl.NumberFormat(locale).formatToParts(1.5).find(({ type }) => type === 'decimal')?.value ?? '.';
  } catch {
    return '.';
  }
};

/** A positive finite number typed with a dot or the locale's decimal separator, or null */
export const parseScale = (text: string, decimalSeparator: string): null | number => {
  const normalized = text.trim().replace(decimalSeparator, '.');

  if (!/^(?:\d+(?:\.\d*)?|\.\d+)$/.test(normalized)) return null;

  const value = Number(normalized);

  return Number.isFinite(value) && value > 0 ? value : null;
};

export const isMeasurable = (bbox: DxfDrawingSize | null): bbox is DxfDrawingSize =>
  !!bbox && Number.isFinite(bbox.width) && Number.isFinite(bbox.height) && bbox.width >= 0 && bbox.height >= 0;
