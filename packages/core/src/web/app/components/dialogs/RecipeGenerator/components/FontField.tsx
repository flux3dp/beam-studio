import React, { useMemo } from 'react';

import { Button } from 'antd';
import { sprintf } from 'sprintf-js';

import fontFuncs from '@core/app/actions/beambox/font-funcs';
import Select from '@core/app/widgets/AntdSelect';
import { getBundledFonts } from '@core/helpers/fonts/bundledFonts';
import { fontFamilySelectFilterOption, getFontFamilyOptions } from '@core/helpers/fonts/renderTextOptions';
import useI18n from '@core/helpers/useI18n';
import type { GeneralFont } from '@core/interfaces/IFont';

import { getDefaultFontRef } from '../builders/buildRecipe';
import type { FieldIssue, FontRef } from '../types';

import Field from './Field';

const DEFAULT_VALUE = '__default__';

/** The regular (upright, normal weight) face of a family when it has one */
const pickRegularFace = (faces: GeneralFont[]): GeneralFont | undefined =>
  faces.find((face) => !face.italic && face.weight === 400) ?? faces.find((face) => !face.italic) ?? faces[0];

interface FontFieldProps {
  id: string;
  includeBundled?: boolean;
  issue?: FieldIssue;
  onChange: (font: FontRef | null) => void;
  /** Builds again with the same face, for a font that failed to download */
  onRetry: () => void;
  value: FontRef | null;
}

/**
 * The face of the lettering: the editor's default font (shown with its family name) or any family the
 * app lists. Picking a family uses its regular face.
 */
const FontField = ({ id, includeBundled, issue, onChange, onRetry, value }: FontFieldProps): React.JSX.Element => {
  const t = useI18n().recipe_generator;
  const defaultFamily = useMemo(() => getDefaultFontRef().family, []);
  const bundled = useMemo(() => (includeBundled ? getBundledFonts() : []), [includeBundled]);
  const bundledFamilies = useMemo(() => new Set(bundled.map((font) => font.family.toLowerCase())), [bundled]);
  const options = useMemo(
    () => [
      {
        label: sprintf(t.font_default, fontFuncs.fontNameMap.get(defaultFamily) ?? defaultFamily),
        value: DEFAULT_VALUE,
      },
      ...bundled.map(({ family }) => ({ label: family, value: family })),
      ...getFontFamilyOptions(fontFuncs.requestAvailableFontFamilies()).filter(
        (option) => !bundledFamilies.has(option.value.toLowerCase()),
      ),
    ],
    [bundled, bundledFamilies, defaultFamily, t.font_default],
  );

  const handleChange = (family: string) => {
    if (family === DEFAULT_VALUE) {
      onChange(null);

      return;
    }

    const face =
      bundled.find((font) => font.family === family) ?? pickRegularFace(fontFuncs.requestFontsOfTheFontFamily(family));

    if (face) onChange({ family, postscriptName: face.postscriptName });
  };

  return (
    <Field
      extra={
        issue?.code === 'font_unavailable' && (
          <Button onClick={onRetry} size="small">
            {t.retry}
          </Button>
        )
      }
      id={id}
      issue={issue}
      label={t.font}
    >
      {(control) => (
        <Select
          {...control}
          filterOption={fontFamilySelectFilterOption}
          onChange={handleChange}
          options={options}
          showSearch
          status={issue ? 'error' : undefined}
          value={value?.family ?? DEFAULT_VALUE}
        />
      )}
    </Field>
  );
};

export default FontField;
