import React from 'react';

import { act, fireEvent, render } from '@testing-library/react';

const mockPopUp = jest.fn();

jest.mock('@core/app/actions/alert-caller', () => ({ popUp: (...args: any[]) => mockPopUp(...args) }));

const mockStorage: Record<string, any> = {};

jest.mock('@core/implementations/storage', () => ({ get: (key: string) => mockStorage[key] }));

const mockDevices = jest.fn();

jest.mock('@core/helpers/hooks/useDeviceList', () => ({ useDeviceList: () => mockDevices() }));
jest.mock('../../shared/components/SettingSelect');
jest.mock('../../shared/components/SettingFormItem');
jest.mock('../../shared/components/SettingSwitch');

let mockUuidCount = 0;

// unique ids per ip row: the global uuid mock gives every row the same id
jest.mock('uuid', () => ({ v4: () => `mock-uuid-${(mockUuidCount += 1)}` }));

import { useSettingStore } from '../../shared/hooks/useSettingStore';

import Connection from '.';

const getInputs = (container: HTMLElement) =>
  Array.from(container.querySelectorAll('#connect-ip-list input')) as HTMLInputElement[];

describe('test Connection', () => {
  const setWarnings = jest.fn();
  let warnings: Record<string, string>;

  beforeEach(() => {
    jest.clearAllMocks();
    mockUuidCount = 0;
    mockStorage['poke-ip-addr'] = '192.168.2.2';
    mockStorage.guessing_poke = true;
    mockStorage.auto_connect = true;
    mockDevices.mockReturnValue([]);
    warnings = {};
    setWarnings.mockImplementation((updater) => {
      warnings = typeof updater === 'function' ? updater(warnings) : updater;
    });
  });

  test('renders the list with labelled fields', () => {
    const { container, getByLabelText } = render(<Connection setWarnings={setWarnings} />);

    expect(container).toMatchSnapshot();
    expect(getByLabelText('Machine IP address 1')).toHaveValue('192.168.2.2');
  });

  test('keeps one editable blank row after all machine addresses were cleared', () => {
    mockStorage['poke-ip-addr'] = '';

    const { container } = render(<Connection setWarnings={setWarnings} />);

    expect(getInputs(container)).toHaveLength(1);
    expect(getInputs(container)[0]).toHaveValue('');
  });

  test('keeps the add button in place until the click moves focus to the new row', () => {
    const { getByRole } = render(<Connection setWarnings={setWarnings} />);
    const add = getByRole('button', { name: 'Add IP address' });

    expect(fireEvent.mouseDown(add)).toBe(false);
    fireEvent.click(add);
    expect(getByRole('textbox', { name: 'Machine IP address 2' })).toHaveFocus();
  });

  test('an invalid address stays as typed, is marked, and blocks Apply until fixed', () => {
    const { container, getByRole, queryByRole } = render(<Connection setWarnings={setWarnings} />);
    const [input] = getInputs(container);

    fireEvent.change(input, { target: { value: '192.168.1111.111' } });
    // no error while typing
    expect(queryByRole('alert')).toBeNull();
    fireEvent.blur(input);

    expect(mockPopUp).not.toHaveBeenCalled();
    expect(input).toHaveValue('192.168.1111.111');
    expect(input).toHaveAttribute('aria-invalid', 'true');
    expect(getByRole('alert')).toHaveTextContent('Invalid IP address format');
    expect(input).toHaveAccessibleDescription('Invalid IP address format');
    expect(warnings).toEqual({ 'ip-mock-uuid-1': 'Invalid IP address format' });
    // the invalid text is not staged
    expect(useSettingStore.getState().configChanges['poke-ip-addr']).toBe('');

    // still wrong: error stays
    fireEvent.change(input, { target: { value: '192.168.111.' } });
    expect(getByRole('alert')).toBeInTheDocument();

    // fixed: error and warning go at once, without blur
    fireEvent.change(input, { target: { value: '192.168.111.111' } });
    expect(queryByRole('alert')).toBeNull();
    expect(input).not.toHaveAttribute('aria-invalid');
    expect(warnings).toEqual({});
    expect(useSettingStore.getState().configChanges['poke-ip-addr']).toBe('192.168.111.111');
  });

  test('Enter checks the address too', () => {
    const { container, getByRole } = render(<Connection setWarnings={setWarnings} />);
    const [input] = getInputs(container);

    fireEvent.change(input, { target: { value: 'abc' } });
    fireEvent.keyDown(input, { key: 'Enter', keyCode: 13 });
    expect(getByRole('alert')).toBeInTheDocument();
  });

  test('stages each machine address once, in first-entry order', () => {
    const { container, getByRole } = render(<Connection setWarnings={setWarnings} />);

    for (const value of ['192.168.2.3', '192.168.2.2']) {
      fireEvent.click(getByRole('button', { name: 'Add IP address' }));

      const input = getInputs(container).at(-1)!;

      fireEvent.change(input, { target: { value } });
      fireEvent.blur(input);
    }
    expect(useSettingStore.getState().configChanges['poke-ip-addr']).toBe('192.168.2.2,192.168.2.3');
  });

  test('a valid address is staged, blank rows are left out', () => {
    const { container, getByRole } = render(<Connection setWarnings={setWarnings} />);

    fireEvent.click(getByRole('button', { name: 'Add IP address' }));

    const inputs = getInputs(container);

    expect(inputs).toHaveLength(2);
    expect(document.activeElement).toBe(inputs[1]);
    fireEvent.blur(inputs[1]);
    fireEvent.change(inputs[0], { target: { value: '192.168.3.3' } });
    fireEvent.blur(inputs[0]);
    expect(useSettingStore.getState().configChanges['poke-ip-addr']).toBe('192.168.3.3');
    expect(warnings).toEqual({});
  });

  test('removing a row drops only its warning', () => {
    mockStorage['poke-ip-addr'] = '192.168.1.1,192.168.1.2';

    const { container, getByRole } = render(<Connection setWarnings={setWarnings} />);
    const removeButton = getByRole('button', { name: 'Remove IP address' });

    fireEvent.click(getByRole('button', { name: 'Add IP address' }));

    let inputs = getInputs(container);

    fireEvent.change(inputs[0], { target: { value: 'bad' } });
    fireEvent.blur(inputs[0]);
    fireEvent.focus(inputs[2]);
    fireEvent.change(inputs[2], { target: { value: 'worse' } });
    fireEvent.blur(inputs[2]);
    expect(Object.keys(warnings)).toEqual(['ip-mock-uuid-1', 'ip-mock-uuid-3']);

    // removes the last focused row
    fireEvent.click(removeButton);
    inputs = getInputs(container);
    expect(inputs.map((i) => i.value)).toEqual(['bad', '192.168.1.2']);
    expect(Object.keys(warnings)).toEqual(['ip-mock-uuid-1']);
    expect(useSettingStore.getState().configChanges['poke-ip-addr']).toBe('192.168.1.2');

    // with one row left the button is disabled and focus goes to the field
    fireEvent.click(removeButton);
    inputs = getInputs(container);
    expect(inputs).toHaveLength(1);
    expect(removeButton).toBeDisabled();
    expect(document.activeElement).toBe(inputs[0]);
  });

  test('an address that discovery sees shows which machine it is', () => {
    mockDevices.mockReturnValue([
      { ipaddr: '192.168.2.2', model: 'ado1', name: 'Workshop', serial: 'A', uuid: 'a' },
      { ipaddr: '192.168.9.9', model: 'fbm1', name: 'Twin 1', serial: 'B', uuid: 'b' },
      { ipaddr: '192.168.9.9', model: 'fbm1', name: 'Twin 2', serial: 'C', uuid: 'c' },
    ]);
    mockStorage['poke-ip-addr'] = '192.168.2.2,192.168.9.9,192.168.7.7';

    const { container, getByLabelText } = render(<Connection setWarnings={setWarnings} />);

    expect(getByLabelText('Machine IP address 1')).toHaveAccessibleDescription('Workshop (Ador)');
    // ambiguous or unknown: nothing
    expect(getByLabelText('Machine IP address 2')).not.toHaveAttribute('aria-describedby');
    expect(getByLabelText('Machine IP address 3')).not.toHaveAttribute('aria-describedby');
    expect(container).not.toHaveTextContent('Twin');
  });

  test('the draft survives switching category and back', () => {
    const { container, unmount } = render(<Connection setWarnings={setWarnings} />);
    const [input] = getInputs(container);

    fireEvent.change(input, { target: { value: 'not-an-ip' } });
    fireEvent.blur(input);
    unmount();

    const { container: again, getByRole } = render(<Connection setWarnings={setWarnings} />);

    expect(getInputs(again)[0]).toHaveValue('not-an-ip');
    expect(getByRole('alert')).toBeInTheDocument();
  });

  test('switches still stage their values', () => {
    const { container } = render(<Connection setWarnings={setWarnings} />);
    const switchControls = container.querySelectorAll('.switch-control');

    act(() => {
      fireEvent.click(switchControls[0]);
      fireEvent.click(switchControls[1]);
    });
    expect(useSettingStore.getState().configChanges).toEqual({ auto_connect: false, guessing_poke: false });
  });
});
