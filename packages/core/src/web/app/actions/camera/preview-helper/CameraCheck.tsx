import React, { useEffect, useId, useRef, useState } from 'react';

import {
  CameraOutlined,
  CheckCircleFilled,
  InfoCircleOutlined,
  LoadingOutlined,
  RightOutlined,
} from '@ant-design/icons';
import { Button, Radio, theme } from 'antd';

import type { CameraReport } from '@core/helpers/api/CameraFrameError';
import { canOfferPanelTest, hasCameraPanel } from '@core/helpers/device/camera/canOfferPanelTest';
import i18n from '@core/helpers/i18n';
import type { IDeviceInfo } from '@core/interfaces/IDevice';

import styles from './CameraCheck.module.scss';

interface CameraCheckProps {
  details?: string;
  device: IDeviceInfo;
  onChange: (update: Partial<CameraReport>) => void;
  report: CameraReport;
}

const CameraCheck = ({ details, device, onChange, report }: CameraCheckProps): React.JSX.Element => {
  const { lang } = i18n;
  const { camera_check: t, guide } = lang.support;
  const { token } = theme.useToken();
  const [panel, setPanel] = useState(report.panel);
  const [result, setResult] = useState(report.test);
  const [pending, setPending] = useState(false);
  const [expanded, setExpanded] = useState(panel !== 'unchecked' || result === 'inconclusive');
  const request = useRef<AbortController | null>(null);
  const panelId = useId();
  const privacyId = useId();
  const supported = hasCameraPanel(device);
  const canTest = supported && canOfferPanelTest(device);
  const showPanel = !canTest || expanded;
  const hint = { blank: t.machine, unchecked: t.manual, visible: t.connection }[panel];

  useEffect(() => () => request.current?.abort(), []);

  const check = async () => {
    if (request.current) {
      request.current.abort();

      return;
    }

    const controller = new AbortController();

    request.current = controller;
    setPending(true);
    setResult(undefined);
    onChange({ test: 'cancelled' });

    let test: CameraReport['test'];

    try {
      const { checkPanelFrame } = await import('@core/helpers/device/camera/checkPanelFrame');

      test = await checkPanelFrame(device, controller.signal);
    } catch {
      test = 'inconclusive';
    }

    if (!controller.signal.aborted) {
      setResult(test);
      onChange({ test });

      // Only the user can say what is on the physical screen.
      if (test === 'inconclusive') setExpanded(true);
    }

    request.current = null;
    setPending(false);
  };

  const testStatus = () => {
    if (pending) return lang.message.connectingCamera;

    if (result === 'received') {
      return (
        <>
          <CheckCircleFilled aria-hidden style={{ color: token.colorSuccess }} /> {guide.received}
        </>
      );
    }

    if (result === 'inconclusive') {
      return (
        <>
          <InfoCircleOutlined aria-hidden /> {guide.inconclusive}
        </>
      );
    }

    return guide.test;
  };

  return (
    <div className={styles.check} style={{ borderColor: token.colorBorderSecondary }}>
      {report.total !== undefined && (
        <div className={styles.progress} style={{ color: token.colorTextSecondary }}>
          {t.captured}{' '}
          <strong style={{ color: token.colorText }}>
            {report.captured} / {report.total}
          </strong>
        </div>
      )}
      {supported && (
        <section
          className={styles.steps}
          style={{ background: token.colorFillQuaternary, borderRadius: token.borderRadiusLG }}
        >
          {canTest && (
            <>
              <div className={result ? styles.retest : styles.test}>
                <strong aria-live="polite" role="status">
                  {testStatus()}
                </strong>
                <div className={styles.privacy} id={privacyId} style={{ color: token.colorTextSecondary }}>
                  {t.privacy}
                </div>
                <Button
                  aria-describedby={privacyId}
                  className={styles.action}
                  icon={pending ? <LoadingOutlined aria-hidden /> : <CameraOutlined aria-hidden />}
                  onClick={check}
                  type={pending || result || showPanel ? 'default' : 'primary'}
                >
                  {pending ? lang.alert.cancel : result ? lang.alert.retry : t.check}
                </Button>
              </div>
              {result === 'received' && !showPanel && (
                <div className={styles.hint} role="status">
                  {t.connection}
                </div>
              )}
              <button
                aria-controls={panelId}
                aria-expanded={showPanel}
                className={styles.disclosure}
                onClick={() => setExpanded(!expanded)}
                style={{ borderColor: token.colorBorderSecondary, color: token.colorText }}
                type="button"
              >
                <RightOutlined aria-hidden className={styles.arrow} rotate={showPanel ? 90 : 0} />
                {showPanel ? t.question : guide.panel}
              </button>
            </>
          )}
          <div hidden={!showPanel} id={panelId}>
            {!canTest && <strong>{t.question}</strong>}
            <Radio.Group
              aria-label={t.question}
              className={styles.answers}
              onChange={({ target }) => {
                setPanel(target.value);
                onChange({ panel: target.value });
              }}
              options={(['visible', 'blank', 'unchecked'] as const).map((value) => ({ label: t[value], value }))}
              value={panel}
            />
            <div aria-live="polite" className={styles.hint}>
              {hint}
            </div>
          </div>
        </section>
      )}
      <details className={styles.details}>
        <summary style={{ color: token.colorTextSecondary }}>
          <RightOutlined aria-hidden className={styles.arrow} />
          {lang.message.camera.technical_details}
        </summary>
        <div className={styles.counters}>
          <span>
            {t.reconnects} <strong>{report.reconnects}</strong>
          </span>
          {!!report.frameRetries && (
            <span>
              {lang.alert.retry} <strong>× {report.frameRetries}</strong>
            </span>
          )}
        </div>
        {details && <pre>{details}</pre>}
      </details>
    </div>
  );
};

export default CameraCheck;
