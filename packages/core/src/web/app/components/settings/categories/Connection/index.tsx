import React, { useEffect, useRef, useState } from 'react';

import { MinusOutlined, PlusOutlined } from '@ant-design/icons';
import type { InputRef } from 'antd';
import { Button, Input, theme } from 'antd';
import { sprintf } from 'sprintf-js';
import { v4 as uuidv4 } from 'uuid';

import type { WorkAreaModel } from '@core/app/constants/workarea-constants';
import { getWorkarea, workAreaSet } from '@core/app/constants/workarea-constants';
import checkIPFormat from '@core/helpers/check-ip-format';
import { useDeviceList } from '@core/helpers/hooks/useDeviceList';
import useI18n from '@core/helpers/useI18n';
import type { IDeviceInfo } from '@core/interfaces/IDevice';

import type { IpDraftItem } from '../../shared';
import { SettingSwitch, useSettingStore } from '../../shared';

import styles from './Connection.module.scss';
import { getIpWarningKey } from './ipWarnings';

const parseIpList = (str: string): IpDraftItem[] => {
  const addresses = str.split(/[,]\s*/).filter(Boolean);

  return (addresses.length ? addresses : ['']).map((ip) => ({ error: false, id: uuidv4(), value: ip }));
};

const isInvalid = (value: string): boolean => value !== '' && !checkIPFormat(value);

// rerender when anything shown about a machine, or its address, changes
const deviceSignature = (d: IDeviceInfo): string => `${d.serial}|${d.uuid}|${d.model}|${d.name}|${d.ipaddr}`;

interface ConnectionProps {
  setWarnings?: React.Dispatch<React.SetStateAction<Record<string, string>>>;
}

function Connection({ setWarnings }: ConnectionProps): React.JSX.Element {
  const lang = useI18n();
  const { token } = theme.useToken();
  const { getConfig, setConfig } = useSettingStore();
  const ipDraft = useSettingStore((state) => state.ipDraft);
  const setIpDraft = useSettingStore((state) => state.setIpDraft);
  // read once per opening; after that the draft in the settings store is the list
  const [initialList] = useState<IpDraftItem[]>(() => ipDraft ?? parseIpList(getConfig('poke-ip-addr') ?? ''));
  const ipList = ipDraft ?? initialList;
  const [selectedId, setSelectedId] = useState<null | string>(null);
  const [focusId, setFocusId] = useState<null | string>(null);
  const inputRefs = useRef<Record<string, InputRef | null>>({});
  const removeButtonRef = useRef<HTMLButtonElement>(null);
  const devices = useDeviceList('settings-connection', { signature: deviceSignature });

  // the draft outlives this component (it unmounts on category switch); start it once per opening
  useEffect(() => {
    if (useSettingStore.getState().ipDraft === null) setIpDraft(initialList);
    // eslint-disable-next-line hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (focusId) {
      inputRefs.current[focusId]?.focus();
      setFocusId(null);
    }
  }, [focusId]);

  const stage = (list: IpDraftItem[]): void => {
    setIpDraft(list);

    const addresses = list.map(({ value }) => value).filter((value) => value !== '' && checkIPFormat(value));

    setConfig('poke-ip-addr', [...new Set(addresses)].join(','));
  };

  const setRowWarning = (rowId: string, hasError: boolean): void => {
    setWarnings?.((prev) => {
      const key = getIpWarningKey(rowId);

      if (hasError) return { ...prev, [key]: lang.settings.wrong_ip_format };

      if (!(key in prev)) return prev;

      const { [key]: _removed, ...rest } = prev;

      return rest;
    });
  };

  // on blur or Enter: an invalid address stays as typed and is marked
  const validateRow = (rowId: string): void => {
    const list = useSettingStore.getState().ipDraft ?? initialList;
    const row = list.find(({ id }) => id === rowId);

    if (!row) return;

    const error = isInvalid(row.value);

    setRowWarning(rowId, error);
    stage(list.map((item) => (item.id === rowId ? { ...item, error } : item)));
  };

  const handleIpChange = (rowId: string, value: string): void => {
    const list = useSettingStore.getState().ipDraft ?? initialList;
    const row = list.find(({ id }) => id === rowId);

    if (!row) return;

    // no error while typing; once one is shown, it goes away as soon as the text is fixed or cleared
    if (row.error && !isInvalid(value)) {
      setRowWarning(rowId, false);
      stage(list.map((item) => (item.id === rowId ? { ...item, error: false, value } : item)));

      return;
    }

    setIpDraft(list.map((item) => (item.id === rowId ? { ...item, value } : item)));
  };

  const handleAddIp = (): void => {
    const id = uuidv4();

    setIpDraft([...ipList, { error: false, id, value: '' }]);
    setFocusId(id);
  };

  const handleRemoveIp = (): void => {
    if (ipList.length <= 1) return;

    const idToRemove = ipList.some(({ id }) => id === selectedId) ? selectedId! : ipList[ipList.length - 1].id;
    const newList = ipList.filter((item) => item.id !== idToRemove);

    setRowWarning(idToRemove, false);
    stage(newList);
    setSelectedId(null);

    // focus stays on the remove button while it can still be used, else goes to the remaining field
    if (newList.length > 1) removeButtonRef.current?.focus();
    else setFocusId(newList[0].id);
  };

  const getIdentity = (value: string): null | string => {
    if (!value || !checkIPFormat(value)) return null;

    const matches = devices.filter(({ ipaddr }) => ipaddr === value);

    if (matches.length !== 1) return null;

    const { model, name } = matches[0];
    // only a model this app knows: getWorkarea would otherwise name its fallback model
    const modelLabel = workAreaSet.has(model as WorkAreaModel) ? getWorkarea(model as WorkAreaModel).label : undefined;

    if (name && modelLabel) return sprintf(lang.settings.ip_machine_identity, { model: modelLabel, name });

    return name || modelLabel || null;
  };

  const guessingPoke = getConfig('guessing_poke');

  return (
    <>
      <SettingSwitch
        checked={guessingPoke}
        id="set-guessing-poke"
        label={lang.settings.guess_poke}
        onChange={(e) => setConfig('guessing_poke', e)}
      />
      <SettingSwitch
        checked={getConfig('auto_connect')}
        id="set-auto-connect"
        label={lang.settings.auto_connect}
        onChange={(e) => setConfig('auto_connect', e)}
      />
      <div className={styles['ip-section']} id="connect-ip-list">
        <span className={styles['ip-label']}>{lang.settings.ip}</span>
        <div className={styles['ip-content']}>
          <div className={styles['ip-list']}>
            {ipList.map((item, index) => {
              const lineId = `ip-row-${item.id}-line`;
              const identity = item.error ? null : getIdentity(item.value);
              const hasLine = item.error || Boolean(identity);

              return (
                <div className={styles['ip-row']} key={item.id}>
                  <Input
                    aria-describedby={hasLine ? lineId : undefined}
                    aria-invalid={item.error || undefined}
                    aria-label={sprintf(lang.settings.ip_row_label, { number: index + 1 })}
                    autoComplete="false"
                    className={styles['ip-input']}
                    onBlur={() => validateRow(item.id)}
                    onChange={(e) => handleIpChange(item.id, e.target.value)}
                    onFocus={() => setSelectedId(item.id)}
                    onPressEnter={() => validateRow(item.id)}
                    placeholder="192.168.1.1"
                    ref={(el) => {
                      inputRefs.current[item.id] = el;
                    }}
                    status={item.error ? 'error' : undefined}
                    value={item.value}
                  />
                  {item.error && (
                    <div className={styles['ip-line']} id={lineId} role="alert" style={{ color: token.colorError }}>
                      {lang.settings.wrong_ip_format}
                    </div>
                  )}
                  {!item.error && identity && (
                    <div className={styles['ip-line']} id={lineId} style={{ color: token.colorTextSecondary }}>
                      {identity}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
          <div className={styles['ip-buttons']}>
            <Button
              aria-label={lang.settings.add_ip}
              className={styles['ip-button']}
              icon={<PlusOutlined />}
              onClick={handleAddIp}
              // Move focus after the click. A blur warning would shift this button before mouseup.
              onMouseDown={(event) => event.preventDefault()}
              title={lang.settings.add_ip}
              type="text"
            />
            <Button
              aria-label={lang.settings.remove_ip}
              className={styles['ip-button']}
              disabled={ipList.length <= 1}
              icon={<MinusOutlined />}
              onClick={handleRemoveIp}
              onMouseDown={(event) => event.preventDefault()}
              ref={removeButtonRef}
              title={lang.settings.remove_ip}
              type="text"
            />
          </div>
        </div>
      </div>
    </>
  );
}

export default Connection;
