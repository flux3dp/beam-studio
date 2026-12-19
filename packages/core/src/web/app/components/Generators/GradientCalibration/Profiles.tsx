import React, { useRef, useState } from 'react';

import { DeleteOutlined, DownloadOutlined, EditOutlined, FolderOpenOutlined, UploadOutlined } from '@ant-design/icons';
import { Button, Input, Popconfirm, Tag } from 'antd';

import {
  deleteProfile,
  exportProfile,
  importProfile,
  loadProfiles,
  renameProfile,
} from '@core/helpers/gradient-calibration/library';
import type { Profile } from '@core/helpers/gradient-calibration/model';
import { validName } from '@core/helpers/gradient-calibration/model';

import GeneratorField from '../GeneratorField';

import { libraryError, messages } from './copy';
import Curves, { Settings } from './Curves';
import styles from './Gradient.module.scss';

function read() {
  try {
    return { error: '', items: loadProfiles() };
  } catch (e) {
    return { error: libraryError(e), items: [] };
  }
}

export function useProfiles() {
  const t = messages();
  const [list, setList] = useState(read);
  const [id, setId] = useState('');
  const [active, setActive] = useState(0);
  const [name, setName] = useState<string>();
  const [busy, setBusy] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const profile = list.items.find((p) => p.id === id) ?? list.items[0];
  const select = (next: string) => {
    setName(undefined);
    setActive(0);
    setId(next);
  };
  const refresh = (next?: Profile) => {
    setList(read());
    select(next?.id ?? '');
  };
  const change = async (action: () => Profile | Promise<Profile> | void) => {
    setBusy(true);
    try {
      const next = await action();

      refresh(next || undefined);
    } catch (e) {
      setList((prev) => ({ ...prev, error: libraryError(e) }));
    } finally {
      setBusy(false);
    }
  };
  const preview = (
    <section className={styles.preview}>
      {profile ? (
        <div className={styles.detail}>
          <div className={styles.line}>
            <strong>{profile.name}</strong>
            <span className={styles.hint}>{new Date(profile.createdAt).toLocaleString()}</span>
          </div>
          <div className={styles.hint}>
            {profile.source === 'demo' ? <Tag color="warning">{t.simulated}</Tag> : t[profile.source]}
          </div>
          <Settings active={active} chart={profile.chart} onSelect={setActive} />
          <Curves active={active} row={profile.rows[active]} />
        </div>
      ) : (
        <div className={styles.center}>
          <FolderOpenOutlined className={styles.icon} />
          <strong>{t.empty}</strong>
          {t.emptyHelp}
        </div>
      )}
    </section>
  );
  const settings = (
    <>
      <input
        accept=".json,application/json"
        hidden
        id="gradient-import"
        onChange={(e) => {
          const file = e.target.files?.[0];

          e.target.value = '';

          if (file) void change(() => importProfile(file));
        }}
        ref={input}
        type="file"
      />
      <Button icon={<UploadOutlined />} loading={busy} onClick={() => input.current?.click()}>
        {t.import}
      </Button>
      {profile && <div className={styles.hint}>{t.apply}</div>}
      {list.error && (
        <div className={styles.error} role="alert">
          {list.error}
        </div>
      )}
      {name !== undefined && profile && (
        <>
          <GeneratorField id="gradient-new-name" label={t.name}>
            {(props) => (
              <Input {...props} autoFocus maxLength={64} onChange={(e) => setName(e.target.value)} value={name} />
            )}
          </GeneratorField>
          <div className={styles.buttons}>
            <Button onClick={() => setName(undefined)}>{t.cancel}</Button>
            <Button
              disabled={!validName(name) || busy}
              id="gradient-save-name"
              onClick={() => void change(() => renameProfile(profile.id, name.trim()))}
              type="primary"
            >
              {t.saveName}
            </Button>
          </div>
        </>
      )}
      <div className={styles.list}>
        {list.items.map((item) => (
          <button
            aria-pressed={profile?.id === item.id}
            disabled={busy}
            key={item.id}
            onClick={() => select(item.id)}
            type="button"
          >
            <strong>{item.name}</strong>
            <span>
              {t[item.source]} · {new Date(item.createdAt).toLocaleDateString()}
            </span>
          </button>
        ))}
      </div>
    </>
  );
  const actions = profile && (
    <>
      <Button disabled={busy} icon={<EditOutlined />} id="gradient-rename" onClick={() => setName(profile.name)}>
        {t.rename}
      </Button>
      <Button
        disabled={busy}
        icon={<DownloadOutlined />}
        id="gradient-export"
        onClick={async () => {
          try {
            await exportProfile(profile);
          } catch (e) {
            setList({ ...list, error: libraryError(e) });
          }
        }}
      >
        {t.export}
      </Button>
      <Popconfirm
        cancelText={t.cancel}
        description={<span className={styles.profileName}>{profile.name}</span>}
        okButtonProps={{ danger: true }}
        okText={t.delete}
        onConfirm={() => change(() => deleteProfile(profile.id))}
        placement="topRight"
        title={t.question}
      >
        <Button danger disabled={busy} icon={<DeleteOutlined />} id="gradient-delete">
          {t.delete}
        </Button>
      </Popconfirm>
    </>
  );

  return { actions, preview, refresh, settings };
}
