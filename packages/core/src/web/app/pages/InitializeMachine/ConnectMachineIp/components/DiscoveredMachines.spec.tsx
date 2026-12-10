import React from 'react';

import { act, fireEvent, render } from '@testing-library/react';

import i18n from '@core/helpers/i18n';

const mockRegister = jest.fn();
let mockDiscoverCallback: (devices: unknown[]) => void = () => {};

jest.mock('@core/helpers/api/discover', () => ({
  discoverManager: {
    register: (id: string, callback: (devices: unknown[]) => void) => {
      mockRegister(id);
      mockDiscoverCallback = callback;

      return jest.fn();
    },
  },
}));

import DiscoveredMachines from './DiscoveredMachines';

const tIp = i18n.lang.initialize.connect_machine_ip;
const a = { ipaddr: '192.168.1.10', model: 'fbb2', name: 'Machine A', uuid: 'a' };
const b = { ipaddr: '192.168.1.11', model: 'ado1', name: 'Machine B', uuid: 'b' };
const c = { ipaddr: '192.168.1.12', model: 'fbm1', name: 'Machine C', uuid: 'c' };

const getNames = (container: HTMLElement) =>
  [...container.querySelectorAll('li button span:first-child')].map(({ textContent }) => textContent);

describe('test DiscoveredMachines', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  test('keeps the first-seen order and one row per machine', () => {
    const { container } = render(<DiscoveredMachines onSelect={jest.fn()} />);

    act(() => mockDiscoverCallback([b, a]));
    expect(getNames(container)).toEqual(['Machine B', 'Machine A']);

    act(() => mockDiscoverCallback([c, a, b, { ...a, ipaddr: '192.168.1.99' }]));
    expect(getNames(container)).toEqual(['Machine B', 'Machine A', 'Machine C']);
    expect(container.querySelectorAll('li')).toHaveLength(3);
  });

  test('reports how many machines it lists', () => {
    const onCountChange = jest.fn();

    render(<DiscoveredMachines onCountChange={onCountChange} onSelect={jest.fn()} />);
    expect(onCountChange).toHaveBeenLastCalledWith(0);

    act(() => mockDiscoverCallback([a, b]));
    expect(onCountChange).toHaveBeenLastCalledWith(2);

    act(() => mockDiscoverCallback([]));
    expect(onCountChange).toHaveBeenLastCalledWith(0);
  });

  test('on the address page lists any non-Promark machine, uncapped and without a description', () => {
    const { container, getByText } = render(<DiscoveredMachines onSelect={jest.fn()} />);

    act(() =>
      mockDiscoverCallback([
        { ...a, model: 'unknown-model' },
        { ...b, model: 'fpm1' },
      ]),
    );
    expect(mockRegister).toHaveBeenCalledWith('connect-machine-ip-list');
    expect(getByText('Machine A')).toBeInTheDocument();
    expect(container.querySelector('ul')).not.toHaveClass('capped');
    expect(getByText('Machine A').closest('button')).not.toHaveAttribute('aria-describedby');
  });

  test('in the model picker lists only known work areas, capped, and says picking tests the connection', () => {
    const onSelect = jest.fn();
    const { container, getByRole, queryByText } = render(<DiscoveredMachines inModelPicker onSelect={onSelect} />);

    act(() => mockDiscoverCallback([{ ...a, model: 'unknown-model' }, { ...b, model: 'fpm1' }, c]));
    expect(mockRegister).toHaveBeenCalledWith('select-machine-model-list');
    expect(queryByText('Machine A')).not.toBeInTheDocument();
    expect(queryByText('Machine B')).not.toBeInTheDocument();
    expect(container.querySelector('ul')).toHaveClass('capped');

    const row = getByRole('button', { description: tIp.test_connection, name: `Machine C ${c.ipaddr}` });

    fireEvent.click(row);
    expect(onSelect).toHaveBeenCalledWith(c);
  });

  test('moves focus to the next row, else the previous, else hands it back, when the focused machine is gone', () => {
    const onFocusLost = jest.fn();
    const { getByText } = render(<DiscoveredMachines onFocusLost={onFocusLost} onSelect={jest.fn()} />);
    const focusRow = (name: string) => act(() => getByText(name).closest('button')!.focus());

    act(() => mockDiscoverCallback([a, b, c]));

    focusRow('Machine B');
    act(() => mockDiscoverCallback([a, c]));
    expect(document.activeElement).toBe(getByText('Machine C').closest('button'));

    act(() => mockDiscoverCallback([a]));
    expect(document.activeElement).toBe(getByText('Machine A').closest('button'));

    act(() => mockDiscoverCallback([]));
    expect(onFocusLost).toHaveBeenCalledTimes(1);
  });

  test('leaves focus alone when a row that is not focused disappears', () => {
    const { getByText } = render(<DiscoveredMachines onSelect={jest.fn()} />);

    act(() => mockDiscoverCallback([a, b]));
    act(() => getByText('Machine A').closest('button')!.focus());
    act(() => mockDiscoverCallback([a]));
    expect(document.activeElement).toBe(getByText('Machine A').closest('button'));
  });
});
