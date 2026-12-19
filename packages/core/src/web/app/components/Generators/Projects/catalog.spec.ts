import { families, inFamily, projects, searchProjects } from './catalog';
import { defaultForm, parse } from './form';
import type { ProjectId } from './types';

const get = (id: ProjectId) => projects.find((p) => p.id === id)!;

test('all 56 projects appear once in compact families and have valid default forms', () => {
  expect(families).toHaveLength(11);

  const ids = families.flatMap((group) => {
    const rows = inFamily(group);

    expect(rows.length).toBeGreaterThanOrEqual(4);
    expect(rows.length).toBeLessThanOrEqual(6);

    return rows.map((row) => row.id);
  });

  expect(ids.sort()).toEqual(Array.from({ length: 56 }, (_, i) => 'G' + String(i + 1).padStart(2, '0')));
  expect(projects).toHaveLength(ids.length);
  for (const project of projects) {
    expect(parse(project, defaultForm(project)).invalid.size).toBe(0);
    expect(searchProjects(project.id.toLowerCase())).toEqual([project]);
    for (const name of project.name) {
      expect(searchProjects(name)[0]).toBe(project);
    }
  }
});
test('finds jobs despite spaces, synonyms, full-width IDs and different locales', () => {
  expect(searchProjects('  Ｇ０５ ')).toEqual([get('G05')]);
  expect(searchProjects('Ｇ５０')).toEqual([get('G50')]);
  expect(searchProjects('耳環')).toEqual(expect.arrayContaining([get('G16'), get('G27'), get('G33')]));
  expect(searchProjects('繞線板')[0]).toBe(get('G48'));
  expect(searchProjects('治具')).toEqual([get('G07'), get('G19')]);
  expect(searchProjects('Name Gift Generator')).toContain(get('G08'));
  expect(searchProjects('Photoframe Generator')).toEqual([get('G15')]);
  expect(searchProjects('Clock Generator')).toContain(get('G21'));
  expect(searchProjects('直尺產生器')).toContain(get('G51'));
  expect(searchProjects('party wine')).toContain(get('G12'));
  expect(searchProjects('婚禮')).toContain(get('G03'));
  expect(searchProjects('birthday')).toEqual([get('G06')]);
  expect(searchProjects('不存在的項目')).toEqual([]);
});
test('validates dimensions, tolerance steps and exact counts before calling builders', () => {
  const project = get('G10');
  const form = defaultForm(project);

  Object.assign(form.dimensions, { depth: '0x40', fit: '-0,15', height: '50mm', rows: '2.5', width: '' });
  expect([...parse(project, form).invalid].sort()).toEqual(['depth', 'height', 'rows', 'width']);
  form.dimensions.fit = '0.013';
  expect(parse(project, form).invalid.has('fit')).toBe(true);
});
test('trims copied lists without losing repeated names or truncating overflows', () => {
  const project = get('G02');
  const form = defaultForm(project);

  form.text = ' Family \r\n Mia \n\nMia';
  expect(parse(project, form).lines).toEqual(['Family', 'Mia', 'Mia']);
  for (const text of ['A', ' \n ', 'A\n'.repeat(26), 'Heading\n' + 'A'.repeat(41)]) {
    expect(parse(project, { ...form, text }).invalid.has('text')).toBe(true);
  }
});
