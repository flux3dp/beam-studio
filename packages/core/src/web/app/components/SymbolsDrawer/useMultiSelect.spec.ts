import type React from 'react';

import { act, renderHook } from '@testing-library/react';

import useMultiSelect from './useMultiSelect';

const click = (keys: Partial<Pick<React.MouseEvent, 'ctrlKey' | 'metaKey' | 'shiftKey'>> = {}) =>
  ({ ctrlKey: false, metaKey: false, shiftKey: false, ...keys }) as React.MouseEvent;

const ids = ['a', 'b', 'c', 'd', 'e'];

const setup = (initialIds = ids) =>
  renderHook(({ list }) => useMultiSelect(list), { initialProps: { list: initialIds } });

const selectedOf = (result: { current: ReturnType<typeof useMultiSelect> }) =>
  Array.from(result.current.selected).sort();

describe('test useMultiSelect', () => {
  test('starts with nothing selected', () => {
    const { result } = setup();

    expect(result.current.selected.size).toBe(0);
  });

  test('a plain click selects only that item', () => {
    const { result } = setup();

    act(() => result.current.onItemClick('b', click()));
    act(() => result.current.onItemClick('d', click()));

    expect(selectedOf(result)).toEqual(['d']);
  });

  test('a click without modifiers (the menu opener) selects only that item and sets the anchor', () => {
    const { result } = setup();

    act(() => result.current.onItemClick('a', click()));
    act(() => result.current.onItemClick('c', click({ ctrlKey: true })));
    act(() => result.current.onItemClick('e'));
    expect(selectedOf(result)).toEqual(['e']);

    act(() => result.current.onItemClick('c', click({ shiftKey: true })));
    expect(selectedOf(result)).toEqual(['c', 'd', 'e']);
  });

  test.each([
    ['Ctrl', { ctrlKey: true }],
    ['Cmd', { metaKey: true }],
  ])('%s+click toggles an item and keeps the rest', (_, keys) => {
    const { result } = setup();

    act(() => result.current.onItemClick('a', click()));
    act(() => result.current.onItemClick('c', click(keys)));
    expect(selectedOf(result)).toEqual(['a', 'c']);

    act(() => result.current.onItemClick('a', click(keys)));
    expect(selectedOf(result)).toEqual(['c']);
  });

  test('Shift+click selects the range from the last clicked item, in either direction', () => {
    const { result } = setup();

    act(() => result.current.onItemClick('b', click()));
    act(() => result.current.onItemClick('d', click({ shiftKey: true })));
    expect(selectedOf(result)).toEqual(['b', 'c', 'd']);

    // the anchor stays at b, so a second Shift+click replaces the range
    act(() => result.current.onItemClick('a', click({ shiftKey: true })));
    expect(selectedOf(result)).toEqual(['a', 'b']);
  });

  test('the anchor of a Shift range is the last Ctrl/Cmd+clicked item', () => {
    const { result } = setup();

    act(() => result.current.onItemClick('a', click()));
    act(() => result.current.onItemClick('d', click({ metaKey: true })));
    act(() => result.current.onItemClick('e', click({ shiftKey: true })));

    expect(selectedOf(result)).toEqual(['d', 'e']);
  });

  test('Shift+click without an anchor selects just that item', () => {
    const { result } = setup();

    act(() => result.current.onItemClick('c', click({ shiftKey: true })));

    expect(selectedOf(result)).toEqual(['c']);
  });

  test('Shift+click after the anchor disappeared selects just that item', () => {
    const { rerender, result } = setup();

    act(() => result.current.onItemClick('b', click()));
    rerender({ list: ['a', 'c', 'd', 'e'] });
    act(() => result.current.onItemClick('d', click({ shiftKey: true })));

    expect(selectedOf(result)).toEqual(['d']);
  });

  test('selectAll selects every item and clear selects none', () => {
    const { result } = setup();

    act(() => result.current.selectAll());
    expect(selectedOf(result)).toEqual(ids);

    act(() => result.current.clear());
    expect(result.current.selected.size).toBe(0);
  });

  test('drops selected ids that are no longer listed', () => {
    const { rerender, result } = setup();

    act(() => result.current.selectAll());
    rerender({ list: ['a', 'c'] });

    expect(selectedOf(result)).toEqual(['a', 'c']);
  });

  test('keeps the same selection object when nothing listed disappeared', () => {
    const { rerender, result } = setup();

    act(() => result.current.onItemClick('a', click()));

    const before = result.current.selected;

    rerender({ list: [...ids, 'f'] });

    expect(result.current.selected).toBe(before);
  });
});
