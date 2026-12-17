import React, { useMemo, useState } from 'react';

import { Alert, Modal, Radio } from 'antd';
import { sprintf } from 'sprintf-js';

import useNewShortcutsScope from '@core/helpers/hooks/useNewShortcutsScope';
import useI18n from '@core/helpers/useI18n';

import { buildPreview, type Strength } from './geometry';
import Inspector from './Inspector';
import { applyPreview, type Session } from './session';
import styles from './SimplifyPreview.module.scss';

interface SimplifyPreviewProps {
  onClose: () => void;
  session: null | Session;
}

const SimplifyPreview = ({ onClose, session }: SimplifyPreviewProps) => {
  useNewShortcutsScope();

  const { global, simplify_preview: t } = useI18n();
  const [strength, setStrength] = useState<Strength>('standard');
  const [stale, setStale] = useState(false);
  const preview = useMemo(
    () => (session ? buildPreview(session.source, session.matrix, strength) : 'unavailable'),
    [session, strength],
  );
  const ready = session && typeof preview !== 'string' && preview.after < preview.before && !stale;
  const apply = () => {
    if (!ready) return;

    if (applyPreview(session, preview)) onClose();
    else setStale(true);
  };

  return (
    <Modal
      cancelText={global.cancel}
      centered
      maskClosable={false}
      okButtonProps={{ disabled: !ready }}
      okText={global.apply}
      onCancel={onClose}
      onOk={apply}
      open
      title={t.title}
      width={720}
    >
      <div className={styles.content}>
        {session && typeof preview !== 'string' ? (
          <>
            <Inspector preview={preview} session={session} />
            <div className={styles.row}>
              <span className={styles.strength}>
                {t.strength}
                <Radio.Group
                  aria-label={t.strength}
                  onChange={(event) => setStrength(event.target.value)}
                  value={strength}
                >
                  <Radio.Button value="gentle">{t.gentle}</Radio.Button>
                  <Radio.Button value="standard">{t.standard}</Radio.Button>
                  <Radio.Button value="strong">{t.strong}</Radio.Button>
                </Radio.Group>
              </span>
              <strong className={styles.count} role="status">
                {sprintf(t.nodes, preview.before, preview.after)}
              </strong>
            </div>
            {stale && <Alert message={t.stale} showIcon type="warning" />}
            {!stale && !ready && <Alert message={t.unchanged} showIcon type="info" />}
            {ready && session.corners && <Alert message={t.corners} showIcon type="warning" />}
          </>
        ) : (
          <Alert message={preview === 'too_large' ? t.too_large : t.unavailable} showIcon type="info" />
        )}
      </div>
    </Modal>
  );
};

export default SimplifyPreview;
