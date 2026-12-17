import React from 'react';

import { fireEvent, render, screen } from '@testing-library/react';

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
const input = (name: string) => screen.getByRole('textbox', { name });
const radio = (name: string) => screen.getByRole('radio', { name });
const submit = () => screen.getByRole('button', { name: topbar.menu.import });
const change = (name: string, value: string) => fireEvent.change(input(name), { target: { value } });

const open = (names = ['A.beam', 'B.beam', 'C.png'], separateOnly = false) => {
  const onClose = jest.fn();

  render(
    <MultiFileImport
      beamCount={names.filter((name) => name.endsWith('.beam')).length}
      files={names.map((name) => new File([], name))}
      height={200}
      onClose={onClose}
      separateOnly={separateOnly}
      width={300}
    />,
  );

  return onClose;
};

test('starts on bounding boxes, full material and 2 mm gaps with name-based merging', () => {
  const onClose = open();

  expect(radio(t.auto)).toHaveFocus();
  expect(radio(t.auto)).toBeChecked();
  expect(radio(t.by_name)).toBeChecked();
  expect(screen.getByRole('list', { name: t.files })).toHaveTextContent('A.beam');
  expect(screen.getByRole('switch', { name: tools.nest })).not.toBeChecked();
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

test('accepts independent horizontal and vertical gaps and explains settings-based layer names', () => {
  const onClose = open();

  change(global.width, '150.25');
  change(global.height, '80');
  change(gapX, '0');
  change(gapY, '3,5');
  fireEvent.click(radio(t.by_settings));
  expect(screen.getByRole('radiogroup', { name: t.merge })).toHaveAccessibleDescription(t.settings_hint);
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

test('nesting starts at the larger gap and retains both layouts when toggling', () => {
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
  fireEvent.click(submit());
  expect(onClose).toHaveBeenCalledWith(expect.objectContaining({ gapX: 4, gapY: 4, nesting: true }));
});

test('rejects invalid sizes and spacing, then ignores them in separate mode', () => {
  const onClose = open();

  for (const [key, value] of [
    [global.width, '301'],
    [global.height, '0'],
    [gapX, '-1'],
    [gapY, ''],
    [gapY, '2mm'],
  ]) {
    change(key, value);
    expect(input(key)).toHaveAttribute('aria-invalid', 'true');
    expect(submit()).toBeDisabled();
    fireEvent.keyDown(input(key), { key: 'Enter' });
    expect(onClose).not.toHaveBeenCalled();
    change(key, '1');
    expect(submit()).toBeEnabled();
  }

  change(global.width, '');
  fireEvent.click(radio(t.separate));
  expect(input(global.width)).toBeDisabled();
  expect(radio(t.by_settings)).toBeDisabled();
  fireEvent.click(submit());
  expect(onClose).toHaveBeenCalledWith(expect.objectContaining({ mode: 'separate', nesting: false, width: 300 }));
});

test('explains why only separate canvases are available for restricted batches', () => {
  const onClose = open(['A.beam', 'B.dxf'], true);

  expect(radio(t.auto)).toBeDisabled();
  expect(radio(t.separate)).toBeChecked();
  expect(screen.getByRole('radiogroup')).toHaveAccessibleDescription(t.restricted);
  expect(screen.queryByRole('switch')).not.toBeInTheDocument();
  fireEvent.click(submit());
  expect(onClose).toHaveBeenCalledWith(expect.objectContaining({ mode: 'separate' }));
});

test('keeps all filenames accessible and returns null on cancel', () => {
  const names = Array.from({ length: 50 }, (_, index) => 'a very long source filename ' + index + '.beam');
  const onClose = open(names);

  expect(screen.getAllByRole('listitem')).toHaveLength(50);
  expect(screen.getByTitle(names[49])).toHaveTextContent('BEAM');
  fireEvent.click(screen.getByRole('button', { name: alert.cancel }));
  expect(onClose).toHaveBeenCalledWith(null);
});
