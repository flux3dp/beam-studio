import React, { useEffect, useRef, useState } from 'react';

import { CameraOutlined, CheckCircleOutlined, InfoCircleOutlined, LoadingOutlined } from '@ant-design/icons';
import { Button, Flex, Radio, theme, Typography } from 'antd';

import type { CameraReport } from '@core/helpers/api/CameraFrameError';
import { canOfferPanelTest, hasCameraPanel } from '@core/helpers/device/camera/canOfferPanelTest';
import i18n from '@core/helpers/i18n';
import type { IDeviceInfo } from '@core/interfaces/IDevice';

interface CameraCheckProps {
  details?: string;
  device: IDeviceInfo;
  onChange: (update: Partial<CameraReport>) => void;
  report: CameraReport;
}

const CameraCheck = ({ details, device, onChange, report }: CameraCheckProps): React.JSX.Element => {
  const { lang } = i18n;
  const t = lang.support.camera_check;
  const { token } = theme.useToken();
  const [panel, setPanel] = useState(report.panel);
  const [result, setResult] = useState(report.test);
  const [pending, setPending] = useState(false);
  const request = useRef<AbortController | null>(null);
  const supported = hasCameraPanel(device);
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
    }

    request.current = null;
    setPending(false);
  };

  return (
    <Flex
      gap={16}
      style={{ borderBlockEnd: '1px solid ' + token.colorBorderSecondary, overflowWrap: 'anywhere', paddingBlock: 16 }}
      vertical
    >
      <Flex
        gap="middle"
        style={{ background: token.colorFillQuaternary, borderRadius: token.borderRadiusLG, padding: '10px 14px' }}
        wrap
      >
        {report.total !== undefined && (
          <Typography.Text>
            {t.captured}{' '}
            <strong>
              {report.captured} / {report.total}
            </strong>
          </Typography.Text>
        )}
        <Typography.Text>
          {t.reconnects} <strong>{report.reconnects}</strong>
        </Typography.Text>
        {!!report.frameRetries && (
          <Typography.Text>
            {lang.alert.retry} <strong>× {report.frameRetries}</strong>
          </Typography.Text>
        )}
      </Flex>
      {supported && canOfferPanelTest(device) && (
        <Flex align="flex-start" gap={8} vertical>
          <Flex align="center" gap={10} wrap>
            <Button
              icon={pending ? <LoadingOutlined /> : <CameraOutlined />}
              onClick={check}
              style={{ height: 'auto', minHeight: token.controlHeight, whiteSpace: 'normal' }}
              type={pending || result ? 'default' : 'primary'}
            >
              {pending ? lang.alert.cancel : t.check}
            </Button>
            <Typography.Text style={{ flex: '1 1 200px', fontSize: token.fontSizeSM }} type="secondary">
              {t.privacy}
            </Typography.Text>
          </Flex>
          <div aria-live="polite" hidden={!pending && !result} role="status">
            {pending && lang.message.connectingCamera}
            {!pending && result === 'received' && (
              <Typography.Text>
                <CheckCircleOutlined style={{ color: token.colorSuccess }} /> {t.received}
              </Typography.Text>
            )}
            {!pending && result === 'inconclusive' && (
              <>
                <InfoCircleOutlined /> {t.inconclusive}
              </>
            )}
          </div>
        </Flex>
      )}
      {supported && (
        <Flex gap={8} vertical>
          <Typography.Text strong>{t.question}</Typography.Text>
          <Radio.Group
            aria-label={t.question}
            onChange={({ target }) => {
              setPanel(target.value);
              onChange({ panel: target.value });
            }}
            options={(['visible', 'blank', 'unchecked'] as const).map((value) => ({ label: t[value], value }))}
            style={{ display: 'flex', flexWrap: 'wrap', rowGap: 6 }}
            value={panel}
          />
          <div
            aria-live="polite"
            style={{ background: token.colorInfoBg, borderRadius: token.borderRadius, padding: '8px 12px' }}
          >
            <InfoCircleOutlined style={{ color: token.colorInfo, marginInlineEnd: 6 }} />
            {hint}
          </div>
        </Flex>
      )}
      {details && (
        <details>
          <summary style={{ color: token.colorTextSecondary, cursor: 'pointer' }}>
            {lang.message.camera.technical_details}
          </summary>
          <pre style={{ margin: 0, userSelect: 'text', whiteSpace: 'pre-wrap', wordBreak: 'break-word' }}>
            {details}
          </pre>
        </details>
      )}
    </Flex>
  );
};

export default CameraCheck;
