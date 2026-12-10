import React from 'react';

import { render } from '@testing-library/react';

const mockUseMaintenanceData = jest.fn();

jest.mock('../useMaintenanceData', () => ({
  useMaintenanceData: () => mockUseMaintenanceData(),
}));

jest.mock('../useAllClearEdge', () => ({ useAllClearEdge: jest.fn() }));
jest.mock('./MachineSelect', () => () => <div>MachineSelect</div>);

const mockIsWeb = jest.fn();

jest.mock('@core/helpers/is-web', () => () => mockIsWeb());

import Header from './Header';

const MARKED = { tasks: { chassis: { lastDoneAt: '2026-12-01T00:00:00.000Z', lastResult: 'done' } } };
const FIRST_USE = 'Nothing recorded yet. Mark a task Done or Checked to start tracking it.';

const DESKTOP_NOTE = 'Maintenance records are saved only in Beam Studio on this computer.';
const WEB_NOTE = 'Maintenance records are saved only in this browser on this device.';

describe('Maintenance checklist Header storage note', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  test.each([
    ['without a record', null],
    ['with a record', { tasks: {} }],
  ])('desktop, %s: says the records stay on this computer', (_, record) => {
    mockIsWeb.mockReturnValue(false);
    mockUseMaintenanceData.mockReturnValue({ health: { allOk: false, ok: 0, total: 6 }, record });

    const { getByText, queryByText } = render(<Header />);

    expect(getByText(DESKTOP_NOTE)).toBeInTheDocument();
    expect(queryByText(WEB_NOTE)).not.toBeInTheDocument();
  });

  test.each([
    ['without a record', null],
    ['with a record', { tasks: {} }],
  ])('web, %s: says the records stay in this browser', (_, record) => {
    mockIsWeb.mockReturnValue(true);
    mockUseMaintenanceData.mockReturnValue({ health: { allOk: false, ok: 0, total: 6 }, record });

    const { getByText, queryByText } = render(<Header />);

    expect(getByText(WEB_NOTE)).toBeInTheDocument();
    expect(queryByText(DESKTOP_NOTE)).not.toBeInTheDocument();
  });

  test('the note comes last in the header, after the intro hint', () => {
    mockIsWeb.mockReturnValue(false);
    mockUseMaintenanceData.mockReturnValue({ health: { allOk: false, ok: 0, total: 6 }, record: null });

    const { container } = render(<Header />);
    const header = container.firstElementChild!;

    expect(header.lastElementChild).toHaveTextContent(DESKTOP_NOTE);
  });
});

// design-tokens-and-dark-mode PRD, rollout step 1: the ring keeps exactly its two present stroke colours
describe('Maintenance checklist Header health ring colour', () => {
  const getRingStroke = (container: HTMLElement): null | string => {
    const path = container.querySelector<SVGElement>('.ant-progress-circle-path');

    return path?.style.stroke || path?.getAttribute('stroke') || null;
  };

  beforeEach(() => {
    jest.clearAllMocks();
    mockIsWeb.mockReturnValue(false);
  });

  test('green when every essential task is up to date', () => {
    mockUseMaintenanceData.mockReturnValue({ health: { allOk: true, ok: 6, total: 6 }, record: MARKED });

    const { container } = render(<Header />);

    expect(getRingStroke(container)).toBe('#4fbb30');
  });

  test('blue while some essential task is due', () => {
    mockUseMaintenanceData.mockReturnValue({ health: { allOk: false, ok: 2, total: 6 }, record: MARKED });

    const { container } = render(<Header />);

    expect(getRingStroke(container)).toBe('#1890ff');
  });
});

// 52-5: a machine with nothing marked shows how tracking starts instead of a 0/N score
describe('Maintenance checklist Header first-use state', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockIsWeb.mockReturnValue(false);
  });

  test.each([
    ['no record', undefined],
    ['a record with observed usage only', { tasks: {}, usage: { completedJobs: 3 } }],
    ['a task with usage baselines but never marked', { tasks: { chassis: { usage: { jobsBaseline: 0 } } } }],
  ])('%s: shows the first-use sentence and no score', (_, record) => {
    mockUseMaintenanceData.mockReturnValue({ health: { allOk: false, ok: 0, total: 6 }, record });

    const { container, getByText, queryByText } = render(<Header />);

    expect(getByText(FIRST_USE)).toBeInTheDocument();
    expect(queryByText('Essential health')).not.toBeInTheDocument();
    expect(container.querySelector('.ant-progress')).toBeNull();
  });

  test('once any task is marked, the score comes back unchanged', () => {
    mockUseMaintenanceData.mockReturnValue({ health: { allOk: false, ok: 1, total: 6 }, record: MARKED });

    const { getByText, queryByText } = render(<Header />);

    expect(queryByText(FIRST_USE)).not.toBeInTheDocument();
    expect(getByText('1/6')).toBeInTheDocument();
    expect(getByText('Essential health')).toBeInTheDocument();
  });
});
