/* eslint-disable reactRefresh/only-export-components */
import React, { useEffect, useImperativeHandle, useRef, useState } from 'react';

import classNames from 'classnames';
import type { Options } from 'jsbarcode';
import JsBarcode from 'jsbarcode';

import useI18n from '@core/helpers/useI18n';

import styles from './BarcodePreview.module.scss';
import ZoomToolbar from './ZoomToolbar';

const MIN_ZOOM = 10;
const MAX_ZOOM = 400;
const ZOOM_STEP = 25;

const clampZoom = (value: number) => Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, value));

export type Renderer = 'canvas' | 'image' | 'svg';

export const formats = [
  'CODE39',
  'CODE128',
  'CODE128A',
  'CODE128B',
  'CODE128C',
  'EAN13',
  'EAN8',
  'EAN5',
  'EAN2',
  'UPC',
  'UPCE',
  'ITF14',
  'ITF',
  'MSI',
  'MSI10',
  'MSI11',
  'MSI1010',
  'MSI1110',
  'pharmacode',
  'codabar',
] as const;
export type Format = (typeof formats)[number];

export const defaultOptions: Options = {
  background: '#ffffff',
  displayValue: false,
  ean128: false,
  font: 'Noto Sans',
  fontOptions: '',
  fontSize: 20,
  format: 'CODE128',
  height: 30,
  lineColor: '#000000',
  margin: 10,
  textAlign: 'center',
  textMargin: 2,
  textPosition: 'bottom',
  width: 2,
};

export interface ArtworkSize {
  height: number;
  width: number;
}

// JsBarcode's first rectangle is the quiet-zone background. Ordinary imports
// keep only the groups, including any translations between EAN guard bars.
function measureArtwork(element: Element, viewport: ArtworkSize, inverted: boolean): ArtworkSize {
  if (inverted || !(element instanceof SVGSVGElement) || !element.getBBox) return viewport;

  const background = element.firstElementChild;

  if (background?.tagName !== 'rect') return viewport;

  background.remove();
  try {
    const { height, width } = element.getBBox();

    return width > 0 && height > 0 ? { height, width } : viewport;
  } finally {
    element.prepend(background);
  }
}

export interface BarcodeProps {
  className?: string;
  inverted?: boolean;
  /** called with the size of the rendered artwork (1 px = 1 mm once imported), or null when there is none */
  onRender?: (size: ArtworkSize | null) => void;
  options?: Options;
  renderer?: Renderer;
  value: string;
}

export interface BarcodeRef {
  getElem: () => null | SVGSVGElement | undefined;
  getProps: () => BarcodeProps;
}

const BarcodePreview = (props: Readonly<BarcodeProps & { ref?: React.Ref<BarcodeRef> }>): React.JSX.Element => {
  const { className, inverted = false, onRender, options = defaultOptions, ref, renderer = 'svg', value } = props;
  const {
    barcode_generator: { barcode: t, text_margin: textMargin },
    global: tGlobal,
    unit_input: { positive_size: positiveSize },
  } = useI18n();
  const containerRef = useRef(null);
  const [error, setError] = useState<null | string>(null);
  const [zoom, setZoom] = useState(100);
  const onRenderRef = useRef(onRender);

  onRenderRef.current = onRender;

  useEffect(() => {
    if (!value) {
      setError(null);
      onRenderRef.current?.(null);

      return;
    }

    if (containerRef.current) {
      try {
        JsBarcode(containerRef.current, value, options);

        const element = containerRef.current as Element;
        const width = Number.parseFloat(element.getAttribute('width') ?? '');
        const height = Number.parseFloat(element.getAttribute('height') ?? '');

        // JsBarcode adds fontSize + textMargin to the height. A negative
        // contribution consumes the quiet zone and can clip inverted bars.
        if (inverted && options.displayValue && Number(options.textMargin) < -Number(options.fontSize)) {
          setError(`${textMargin} — ${t.invalid_value}`);
          onRenderRef.current?.(null);

          return;
        }

        if (!(Number.isFinite(width) && width > 0 && Number.isFinite(height) && height > 0)) {
          setError(
            options.displayValue && Number(options.textMargin) < 0 ? `${textMargin} — ${positiveSize}` : positiveSize,
          );
          onRenderRef.current?.(null);

          return;
        }

        setError(null);
        onRenderRef.current?.(measureArtwork(element, { height, width }, inverted));
      } catch {
        setError(t.invalid_value);
        onRenderRef.current?.(null);
      }
    }
  }, [value, options, inverted, t, textMargin, positiveSize]);

  useImperativeHandle(ref, () => ({
    getElem: () => containerRef.current,
    getProps: () => ({ options, value }),
  }));

  const contentClasses = styles[error ? 'hidden' : 'visible'];
  const errorClasses = classNames(styles[error ? 'visible' : 'hidden'], styles['error-span']);

  const renderBarcodeElement = () => {
    switch (renderer) {
      case 'canvas':
        return <canvas className={contentClasses} id="barcode" ref={containerRef} />;
      case 'image':
        return <img alt="barcode" className={contentClasses} id="barcode" ref={containerRef} />;
      case 'svg':
      default:
        return <svg className={classNames(contentClasses, styles['barcode-svg'])} id="barcode" ref={containerRef} />;
    }
  };

  return (
    <div className={classNames(styles.container, className)} id="barcode-container">
      <div className={styles.artwork}>
        <div className={styles['zoom-wrap']} style={{ transform: `scale(${zoom / 100})` }}>
          {value ? (
            <>
              {renderBarcodeElement()}
              <span className={errorClasses}>{error}</span>
            </>
          ) : (
            <div className={styles.placeholder}>{tGlobal.preview}</div>
          )}
        </div>
      </div>
      <ZoomToolbar
        onFit={() => setZoom(100)}
        onSetZoom={(z) => setZoom(clampZoom(z))}
        onZoomIn={() => setZoom((z) => clampZoom(z + ZOOM_STEP))}
        onZoomOut={() => setZoom((z) => clampZoom(z - ZOOM_STEP))}
        zoom={zoom}
      />
    </div>
  );
};

export default BarcodePreview;
