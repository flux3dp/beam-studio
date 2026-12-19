import type { WorkAreaModel } from '@core/app/constants/workarea-constants';
import type { Issue } from '@core/helpers/error/supportMessages';

import styles from './ErrorArt.module.scss';
import { machine } from './machine';
import type { Scenes } from './parts';
import { service } from './service';
import { workspace } from './workspace';

const scenes: Scenes = {
  ...machine,
  ...service,
  ...workspace,
};

// Choose by the recorded issue, never by parsing the translated heading or the current device.
export function renderErrorArt(issue: Issue, model?: WorkAreaModel) {
  const draw = scenes[issue.code];

  if (!draw) return null;

  return (
    <svg
      aria-hidden="true"
      className={styles.art}
      data-error-art={issue.code}
      focusable="false"
      height="112"
      viewBox="0 0 112 112"
      width="112"
    >
      {draw(issue, model)}
    </svg>
  );
}
