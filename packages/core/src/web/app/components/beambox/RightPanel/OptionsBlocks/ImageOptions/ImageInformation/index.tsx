import { useEffect, useRef, useState } from 'react';

import { DownOutlined, InfoCircleOutlined, WarningFilled } from '@ant-design/icons';
import { Modal, Tooltip } from 'antd';

import useCurveHistogram from '@core/app/components/dialogs/image/useCurveHistogram';
import { useIsMobile } from '@core/app/stores/screenStore';
import useI18n from '@core/helpers/useI18n';

import ObjectPanelItem from '../../../ObjectPanelItem';

import { readExif } from './exif';
import styles from './ImageInformation.module.scss';
import useImageInformation from './useImageInformation';

type Information = ReturnType<typeof useImageInformation>;

const number = (value: number) => Number(value.toFixed(2));
const formatDpi = (value: number, target?: number) =>
  target && value + 1e-7 < target && number(value) === target ? `< ${target} DPI` : `${number(value)} DPI`;

function Details({ info }: { info: Information }) {
  const { ai_upscale_panel: upscale, image_information: t } = useI18n().beambox;
  const { dpi, frame, path, pixels, src, target } = info;
  const histogram = useCurveHistogram(src, 1024);
  const [fields, setFields] = useState<Array<[string, string]>>([]);

  useEffect(() => {
    let current = true;

    void readExif(src).then((result) => {
      if (current) setFields(result);
    });

    return () => {
      current = false;
    };
  }, [src]);

  return (
    <div className={styles.details}>
      <div className={styles.summary}>
        {src && <img alt="" src={src} />}
        <div>
          <strong>{pixels ? `${pixels.width} × ${pixels.height} px` : '—'}</strong>
          <span>{t.pixels}</span>
        </div>
      </div>
      <dl className={styles.list}>
        <dt>{t.canvas_size}</dt>
        <dd>{frame ? `${number(frame.width)} × ${number(frame.height)} mm` : '—'}</dd>
        <dt>{t.resolution}</dt>
        <dd>
          {dpi
            ? number(dpi.x) === number(dpi.y)
              ? formatDpi(dpi.min, target)
              : `${number(dpi.x)} × ${formatDpi(dpi.y)}`
            : '—'}
        </dd>
        <dt>{upscale.layer_dpi}</dt>
        <dd>{target ? formatDpi(target) : '—'}</dd>
        {path && (
          <>
            <dt>{t.source}</dt>
            <dd dir="auto">{path}</dd>
          </>
        )}
      </dl>
      {dpi?.status === 'low' && (
        <div className={styles.warning}>
          <WarningFilled />
          {t.low}
        </div>
      )}
      <figure className={styles.histogram}>
        <figcaption>{t.histogram}</figcaption>
        <svg aria-label={t.histogram} preserveAspectRatio="none" role="img" viewBox="0 0 256 256">
          <path d={histogram} />
        </svg>
        <div aria-hidden className={styles.scale}>
          <span>0</span>
          <span>128</span>
          <span>255</span>
        </div>
      </figure>
      {fields.length > 0 && (
        <details className={styles.exif} open>
          <summary>
            EXIF
            <DownOutlined aria-hidden />
          </summary>
          <dl className={styles.list}>
            {fields.map(([key, value]) => (
              <div className={styles.field} key={key}>
                <dt>{key}</dt>
                <dd>{value}</dd>
              </div>
            ))}
          </dl>
        </details>
      )}
    </div>
  );
}

interface ImageInformationProps {
  elem: Element;
}

export default function ImageInformation({ elem }: ImageInformationProps) {
  const { ai_upscale_panel: upscale, image_information: t } = useI18n().beambox;
  const isMobile = useIsMobile();
  const [open, setOpen] = useState(false);
  const button = useRef<HTMLButtonElement>(null);
  const mobileItem = useRef<HTMLDivElement>(null);
  const showDetails = () => setOpen(true);
  const closeDetails = () => {
    setOpen(false);
    (button.current ?? mobileItem.current)?.focus({ preventScroll: true });
  };
  const info = useImageInformation(elem);
  const { dpi, target } = info;
  const status = dpi?.status ?? 'unknown';
  const label = status === 'low' ? t.low : status === 'ok' ? t.meets : '';
  const value = dpi ? formatDpi(dpi.min, target) : '—';
  const indicator = (
    <span className={styles.value}>
      {status === 'low' && <WarningFilled aria-label={label} className={styles.triangle} />}
      {status === 'ok' && <span aria-label={label} className={styles.ring} role="img" />}
      {value}
    </span>
  );

  return (
    <>
      {isMobile ? (
        <ObjectPanelItem.Item
          ariaLabel={[t.title, value, label].join(' ')}
          content={indicator}
          id="image-resolution"
          label={t.resolution}
          onClick={showDetails}
          ref={mobileItem}
        />
      ) : (
        <div className={styles.row} data-status={status} data-testid="image-resolution">
          <span>{t.resolution}</span>
          <Tooltip title={target && `${upscale.layer_dpi} · ${formatDpi(target)}`}>{indicator}</Tooltip>
          <Tooltip title={t.title}>
            <button
              aria-label={t.title}
              className={styles.info}
              data-testid="image-info-button"
              onClick={showDetails}
              ref={button}
              type="button"
            >
              <InfoCircleOutlined />
            </button>
          </Tooltip>
          {status === 'low' && <span className={styles.note}>{t.low}</span>}
        </div>
      )}
      {open && (
        <Modal centered footer={null} onCancel={closeDetails} open title={t.title} width={480}>
          <Details info={info} key={info.src} />
        </Modal>
      )}
    </>
  );
}
