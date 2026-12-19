import { fireEvent, render, screen } from '@testing-library/react';

import type { HoleRow } from './drilling';
import { defaultAssignment, defaultDrilling } from './drilling';
import { HolesPanel } from './HolesPanel';
import type { Project, Result } from './project';
import type { Hole } from './types';

const row = (index: number, source = 'a.drl', patch: Partial<Hole> = {}): HoleRow => {
  const original: Hole = { diameter: 0.8, intent: 'PTH', tool: 'T01', x: index + 4, y: 10, ...patch };

  return {
    assignment: defaultAssignment(original),
    connection: 'unassigned',
    diameter: original.diameter,
    edge: 3.6,
    hole: original,
    index,
    original,
    rings: { top: 0.2 },
    route: 'external',
    source,
  };
};

const props = (rows: HoleRow[]) => ({
  onSelect: jest.fn(),
  project: { drilling: defaultDrilling(), machine: 'UV' } as Project,
  result: { drills: { issues: [], rows, uv: [] }, sides: ['top'] } as Result,
  side: 'top' as const,
  t: (en: string) => en,
  update: jest.fn(),
});

const choose = (name: string, value: string) => {
  fireEvent.mouseDown(screen.getByRole('combobox', { name }));
  fireEvent.click(screen.getByText(value));
};

it('batches assignments within the original tool group, then edits just the selected hole', () => {
  const input = props([
    row(0),
    row(1),
    row(2, 'b.drl'),
    row(3, 'a.drl', { end: { x: 12, y: 10 } }),
    row(4, 'a.drl', { intent: 'NPTH' }),
    row(5, 'a.drl', { diameter: 0.6 }),
  ]);
  const view = render(<HolesPanel {...input} />);
  const project = input.project;

  choose('PTH connection', 'Wire link');

  const first = input.update.mock.calls[0][0].drilling;

  expect(Object.keys(first.edits)).toEqual(['0', '1']);
  expect(first.edits[0].connection).toBe('wire');
  expect(project.drilling.edits).toEqual({});
  view.rerender(<HolesPanel {...input} project={{ ...project, drilling: first }} selected={1} />);
  choose('Drilling route', 'UV proposal');

  const next = input.update.mock.calls[1][0].drilling;

  expect(next.edits[0].route).toBe('external');
  expect(next.edits[1]).toMatchObject({ connection: 'wire', route: 'uv' });
  view.rerender(<HolesPanel {...input} project={{ ...project, drilling: next }} selected={1} />);
  fireEvent.change(screen.getByLabelText('Diameter correction (mm)'), { target: { value: '-0.1' } });
  expect(input.update.mock.calls[2][0].drilling.edits[1].correction).toBe(-0.1);
  fireEvent.click(screen.getByText('Group · 2'));
  expect(input.onSelect).toHaveBeenCalledWith(0, [0, 1]);
  view.rerender(<HolesPanel {...input} project={{ ...project, drilling: next }} />);
  fireEvent.click(screen.getByText('Restore group'));
  expect(input.update.mock.calls[3][0].drilling.edits).toEqual({});
});

it('requires an exclusion note and keeps proposals out of MOPA', () => {
  const input = props([row(0)]);

  input.project.machine = 'MOPA';

  const view = render(<HolesPanel {...input} />);

  fireEvent.mouseDown(screen.getByRole('combobox', { name: 'Drilling route' }));
  expect(screen.queryByText('UV proposal')).toBeNull();
  fireEvent.click(screen.getByText('Exclude'));

  const drilling = input.update.mock.calls[0][0].drilling;

  view.rerender(<HolesPanel {...input} project={{ ...input.project, drilling }} />);
  expect(screen.queryByRole('combobox', { name: 'PTH connection' })).toBeNull();
  fireEvent.change(screen.getByLabelText('Reason required'), { target: { value: 'Duplicate source' } });
  expect(input.update.mock.calls[1][0].drilling.edits[0]).toMatchObject({
    reason: 'Duplicate source',
    route: 'exclude',
  });
});

it('locks stock holes and prevents UV slot drilling', () => {
  const input = props([{ ...row(0), route: 'existing' }, row(1, 'a.drl', { end: { x: 12, y: 10 } })]);
  const view = render(<HolesPanel {...input} />);

  expect(screen.queryByRole('combobox', { name: 'Drilling route' })).toBeNull();
  view.rerender(<HolesPanel {...input} selected={1} />);
  expect(screen.getByRole('combobox', { name: 'Drilling route' })).toBeDisabled();
});

it('requires explicit confirmation when the drill file is absent', () => {
  const input = props([]);

  render(<HolesPanel {...input} />);
  fireEvent.click(screen.getByRole('checkbox'));
  expect(input.update.mock.calls[0][0].drilling.noHoles).toBe(true);
});

it('edits only the review subset within the same source group', () => {
  const input = props([row(0), row(1), row(2)]);

  render(<HolesPanel {...input} initialGroup={1} reviewHoles={new Set([1, 2])} />);
  choose('PTH connection', 'Wire link');
  expect(Object.keys(input.update.mock.calls[0][0].drilling.edits)).toEqual(['1', '2']);
});
