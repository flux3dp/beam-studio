import React from 'react';

import { ExportOutlined } from '@ant-design/icons';
import { Button } from 'antd';

import { guideUI } from '@core/helpers/troubleshooting/guideText';
import useI18n from '@core/helpers/useI18n';
import browser from '@core/implementations/browser';

import { Copy } from './Copy';
import styles from './SupportSteps.module.scss';

const labels = {
  'en-us': {
    copy: 'Copy the error code and your checks',
    open: 'Open the FLUX support form',
    paste: 'Paste the report into “Description”',
    preview: 'Preview report',
    privacy: 'Nothing is sent automatically.',
    submit: 'Attach any photos or videos requested above. Review the form and submit it.',
  },
  'zh-tw': {
    copy: '複製錯誤代碼和檢查結果',
    open: '開啟 FLUX 客服表單',
    paste: '將排錯紀錄貼到「描述」欄位',
    preview: '預覽排錯紀錄',
    privacy: '系統不會自動傳送資料。',
    submit: '若上方有指定照片或影片，請一併附上。確認表單內容後再送出。',
  },
};

interface SupportStepsProps {
  chinese: boolean;
  report: string;
}

export default function SupportSteps({ chinese, report }: SupportStepsProps) {
  const ui = guideUI(useI18n());
  const locale = chinese ? 'zh-tw' : 'en-us';
  const text = labels[locale];

  return (
    <ol className={styles.steps}>
      <li>
        <div>
          <strong>{text.copy}</strong>
          <details>
            <summary>{text.preview}</summary>
            <div className={styles.report}>{report}</div>
          </details>
        </div>
        <Copy text={report} />
      </li>
      <li>
        <div>
          <strong>{text.open}</strong>
          {text.privacy}
        </div>
        <Button
          icon={<ExportOutlined aria-hidden />}
          onClick={() => browser.open(`https://support.flux3dp.com/hc/${locale}/requests/new`)}
          type="primary"
        >
          {ui.contact}
        </Button>
      </li>
      <li>
        <div>
          <strong>{text.paste}</strong>
          {text.submit}
        </div>
      </li>
    </ol>
  );
}
