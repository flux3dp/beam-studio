import React from 'react';

import { act, render } from '@testing-library/react';

import { setStorage } from '@core/app/stores/storageStore';

jest.mock('@core/helpers/hooks/useDeviceList', () => ({ useDeviceList: () => [] }));
jest.mock('@core/app/components/beambox/TopBar/contexts/TopBarController', () => ({
  getSelectedDevice: () => undefined,
}));
jest.mock(
  '@core/app/widgets/AntdSelect',
  () =>
    ({ options }: { options: Array<{ options: Array<{ label: string }> }> }) => (
      <ul>
        {options
          .flatMap((group) => group.options)
          .map(({ label }) => (
            <li key={label}>{label}</li>
          ))}
      </ul>
    ),
);

import { useMaintenanceStore } from '../useMaintenanceStore';

import MachineSelect from './MachineSelect';

describe('MachineSelect', () => {
  it('keeps the guide on the original machine if discovery loses it until the user exits', () => {
    const store = useMaintenanceStore;
    const original = { key: 'S01', model: 'fbm2' as const, uuid: 'bm2' };

    store.getState().setGuide(original);
    setStorage('maintenance-records', {
      FBB2TEST0008: { machineKey: 'FBB2TEST0008', model: 'fbb2', nickname: 'Lab', tasks: {} },
    });
    render(<MachineSelect />);
    expect(store.getState().selection).toEqual(original);
    act(() => store.getState().setGuide());
    expect(store.getState().selection?.key).toBe('FBB2TEST0008');
  });
  it('tells two saved machines with the same name apart by their key suffix, and keeps both', () => {
    setStorage('maintenance-records', {
      FBB2TEST0008: { machineKey: 'FBB2TEST0008', model: 'fbb2', nickname: 'Lab', tasks: {} },
      FBB2TEST0009: { machineKey: 'FBB2TEST0009', model: 'fbb2', nickname: 'Lab', tasks: {} },
      HEXATEST0001: { machineKey: 'HEXATEST0001', model: 'fhexa1', nickname: 'Shop', tasks: {} },
    });

    const { getByText } = render(<MachineSelect />);

    expect(getByText('Lab (0008) — Beambox II')).toBeInTheDocument();
    expect(getByText('Lab (0009) — Beambox II')).toBeInTheDocument();
    expect(getByText('Shop — HEXA')).toBeInTheDocument();
  });
});
