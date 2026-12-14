import { File as NodeFile } from 'node:buffer';

import React from 'react';

import { fireEvent, render, screen, within } from '@testing-library/react';

jest.mock('@core/app/constants/workarea-constants', () => ({
  workareaConstants: { fbm1: { label: 'beamo' } },
  workAreaSet: new Set(['fbm1']),
}));

import type { Report } from '@core/helpers/bug-report/review';

import BugReportReview from '.';
import { Diagnostics } from './Summary';
import { safeSummary } from './summaryText';

const report = [
  '======::storage::======',
  'beambox-preference={"model":"fbm1","path-engine":"swiftray"}',
  'setting1=<img src="x" onerror="alert(1)">',
  'recent_files=["/Users/example/private"]',
  'last-installed-version=192.0.2.1',
  '======::backend::======',
  'Traceback (most recent call last):',
  '  File "/Users/example/private", line 9',
  'ValueError: <script>bad()</script>',
  '======::ws::======',
  '["' + 'a'.repeat(30000) + 'last-hit"]',
].join('\n');

it('displays inert, searchable text, groups errors and copies only diagnostic codes', async () => {
  const onClose = jest.fn();
  const file = new NodeFile([report], '/private/path/report.txt') as unknown as File;
  const writeText = jest.fn();

  Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText } });
  render(<BugReportReview file={file} onClose={onClose} />);
  expect(await screen.findByText('beamo · fbm1')).toBeInTheDocument();
  expect(screen.getByText('report.txt')).toBeInTheDocument();
  expect(screen.queryByText('/private/path/')).toBeNull();
  fireEvent.click(screen.getByRole('button', { name: 'Copy summary' }));
  expect(writeText).toHaveBeenCalledWith(expect.stringContaining('Configured model fbm1'));
  expect(writeText.mock.calls[0][0]).not.toMatch(/192\.0|Users|bad|private|alert/);
  expect(await screen.findByText('Summary copied')).toBeInTheDocument();

  fireEvent.click(screen.getByRole('tab', { name: /Operations/ }));

  const panel = () => within(screen.getByRole('tabpanel'));

  fireEvent.click(panel().getByText('ValueError'));
  expect(panel().getByText(/<script>bad/)).toBeInTheDocument();
  fireEvent.click(screen.getByRole('tab', { name: /Settings/ }));
  fireEvent.change(panel().getByRole('textbox'), { target: { value: 'setting1' } });
  expect(await panel().findByText(/<img src/)).toBeInTheDocument();
  expect(document.querySelector('img[src="x"],script')).toBeNull();
  fireEvent.click(screen.getByRole('tab', { name: /Logs/ }));
  fireEvent.change(panel().getByRole('textbox'), { target: { value: 'last-hit' } });
  expect(await panel().findByText('last-hit')).toBeInTheDocument();
  fireEvent.click(screen.getByText('Close'));
  expect(onClose).toHaveBeenCalledTimes(1);
});

it('distinguishes final progress from the actual completion signal', () => {
  const sample = { at: 95000, percent: 100, source: 'discovery', status: 'running' };
  const parsed = {
    app: { version: '' },
    events: [],
    hints: [],
    issues: [],
    jobProgress: { acceptedAt: 5000, lastChangedAt: 35000, samples: [sample], status: 'running' },
    model: '',
    preference: '',
  } as Report;
  const { rerender } = render(<Diagnostics report={parsed} />);

  expect(screen.getByText('Awaiting completion signal')).toBeInTheDocument();
  expect(screen.getByText('1970-01-01 00:00:35')).toBeInTheDocument();
  expect(safeSummary(parsed)).toContain('90s discovery running 100%');
  rerender(<Diagnostics report={{ ...parsed, jobProgress: { ...parsed.jobProgress!, status: 'completed' } }} />);
  expect(screen.queryByText('Awaiting completion signal')).not.toBeInTheDocument();
});

it('keeps unsupported input out of the review tabs', async () => {
  const file = new NodeFile(['notes'], 'unrelated.txt') as unknown as File;

  render(<BugReportReview file={file} onClose={jest.fn()} />);
  expect(await screen.findByText(/not a readable Beam Studio/)).toBeInTheDocument();
  expect(screen.queryByRole('tab')).toBeNull();
});
