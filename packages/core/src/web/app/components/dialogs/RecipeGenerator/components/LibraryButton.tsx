import React, { lazy, Suspense, useEffect, useRef, useState } from 'react';

import { AppstoreAddOutlined, CloseOutlined } from '@ant-design/icons';
import { Spin } from 'antd';

import { getBuiltinKeyName } from '@core/app/components/dialogs/ElementPanel/Element/elementName';
import { ElementPanelProvider } from '@core/app/contexts/ElementPanelContext';
import useI18n from '@core/helpers/useI18n';

import { loadIcon } from '../builders/artwork';

import styles from './Fields.module.scss';

const ElementPanelContent = lazy(() => import('@core/app/components/dialogs/ElementPanel/ElementPanelContent'));

interface LibraryButtonProps {
  id: string;
  label: string;
  onChange: (id?: string) => void;
  reflect?: boolean;
  value?: string;
}

export default function LibraryButton({ id, label, onChange, reflect, value }: LibraryButtonProps) {
  const [open, setOpen] = useState(false);
  const [path, setPath] = useState('');
  const lang = useI18n();
  const opener = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    let current = true;

    setPath('');

    if (value) {
      // Build errors and retry are presented by the recipe shell.
      void loadIcon(value).then(
        (d) => {
          if (current) setPath(d);
        },
        () => undefined,
      );
    }

    return () => {
      current = false;
    };
  }, [value]);

  const close = () => {
    setOpen(false);
    opener.current?.focus();
  };

  return (
    <>
      <div className={styles.library} data-selected={Boolean(value)}>
        <button
          aria-expanded={open}
          aria-haspopup="dialog"
          id={id}
          onClick={() => setOpen(true)}
          ref={opener}
          title={value ? getBuiltinKeyName(value, lang) : label}
          type="button"
        >
          {path ? (
            <svg aria-hidden fill="currentColor" viewBox="0 0 100 100">
              <path d={path} transform={reflect ? 'translate(100 0) scale(-1 1)' : undefined} />
            </svg>
          ) : (
            <AppstoreAddOutlined aria-hidden />
          )}
          <span>{label}</span>
        </button>
        {value && (
          <button
            aria-label={lang.noun_project_panel.clear + ' ' + label}
            onClick={() => {
              onChange();
              opener.current?.focus();
            }}
            type="button"
          >
            <CloseOutlined aria-hidden />
          </button>
        )}
      </div>
      {open && (
        <ElementPanelProvider closeOnSelect onClose={close} onElementSelect={onChange} open>
          <Suspense fallback={<Spin />}>
            <ElementPanelContent drawerPlacement="right" />
          </Suspense>
        </ElementPanelProvider>
      )}
    </>
  );
}
