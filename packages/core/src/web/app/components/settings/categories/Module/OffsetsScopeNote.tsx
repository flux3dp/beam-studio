import React from 'react';

import { theme } from 'antd';
import { sprintf } from 'sprintf-js';

import isWeb from '@core/helpers/is-web';
import useI18n from '@core/helpers/useI18n';

import styles from '../../shared/styles/shared.module.scss';

interface OffsetsScopeNoteProps {
  id: string;
  /** Picker label of the model, e.g. beamo or Ador */
  model: string;
}

/** Says where the offsets below are kept and which machines share them */
const OffsetsScopeNote = ({ id, model }: OffsetsScopeNoteProps): React.JSX.Element => {
  const lang = useI18n();
  const { token } = theme.useToken();
  const text = isWeb() ? lang.settings.module_offsets_scope_web : lang.settings.module_offsets_scope_desktop;

  return (
    <div className={styles['scope-note']} id={id} style={{ color: token.colorTextSecondary }}>
      {sprintf(text, { model })}
    </div>
  );
};

export default OffsetsScopeNote;
