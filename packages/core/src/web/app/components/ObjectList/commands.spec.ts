import fs from 'fs';
import path from 'path';

const mockAddCommandToHistory = jest.fn();

jest.mock('@core/app/svgedit/history/undoManager', () => ({
  addCommandToHistory: (...args: unknown[]) => mockAddCommandToHistory(...args),
}));

import { NAME_ATTRIBUTE, NAME_LIMIT, RENAMEABLE_TAGS, renameObject } from './commands';

// what undo needs from the legacy svgedit globals: no transform to re-centre
Object.assign(window.svgedit, {
  transformlist: { getTransformList: () => ({ numberOfItems: 0 }), removeElementFromListMap: jest.fn() },
  utilities: { ...window.svgedit.utilities, getRotationAngleFromTransformList: () => 0 },
});

const makeText = () => {
  document.body.innerHTML = `
    <svg xmlns="http://www.w3.org/2000/svg">
      <text id="svg_3" x="1" y="2"><title>Old title</title><tspan>Front plate</tspan></text>
    </svg>`;

  return document.getElementById('svg_3')!;
};

describe('renameObject', () => {
  beforeEach(() => jest.clearAllMocks());

  test('sets a trimmed name as one undo step and keeps the text, ID, title and geometry', () => {
    const text = makeText();
    const before = text.outerHTML;

    expect(renameObject(text, '  前面板 & <plate>  ')).toBe(true);
    expect(text.getAttribute(NAME_ATTRIBUTE)).toBe('前面板 & <plate>');
    expect(text.textContent).toContain('Front plate');
    expect(text.querySelector('title')!.textContent).toBe('Old title');
    expect(text.id).toBe('svg_3');
    expect(text.getAttribute('x')).toBe('1');
    expect(mockAddCommandToHistory).toHaveBeenCalledTimes(1);

    // undo puts back the absence of a name exactly
    mockAddCommandToHistory.mock.calls[0][0].unapply();
    expect(text.outerHTML).toBe(before);
    mockAddCommandToHistory.mock.calls[0][0].apply();
    expect(text.getAttribute(NAME_ATTRIBUTE)).toBe('前面板 & <plate>');
  });

  test('a blank value clears the name; an unchanged one adds no history', () => {
    const text = makeText();

    renameObject(text, 'Plate');
    mockAddCommandToHistory.mockClear();

    expect(renameObject(text, 'Plate')).toBe(false);
    expect(mockAddCommandToHistory).not.toHaveBeenCalled();

    expect(renameObject(text, '   ')).toBe(true);
    expect(text.hasAttribute(NAME_ATTRIBUTE)).toBe(false);
    expect(renameObject(text, '')).toBe(false);
  });

  test(`accepts ${NAME_LIMIT} code points and refuses one more`, () => {
    const text = makeText();
    const emoji = '😀';

    expect(renameObject(text, emoji.repeat(NAME_LIMIT + 1))).toBe(false);
    expect(text.hasAttribute(NAME_ATTRIBUTE)).toBe(false);
    expect(renameObject(text, emoji.repeat(NAME_LIMIT))).toBe(true);
  });
});

// sanitizeSvg runs when a file is opened and drops attributes a tag does not list: a name would
// work for the session and vanish on reopening
test('every renameable tag keeps its name through the sanitizer', () => {
  const sanitize = fs.readFileSync(path.join(__dirname, '../../../../../public/js/lib/svgeditor/sanitize.js'), 'utf8');
  const list = (tag: string) => {
    const start = sanitize.indexOf(`\n    ${tag}: [`);

    return sanitize.slice(start, sanitize.indexOf('\n    ],', start));
  };

  expect(RENAMEABLE_TAGS.filter((tag) => !list(tag).includes(`'${NAME_ATTRIBUTE}'`))).toEqual([]);
});
