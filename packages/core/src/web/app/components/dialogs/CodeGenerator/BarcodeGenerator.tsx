import React, { useEffect, useId, useMemo, useState } from 'react';

import {
  AlignCenterOutlined,
  AlignLeftOutlined,
  AlignRightOutlined,
  BoldOutlined,
  ItalicOutlined,
} from '@ant-design/icons';
import { Button, ConfigProvider, Divider, Flex, Input, InputNumber, Radio, Switch } from 'antd';
import type { Options } from 'jsbarcode';
import { sprintf } from 'sprintf-js';

import fontFuncs from '@core/app/actions/beambox/font-funcs';
import { GeneratorWorkspace, PreviewHeading } from '@core/app/components/Generators/GeneratorDialog';
import GeneratorField from '@core/app/components/Generators/GeneratorField';
import Select from '@core/app/widgets/AntdSelect';
import UnitInput from '@core/app/widgets/UnitInput';
import { fontFamilySelectFilterOption, renderTextOptions } from '@core/helpers/fonts/renderTextOptions';
import useI18n from '@core/helpers/useI18n';

import styles from './BarcodeGenerator.module.scss';
import type { ArtworkSize, BarcodeRef } from './BarcodePreview';
import BarcodePreview, { defaultOptions, formats } from './BarcodePreview';
import { formatLength } from './sizeUtils';

interface Props {
  /** size of the artwork that will be imported, in mm, or null when there is none */
  artworkSize?: ArtworkSize | null;
  isInch?: boolean;
  isInvert: boolean;
  onArtworkSizeChange?: (size: ArtworkSize | null) => void;
  onOptionsChange?: (options: Options) => void;
  /** barcode options; kept by the caller when given */
  options?: Options;
  setIsInvert: (isInvert: boolean) => void;
  setText: (text: string) => void;
  tabSlot?: React.ReactNode;
  text: string;
  variableSettings?: React.ReactNode;
}

const BarcodeGenerator = ({
  artworkSize = null,
  isInch = false,
  isInvert,
  onArtworkSizeChange,
  onOptionsChange,
  options: controlledOptions,
  ref,
  setIsInvert,
  setText,
  tabSlot,
  text,
  variableSettings,
}: Props & { ref?: React.Ref<BarcodeRef> }) => {
  const { barcode_generator: t, code_generator: tCode, qr_code_generator: tQr } = useI18n();
  const [localOptions, setLocalOptions] = useState(defaultOptions);
  const requested = controlledOptions ?? localOptions;
  // JsBarcode reserves space for EAN/UPC guard bars and caps each digit
  // run at ten modules. Keep the field, export and preview in those units.
  const splitCaption =
    ['UPC', 'UPCE'].includes(requested.format ?? '') ||
    (['EAN8', 'EAN13'].includes(requested.format ?? '') && !('flat' in requested && requested.flat));
  const maxFontSize = splitCaption ? (requested.width ?? 2) * 10 : 100;
  const options = useMemo(
    () =>
      requested.fontSize && requested.fontSize > maxFontSize ? { ...requested, fontSize: maxFontSize } : requested,
    [requested, maxFontSize],
  );
  const setOptions = onOptionsChange ?? setLocalOptions;
  const [validFontStyles, setValidFontStyles] = useState<string[]>([]);
  const formatOptions = formats.map((value) => ({ label: value, value }));
  const fontFamilies = fontFuncs.requestAvailableFontFamilies();
  const fontOptions = useMemo(
    () => fontFamilies.map((value: string) => renderTextOptions(value, false)),
    [fontFamilies],
  );
  const [isBold, isItalic] = useMemo(
    () => [options.fontOptions!.includes('bold'), options.fontOptions!.includes('italic')],
    [options.fontOptions],
  );
  const showText = options.displayValue;
  const unit = isInch ? 'in' : 'mm';
  const labelId = useId();

  useEffect(() => {
    const fontStyles = fontFuncs.requestFontsOfTheFontFamily(options.font).map(({ style }) => style);

    setValidFontStyles(fontStyles);
  }, [options.font]);

  const onToggleInvert = () => {
    const [black, white] = ['#000000', '#ffffff'];

    setIsInvert(!isInvert);
    setOptions({
      ...options,
      background: isInvert ? white : black,
      lineColor: isInvert ? black : white,
    });
  };

  return (
    <GeneratorWorkspace
      preview={
        <div className={styles.preview}>
          <PreviewHeading>
            <span aria-live="polite">
              {artworkSize &&
                sprintf(
                  tCode.artwork_size.replace(/ %s$/, '\u00A0%s'),
                  formatLength(artworkSize.width, isInch),
                  formatLength(artworkSize.height, isInch),
                  unit,
                )}
            </span>
          </PreviewHeading>
          <BarcodePreview
            inverted={isInvert}
            onRender={onArtworkSizeChange}
            options={options}
            ref={ref}
            renderer="svg"
            value={text}
          />
        </div>
      }
    >
      {tabSlot}
      <GeneratorField id={`${labelId}-content`} label={tCode.content}>
        {(control) => (
          <Input.TextArea
            {...control}
            className={styles.input}
            maxLength={200}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => e.stopPropagation()}
            placeholder={t.placeholder}
            rows={4}
            showCount
            value={text}
          />
        )}
      </GeneratorField>
      <div className={styles.field}>
        <span className={styles.label}>{tCode.type}</span>
        <Select
          allowClear={false}
          className={styles.control}
          onChange={(format) => setOptions({ ...options, format })}
          onKeyDown={(e) => e.stopPropagation()}
          options={formatOptions}
          popupMatchSelectWidth={false}
          showSearch
          value={[options.format]}
        />
      </div>
      <div className={styles.field}>
        <span className={styles.label} id={`${labelId}-bar-width`}>
          {t.bar_width}
        </span>
        <UnitInput
          addonAfter={unit}
          aria-labelledby={`${labelId}-bar-width`}
          className={styles.control}
          isInch={isInch}
          max={4}
          min={1}
          onChange={(width) => {
            if (width !== null) setOptions({ ...options, width });
          }}
          onKeyDown={(e) => e.stopPropagation()}
          precision={isInch ? 4 : 2}
          step={isInch ? 0.254 : 1}
          value={options.width}
        />
      </div>
      <div className={styles.field}>
        <span className={styles.label} id={`${labelId}-bar-height`}>
          {t.bar_height}
        </span>
        <UnitInput
          addonAfter={unit}
          aria-labelledby={`${labelId}-bar-height`}
          className={styles.control}
          isInch={isInch}
          max={300}
          min={1}
          onChange={(height) => {
            if (height !== null) setOptions({ ...options, height });
          }}
          onKeyDown={(e) => e.stopPropagation()}
          precision={isInch ? 4 : 2}
          step={isInch ? 0.254 : 1}
          value={options.height}
        />
      </div>
      <Flex align="center" className={styles.toggle} justify="space-between">
        <span className={styles.label}>{tQr.invert}</span>
        <Switch checked={isInvert} onChange={onToggleInvert} />
      </Flex>
      <Flex align="center" className={styles.toggle} justify="space-between">
        <span className={styles.label}>{t.text}</span>
        <Switch checked={showText} onChange={(checked) => setOptions({ ...options, displayValue: checked })} />
      </Flex>
      {showText && (
        <>
          <div className={styles.field}>
            <span className={styles.label}>{t.font}</span>
            <Select
              allowClear={false}
              className={styles.control}
              filterOption={fontFamilySelectFilterOption}
              onChange={(font) => setOptions({ ...options, font, fontOptions: '' })}
              onKeyDown={(e) => e.stopPropagation()}
              options={fontOptions}
              showSearch
              value={[options.font]}
            />
          </div>
          <div className={styles.field}>
            <span className={styles.label}>
              {t.font_size}
              {splitCaption && ` ≤ ${maxFontSize}`}
            </span>
            <InputNumber
              className={styles.control}
              max={maxFontSize}
              min={1}
              onChange={(fontSize) => {
                if (fontSize !== null) setOptions({ ...options, fontSize });
              }}
              onKeyDown={(e) => e.stopPropagation()}
              value={options.fontSize}
            />
          </div>
          <div className={styles.field}>
            <span className={styles.label}>{t.text_margin}</span>
            <InputNumber
              className={styles.control}
              max={100}
              onChange={(textMargin) => {
                if (textMargin !== null) setOptions({ ...options, textMargin });
              }}
              onKeyDown={(e) => e.stopPropagation()}
              value={options.textMargin}
            />
          </div>
          <Flex align="center" gap={8}>
            <ConfigProvider theme={{ components: { Radio: { buttonPaddingInline: 12 } } }}>
              <Radio.Group
                onChange={(e) => setOptions({ ...options, textAlign: e.target.value })}
                options={[
                  { label: <AlignLeftOutlined />, value: 'left' },
                  { label: <AlignCenterOutlined />, value: 'center' },
                  { label: <AlignRightOutlined />, value: 'right' },
                ]}
                optionType="button"
                value={options.textAlign}
              />
            </ConfigProvider>
            <Divider type="vertical" />
            <Button
              className={isBold ? styles['check-text-option'] : ''}
              disabled={!validFontStyles.some((style) => /bold/i.test(style))}
              icon={<BoldOutlined />}
              onClick={() => {
                const { fontOptions } = options;

                setOptions({
                  ...options,
                  fontOptions: !isBold ? `${fontOptions} bold` : fontOptions!.replace('bold', '').trim(),
                });
              }}
            />
            <Button
              className={isItalic ? styles['check-text-option'] : ''}
              disabled={!validFontStyles.some((style) => /italic/i.test(style))}
              icon={<ItalicOutlined />}
              onClick={() => {
                const { fontOptions } = options;

                setOptions({
                  ...options,
                  fontOptions: !isItalic ? `${fontOptions} italic` : fontOptions!.replace('italic', '').trim(),
                });
              }}
            />
          </Flex>
        </>
      )}
      {variableSettings}
    </GeneratorWorkspace>
  );
};

export default BarcodeGenerator;
