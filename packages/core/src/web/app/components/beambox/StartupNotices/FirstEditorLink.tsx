import React, { use, useEffect, useMemo, useState } from 'react';

import { Button } from 'antd';
import { sprintf } from 'sprintf-js';

import { showMachineChecklistForDevice } from '@core/app/components/dialogs/MachineChecklist/showMachineChecklist';
import { CanvasContext } from '@core/app/contexts/CanvasContext';
import { useFreshDocumentStore } from '@core/app/svgedit/freshDocumentStore';
import { useDeviceList } from '@core/helpers/hooks/useDeviceList';
import { checklistKeyOf } from '@core/helpers/machineChecklist/identity';
import { consumeFirstLink, useMachineProgressStore } from '@core/helpers/machineChecklist/progress';
import useI18n from '@core/helpers/useI18n';
import type { IDeviceInfo } from '@core/interfaces/IDevice';

import styles from './index.module.scss';

/**
 * The one quiet "Getting started with <machine>" link of the first connected, untouched editor after
 * first-run setup. It sits in the page under the header, takes no focus and covers nothing. It is
 * used up as it appears, so discovery coming and going never brings it back, and an editor that
 * opened a file leaves it for a later untouched one. The checklist stays under the machine menu and
 * Help either way.
 */
const FirstEditorLink = (): null | React.JSX.Element => {
  const t = useI18n().machine_checklist;
  const { selectedDevice } = use(CanvasContext) as { selectedDevice?: IDeviceInfo | null };
  const isPending = useMachineProgressStore((state) => state.data.firstLink === 'pending');
  const isFresh = useFreshDocumentStore((state) => state.isFresh);
  const devices = useDeviceList('first-editor-link');
  const selectedUuid = selectedDevice?.uuid;
  const liveDevice = useMemo(
    () => (selectedUuid ? devices.find(({ uuid }) => uuid === selectedUuid) : undefined),
    [devices, selectedUuid],
  );
  // the machine the link was shown for; kept for this editor even if discovery drops it
  const [shownFor, setShownFor] = useState<IDeviceInfo | null>(null);
  const [isDismissed, setIsDismissed] = useState(false);

  useEffect(() => {
    if (shownFor || !isPending || !isFresh || !liveDevice || !checklistKeyOf(liveDevice)) return;

    setShownFor(liveDevice);
    consumeFirstLink();
  }, [shownFor, isPending, isFresh, liveDevice]);

  if (!shownFor || isDismissed) return null;

  return (
    <div aria-label={t.title} className={styles.notice} data-testid="first-editor-link" role="region">
      <span className={styles.message}>{sprintf(t.getting_started, { machine: shownFor.name })}</span>
      <span className={styles.actions}>
        <Button onClick={() => showMachineChecklistForDevice(shownFor)} size="small" type="link">
          {t.title}
        </Button>
        <Button onClick={() => setIsDismissed(true)} size="small" type="text">
          {t.dismiss}
        </Button>
      </span>
    </div>
  );
};

export default FirstEditorLink;
