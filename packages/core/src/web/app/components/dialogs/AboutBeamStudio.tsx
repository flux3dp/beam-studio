import * as React from 'react';
import { useEffect, useRef, useState } from 'react';

import { Button, Input, Modal } from 'antd';
import type { TextAreaRef } from 'antd/es/input/TextArea';
import { sprintf } from 'sprintf-js';

import { getBrowserName } from '@core/helpers/getBrowserName';
import { getOS } from '@core/helpers/getOS';
import { getWebBuildDate } from '@core/helpers/getWebBuildDate';
import { getActiveLang } from '@core/helpers/i18n';
import isWeb from '@core/helpers/is-web';
import { revision, wasmVersion } from '@core/helpers/svg-preprocessing/revision';
import { getArchDisplayName, isIOS } from '@core/helpers/system-helper';
import useI18n from '@core/helpers/useI18n';
import type { ILang } from '@core/interfaces/ILang';

import styles from './AboutBeamStudio.module.scss';

interface Props {
  onClose: () => void;
}

const COPIED_STATUS_MS = 3000;
const engine = 'Swiftray WASM ' + wasmVersion;

const getVersionParts = (lang: ILang): [string, string?, string?] => {
  if (!isWeb()) return [`${lang.topmenu.version} `, window.FLUX.version];

  const buildDate = getWebBuildDate();

  if (!buildDate) return [lang.about.web_edition];

  const [before, after] = lang.about.web_build.split('%s');

  return [before, buildDate, after];
};

const getOSName = (): null | string => {
  // Mobile first: getOS reports iPhone/iPad as MacOS
  if (isIOS()) return 'iOS';

  if (typeof navigator !== 'undefined' && /Android/.test(navigator.userAgent)) return 'Android';

  const osName = getOS();

  if (osName === 'MacOS') return 'macOS';

  if (osName === 'Windows' || osName === 'Linux') return osName;

  return null;
};

/**
 * Plain-text system info for support: version/build, operating system, browser (web) and app language.
 * Deliberately nothing about the account, documents, machines or network.
 */
const getSystemInfo = (lang: ILang): string => {
  const { about: t } = lang;
  const osName = getOSName();
  const arch = isWeb() ? null : getArchDisplayName();
  const osText = osName ? `${osName}${arch ? ` (${arch})` : ''}` : t.unavailable;
  const lines = [
    'Beam Studio',
    getVersionParts(lang).join(''),
    engine + ' (' + revision + ')',
    sprintf(t.os_line, osText),
  ];

  if (isWeb()) lines.push(sprintf(t.browser_line, getBrowserName() ?? t.unavailable));

  lines.push(sprintf(t.language_line, getActiveLang()));

  return lines.join('\n');
};

function AboutBeamStudio({ onClose }: Props): React.JSX.Element {
  const lang = useI18n();
  const { about: tAbout, global: tGlobal, topbar, topmenu: t } = lang;
  const [isCopying, setIsCopying] = useState(false);
  const [copied, setCopied] = useState(false);
  const [fallbackText, setFallbackText] = useState<null | string>(null);
  const textAreaRef = useRef<TextAreaRef>(null);
  const [versionLabel, version, versionSuffix] = getVersionParts(lang);

  useEffect(() => {
    if (!copied) return undefined;

    const timer = setTimeout(() => setCopied(false), COPIED_STATUS_MS);

    return () => clearTimeout(timer);
  }, [copied]);

  useEffect(() => {
    if (fallbackText === null) return;

    textAreaRef.current?.focus({ cursor: 'all' });
  }, [fallbackText]);

  const handleCopy = async () => {
    const info = getSystemInfo(lang);

    setIsCopying(true);
    setCopied(false);

    try {
      if (!navigator.clipboard?.writeText) throw new Error('Clipboard API unavailable');

      await navigator.clipboard.writeText(info);
      setFallbackText(null);
      setCopied(true);
    } catch {
      setFallbackText(info);
    } finally {
      setIsCopying(false);
    }
  };

  return (
    <Modal
      centered
      className={styles.about}
      footer={
        <div className={styles.footer}>
          <Button disabled={isCopying} onClick={handleCopy}>
            {tAbout.copy_system_info}
          </Button>
          <Button onClick={onClose} type="primary">
            {tGlobal.ok}
          </Button>
        </div>
      }
      onCancel={onClose}
      open
      title={topbar.menu.about_beam_studio}
    >
      <div className={styles.identity}>
        <img alt="" className={styles.logo} src="img/icon.png" />
        <div className={styles.meta}>
          <div className={styles.name}>Beam Studio</div>
          <div>
            {versionLabel}
            {version && <span className={styles.unit}>{version}</span>}
            {versionSuffix}
          </div>
          <div title={revision}>{engine}</div>
          <div>
            {`Copyright ⓒ ${new Date().getFullYear()} `}
            <span className={styles.unit}>FLUX Inc.</span>
          </div>
        </div>
      </div>
      <div className={styles.credit} dangerouslySetInnerHTML={{ __html: t.credit }} />
      {fallbackText !== null && (
        <div className={styles.fallback}>
          <div>{tAbout.copy_failed}</div>
          <Input.TextArea aria-label={tAbout.system_info} autoSize readOnly ref={textAreaRef} value={fallbackText} />
        </div>
      )}
      <div className={styles.status} role="status">
        {copied ? tAbout.system_info_copied : ''}
      </div>
    </Modal>
  );
}

export default AboutBeamStudio;
