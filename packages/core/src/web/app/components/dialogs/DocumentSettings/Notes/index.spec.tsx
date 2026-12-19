import React from 'react';

import { fireEvent, render, waitFor } from '@testing-library/react';

import { emptyNotes, MAX_TOTAL_BYTES } from '@core/app/svgedit/fileNotes/storage';

import NotesEditor from './index';

const mockImportImage = jest.fn();

jest.mock('./image', () => ({ importImage: (file: File) => mockImportImage(file) }));
jest.mock('@core/implementations/communicator', () => ({ send: jest.fn() }));

const png = 'data:image/png;base64,iVBORw0KGgo=';
const exec = jest.fn((command: string, _ui: boolean, value: string) => {
  const range = window.getSelection()!.getRangeAt(0);

  if (command === 'insertHTML') {
    const fragment = range.createContextualFragment(value);

    range.insertNode(fragment);
    range.collapse(false);
  }

  return true;
});

describe('note editor interactions', () => {
  const original = document.execCommand;

  beforeEach(() => {
    jest.clearAllMocks();
    document.execCommand = exec;
    mockImportImage.mockResolvedValue(png);
  });
  afterAll(() => {
    document.execCommand = original;
  });

  test.each(['picker', 'paste', 'clipboard item', 'drop'])('inserts a local attachment from %s', async (source) => {
    const onChange = jest.fn();
    const onPending = jest.fn();
    const { container, getByRole } = render(
      <NotesEditor initial={emptyNotes()} onChange={onChange} onPending={onPending} />,
    );
    const files = [new File(['pixels'], 'Setup.png', { type: 'image/png' })];
    const editor = getByRole('textbox', { name: 'Notes' });

    if (source === 'paste') {
      fireEvent.paste(editor, { clipboardData: { files } });
    } else if (source === 'clipboard item') {
      fireEvent.paste(editor, { clipboardData: { files: [], items: [{ getAsFile: () => files[0] }] } });
    } else if (source === 'drop') {
      fireEvent.drop(editor, { dataTransfer: { files } });
    } else {
      fireEvent.change(container.querySelector('input[type=file]')!, { target: { files } });
    }

    expect(onPending).toHaveBeenCalledWith(true);
    await waitFor(() => expect(getByRole('img', { name: 'Setup.png' })).toHaveAttribute('src', png));
    expect(mockImportImage).toHaveBeenCalledWith(files[0]);
    await waitFor(() => expect(onPending).toHaveBeenLastCalledWith(false));
    expect(onChange).toHaveBeenLastCalledWith({
      images: { 'img-1': png },
      markdown: '![Setup.png](notes:img-1)',
    });
  });

  test('keeps the existing draft when an attachment cannot fit or the dialog closes during decoding', async () => {
    const onChange = jest.fn();
    const { getByRole, unmount } = render(
      <NotesEditor initial={{ images: {}, markdown: 'Keep this' }} onChange={onChange} onPending={jest.fn()} />,
    );
    const editor = getByRole('textbox', { name: 'Notes' });
    const files = [new File(['pixels'], 'image.png', { type: 'image/png' })];

    mockImportImage.mockResolvedValueOnce(png + 'A'.repeat(4 * Math.ceil(MAX_TOTAL_BYTES / 3)));
    fireEvent.drop(editor, { dataTransfer: { files } });
    await waitFor(() => expect(getByRole('alert')).toHaveTextContent('2 MiB'));
    expect(editor).toHaveTextContent('Keep this');
    expect(onChange).not.toHaveBeenCalled();

    fireEvent.paste(editor, { clipboardData: { files } });
    unmount();
    await Promise.resolve();
    expect(onChange).not.toHaveBeenCalled();
  });

  test('keeps valid images on both sides of a corrupt file in one undoable edit', async () => {
    const { container, getAllByRole, getByRole } = render(
      <NotesEditor initial={emptyNotes()} onChange={jest.fn()} onPending={jest.fn()} />,
    );
    const files = ['first.png', 'broken.png', 'last.png'].map(
      (name) => new File(['pixels'], name, { type: 'image/png' }),
    );

    mockImportImage.mockResolvedValueOnce(png).mockRejectedValueOnce(new Error('unreadable'));
    fireEvent.change(container.querySelector('input[type=file]')!, { target: { files } });
    await waitFor(() =>
      expect(getAllByRole('img', { name: /\.png$/ }).map((el) => el.getAttribute('alt'))).toEqual([
        'first.png',
        'last.png',
      ]),
    );
    expect(getByRole('alert')).toBeVisible();
    expect(exec.mock.calls.filter(([name]) => name === 'insertHTML')).toHaveLength(1);
  });

  test('reuses local note pixels and strips foreign markup when pasting an image', () => {
    const initial = { images: { 'img-1': png }, markdown: '' };
    const { getByRole } = render(<NotesEditor initial={initial} onChange={jest.fn()} onPending={jest.fn()} />);
    const editor = getByRole('textbox', { name: 'Notes' });
    const html = `<img src="${png}" alt="Inside" data-note-id="img-1" style="position:fixed">`;

    fireEvent.paste(editor, { clipboardData: { files: [], getData: () => html } });

    const image = getByRole('img', { name: 'Inside' });

    expect(image).toHaveAttribute('src', png);
    expect(image).not.toHaveAttribute('style');
  });

  test('moves between tools without sending editing keys to the canvas', () => {
    const outerKey = jest.fn();
    const { getByRole } = render(
      <div onKeyDown={outerKey}>
        <NotesEditor initial={emptyNotes()} onChange={jest.fn()} onPending={jest.fn()} />
      </div>,
    );

    fireEvent.keyDown(getByRole('button', { name: 'Heading' }), { key: 'ArrowRight' });

    const bold = getByRole('button', { name: 'Bold' });

    expect(bold).toHaveFocus();
    fireEvent.keyDown(bold, { key: 'Backspace' });
    expect(outerKey).not.toHaveBeenCalled();
    fireEvent.keyDown(bold, { key: 'Escape' });
    expect(outerKey).toHaveBeenCalledTimes(1);
  });

  test('leaves the active list before applying a heading', () => {
    const { getByRole } = render(<NotesEditor initial={emptyNotes()} onChange={jest.fn()} onPending={jest.fn()} />);
    const query = document.queryCommandState;

    try {
      document.queryCommandState = (name) => name === 'insertUnorderedList';
      fireEvent.click(getByRole('button', { name: 'Heading' }));
      expect(exec.mock.calls.map(([name]) => name)).toEqual(['insertUnorderedList', 'formatBlock']);
    } finally {
      document.queryCommandState = query;
    }
  });

  test('keeps document Save pending until the link has been applied or cancelled', () => {
    const pending = jest.fn();
    const { getByRole } = render(<NotesEditor initial={emptyNotes()} onChange={jest.fn()} onPending={pending} />);

    fireEvent.click(getByRole('button', { name: 'Insert link' }));
    fireEvent.click(getByRole('button', { name: 'Apply' }));
    expect(pending).toHaveBeenLastCalledWith(true);

    const input = getByRole('textbox', { name: 'Insert link' });

    fireEvent.change(input, { target: { value: 'https://example.com' } });
    fireEvent.click(getByRole('button', { name: 'Insert link' }));
    expect(getByRole('textbox', { name: 'Notes' })).toHaveAttribute('contenteditable', 'false');
    expect(input).toHaveValue('https://example.com');
    expect(input).toHaveFocus();
    fireEvent.keyDown(input, { key: 'Escape' });
    expect(getByRole('textbox', { name: 'Notes' })).toHaveAttribute('contenteditable', 'true');
    expect(pending).toHaveBeenLastCalledWith(false);
  });

  test('uses the native formatting commands and validates a link before inserting it', () => {
    const { getByRole } = render(<NotesEditor initial={emptyNotes()} onChange={jest.fn()} onPending={jest.fn()} />);
    const editor = getByRole('textbox', { name: 'Notes' });

    fireEvent.keyDown(editor, { ctrlKey: true, key: 'b' });
    fireEvent.keyDown(editor, { key: 'i', metaKey: true });
    expect(exec).toHaveBeenCalledWith('bold', false, undefined);
    expect(exec).toHaveBeenCalledWith('italic', false, undefined);
    fireEvent.keyDown(editor, { key: 'k', metaKey: true });

    const link = getByRole('textbox', { name: 'Insert link' });

    fireEvent.change(link, { target: { value: 'file:///local/path' } });
    fireEvent.click(getByRole('button', { name: 'Apply' }));
    expect(link).toHaveAttribute('aria-invalid', 'true');
    expect(editor.querySelector('a')).toBeNull();
    fireEvent.change(link, { target: { value: 'https://example.com' } });
    fireEvent.click(getByRole('button', { name: 'Apply' }));
    expect(editor.querySelector('a')?.href).toBe('https://example.com/');
  });

  test('cancelling a link edit restores the original insertion point', () => {
    const { getByRole } = render(
      <NotesEditor
        initial={{ images: {}, markdown: '[Label](https://example.org)' }}
        onChange={jest.fn()}
        onPending={jest.fn()}
      />,
    );
    const editor = getByRole('textbox', { name: 'Notes' });
    const text = editor.querySelector('a')!.firstChild!;
    const sel = window.getSelection()!;

    sel.collapse(text, 2);
    fireEvent.keyDown(editor, { key: 'k', metaKey: true });
    fireEvent.keyDown(getByRole('textbox', { name: 'Insert link' }), { key: 'Escape' });
    expect(sel.isCollapsed).toBe(true);
    expect(sel.anchorNode).toBe(text);
    expect(sel.anchorOffset).toBe(2);
  });

  test('blocks regular-weight headings and unsupported underlining from toolbar and keyboard', () => {
    const { getByRole } = render(
      <NotesEditor initial={{ images: {}, markdown: '## Setup' }} onChange={jest.fn()} onPending={jest.fn()} />,
    );
    const editor = getByRole('textbox', { name: 'Notes' });

    window.getSelection()!.selectAllChildren(editor.querySelector('h2')!);
    fireEvent(document, new Event('selectionchange'));
    expect(getByRole('button', { name: 'Bold' })).toBeDisabled();
    expect(fireEvent.keyDown(editor, { key: 'b', metaKey: true })).toBe(false);
    expect(fireEvent.keyDown(editor, { ctrlKey: true, key: 'u' })).toBe(false);
    expect(exec).not.toHaveBeenCalled();
  });

  test('restores the caret when a native list command replaces a text run', () => {
    const { getByRole } = render(<NotesEditor initial={emptyNotes()} onChange={jest.fn()} onPending={jest.fn()} />);
    const editor = getByRole('textbox', { name: 'Notes' });
    const sel = window.getSelection()!;

    editor.textContent = 'Finish';
    sel.collapse(editor.firstChild, 6);
    fireEvent(document, new Event('selectionchange'));
    exec.mockImplementationOnce(() => {
      editor.innerHTML = '<ol><li>Finish</li></ol>';
      sel.collapse(editor.querySelector('li')!.firstChild, 0);

      return true;
    });
    fireEvent.click(getByRole('button', { name: 'Numbered list' }));
    expect(sel.anchorOffset).toBe(6);
  });

  test('pastes clipboard text as literal characters', () => {
    const { getByRole } = render(<NotesEditor initial={emptyNotes()} onChange={jest.fn()} onPending={jest.fn()} />);
    const getData = jest.fn().mockReturnValue('<b>sample</b>');

    fireEvent.paste(getByRole('textbox', { name: 'Notes' }), { clipboardData: { files: [], getData } });
    expect(getData).toHaveBeenCalledWith('text/plain');
    expect(exec).toHaveBeenCalledWith('insertText', false, '<b>sample</b>');
  });
});
