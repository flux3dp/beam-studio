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
    mockUseMaintenanceData.mockReturnValue({ health: { allOk: true, ok: 6, total: 6 }, record: { tasks: {} } });

    const { container } = render(<Header />);

    expect(getRingStroke(container)).toBe('#4fbb30');
  });

  test('blue while some essential task is due', () => {
    mockUseMaintenanceData.mockReturnValue({ health: { allOk: false, ok: 2, total: 6 }, record: { tasks: {} } });

    const { container } = render(<Header />);

    expect(getRingStroke(container)).toBe('#1890ff');
  });
});
