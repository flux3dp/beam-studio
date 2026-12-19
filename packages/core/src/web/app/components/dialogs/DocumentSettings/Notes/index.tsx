import React, { useCallback, useEffect, useRef, useState } from 'react';

import {
  BoldOutlined,
  FontSizeOutlined,
  ItalicOutlined,
  LinkOutlined,
  OrderedListOutlined,
  PictureOutlined,
  UnorderedListOutlined,
} from '@ant-design/icons';
import type { InputRef } from 'antd';
import { Button, Input } from 'antd';
import { flushSync } from 'react-dom';

import { MiscEvents } from '@core/app/constants/ipcEvents';
import { type FileNotes, imageBytes, MAX_MARKDOWN, MAX_TOTAL_BYTES } from '@core/app/svgedit/fileNotes/storage';
import useI18n from '@core/helpers/useI18n';
import browser from '@core/implementations/browser';
import communicator from '@core/implementations/communicator';

import { importImage } from './image';
import { makeImage, readEditor, renderMarkdown, safeLink } from './markdown';
import styles from './Notes.module.scss';

interface NotesEditorProps {
  initial: FileNotes;
  onChange: (notes: FileNotes) => void;
  onPending: (pending: boolean) => void;
}

const NotesEditor = ({ initial, onChange, onPending }: NotesEditorProps) => {
  const {
    beambox: {
      document_panel: { file_notes: t },
    },
    global,
  } = useI18n();
  const editor = useRef<HTMLDivElement>(null);
  const picker = useRef<HTMLInputElement>(null);
  const assets = useRef({ ...initial.images });
  const selection = useRef<null | Range>(null);
  const linkRange = useRef<null | Range>(null);
  const importing = useRef(false);
  const editingInput = useRef(false);
  const [busy, setBusy] = useState(false);
  const [empty, setEmpty] = useState(!initial.markdown);
  const [tooLong, setTooLong] = useState(false);
  const [error, setError] = useState('');
  const [url, setUrl] = useState<null | string>(null);
  const [noteFocused, setNoteFocused] = useState(false);
  const [invalidLink, setInvalidLink] = useState(false);
  const [activeTool, setActiveTool] = useState(0);
  const [formats, setFormats] = useState<string[]>([]);

  const pending = busy || url !== null;

  useEffect(() => {
    onPending(pending);
  }, [pending, onPending]);

  const rememberSelection = useCallback(() => {
    const sel = window.getSelection();

    if (!sel?.rangeCount || !editor.current?.contains(sel.getRangeAt(0).commonAncestorContainer)) return;

    selection.current = sel.getRangeAt(0).cloneRange();

    const anchor = sel.anchorNode;
    const element = anchor instanceof Element ? anchor : anchor?.parentElement;
    const active = ['h2', 'ul', 'ol'].filter((tag) => element?.closest(tag));

    if (document.queryCommandState?.('bold') ?? element?.closest('b,strong')) active.push('b,strong');

    if (document.queryCommandState?.('italic') ?? element?.closest('i,em')) active.push('i,em');

    setFormats(active);
  }, []);

  useEffect(() => {
    editor.current!.replaceChildren(renderMarkdown(initial));
    document.addEventListener('selectionchange', rememberSelection);

    return () => {
      document.removeEventListener('selectionchange', rememberSelection);

      if (editingInput.current) communicator.send(MiscEvents.SetEditingStandardInput, false);
    };
  }, [initial, rememberSelection]);

  const restoreSelection = () => {
    const field = editor.current!;
    const sel = window.getSelection()!;

    field.focus();

    const range = selection.current;

    if (range && field.contains(range.commonAncestorContainer)) {
      sel.removeAllRanges();
      sel.addRange(range);
    } else {
      sel.selectAllChildren(field);
      sel.collapseToEnd();
    }
  };

  const changed = () => {
    const notes = readEditor(editor.current!, assets.current);

    setEmpty(!notes.markdown);
    setTooLong(notes.markdown.length > MAX_MARKDOWN);
    onChange(notes);
    rememberSelection();
  };

  // Native rich-text commands keep text, formatting and attachment insertions in the editor's undo history.
  const command = (name: string, value?: string) => {
    restoreSelection();

    if (name === 'bold' && formats.includes('h2')) return;

    const isList = name === 'insertOrderedList' || name === 'insertUnorderedList';
    const sel = window.getSelection()!;
    const caret = isList && sel.isCollapsed && sel.anchorNode instanceof Text ? sel.anchorNode.data : null;
    const offset = sel.anchorOffset;

    // Notes store flat Markdown blocks. Chrome otherwise wraps the whole list in a heading.
    if (name === 'formatBlock') {
      for (const list of ['insertOrderedList', 'insertUnorderedList']) {
        if (document.queryCommandState(list)) document.execCommand(list);
      }
    } else if (isList && formats.includes('h2')) {
      document.execCommand('formatBlock', false, 'p');
    }

    document.execCommand(name, false, value);

    // Chromium may replace a bare text node with a list item and reset the
    // caret to its first character. Only restore it on the same text run.
    if (
      caret &&
      offset &&
      sel.isCollapsed &&
      !sel.anchorOffset &&
      sel.anchorNode instanceof Text &&
      sel.anchorNode.data === caret
    ) {
      sel.collapse(sel.anchorNode, offset);
    }

    changed();
  };

  const linkInput = useRef<InputRef>(null);
  const linkAt = ({ startContainer }: Range) =>
    (startContainer instanceof Element ? startContainer : startContainer.parentElement)?.closest('a');
  const beginLink = () => {
    if (url !== null) {
      linkInput.current?.focus();

      return;
    }

    restoreSelection();

    const range = window.getSelection()!.getRangeAt(0);

    linkRange.current = range.cloneRange();

    const link = linkAt(range);

    setInvalidLink(false);
    setUrl(link?.getAttribute('href') || '');
  };
  // The link edits a live Range. Keep its text in place until the user finishes the form.
  const closeLink = () => flushSync(() => setUrl(null));
  const cancelLink = () => {
    selection.current = linkRange.current;
    closeLink();
    restoreSelection();
  };
  const applyLink = () => {
    const href = url?.trim() || '';

    if (!safeLink(href)) {
      setInvalidLink(true);

      return;
    }

    closeLink();
    selection.current = linkRange.current;

    // Expand a collapsed caret only when committing an edit to an existing link.
    if (selection.current?.collapsed) {
      const existing = linkAt(selection.current);

      if (existing) selection.current.selectNodeContents(existing);
    }

    if (selection.current?.collapsed) {
      const link = document.createElement('a');

      link.href = href;
      link.textContent = href;
      command('insertHTML', link.outerHTML);
    } else {
      command('createLink', href);
    }
  };

  const insertImages = async (files: File[]) => {
    if (!files.length || importing.current) return;

    importing.current = true;
    setBusy(true);
    setError('');
    try {
      const images = readEditor(editor.current!, assets.current).images;
      let used = Object.values(images).reduce((total, src) => total + imageBytes(src), 0);
      let sequence = Object.keys(assets.current).length;
      const markup: string[] = [];

      for (const file of files) {
        const data = await importImage(file).catch(() => null);

        if (!editor.current) return;

        if (!data) {
          setError(t.image_error);
          continue;
        }

        const bytes = imageBytes(data);

        if (used + bytes > MAX_TOTAL_BYTES) {
          setError(t.images_full);
          continue;
        }

        used += bytes;

        do {
          sequence++;
        } while (Object.hasOwn(assets.current, `img-${sequence}`));

        const id = `img-${sequence}`;

        assets.current[id] = data;
        markup.push(makeImage(id, data, file.name).outerHTML);
      }

      // A single picker selection is one native undo step.
      if (markup.length) command('insertHTML', markup.join(''));
    } finally {
      importing.current = false;

      if (editor.current) {
        setBusy(false);
      }
    }
  };

  const pasteLocalImages = (html: string) => {
    if (!html.includes('data-note-id') || html.length > MAX_TOTAL_BYTES * 2 + MAX_MARKDOWN) return false;

    // Parse inertly. Rebuild only images already owned by this note, never clipboard markup.
    const template = document.createElement('template');

    template.innerHTML = html;

    if (template.content.textContent?.trim()) return false;

    const markup: string[] = [];
    const images = readEditor(editor.current!, assets.current).images;

    for (const image of template.content.querySelectorAll('img')) {
      const id = image.dataset.noteId;

      if (!id || !Object.hasOwn(assets.current, id) || assets.current[id] !== image.getAttribute('src')) return false;

      images[id] = assets.current[id];
      markup.push(makeImage(id, images[id], image.alt).outerHTML);
    }

    if (!markup.length) return false;

    if (Object.values(images).reduce((sum, src) => sum + imageBytes(src), 0) > MAX_TOTAL_BYTES) {
      setError(t.images_full);
    } else {
      command('insertHTML', markup.join(''));
    }

    return true;
  };

  const tools = [
    {
      icon: <FontSizeOutlined />,
      label: t.heading,
      mark: 'h2',
      run: () => command('formatBlock', formats.includes('h2') ? 'p' : 'h2'),
    },
    {
      icon: <BoldOutlined />,
      label: t.bold,
      mark: 'b,strong',
      run: () => command('bold'),
      shortcut: 'Control+b Meta+b',
    },
    {
      icon: <ItalicOutlined />,
      label: t.italic,
      mark: 'i,em',
      run: () => command('italic'),
      shortcut: 'Control+i Meta+i',
    },
    { icon: <UnorderedListOutlined />, label: t.bullets, mark: 'ul', run: () => command('insertUnorderedList') },
    { icon: <OrderedListOutlined />, label: t.numbered, mark: 'ol', run: () => command('insertOrderedList') },
    { icon: <LinkOutlined />, label: t.link, run: beginLink, shortcut: 'Control+k Meta+k' },
    { icon: <PictureOutlined />, label: t.image, run: () => picker.current?.click() },
  ];
  const tabStop = tools[activeTool]?.mark === 'b,strong' && formats.includes('h2') ? 0 : activeTool;

  return (
    <section
      aria-labelledby="file-notes-title"
      className={styles.notes}
      onBlurCapture={() => {
        if (editingInput.current) communicator.send(MiscEvents.SetEditingStandardInput, false);

        editingInput.current = false;
      }}
      onFocusCapture={(event) => {
        const target = event.target as HTMLElement;

        editingInput.current = target === editor.current || target.tagName === 'INPUT';
        communicator.send(MiscEvents.SetEditingStandardInput, editingInput.current);
      }}
    >
      <h3 id="file-notes-title">{t.title}</h3>
      <div className={styles.surface}>
        <div
          aria-label={t.toolbar}
          className={styles.toolbar}
          onKeyDown={(event) => {
            // The toolbar owns editing and navigation keys while the canvas selection is retained.
            if (event.key !== 'Escape' && event.key !== 'Tab') event.stopPropagation();

            const delta = event.key === 'ArrowLeft' ? -1 : Number(event.key === 'ArrowRight');

            if (!delta) return;

            event.preventDefault();

            const buttons = event.currentTarget.querySelectorAll('button');
            let next = activeTool;

            do {
              next = (next + delta + tools.length) % tools.length;
            } while (buttons[next]?.disabled && next !== activeTool);

            buttons[next]?.focus();
          }}
          role="toolbar"
        >
          {tools.map(({ icon, label, mark, run, shortcut }, i) => (
            <Button
              aria-keyshortcuts={shortcut}
              aria-label={label}
              aria-pressed={mark ? formats.includes(mark) : undefined}
              disabled={(url !== null && run !== beginLink) || (mark === 'b,strong' && formats.includes('h2'))}
              icon={icon}
              key={label}
              loading={i === tools.length - 1 && busy}
              onClick={run}
              onFocus={() => setActiveTool(i)}
              onMouseDown={(event) => event.preventDefault()}
              tabIndex={(url === null ? i === tabStop : run === beginLink) ? 0 : -1}
              title={label}
              type="text"
            />
          ))}
        </div>
        {url !== null && (
          <form
            className={styles.link}
            onKeyDown={(event) => {
              if (event.key !== 'Tab') event.stopPropagation();

              if (event.key === 'Escape') {
                cancelLink();
              }
            }}
            onSubmit={(event) => {
              event.preventDefault();
              applyLink();
            }}
          >
            <Input
              aria-invalid={invalidLink}
              aria-label={t.link}
              autoFocus
              onChange={(event) => {
                setUrl(event.target.value);
                setInvalidLink(false);
              }}
              placeholder="https://"
              readOnly={noteFocused}
              ref={linkInput}
              value={url}
            />
            <Button htmlType="submit" size="small" type="primary">
              {global.apply}
            </Button>
            <Button onClick={cancelLink} size="small">
              {global.cancel}
            </Button>
            {invalidLink && <span role="alert">{t.link_error}</span>}
          </form>
        )}
        <div
          aria-labelledby="file-notes-title"
          aria-multiline="true"
          aria-placeholder={t.placeholder}
          aria-readonly={url !== null}
          className={styles.editor}
          contentEditable={url === null}
          data-empty={empty}
          data-placeholder={t.placeholder}
          onBlur={() => {
            setNoteFocused(false);
            rememberSelection();
          }}
          onClick={(event) => {
            const link = (event.target as Element).closest('a');

            if (link) {
              event.preventDefault();

              if ((event.ctrlKey || event.metaKey) && safeLink(link.href)) browser.open(link.href);
            }
          }}
          onDragOver={(event) => {
            event.preventDefault();
            event.stopPropagation();
          }}
          onDrop={(event) => {
            event.preventDefault();
            event.stopPropagation();

            if (url !== null) return;

            const range = document.caretRangeFromPoint?.(event.clientX, event.clientY);

            if (range && editor.current?.contains(range.commonAncestorContainer)) selection.current = range;

            if (event.dataTransfer.files.length) void insertImages(Array.from(event.dataTransfer.files));
            else command('insertText', event.dataTransfer.getData('text/plain'));
          }}
          onFocus={() => setNoteFocused(true)}
          onInput={changed}
          onKeyDown={(event) => {
            if (url !== null) {
              if (event.key !== 'Tab') {
                event.stopPropagation();
                event.preventDefault();
              }

              if (event.key === 'Escape') cancelLink();

              return;
            }

            // The canvas has window-level shortcuts for Space, Backspace, Undo and Select All.
            if (event.key !== 'Escape' && event.key !== 'Tab') event.stopPropagation();

            if (event.key === 'Enter' && !event.nativeEvent.isComposing) {
              // Chromium copies the formatting around the caret into the new line, even after Cmd+B turned it off.
              const anchor = window.getSelection()?.anchorNode;
              const element = anchor instanceof Element ? anchor : anchor?.parentElement;
              const heading = element?.closest('h2');
              const typing = (['bold', 'italic'] as const).map(
                (name) => [name, document.queryCommandState(name)] as const,
              );

              setTimeout(() => {
                if (document.activeElement !== editor.current) return;

                typing.forEach(([name, on]) => {
                  // A heading's computed weight is not an explicit request for a bold paragraph.
                  if (name === 'bold' && heading && !element?.closest('b,strong')) return;

                  if (document.queryCommandState(name) !== on) document.execCommand(name);
                });
              });

              return;
            }

            if (!(event.metaKey || event.ctrlKey) || event.altKey || event.shiftKey) return;

            const key = event.key.toLowerCase();

            // The notes Markdown format has no underline representation.
            if (key === 'u') {
              event.preventDefault();

              return;
            }

            if (!['b', 'i', 'k'].includes(key)) return;

            event.preventDefault();
            rememberSelection();

            if (key === 'k') beginLink();
            else command(key === 'b' ? 'bold' : 'italic');
          }}
          onPaste={(event) => {
            event.preventDefault();
            event.stopPropagation();

            if (url !== null) return;

            rememberSelection();

            const files = event.clipboardData.files.length
              ? Array.from(event.clipboardData.files)
              : Array.from(event.clipboardData.items || [])
                  .map((item) => item.getAsFile())
                  .filter((file) => file !== null);

            if (files.length) {
              void insertImages(files);
            } else if (!pasteLocalImages(event.clipboardData.getData('text/html') || '')) {
              command('insertText', event.clipboardData.getData('text/plain'));
            }
          }}
          ref={editor}
          role="textbox"
          tabIndex={url !== null ? -1 : undefined}
        />
        <input
          accept="image/jpeg,image/png,image/webp,image/gif"
          hidden
          multiple
          onChange={(event) => {
            void insertImages(Array.from(event.target.files || []));
            event.target.value = '';
          }}
          ref={picker}
          type="file"
        />
      </div>
      {(error || tooLong) && (
        <div className={styles.error} role="alert">
          {tooLong ? t.text_full : error}
        </div>
      )}
    </section>
  );
};

export default NotesEditor;
