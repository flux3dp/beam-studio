import React, { useEffect } from 'react';

import { RightOutlined } from '@ant-design/icons';
import classNames from 'classnames';
import { useSearchParams } from 'react-router';

import { promarkModels, supportUsbModels } from '@core/app/actions/beambox/constant';
import type { WorkAreaModel } from '@core/app/constants/workarea-constants';
import { workAreaSet } from '@core/app/constants/workarea-constants';
import { hashMap } from '@core/helpers/hashHelper';
import useI18n from '@core/helpers/useI18n';

import SetupPageLayout from './Components/SetupPageLayout';
import WiredPortHint from './Components/WiredPortHint';
import { useEditorSetupFlow, useSetupNavigate } from './flow/SetupFlowContext';
import styles from './SelectConnectionType.module.scss';
import { useSaveSetupProgress } from './utils/setupProgress';

type ConnectionType = 'ether2ether' | 'usb' | 'wifi' | 'wired';

const TYPE_URL_MAP: Record<ConnectionType, string> = {
  ether2ether: '#/initialize/connect/connect-ethernet',
  usb: '#/initialize/connect/connect-usb',
  wifi: '#/initialize/connect/connect-wi-fi',
  wired: '#/initialize/connect/connect-wired',
};

const SelectConnectionType = (): React.JSX.Element => {
  const lang = useI18n().initialize;
  const [searchParams] = useSearchParams();
  const model = searchParams.get('model') as WorkAreaModel;
  const isKnownModel = workAreaSet.has(model);
  const editorFlow = useEditorSetupFlow();
  const navigate = useSetupNavigate();

  // The guides are picked by model: without a valid one, go back and ask
  useEffect(() => {
    if (isKnownModel) return;

    if (editorFlow) editorFlow.navigate(hashMap.machineSetup);
    else window.location.replace(hashMap.machineSetup);
    // eslint-disable-next-line hooks/exhaustive-deps
  }, [isKnownModel]);

  useSaveSetupProgress(
    model,
    `#/initialize/connect/select-connection-type?${new URLSearchParams({ model: model ?? '' })}`,
  );

  const handleBack = () => navigate(hashMap.machineSetup);

  const handleConnectionTypeClick = (type: ConnectionType) => {
    const urlParams = new URLSearchParams({ model });

    navigate(`${TYPE_URL_MAP[type]}?${urlParams.toString()}`);
  };

  // USB needs no network setup and no IP, so it leads wherever the machine supports it
  const types: ConnectionType[] = promarkModels.has(model)
    ? ['usb']
    : [...(supportUsbModels.has(model) ? (['usb'] as const) : []), 'wifi', 'wired', 'ether2ether'];
  const tags: Partial<Record<ConnectionType, string>> = {
    ether2ether: lang.connection_tags.advanced,
    usb: lang.connection_tags.easiest,
  };

  return (
    <SetupPageLayout onBack={handleBack} showExit step="connect">
      <div className={styles.container}>
        <h1 className={styles.title}>{lang.select_connection_type}</h1>
        <div className={styles.options}>
          {types.map((type) => (
            <button
              className={styles.option}
              id={`connect-${type}`}
              key={type}
              onClick={() => handleConnectionTypeClick(type)}
              type="button"
            >
              <img alt="" className={styles.icon} draggable="false" src={`img/init-panel/icon-${type}.svg`} />
              <span className={styles.text}>
                <span className={styles.name}>
                  {lang.connection_types[type]}
                  {tags[type] && (
                    <span className={classNames(styles.tag, { [styles.highlight]: type === 'usb' })}>{tags[type]}</span>
                  )}
                </span>
                <span className={styles.description}>{lang.connection_descriptions[type]}</span>
                {(type === 'wired' || type === 'ether2ether') && (
                  <WiredPortHint className={styles.description} inline model={model} />
                )}
              </span>
              <RightOutlined aria-hidden className={styles.arrow} />
            </button>
          ))}
        </div>
      </div>
    </SetupPageLayout>
  );
};

export default SelectConnectionType;
