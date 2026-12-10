import React, { Fragment, useEffect, useRef } from 'react';

import { Button, Modal } from 'antd';

import { addDialogComponent, isIdExist, popDialogById } from '@core/app/actions/dialog-controller';
import useNewShortcutsScope from '@core/helpers/hooks/useNewShortcutsScope';
import isWeb from '@core/helpers/is-web';
import { isMac } from '@core/helpers/system-helper';
import useI18n from '@core/helpers/useI18n';
import browser from '@core/implementations/browser';
import type { ILang } from '@core/interfaces/ILang';

import styles from './KeyboardShortcuts.module.scss';
import { setKeyboardShortcutsOpen } from './openState';
import type { Binding, KeyCombo } from './shortcutList';
import { getShortcutGroups, isSameBinding } from './shortcutList';

const DIALOG_ID = 'keyboard-shortcuts';
const TITLE_ID = 'keyboard-shortcuts-title';

interface KeyLabel {
  /** What a screen reader says instead of a symbol */
  spoken?: string;
  text: string;
}

const getKeyLabel = (key: string, lang: ILang, mac: boolean): KeyLabel => {
  const t = lang.keyboard_shortcuts;

  if (mac) {
    if (key === 'Mod') return { spoken: t.key_command, text: '⌘' };

    if (key === 'Alt') return { spoken: t.key_option, text: '⌥' };

    if (key === 'Shift') return { spoken: t.key_shift, text: '⇧' };

    if (key === 'Backspace') return { spoken: t.key_delete, text: '⌫' };

    if (key === 'Delete') return { spoken: t.key_forward_delete, text: '⌦' };
  } else if (key === 'Mod') {
    return { text: 'Ctrl' };
  }

  if (key === 'Escape') return { text: 'Esc' };

  if (key === 'ArrowKeys') return { text: t.arrow_keys };

  if (key === 'SpaceDrag') return { text: t.space_drag };

  return { text: key };
};

const Combo = ({ combo }: { combo: KeyCombo }): React.JSX.Element => {
  const lang = useI18n();
  const mac = isMac();

  return (
    <kbd className={styles.combo}>
      {combo.map((key, index) => {
        const { spoken, text } = getKeyLabel(key, lang, mac);
        // macOS writes modifier symbols together (⇧⌘S); words and other systems use "+"
        const separator = index === 0 ? '' : mac && text.length === 1 ? '' : mac ? ' ' : '+';

        return (
          <Fragment key={`${key}-${index}`}>
            {separator}
            {spoken ? (
              <>
                <span aria-hidden>{text}</span>
                <span className={styles['visually-hidden']}>{`${spoken} `}</span>
              </>
            ) : (
              text
            )}
          </Fragment>
        );
      })}
    </kbd>
  );
};

const BindingView = ({ binding }: { binding: Binding }): React.JSX.Element => {
  const { keyboard_shortcuts: t } = useI18n();

  return (
    <>
      {binding.map((combo, index) => (
        <Fragment key={combo.join(' ')}>
          {index > 0 && <span className={styles.or}>{` ${t.or} `}</span>}
          <Combo combo={combo} />
        </Fragment>
      ))}
    </>
  );
};

interface KeyboardShortcutsProps {
  onClose: () => void;
}

/**
 * Help > Keyboard Shortcuts: an offline reference of the keys of the app in use, for the current OS.
 * Reading it runs nothing: the shortcuts are paused while it is open.
 */
export const KeyboardShortcuts = ({ onClose }: KeyboardShortcutsProps): React.JSX.Element => {
  const lang = useI18n();
  const { keyboard_shortcuts: t, topbar } = lang;
  const titleRef = useRef<HTMLDivElement>(null);
  const web = isWeb();

  useNewShortcutsScope();

  useEffect(() => {
    setKeyboardShortcutsOpen(true);

    return () => setKeyboardShortcutsOpen(false);
  }, []);

  const groups = getShortcutGroups().map((group) => ({
    ...group,
    rows: group.rows.filter((row) => !(web && row.desktopOnly)),
  }));

  return (
    <Modal
      afterOpenChange={(opened) => {
        if (opened) titleRef.current?.focus({ preventScroll: true });
      }}
      centered
      footer={
        <Button onClick={() => browser.open(topbar.menu.link.shortcuts)} type="link">
          {lang.maintenance.actions.open_guide}
        </Button>
      }
      onCancel={onClose}
      open
      title={
        <div className={styles.title} id={TITLE_ID} ref={titleRef} tabIndex={-1}>
          {topbar.menu.keyboard_shortcuts}
        </div>
      }
      width={640}
      wrapClassName={styles.wrap}
    >
      {/* scrolls on its own, so keyboard users need to be able to reach it */}
      <div aria-labelledby={TITLE_ID} className={styles.body} role="region" tabIndex={0}>
        {groups.map((group) => (
          <section className={styles.group} key={group.id}>
            <h3 className={styles.heading}>{group.title(lang)}</h3>
            <dl className={styles.list}>
              {group.rows.map((row) => {
                const primary = (web ? row.web : row.desktop) ?? [];
                const other = web ? row.desktop : row.web;
                const showOther = !row.desktopOnly && other && !isSameBinding(primary, other);

                return (
                  <div className={styles.row} data-testid={`shortcut-${row.id}`} key={row.id}>
                    <dt className={styles.action}>{row.label(lang)}</dt>
                    <dd className={styles.keys}>
                      <div>
                        <BindingView binding={primary} />
                      </div>
                      {showOther && (
                        <div className={styles.other}>
                          {`${web ? t.desktop_app : t.web_app}: `}
                          <BindingView binding={other} />
                        </div>
                      )}
                    </dd>
                  </div>
                );
              })}
            </dl>
          </section>
        ))}
      </div>
    </Modal>
  );
};

/** Open the reference, or bring the one already open back into focus. */
export const showKeyboardShortcuts = (): void => {
  if (isIdExist(DIALOG_ID)) {
    document.getElementById(TITLE_ID)?.focus();

    return;
  }

  addDialogComponent(DIALOG_ID, <KeyboardShortcuts onClose={() => popDialogById(DIALOG_ID)} />);
};

export default showKeyboardShortcuts;
