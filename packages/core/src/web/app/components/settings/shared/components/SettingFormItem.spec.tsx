import React from 'react';

import { act, fireEvent, render } from '@testing-library/react';

const mockUseIsMobile = jest.fn();
const mockOpen = jest.fn();

jest.mock('@core/implementations/browser', () => ({ open: (...args: any[]) => mockOpen(...args) }));

jest.mock('@core/app/stores/screenStore', () => ({ useIsMobile: () => mockUseIsMobile() }));

import SettingFormItem from './SettingFormItem';
import SettingSelect from './SettingSelect';
import SettingSwitch from './SettingSwitch';

describe('SettingFormItem', () => {
  beforeEach(() => {
    mockUseIsMobile.mockReturnValue(false);
  });

  test('shows the description under the label with its own id', () => {
    const { container, getByText } = render(
      <SettingFormItem description="What it does." id="row" label="Setting">
        <input />
      </SettingFormItem>,
    );

    expect(getByText('What it does.')).toHaveAttribute('id', 'row-description');
    expect(getByText('Setting')).toHaveAttribute('id', 'row-text');
    expect(container.querySelector('.stacked')).toBeNull();
  });

  test('renders no description element without one', () => {
    const { container } = render(
      <SettingFormItem id="row" label="Setting">
        <input />
      </SettingFormItem>,
    );

    expect(container.querySelector('#row-description')).toBeNull();
    expect(container.querySelector('.description')).toBeNull();
  });

  test('the switch is named by the label and described by the description', () => {
    const { getByRole } = render(
      <SettingSwitch checked={false} description="What it does." id="sw" label="Setting" onChange={jest.fn()} />,
    );
    const control = getByRole('switch');

    expect(control).toHaveAttribute('aria-labelledby', 'sw-label-text');
    expect(control).toHaveAttribute('aria-describedby', 'sw-label-description');
    expect(control).toHaveAccessibleName('Setting');
    expect(control).toHaveAccessibleDescription('What it does.');
  });

  test('a switch without description has no aria-describedby', () => {
    const { getByRole } = render(<SettingSwitch checked={false} id="sw" label="Setting" onChange={jest.fn()} />);

    expect(getByRole('switch')).not.toHaveAttribute('aria-describedby');
  });

  test('the select is described by the description', () => {
    const { getByRole } = render(
      <SettingSelect
        defaultValue="a"
        description="What it does."
        id="sel"
        label="Setting"
        onChange={jest.fn()}
        options={[{ label: 'A', value: 'a' }]}
      />,
    );
    const control = getByRole('combobox');

    expect(control).toHaveAccessibleName('Setting');
    expect(control).toHaveAccessibleDescription('What it does.');
  });

  test('on mobile, rows with a description and select rows stack; switch rows do not', () => {
    mockUseIsMobile.mockReturnValue(true);

    const { container: described } = render(
      <SettingFormItem description="What it does." id="a" label="A">
        <input />
      </SettingFormItem>,
    );
    const { container: plain } = render(<SettingSwitch checked={false} id="b" label="B" onChange={jest.fn()} />);
    const { container: select } = render(
      <SettingSelect defaultValue="a" id="c" label="C" onChange={jest.fn()} options={[{ label: 'A', value: 'a' }]} />,
    );
    // a switch with a description keeps its place at the end of the label line, like the one without
    const { container: describedSwitch, getByText } = render(
      <SettingSwitch checked={false} description="What the switch does." id="d" label="D" onChange={jest.fn()} />,
    );

    expect(described.querySelector('.stacked')).not.toBeNull();
    expect(plain.querySelector('.stacked')).toBeNull();
    expect(select.querySelector('.stacked')).not.toBeNull();
    expect(select.querySelector('.ant-select')).toHaveStyle({ width: '100%' });
    expect(describedSwitch.querySelector('.stacked')).toBeNull();
    expect(getByText('What the switch does.')).toBeInTheDocument();
  });
});

describe('SettingFormItem help', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockUseIsMobile.mockReturnValue(false);
  });

  test('a row without help has no help button', () => {
    const { queryByRole } = render(
      <SettingFormItem id="row" label="Setting">
        <span />
      </SettingFormItem>,
    );

    expect(queryByRole('button')).toBeNull();
  });

  test('a Help Center row opens help in place and leaves only from the link', () => {
    const onChange = jest.fn();
    const { getByRole, queryByRole } = render(
      <SettingSwitch checked={false} id="sw" label="Setting" onChange={onChange} url="https://help/article" />,
    );
    const button = getByRole('button', { name: 'Help for Setting' });

    expect(button).toHaveAttribute('aria-expanded', 'false');
    expect(queryByRole('button', { name: 'Visit Help Center' })).toBeNull();

    fireEvent.click(button);
    expect(button).toHaveAttribute('aria-expanded', 'true');
    expect(mockOpen).not.toHaveBeenCalled();
    expect(onChange).not.toHaveBeenCalled();

    const link = getByRole('button', { name: 'Visit Help Center' });

    const controlsId = button.getAttribute('aria-controls');

    if (!controlsId) throw new Error('Expected the help button to reference its open popover');

    expect(document.getElementById(controlsId)).toContainElement(link);
    expect(link).toHaveAccessibleDescription('Opens outside Beam Studio');

    fireEvent.click(link);
    expect(mockOpen).toHaveBeenCalledTimes(1);
    expect(mockOpen).toHaveBeenCalledWith('https://help/article');

    // a second activation closes it
    fireEvent.click(button);
    expect(button).toHaveAttribute('aria-expanded', 'false');
  });

  test('tooltip help shows its text on focus and describes the button', () => {
    const { getAllByText, getByRole } = render(
      <SettingFormItem id="row" label="Setting" tooltip="Some help.">
        <span />
      </SettingFormItem>,
    );
    const button = getByRole('button', { name: 'Help for Setting' });

    expect(button).toHaveAccessibleDescription('Some help.');

    fireEvent.focus(button);
    expect(button).toHaveAttribute('aria-expanded', 'true');
    expect(getAllByText('Some help.').length).toBe(2);
  });

  test('Escape closes only the help, not the dialog around it', () => {
    const onDialogKeyDown = jest.fn();
    const { getByRole } = render(
      <div onKeyDown={onDialogKeyDown}>
        <SettingFormItem id="row" label="Setting" url="https://help/article">
          <span />
        </SettingFormItem>
      </div>,
    );
    const button = getByRole('button', { name: 'Help for Setting' });

    fireEvent.click(button);
    expect(button).toHaveAttribute('aria-expanded', 'true');

    fireEvent.keyDown(getByRole('button', { name: 'Visit Help Center' }), { key: 'Escape' });
    expect(button).toHaveAttribute('aria-expanded', 'false');
    expect(onDialogKeyDown).not.toHaveBeenCalled();

    // with the help closed, Escape reaches the dialog again
    fireEvent.keyDown(button, { key: 'Escape' });
    expect(onDialogKeyDown).toHaveBeenCalledTimes(1);
  });

  test('only one row shows its help at a time, and an outside click closes it', () => {
    const { getByRole } = render(
      <>
        <SettingFormItem id="a" label="A" url="https://help/a">
          <span />
        </SettingFormItem>
        <SettingFormItem id="b" label="B" url="https://help/b">
          <span />
        </SettingFormItem>
      </>,
    );
    const a = getByRole('button', { name: 'Help for A' });
    const b = getByRole('button', { name: 'Help for B' });

    fireEvent.click(a);
    fireEvent.click(b);
    expect(a).toHaveAttribute('aria-expanded', 'false');
    expect(b).toHaveAttribute('aria-expanded', 'true');

    act(() => {
      fireEvent.mouseDown(document.body);
    });
    expect(b).toHaveAttribute('aria-expanded', 'false');
  });
});
