import React, { useDeferredValue, useMemo, useState } from 'react';

import { Button, Input } from 'antd';

import en from '@core/app/lang/en';
import useI18n from '@core/helpers/useI18n';

import styles from './review.module.scss';

const pageSize = 16384;

function pretty(value: string) {
  // Bound both input and nesting before indenting JSON for human reading.
  if (value.length > 100000 || !(value.startsWith('{') || value.startsWith('['))) return value;

  try {
    const parsed = JSON.parse(value);
    let depth = 0;

    // Brackets inside string values must not cancel out actual nesting.
    for (const token of value.matchAll(/"(?:[^"\\]|\\.)*"|[[\]{}]/g)) {
      if (token[0].startsWith('"')) continue;

      depth += token[0] === '[' || token[0] === '{' ? 1 : -1;

      if (depth > 32) return value;
    }

    return JSON.stringify(parsed, null, 2);
  } catch {
    return value;
  }
}

interface ValueProps {
  name: string;
  query: string;
  value: string;
}

function Value({ name, query, value }: ValueProps) {
  const { buttons } = useI18n();
  const [offset, setOffset] = useState(0);
  const text = useMemo(() => (query ? value : pretty(value)), [value, query]);
  const match = query && text.includes(query) ? query : '';
  const position = match ? text.indexOf(match, offset) : offset;
  const start = match ? Math.max(0, position - 200) : offset;
  const end = start + pageSize;
  const previous = match ? (position === 0 ? -1 : text.lastIndexOf(match, position - 1)) : offset - pageSize;
  const next = match ? text.indexOf(match, position + match.length) : end;

  return (
    <div className={styles.value}>
      <div className={styles.paging}>
        <strong>{name}</strong>
        <span>
          {text ? start + 1 : 0}–{Math.min(end, text.length)} / {text.length}
        </span>
        <Button disabled={previous < 0} onClick={() => setOffset(previous)} size="small">
          {buttons.back}
        </Button>
        <Button disabled={next < 0 || next >= text.length} onClick={() => setOffset(next)} size="small">
          {buttons.next}
        </Button>
      </div>
      <pre key={position} tabIndex={0}>
        {text.slice(start, position)}
        {match && <mark>{match}</mark>}
        {text.slice(position + match.length, end)}
      </pre>
    </div>
  );
}

interface SectionsProps {
  data: Map<string, string>;
  initial?: string;
}

export default function Sections({ data, initial }: SectionsProps) {
  const t = useI18n().bug_report_review ?? en.bug_report_review!;
  const [selected, setSelected] = useState(initial);
  const [entry, setEntry] = useState('');
  const query = useDeferredValue(entry);
  const keys = useMemo(
    () =>
      [...data.keys()].filter(
        (name) => name.toLowerCase().includes(query.toLowerCase()) || data.get(name)!.includes(query),
      ),
    [data, query],
  );
  const name = selected && keys.includes(selected) ? selected : keys[0];

  return (
    <>
      <Input
        allowClear
        aria-label={t.filter}
        maxLength={256}
        onChange={(e) => setEntry(e.target.value)}
        placeholder={t.filter}
        value={entry}
      />
      <div className={styles.browser}>
        <div className={styles.keys}>
          {keys.map((key) => (
            <button aria-pressed={name === key} key={key} onClick={() => setSelected(key)} type="button">
              {key}
            </button>
          ))}
        </div>
        {name ? (
          <Value key={JSON.stringify([name, query])} name={name} query={query} value={data.get(name)!} />
        ) : (
          t.no_match
        )}
      </div>
    </>
  );
}
