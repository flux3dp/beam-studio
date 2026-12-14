import React, { useState } from 'react';

import { Input, Tooltip } from 'antd';
import { sprintf } from 'sprintf-js';

import {
  canRename,
  countCodePoints,
  NAME_ATTRIBUTE,
  NAME_LIMIT,
  renameObject,
} from '@core/app/components/ObjectList/commands';
import { getSessionKey, readEntry, toArtwork } from '@core/app/components/ObjectList/projection';
import { useSelectedElementStore } from '@core/app/stores/selectedElementStore';
import { useHistoryStore } from '@core/app/svgedit/history/historyStore';
import useI18n from '@core/helpers/useI18n';

import styles from './ObjectLayerRow.module.scss';

function NameField({ element }: { element: SVGElement }) {
  const { object_list: t, topbar } = useI18n();
  const [draft, setDraft] = useState<null | string>(null);

  useHistoryStore((state) => state.version);

  const saved = element.getAttribute(NAME_ATTRIBUTE) ?? '';
  const value = draft ?? saved;
  const invalid = countCodePoints(value.trim()) > NAME_LIMIT;

  return (
    <div className={styles.row}>
      <label className={styles.label} htmlFor="object-name">
        {t.name_field}
      </label>
      <Tooltip open={invalid} title={sprintf(t.name_too_long, { limit: NAME_LIMIT })}>
        <Input
          aria-invalid={invalid}
          className={styles.field}
          id="object-name"
          onBlur={() => {
            if (draft !== null && !invalid) renameObject(element, draft);

            setDraft(null);
          }}
          onChange={(event) => setDraft(event.target.value)}
          onKeyDown={(event) => {
            event.stopPropagation();

            if (event.nativeEvent.isComposing) return;

            if (event.key === 'Escape') {
              event.preventDefault();
              setDraft(null);
            } else if (event.key === 'Enter' && !invalid) {
              event.preventDefault();
              event.currentTarget.blur();
            }
          }}
          placeholder={saved ? '' : readEntry(element, '', topbar.tag_names).label}
          size="small"
          spellCheck={false}
          status={invalid ? 'error' : undefined}
          value={value}
        />
      </Tooltip>
    </div>
  );
}

export default function ObjectNameRow() {
  const selected = useSelectedElementStore((state) => state.selectedElement);
  const multiple = useSelectedElementStore((state) => state.selectedElements.length > 1);
  const element = selected && !multiple && toArtwork(selected);

  if (!element || !canRename({ element })) return null;

  return <NameField element={element} key={getSessionKey(element)} />;
}
