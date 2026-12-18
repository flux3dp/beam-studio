import React, { useState } from 'react';

import { ExportOutlined, QrcodeOutlined } from '@ant-design/icons';
import { Button, Popover, QRCode } from 'antd';

import type { SupportEvent } from '@core/helpers/error/supportEvent';
import { getHelpCenterURL } from '@core/helpers/help-center';
import i18n from '@core/helpers/i18n';
import { hasGuide } from '@core/helpers/troubleshooting/guides';
import { guideUI } from '@core/helpers/troubleshooting/guideText';
import type { GuideProgress } from '@core/helpers/troubleshooting/progress';
import useI18n from '@core/helpers/useI18n';
import browser from '@core/implementations/browser';

import Guide from './Guide';
import styles from './styles.module.scss';

interface HelpProps {
  blocked?: boolean;
  code: number;
  event: SupportEvent;
  live?: boolean;
  onCheck?: (checked: boolean) => void;
  onProgress?: (progress?: GuideProgress) => void;
}

export function Help({ blocked, code, event, live, onCheck, onProgress }: HelpProps) {
  const lang = useI18n();
  const [open, setOpen] = useState(false);
  const { model } = event;

  if (blocked) return null;

  const key = model ?? 'common';
  const skipArticle = event.usb && [805, 891, 892].includes(code);
  const article = skipArticle ? undefined : getHelpCenterURL(code, { key });
  const locale = i18n.getActiveLang() === 'zh-tw' ? 'zh-tw' : 'en-us';
  const guided = hasGuide(model, code);
  const fallbackLocale = locale === 'zh-tw' ? 'en-us' : 'zh-tw';
  const fallback = !article && !skipArticle ? getHelpCenterURL(code, { key, lang: fallbackLocale }) : undefined;
  const url = article ?? fallback ?? `https://support.flux3dp.com/hc/${locale}/search?query=%23${code}`;
  const t = lang.recent_errors;
  const multiple = event.issues.length > 1;
  const action = code === 912 ? t.fire_guide : code === 920 ? t.cover_guide : t.actions?.[code];
  const articleLabel = guided ? lang.topbar.menu.help_center : lang.alert.learn_more;
  const fallbackLabel =
    fallbackLocale === 'en-us' ? guideUI(lang).article_en : (t.advice?.article_tw ?? '說明中心（繁體中文）');
  const linkLabel = fallback
    ? `${fallbackLabel} · #${code}`
    : !article || multiple
      ? `${lang.topbar.menu.help_center} · #${code}`
      : articleLabel;
  const qrLabel = `QR · #${code}`;
  const qr = (
    <div aria-label={qrLabel} role="img">
      <QRCode bgColor="white" color="black" size={144} type="svg" value={url} />
    </div>
  );

  return (
    <div className={styles.resources}>
      <div className={styles.links}>
        {guided && (
          <Button
            className={styles.launch}
            onClick={() => {
              if (code === 912) onCheck?.(false);

              setOpen(true);
            }}
            type={live && event.issues[0].code === code ? 'primary' : 'default'}
          >
            {live && action && !multiple ? action : t.guide + ' #' + code}
          </Button>
        )}
        <Button aria-label={linkLabel} icon={<ExportOutlined />} onClick={() => browser.open(url)} type="link">
          {linkLabel}
        </Button>
        {!guided && (
          <Popover content={qr} trigger="click">
            <Button aria-label={qrLabel} icon={<QrcodeOutlined />} title={qrLabel} type="text" />
          </Popover>
        )}
      </div>
      {open && (
        <Guide
          code={code}
          event={event}
          onCheck={onCheck}
          onClose={() => setOpen(false)}
          onProgress={onProgress}
          url={url}
        />
      )}
    </div>
  );
}
