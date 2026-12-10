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
