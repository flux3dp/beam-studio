import React from 'react';

import { act, fireEvent, render, screen } from '@testing-library/react';

import type { ImportPreview, PreviewBuilder } from '@core/app/svgedit/operations/import/multiFile/types';
import i18n from '@core/helpers/i18n';

import MultiFileImport from '.';

const {
  alert,
  beambox: { tool_panels: tools },
  global,
  multi_file_import: t,
  topbar,
} = i18n.lang;
const gapX = tools._nest.spacing + ' X';
const gapY = tools._nest.spacing + ' Y';
const input = (name: string) => screen.getByLabelText(name, { selector: 'input' });
const radio = (name: string) => screen.getByLabelText(name, { selector: 'input[type=radio]' });
const submit = () => screen.getByRole('button', { name: topbar.menu.import });
const change = (name: string, value: string) => fireEvent.change(input(name), { target: { value } });

const preview = (): ImportPreview => ({
  pages: [{ count: 2 }, { count: 1, name: 'C.png' }],
  renderPage: jest.fn(() => new Blob(['<svg/>'], { type: 'image/svg+xml' })),
});
const build: jest.MockedFunction<PreviewBuilder> = jest.fn();
const next = () =>
  act(async () => {
    jest.advanceTimersByTime(200);
  });
const load = async () => {
  await next();
  fireEvent.load(screen.getByAltText('Canvas 1'));
};

beforeEach(() => {
  jest.useFakeTimers();
  build.mockReset().mockResolvedValue(preview());

  let counter = 0;

  URL.createObjectURL = jest.fn(() => 'blob:preview-' + ++counter);
  URL.revokeObjectURL = jest.fn();
});

afterEach(() => {
  jest.useRealTimers();
});

const open = (names = ['A.beam', 'B.beam', 'C.png'], separateOnly = false) => {
  const onClose = jest.fn();

  render(
    <MultiFileImport
      beamCount={names.filter((name) => name.endsWith('.beam')).length}
      buildPreview={build}
      files={names.map((name) => new File([], name))}
      height={200}
      onClose={onClose}
      separateOnly={separateOnly}
      width={300}
    />,
  );

  return onClose;
};

test('starts on bounding boxes, full material and 2 mm gaps with name-based merging', async () => {
  const onClose = open();

  expect(radio(t.auto)).toHaveFocus();
  expect(radio(t.auto)).toBeChecked();
  expect(radio(t.by_name)).toBeChecked();
  expect(screen.getByRole('switch', { name: tools.nest })).not.toBeChecked();
  await load();
  fireEvent.click(submit());
  expect(onClose).toHaveBeenCalledWith({
    gapX: 2,
    gapY: 2,
    height: 200,
    mergeBy: 'name',
    mode: 'auto',
    nesting: false,
    width: 300,
  });
});

test('accepts independent horizontal and vertical gaps and explains settings-based layer names', async () => {
  const onClose = open();

  change(global.width, '150.25');
  change(global.height, '80');
  change(gapX, '0');
  change(gapY, '3,5');
  fireEvent.click(radio(t.by_settings));
  expect(screen.getByRole('radiogroup', { name: t.merge })).toHaveAccessibleDescription(t.settings_hint);
  await load();
  fireEvent.click(submit());
  expect(onClose).toHaveBeenCalledWith({
    gapX: 0,
    gapY: 3.5,
    height: 80,
    mergeBy: 'settings',
    mode: 'auto',
    nesting: false,
    width: 150.25,
  });
});

test('nesting starts at the larger gap and retains both layouts when toggling', async () => {
  const onClose = open(['a.beam', 'b.svg']);
  const toggle = screen.getByRole('switch');

  expect(screen.queryByText(t.merge)).not.toBeInTheDocument();
  change(gapX, '3');
  change(gapY, '5');
  fireEvent.click(toggle);
  expect(input(t.min_spacing)).toHaveValue('5');
  change(t.min_spacing, '4');
  fireEvent.click(toggle);
  expect(input(gapX)).toHaveValue('3');
  expect(input(gapY)).toHaveValue('5');
  fireEvent.click(toggle);
  await load();
  fireEvent.click(submit());
  expect(onClose).toHaveBeenCalledWith(expect.objectContaining({ gapX: 4, gapY: 4, nesting: true }));
});

test('rejects invalid sizes and spacing, then ignores them in separate mode', async () => {
  const onClose = open();
  const importButton = submit();

  for (const [key, value] of [
    [global.width, '301'],
    [global.height, '0'],
    [gapX, '-1'],
    [gapY, ''],
    [gapY, '2mm'],
  ]) {
    change(key, value);
    expect(input(key)).toHaveAttribute('aria-invalid', 'true');
    expect(importButton).toBeDisabled();
    fireEvent.keyDown(input(key), { key: 'Enter' });
    expect(onClose).not.toHaveBeenCalled();
    change(key, '1');
    expect(input(key)).toHaveAttribute('aria-invalid', 'false');
  }

  change(global.width, '');
  fireEvent.click(radio(t.separate));
  expect(input(global.width)).toBeDisabled();
  expect(radio(t.by_settings)).toBeDisabled();
  await load();
  fireEvent.click(submit());
  expect(onClose).toHaveBeenCalledWith(expect.objectContaining({ mode: 'separate', nesting: false, width: 300 }));
});

test('explains why only separate canvases are available for restricted batches', async () => {
  const onClose = open(['A.beam', 'B.dxf'], true);

  expect(radio(t.auto)).toBeDisabled();
  expect(radio(t.separate)).toBeChecked();
  expect(screen.getByRole('radiogroup')).toHaveAccessibleDescription(t.restricted);
  expect(screen.queryByRole('switch')).not.toBeInTheDocument();
  await load();
  fireEvent.click(submit());
  expect(onClose).toHaveBeenCalledWith(expect.objectContaining({ mode: 'separate' }));
});

test('keeps all filenames accessible and returns null on cancel', () => {
  const names = Array.from({ length: 50 }, (_, index) => 'a very long source filename ' + index + '.beam');
  const onClose = open(names);

  fireEvent.click(screen.getByRole('button', { name: t.files + ' 50' }));
  expect(screen.getByRole('list', { name: t.files }).children).toHaveLength(50);
  expect(screen.getByTitle(names[49])).toHaveTextContent('BEAM');
  fireEvent.click(screen.getByRole('button', { name: alert.cancel }));
  expect(onClose).toHaveBeenCalledWith(null);
});

test('debounces edits, waits for the displayed sheet and submits the exact previewed options', async () => {
  const onClose = open();

  change(global.width, '280');
  change(global.width, '240');
  expect(build).not.toHaveBeenCalled();
  await next();
  expect(build).toHaveBeenCalledTimes(1);
  expect(screen.getByText('240 × 200 mm')).toBeInTheDocument();
  expect(submit()).toBeDisabled();
  fireEvent.load(screen.getByAltText('Canvas 1'));
  expect(submit()).toBeEnabled();
  fireEvent.click(submit());
  expect(onClose.mock.calls[0][0]).toBe(build.mock.calls[0][0]);
});

test('renders the visible canvas on demand and releases previous image URLs', async () => {
  const result = preview();

  build.mockResolvedValue(result);
  open();
  await load();
  expect(result.renderPage).toHaveBeenCalledTimes(1);
  expect(result.renderPage).toHaveBeenCalledWith(0);
  expect(screen.getByText('1 / 2')).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: i18n.lang.beambox.preview_modes?.canvas_next }));
  expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:preview-1');
  expect(result.renderPage).toHaveBeenLastCalledWith(1);
  expect(screen.getByText('2 / 2')).toBeInTheDocument();
  expect(submit()).toBeDisabled();
  fireEvent.load(screen.getByAltText('C.png'));
  expect(submit()).toBeEnabled();
  change(global.width, '250');
  expect(submit()).toBeDisabled();
  expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:preview-2');
});

test('aborts stale requests and ignores late results and progress', async () => {
  let finish!: (value: ImportPreview) => void;

  build.mockImplementationOnce((_, progress) => {
    progress(43);

    return new Promise((resolve) => {
      finish = resolve;
    });
  });
  open();
  await next();
  expect(screen.getByText('43%')).toBeInTheDocument();
  change(gapX, '6');

  const [, update, signal] = build.mock.calls[0];

  expect(signal.aborted).toBe(true);
  await load();
  await act(async () => {
    update(97);
    finish(preview());
  });
  expect(submit()).toBeEnabled();
  expect(screen.getByAltText('Canvas 1')).toHaveAttribute('src', 'blob:preview-1');
});

test('blocks import on planning and image load errors', async () => {
  build.mockRejectedValueOnce(new Error('Sheet too small'));
  open();
  await next();
  expect(screen.getByRole('alert')).toHaveTextContent('Sheet too small');
  expect(submit()).toBeDisabled();
  change(gapX, '1');
  await next();
  fireEvent.error(screen.getByAltText('Canvas 1'));
  expect(submit()).toBeDisabled();
  expect(screen.getByRole('alert')).toHaveTextContent(i18n.lang.beambox.right_panel.canvas_panel.preview_unavailable);
});
