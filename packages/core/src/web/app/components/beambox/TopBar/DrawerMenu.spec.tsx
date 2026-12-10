import React from 'react';

import { fireEvent, render } from '@testing-library/react';

import type { IDeviceInfo } from '@core/interfaces/IDevice';

import type { MenuNode } from './useMenuData';

const mockUseMenuData = jest.fn();

jest.mock('./useMenuData', () => ({
  __esModule: true,
  default: (...args: any[]) => mockUseMenuData(...args),
}));

const mockEmit = jest.fn();

jest.mock('@core/helpers/eventEmitterFactory', () => ({
  createEventEmitter: () => ({ emit: mockEmit }),
}));

jest.mock('@core/helpers/is-web', () => () => true);

import DrawerMenu from './DrawerMenu';

const makeMachine = (name: string, serial: string): MenuNode => {
  const device = { name, serial, uuid: `uuid-${serial}` } as IDeviceInfo;

  return {
    children: [{ device, id: 'DASHBOARD', label: 'Dashboard', type: 'item' }],
    device,
    id: serial,
    label: name,
    type: 'submenu',
  };
};

const makeMenu = (machines: MenuNode[]): MenuNode[] => [
  {
    children: [
      { id: 'ADD_NEW_MACHINE', label: 'Add or Set Up a Machine', type: 'item' },
      { id: 'NETWORK_TESTING', label: 'Network Test', type: 'item' },
      ...(machines.length ? [{ type: 'divider' as const }] : []),
      ...machines,
    ],
    label: 'Machines',
    type: 'submenu',
  },
];

describe('DrawerMenu', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  test('a reordered machine list keeps the machine being browsed', () => {
    const alpha = makeMachine('Alpha', 'SA');
    const beta = makeMachine('Beta', 'SB');

    mockUseMenuData.mockReturnValue(makeMenu([alpha, beta]));

    const { getByTestId, getByText, queryByText, rerender } = render(<DrawerMenu />);

    fireEvent.click(getByTestId('drawer-menu-trigger'));
    fireEvent.click(getByText('Machines'));
    fireEvent.click(getByText('Beta'));
    expect(getByText('Dashboard')).toBeInTheDocument();

    // Alpha disappears, Beta moves up to Alpha's former row
    mockUseMenuData.mockReturnValue(makeMenu([makeMachine('Beta', 'SB'), makeMachine('Gamma', 'SG')]));
    rerender(<DrawerMenu />);

    expect(getByText('Beta')).toBeInTheDocument();
    expect(getByText('Dashboard')).toBeInTheDocument();
    expect(queryByText('Gamma')).not.toBeInTheDocument();
  });

  test('the machine being browsed disappears: back to the machine list, nothing dispatched', () => {
    mockUseMenuData.mockReturnValue(makeMenu([makeMachine('Alpha', 'SA'), makeMachine('Beta', 'SB')]));

    const { getByTestId, getByText, queryByText, rerender } = render(<DrawerMenu />);

    fireEvent.click(getByTestId('drawer-menu-trigger'));
    fireEvent.click(getByText('Machines'));
    fireEvent.click(getByText('Beta'));
    expect(getByText('Dashboard')).toBeInTheDocument();

    mockUseMenuData.mockReturnValue(makeMenu([makeMachine('Alpha', 'SA')]));
    rerender(<DrawerMenu />);

    expect(queryByText('Dashboard')).not.toBeInTheDocument();
    expect(getByText('Alpha')).toBeInTheDocument();
    expect(getByText('Network Test')).toBeInTheDocument();
    expect(mockEmit).not.toHaveBeenCalled();
  });
});
